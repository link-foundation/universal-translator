//! Lift a WebAssembly module's fixed, byte-addressed memory.

use super::{
    Calls, Integer32, Operands, Operation, Reader, Real, Result, StaticMemory, fresh_name,
    procedure,
};
use crate::formal::lowering::{Instruction, Procedure};
use crate::formal::machine_io::HostIo;
use std::collections::HashSet;

const BYTES_PER_WORD: usize = 4;
const BYTES_PER_REAL: usize = 8;
const MEMORY_BYTES_LIMIT: u64 = 1024 * 1024;
const INITIALIZED_BYTES_LIMIT: usize = 4096;

fn guard_address(name: String, size: u64, width: usize) -> Procedure {
    use Instruction::{Arithmetic, Load, Push, Return};
    let last = Push(size as f64 - width as f64);
    let mut code = Vec::new();
    for (label, left, right, safe) in [
        ("nonnegative", Load(0), vec![Push(0.0)], "greaterOrEqual"),
        ("offset_fits", Load(1), vec![last.clone()], "lessOrEqual"),
        (
            "access_fits",
            Load(0),
            vec![last, Load(1), Arithmetic("subtract")],
            "lessOrEqual",
        ),
    ] {
        code.push(left);
        code.extend(right);
        trap_unless(&mut code, safe, label);
    }
    code.extend([Load(0), Load(1), Arithmetic("add"), Return]);
    memory_procedure(name, 2, &["base", "offset"], true, code)
}

fn load_byte(name: String, address: &str) -> Procedure {
    use Instruction::{Call, ElementIndex, Load, LoadElement, Return};
    memory_procedure(
        name,
        3,
        &["base", "offset", "memory"],
        true,
        vec![
            Load(2),
            Load(0),
            Load(1),
            Call(address.into(), 2),
            ElementIndex,
            LoadElement,
            Return,
        ],
    )
}

fn load_real(name: String, address: &str) -> Procedure {
    use Instruction::{Call, Load, Return};
    let mut helper = memory_procedure(
        name,
        3,
        &["base", "offset", "memory"],
        true,
        vec![
            Load(2),
            Load(0),
            Load(1),
            Call(address.into(), 2),
            Instruction::HostIo(HostIo::DecodeFloat64LE),
            Return,
        ],
    );
    helper.return_type = "real".into();
    helper
}

