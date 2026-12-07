//! Lift the fixed, byte-addressed memory used by a WebAssembly main function.

use super::{Calls, HostImport, Integer32, Operation, Reader, Result, fresh_name, procedure};
use crate::formal::lowering::{Instruction, Procedure};
use std::collections::HashSet;

const BYTES_PER_WORD: usize = 4;
const MEMORY_BYTES_LIMIT: u64 = 1024 * 1024;
const INITIALIZED_BYTES_LIMIT: usize = 4096;

fn guard_address(name: String, size: u64) -> Procedure {
    use Instruction::{Arithmetic, CompareJump, Jump, Label, Load, Push, Return, Trap};
    let last = Push(size as f64 - BYTES_PER_WORD as f64);
    let mut code = Vec::new();
    for (label, left, right, safe) in [
        ("nonnegative", Load(0), vec![Push(0.0)], "greaterOrEqual"),
        ("offset_fits", Load(1), vec![last.clone()], "lessOrEqual"),
        (
            "word_fits",
            Load(0),
            vec![last, Load(1), Arithmetic("subtract")],
            "lessOrEqual",
        ),
    ] {
        let done = format!("{label}_done");
        code.push(left);
        code.extend(right);
        code.extend([
            CompareJump(safe, label.into()),
            Trap,
            Jump(done.clone()),
            Label(label.into()),
            Label(done),
        ]);
    }
    code.extend([Load(0), Load(1), Arithmetic("add"), Return]);
    memory_procedure(name, 2, &["base", "offset"], true, code)
}

fn at_byte(code: &mut Vec<Instruction>, memory: usize, address: usize, byte: usize) {
    use Instruction::{Arithmetic, ElementIndex, Load, Push};
    code.extend([Load(memory), Load(address)]);
    if byte != 0 {
        code.extend([Push(byte as f64), Arithmetic("add")]);
    }
    code.push(ElementIndex);
}

fn load_word(name: String, address: &str) -> Procedure {
    use Instruction::{
        Arithmetic, Call, CompareJump, Jump, Label, Load, LoadElement, Push, Return, Store,
    };
    let mut code = vec![Load(0), Load(1), Call(address.into(), 2), Store(3)];
    at_byte(&mut code, 2, 3, 3);
    code.extend([
        LoadElement,
        Store(4),
        Load(4),
        Push(128.0),
        CompareJump("less", "unsigned_high".into()),
        Load(4),
        Push(256.0),
        Arithmetic("subtract"),
        Store(4),
        Jump("signed_high".into()),
        Label("unsigned_high".into()),
        Label("signed_high".into()),
        Load(4),
        Push(256.0_f64.powi(3)),
        Arithmetic("multiply"),
    ]);
    for byte in (0..3).rev() {
        at_byte(&mut code, 2, 3, byte);
        code.push(LoadElement);
        if byte != 0 {
            code.extend([Push(256.0_f64.powi(byte as i32)), Arithmetic("multiply")]);
        }
        code.push(Arithmetic("add"));
    }
    code.push(Return);
    memory_procedure(
        name,
        3,
        &["base", "offset", "memory", "address", "high"],
        true,
        code,
    )
}

fn store_word(name: String, address: &str) -> Procedure {
    use Instruction::{Arithmetic, Call, Load, Push, ReturnNothing, Store, StoreElement};
    let mut code = vec![
        Load(0),
        Load(2),
        Call(address.into(), 2),
        Store(4),
        Load(1),
        Store(5),
    ];
    for byte in 0..BYTES_PER_WORD {
        code.extend([
            Load(5),
            Push(256.0),
            Arithmetic("remainder"),
            Push(256.0),
            Arithmetic("add"),
            Push(256.0),
            Arithmetic("remainder"),
            Store(6),
        ]);
        at_byte(&mut code, 3, 4, byte);
        code.extend([Load(6), StoreElement]);
        if byte + 1 < BYTES_PER_WORD {
            code.extend([
                Load(5),
                Load(6),
                Arithmetic("subtract"),
                Push(256.0),
                Arithmetic("divide"),
                Store(5),
            ]);
        }
    }
    code.push(ReturnNothing);
    memory_procedure(
        name,
        4,
        &[
            "base",
            "value",
            "offset",
            "memory",
            "address",
            "remaining",
            "octet",
        ],
        false,
        code,
    )
}