fn trap_unless(code: &mut Vec<Instruction>, safe: &'static str, label: &str) {
    use Instruction::{CompareJump, Jump, Label, Trap};
    let done = format!("{label}_done");
    code.extend([
        CompareJump(safe, label.into()),
        Trap,
        Jump(done.clone()),
        Label(label.into()),
        Label(done),
    ]);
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

fn store_real(name: String, address: &str) -> Procedure {
    use Instruction::{
        Call, ElementIndex, Load, LoadElement, Push, ReturnNothing, Store, StoreElement,
    };
    let mut code = vec![
        Load(0),
        Load(2),
        Call(address.into(), 2),
        Store(4),
        Load(1),
        Instruction::HostIo(HostIo::EncodeFloat64LE),
        Store(5),
    ];
    for byte in 0..BYTES_PER_REAL {
        at_byte(&mut code, 3, 4, byte);
        code.extend([
            Load(5),
            Push(byte as f64),
            ElementIndex,
            LoadElement,
            StoreElement,
        ]);
    }
    code.push(ReturnNothing);
    let mut helper = memory_procedure(
        name,
        4,
        &["base", "value", "offset", "memory", "address", "octets"],
        false,
        code,
    );
    helper.slot_types[1] = "real".into();
    helper.slot_types[5] = "array".into();
    helper
}

fn copy_bytes(name: String, size: u64) -> Procedure {
    use Instruction::{
        Arithmetic, CompareJump, Jump, Label, Load, LoadElement, Push, ReturnNothing, Store,
        StoreElement,
    };
    let mut code = vec![Load(2), Push(size as f64)];
    trap_unless(&mut code, "lessOrEqual", "count_fits");
    code.extend([Load(2), Push(0.0)]);
    trap_unless(&mut code, "greaterOrEqual", "count_nonnegative");
    // Check both complete ranges before the first write.
    for (slot, prefix) in [(0, "destination"), (1, "source")] {
        code.extend([Load(slot), Push(0.0)]);
        trap_unless(
            &mut code,
            "greaterOrEqual",
            &format!("{prefix}_nonnegative"),
        );
        code.extend([
            Load(slot),
            Push(size as f64),
            Load(2),
            Arithmetic("subtract"),
        ]);
        trap_unless(&mut code, "lessOrEqual", &format!("{prefix}_fits"));
    }
    code.extend([
        Push(1.0),
        Store(4),
        Load(0),
        Load(1),
        CompareJump("lessOrEqual", "forward".into()),
        Push(-1.0),
        Store(4),
    ]);
    // Copy backward when the destination begins above the source.
    for slot in [0, 1] {
        code.extend([
            Load(slot),
            Load(2),
            Arithmetic("add"),
            Push(1.0),
            Arithmetic("subtract"),
            Store(slot),
        ]);
    }
    code.extend([
        Jump("copy_ready".into()),
        Label("forward".into()),
        Label("copy_ready".into()),
        Label("copy_top".into()),
        Load(2),
        Push(0.0),
        CompareJump("equal", "copy_done".into()),
    ]);
    at_byte(&mut code, 3, 0, 0);
    at_byte(&mut code, 3, 1, 0);
    code.extend([LoadElement, StoreElement]);
    for slot in [0, 1] {
        code.extend([Load(slot), Load(4), Arithmetic("add"), Store(slot)]);
    }
    code.extend([
        Load(2),
        Push(1.0),
        Arithmetic("subtract"),
        Store(2),
        Jump("copy_top".into()),
        Label("copy_done".into()),
        ReturnNothing,
    ]);
    memory_procedure(
        name,
        4,
        &["destination", "source", "count", "memory", "step"],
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
    size: u64,
    address: Option<Procedure>,
    real_address: Option<Procedure>,
    byte_address: Option<Procedure>,
    load: Option<Procedure>,
    store: Option<Procedure>,
    copy: Option<Procedure>,
    real_load: Option<Procedure>,
    real_store: Option<Procedure>,
    byte_load: Option<Procedure>,
}

pub(super) fn read_copy_immediates(reader: &mut Reader<'_>) -> Result<()> {
    let subopcode = reader.uint()?;
    if subopcode != 10 {
        return Err(reader.error(format!("unsupported opcode 0xfc {subopcode}")));
    }
    if reader.uint()? != 0 || reader.uint()? != 0 {
        return Err(reader.error("memory.copy only supports memory index 0"));
    }
    Ok(())
}

pub(super) fn validate_memory(reader: &Reader<'_>, memory: &StaticMemory<'_>) -> Result<u64> {
    let Some(size) = memory.size else {
        return Err(reader.error("linear memory access requires a declared memory"));
    };
    if size > MEMORY_BYTES_LIMIT {
        return Err(reader.error("linear memory exceeds the supported initial size"));
    }
    if memory
        .data
        .iter()
        .map(|segment| segment.bytes.len())
        .sum::<usize>()
        > INITIALIZED_BYTES_LIMIT
    {
        return Err(reader.error("linear memory data exceeds the supported initial size"));
    }
    Ok(size)
}

impl WordMemory {
    pub(super) fn new(
        reader: &Reader<'_>,
        name: &str,
        calls: &Calls<'_>,
        shared_slot: Option<usize>,
        slot_names: &mut Vec<String>,
        used: &mut HashSet<String>,
    ) -> Result<Self> {
        let size = validate_memory(reader, calls.memory)?;
        let slot = match shared_slot {
            Some(slot) => slot,
            None if name == "main" && !calls.has_text_imports => {
                let slot = slot_names.len();
                slot_names.push(fresh_name("wasm_memory".into(), used));
                slot
            }
            None => return calls.require_shared_memory(reader),
        };
        Ok(Self {
            slot,
            size,
            address: None,
            real_address: None,
            byte_address: None,
            load: None,
            store: None,
            copy: None,
            real_load: None,
            real_store: None,
            byte_load: None,
        })
    }

    pub(super) fn operation(
        &mut self,
        reader: &mut Reader<'_>,
        opcode: u8,
        calls: &Calls<'_>,
        code: &mut Vec<Instruction>,
    ) -> Result<Operation> {
        if matches!(opcode, 0x2b | 0x39) {
            return self.real_operation(reader, opcode, calls, code);
        }
        if opcode == 0x2d {
            return self.byte_operation(reader, calls, code);
        }
        if opcode == 0xfc {
            let helper = self.copy.get_or_insert_with(|| {
                let name = fresh_name(
                    "wasm_memory_copy".into(),
                    &mut calls.numeric_helpers.borrow_mut().used_names,
                );
                copy_bytes(name, self.size)
            });
            code.push(Instruction::Load(self.slot));
            return Ok(Operation {
                instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
                consumed: 3,
                result: None,
                expects: Some(Operands::Uniform(Integer32)),
            });
        }
        if reader.uint()? > 2 {
            return Err(reader.error("invalid alignment for an i32 memory access"));
        }
        let offset = reader.uint()?;
        let address = self.address.get_or_insert_with(|| {
            let name = fresh_name(
                "wasm_memory_address".into(),
                &mut calls.numeric_helpers.borrow_mut().used_names,
            );
            guard_address(name, self.size, BYTES_PER_WORD)
        });
        let loading = opcode == 0x28;
        let (helper, name, build): (_, _, fn(String, &str) -> Procedure) = if loading {
            (&mut self.load, "wasm_memory_load", load_word)
        } else {
            (&mut self.store, "wasm_memory_store", store_word)
        };
        let helper = helper.get_or_insert_with(|| {
            let name = fresh_name(
                name.into(),
                &mut calls.numeric_helpers.borrow_mut().used_names,
            );
            build(name, &address.name)
        });
        code.extend([
            Instruction::Push(offset as f64),
            Instruction::Load(self.slot),
        ]);
        Ok(Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: if loading { 1 } else { 2 },
            result: loading.then_some(Integer32),
            expects: Some(Operands::Uniform(Integer32)),
        })
    }

    fn byte_operation(
        &mut self,
        reader: &mut Reader<'_>,
        calls: &Calls<'_>,
        code: &mut Vec<Instruction>,
    ) -> Result<Operation> {
        if reader.uint()? != 0 {
            return Err(reader.error("invalid alignment for an i32.load8_u memory access"));
        }
        let offset = reader.uint()?;
        let used = &mut calls.numeric_helpers.borrow_mut().used_names;
        let address = self.byte_address.get_or_insert_with(|| {
            let name = fresh_name("wasm_memory_address_byte".into(), used);
            guard_address(name, self.size, 1)
        });
        let helper = self.byte_load.get_or_insert_with(|| {
            let name = fresh_name("wasm_memory_load_byte".into(), used);
            load_byte(name, &address.name)
        });
        code.extend([
            Instruction::Push(offset as f64),
            Instruction::Load(self.slot),
        ]);
        Ok(Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: 1,
            result: Some(Integer32),
            expects: Some(Operands::Uniform(Integer32)),
        })
    }

    fn real_operation(
        &mut self,
        reader: &mut Reader<'_>,
        opcode: u8,
        calls: &Calls<'_>,
        code: &mut Vec<Instruction>,
    ) -> Result<Operation> {
        if reader.uint()? > 3 {
            return Err(reader.error("invalid alignment for an f64 memory access"));
        }
        let offset = reader.uint()?;
        let used = &mut calls.numeric_helpers.borrow_mut().used_names;
        let address = self.real_address.get_or_insert_with(|| {
            let name = fresh_name("wasm_memory_address_f64".into(), used);
            guard_address(name, self.size, BYTES_PER_REAL)
        });
        let loading = opcode == 0x2b;
        let (helper, name, build): (_, _, fn(String, &str) -> Procedure) = if loading {
            (&mut self.real_load, "wasm_memory_load_f64", load_real)
        } else {
            (&mut self.real_store, "wasm_memory_store_f64", store_real)
        };
        let helper =
            helper.get_or_insert_with(|| build(fresh_name(name.into(), used), &address.name));
        code.extend([
            Instruction::Push(offset as f64),
            Instruction::Load(self.slot),
        ]);
        Ok(Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: if loading { 1 } else { 2 },
            result: loading.then_some(Real),
            expects: Some(if loading {
                Operands::Uniform(Integer32)
            } else {
                Operands::Pair(Integer32, Real)
            }),
        })
    }

    pub(super) fn helpers(self) -> impl Iterator<Item = Procedure> {
        [
            self.address,
            self.real_address,
            self.byte_address,
            self.load,
            self.store,
            self.copy,
            self.real_load,
            self.real_store,
            self.byte_load,
        ]
        .into_iter()
        .flatten()
    }
}

pub(super) fn memory_initializers(
    memory: &StaticMemory<'_>,
    slot: usize,
    code: &mut Vec<Instruction>,
) {
    use Instruction::{ElementIndex, Load, NewArray, Push, Store, StoreElement};
    let size = memory.size.expect("validated memory");
    code.extend([Push(size as f64), Push(0.0), NewArray, Store(slot)]);
    for segment in &memory.data {
        for (index, &byte) in segment.bytes.iter().enumerate() {
            code.extend([
                Load(slot),
                Push((segment.start + index as u64) as f64),
                ElementIndex,
                Push(f64::from(byte)),
                StoreElement,
            ]);
        }
    }
}

// Exact body of the writer's new_array function, including its locals.
// A matching signature alone does not rule out other memory effects.
const ALLOCATOR_BODY: &[u8] = &[
    0x03, 0x01, 0x7f, 0x01, 0x7e, 0x02, 0x7f, 0x23, 0x00, 0x21, 0x02, 0x20, 0x00, 0x41, 0x7f, 0x20,
    0x02, 0x6b, 0x41, 0x03, 0x76, 0xad, 0x5a, 0x04, 0x40, 0x00, 0x0b, 0x20, 0x02, 0x20, 0x00, 0xa7,
    0x41, 0x03, 0x74, 0x41, 0x08, 0x6a, 0x6a, 0x22, 0x04, 0x41, 0x01, 0x6b, 0x41, 0x10, 0x76, 0x41,
    0x01, 0x6a, 0x22, 0x05, 0x3f, 0x00, 0x4b, 0x04, 0x40, 0x20, 0x05, 0x3f, 0x00, 0x6b, 0x40, 0x00,
    0x41, 0x7f, 0x46, 0x04, 0x40, 0x00, 0x0b, 0x0b, 0x20, 0x04, 0x24, 0x00, 0x20, 0x02, 0x20, 0x00,
    0x37, 0x03, 0x00, 0x03, 0x40, 0x20, 0x03, 0x20, 0x00, 0x53, 0x04, 0x40, 0x20, 0x02, 0x20, 0x03,
    0xa7, 0x41, 0x03, 0x74, 0x6a, 0x20, 0x01, 0x37, 0x03, 0x08, 0x20, 0x03, 0x42, 0x01, 0x7c, 0x21,
    0x03, 0x0c, 0x01, 0x0b, 0x0b, 0x20, 0x02, 0x41, 0x08, 0x6a, 0xad, 0x0b,
];