fn memory_procedure(
    name: String,
    params: usize,
    slots: &[&str],
    returns: bool,
    code: Vec<Instruction>,
) -> Procedure {
    let mut result = procedure(
        name,
        params,
        slots.iter().copied().map(String::from).collect(),
        returns,
        Vec::new(),
        code,
    );
    if let Some(slot) = slots.iter().position(|name| *name == "memory") {
        mark_array(&mut result, slot);
    }
    result
}

pub(super) fn mark_array(procedure: &mut Procedure, slot: usize) {
    procedure
        .slot_types
        .resize(procedure.slot_count, String::new());
    procedure.slot_types[slot] = "array".into();
    procedure.slot_arrays[slot] = true;
}

pub(super) struct WordMemory {
    pub(super) slot: usize,
    address: Procedure,
    load: Option<Procedure>,
    store: Option<Procedure>,
}

impl WordMemory {
    pub(super) fn new(
        reader: &Reader<'_>,
        name: &str,
        calls: &Calls<'_>,
        slot_names: &mut Vec<String>,
        used: &mut HashSet<String>,
    ) -> Result<Self> {
        if name != "main"
            || calls
                .imports
                .iter()
                .any(|import| matches!(import, HostImport::PrintText | HostImport::TextValue))
        {
            return Err(
                reader.error("linear memory access requires main without static text imports")
            );
        }
        let Some(size) = calls.memory.size else {
            return Err(reader.error("linear memory access requires a declared memory"));
        };
        if size > MEMORY_BYTES_LIMIT {
            return Err(reader.error("linear memory exceeds the supported initial size"));
        }
        if calls
            .memory
            .data
            .iter()
            .map(|segment| segment.bytes.len())
            .sum::<usize>()
            > INITIALIZED_BYTES_LIMIT
        {
            return Err(reader.error("linear memory data exceeds the supported initial size"));
        }
        let slot = slot_names.len();
        slot_names.push(fresh_name("wasm_memory".into(), used));
        let address_name = fresh_name(
            "wasm_memory_address".into(),
            &mut calls.i32_helpers.borrow_mut().used_names,
        );
        Ok(Self {
            slot,
            address: guard_address(address_name, size),
            load: None,
            store: None,
        })
    }

    pub(super) fn operation(
        &mut self,
        reader: &mut Reader<'_>,
        opcode: u8,
        calls: &Calls<'_>,
        code: &mut Vec<Instruction>,
    ) -> Result<Operation> {
        if reader.uint()? > 2 {
            return Err(reader.error("invalid alignment for an i32 memory access"));
        }
        let offset = reader.uint()?;
        let loading = opcode == 0x28;
        let (helper, name, build): (_, _, fn(String, &str) -> Procedure) = if loading {
            (&mut self.load, "wasm_memory_load", load_word)
        } else {
            (&mut self.store, "wasm_memory_store", store_word)
        };
        let helper = helper.get_or_insert_with(|| {
            let name = fresh_name(name.into(), &mut calls.i32_helpers.borrow_mut().used_names);
            build(name, &self.address.name)
        });
        code.extend([
            Instruction::Push(offset as f64),
            Instruction::Load(self.slot),
        ]);
        Ok(Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: if loading { 1 } else { 2 },
            result: loading.then_some(Integer32),
            expects: Some(Integer32),
        })
    }

    pub(super) fn initializers(&self, calls: &Calls<'_>) -> Vec<Instruction> {
        use Instruction::{ElementIndex, Load, NewArray, Push, Store, StoreElement};
        let size = calls
            .memory
            .size
            .expect("memory was checked during initialization");
        let mut code = vec![Push(size as f64), Push(0.0), NewArray, Store(self.slot)];
        for segment in &calls.memory.data {
            for (index, &byte) in segment.bytes.iter().enumerate() {
                code.extend([
                    Load(self.slot),
                    Push((segment.start + index as u64) as f64),
                    ElementIndex,
                    Push(f64::from(byte)),
                    StoreElement,
                ]);
            }
        }
        code
    }

    pub(super) fn helpers(self) -> impl Iterator<Item = Procedure> {
        [Some(self.address), self.load, self.store]
            .into_iter()
            .flatten()
    }
}