pub(super) fn array_allocator(
    reader: &Reader<'_>,
    bodies: &[Reader<'_>],
    exported: &[bool],
    calls: &Calls<'_>,
) -> Result<Option<usize>> {
    use super::{HostImport, Integer};
    let memory = calls.memory;
    let host_arrays = calls.imports.iter().any(|import| {
        matches!(import, HostImport::Io(op) if op.returns_array() && *op != HostIo::ReadFileBytes)
            || matches!(import, HostImport::ArrayIo(HostIo::ReadFileBytes))
    });
    if !bodies
        .last()
        .is_some_and(|body| &body.source[body.offset..body.end] == ALLOCATOR_BODY)
    {
        if memory.array_heap
            || host_arrays
            || calls
                .imports
                .iter()
                .any(|i| matches!(i, HostImport::ArrayIo(HostIo::WriteFileBytes)))
        {
            return Err(reader.error("expected the WebAssembly array allocator"));
        }
        return Ok(None);
    }
    let [heap] = calls.globals else {
        return Err(reader.error("invalid WebAssembly array heap"));
    };
    if !memory.exported
        || memory.size.unwrap_or(0) == 0
        || heap.kind != Integer32
        || !heap.mutable
        || heap.initial < 0
        || heap.initial > i128::from(memory.size.unwrap_or(0))
        || heap.initial % 8 != 0
        || memory
            .data
            .iter()
            .any(|segment| segment.start + segment.bytes.len() as u64 > heap.initial as u64)
    {
        return Err(reader.error("invalid WebAssembly array heap"));
    }
    let index = bodies.len() - 1;
    let signature = &calls.signatures[index];
    if signature.params != [Integer, Integer]
        || signature.result != Some(Integer)
        || (exported[index] && calls.names[index] != "allocate_array")
        || exported[index] != memory.array_heap
        || (host_arrays && !exported[index])
    {
        return Err(reader.error("invalid WebAssembly array allocator"));
    }
    Ok(Some(calls.imports.len() + index))
}

fn take_sequence(cursor: &mut Reader<'_>, bytes: &[u8]) -> bool {
    bytes.iter().all(|&byte| cursor.take_if(byte))
}

fn array_local(
    cursor: &mut Reader<'_>,
    opcode: u8,
    values: &mut super::BodyValues,
) -> Result<Option<Instruction>> {
    use super::ValueKind::{
        ElementIndex, Integer, IntegerArray, RealArray, RealBits, Scratch, Text, TextArray,
    };
    let slot = cursor.uint()?;
    let instruction = match opcode {
        0x22 if matches!(
            values.stack.last(),
            Some(IntegerArray | RealArray | TextArray)
        ) && cursor.take_if(0x20)
            && cursor.uint()? == slot =>
        {
            Instruction::Dup
        }
        0x21 if matches!(
            values.stack.as_slice(),
            [.., IntegerArray, ElementIndex, Integer]
                | [.., RealArray, ElementIndex, RealBits]
                | [.., TextArray, ElementIndex, Text]
        ) && take_sequence(cursor, &[0x7c, 0xa7, 0x20])
            && cursor.uint()? == slot
            && take_sequence(
                cursor,
                if values.stack.last() == Some(&RealBits) {
                    &[0xbf, 0x39, 3, 0]
                } else {
                    &[0x37, 3, 0]
                },
            ) =>
        {
            if values.stack.last() == Some(&RealBits) {
                Instruction::StoreRealElement
            } else {
                Instruction::StoreElement
            }
        }
        _ => {
            if values.locals.get(slot) == Some(&Some(Scratch))
                || (opcode != 0x20 && values.stack.last() == Some(&ElementIndex))
            {
                return Err(cursor.error("unexpected use of WebAssembly array temporary"));
            }
            return Ok(None);
        }
    };
    let Some(temp) = values
        .locals
        .get_mut(slot)
        .filter(|t| t.is_none() || **t == Some(Scratch))
    else {
        return Err(cursor.error("invalid WebAssembly array temporary"));
    };
    *temp = Some(Scratch);
    Ok(Some(instruction))
}

// Only consume complete address calculations on proven array pointers.
// The length is stored eight bytes before the first element. Text arrays
// contain opaque i64 handles and are read-only in this subset.
pub(super) fn array_instruction(
    reader: &mut Reader<'_>,
    opcode: u8,
    values: &mut super::BodyValues,
    allocator: usize,
    code: &mut Vec<Instruction>,
) -> Result<bool> {
    use super::ValueKind::{
        ElementIndex, Integer, IntegerArray, RealArray, RealBits, Text, TextArray,
    };
    let mut cursor = *reader;
    let stack = values.stack.as_slice();
    let (instruction, consumed, result) = match opcode {
        0x10 if cursor.uint()? == allocator => {
            let result = match stack {
                [.., Integer, Integer] => IntegerArray,
                [.., Integer, RealBits] => RealArray,
                [.., Integer, Text] => TextArray,
                _ => return Err(cursor.error("invalid new_array operands")),
            };
            (Instruction::NewArray, 2, Some(result))
        }
        0x42 if matches!(stack, [.., IntegerArray | RealArray | TextArray])
            && take_sequence(&mut cursor, &[8, 0x7d, 0xa7, 0x29, 3, 0]) =>
        {
            (Instruction::ArrayLength, 1, Some(Integer))
        }
        0x42 if matches!(stack, [.., IntegerArray | RealArray | TextArray, Integer])
            && take_sequence(&mut cursor, &[3, 0x86]) =>
        {
            (Instruction::ElementIndex, 1, Some(ElementIndex))
        }
        0x7c if matches!(stack, [.., RealArray, ElementIndex])
            && take_sequence(&mut cursor, &[0xa7, 0x2b, 3, 0]) =>
        {
            (Instruction::LoadRealElement, 2, Some(Real))
        }
        0x7c if matches!(stack, [.., IntegerArray | TextArray, ElementIndex])
            && take_sequence(&mut cursor, &[0xa7, 0x29, 3, 0]) =>
        {
            let result = if stack[stack.len() - 2] == TextArray {
                Text
            } else {
                Integer
            };
            (Instruction::LoadElement, 2, Some(result))
        }
        0x20..=0x22 => match array_local(&mut cursor, opcode, values)? {
            Some(Instruction::Dup) => (Instruction::Dup, 0, values.stack.last().copied()),
            Some(instruction) => (instruction, 3, None),
            None => return Ok(false),
        },
        0x23 | 0x24 | 0x28 | 0x2b | 0x2d | 0x36 | 0x39 | 0xfc => {
            return Err(reader.error("cannot alias the WebAssembly array heap"));
        }
        _ => return Ok(false),
    };
    *reader = cursor;
    values.stack.truncate(values.stack.len() - consumed);
    values.stack.extend(result);
    code.push(instruction);
    Ok(true)
}
