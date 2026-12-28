//! Lift JVM primitive arrays, including a reusable runtime bounds check.

use super::{Instruction, Kind, Local, MainBody, PrimitiveArray, Procedure, Result, Value};
use crate::formal::machine_reader_shared::procedure;
use std::collections::BTreeMap;

const ARRAY_LENGTH: &str = "jvm_array_length";
pub(super) const ARRAY_INDEX: &str = "jvm_array_index";

impl PrimitiveArray {
    pub(super) fn new(descriptor: &'static str, slot: usize, length: Option<i64>) -> Self {
        Self {
            descriptor,
            length,
            slot,
            elements: BTreeMap::new(),
            unknown_elements: length.is_none(),
        }
    }
}

impl MainBody<'_, '_, '_> {
    pub(super) fn push_array(&mut self, id: usize) -> Result<()> {
        self.push(Value::Array {
            id,
            load: self.code.len(),
        })?;
        self.code.push(Instruction::Load(self.arrays[id].slot));
        Ok(())
    }

    pub(super) fn pop_array(&mut self) -> Result<(usize, usize)> {
        match self.pop(Kind::Array)? {
            Value::Array { id, load } => Ok((id, load)),
            _ => Err(self.reader.error("expected an array")),
        }
    }

    pub(super) fn array_local(&mut self, slot: usize, previous: Local, write: bool) -> Result<()> {
        if write {
            let (id, load) = self.pop_array()?;
            // Reference locals select the single variable created at allocation.
            self.locals[slot] = Local::Array(id);
            self.code.remove(load);
        } else if let Local::Array(id) = previous {
            self.push_array(id)?;
        } else {
            return Err(self.reader.error("load before local initialization"));
        }
        Ok(())
    }

    pub(super) fn new_array(&mut self) -> Result<()> {
        let tag = self.reader.u1()?;
        let descriptor = match tag {
            4 => "[Z",
            7 => "[D",
            10 => "[I",
            _ => {
                return Err(self
                    .reader
                    .error(format!("unsupported primitive array type {tag}")));
            }
        };
        let length = self.number(Kind::Int)?;
        if let Some(length) = length {
            self.reader.expect(
                length >= 0,
                "negative array length is outside the supported subset",
            )?;
        } else {
            self.array_checks.length = true;
            self.code.push(Instruction::Call(ARRAY_LENGTH.into(), 1));
        }
        let slot = self.slot_names.len();
        let id = self.arrays.len();
        self.arrays
            .push(PrimitiveArray::new(descriptor, slot, length));
        self.slot_names.push(format!("jvm_array{slot}"));
        if descriptor == "[D" {
            self.set_slot_type(slot, "array<real>");
            self.code
                .extend([Instruction::PushReal(0.0), Instruction::NewRealArray]);
        } else {
            self.set_slot_type(slot, "array");
            self.code
                .extend([Instruction::Push(0.0), Instruction::NewArray]);
        }
        self.code.push(Instruction::Store(slot));
        self.push_array(id)
    }

    pub(super) fn array_element(&mut self, opcode: u8) -> Result<()> {
        let (descriptor, write) = match opcode {
            0x2e => ("[I", false),
            0x2f => ("[J", false),
            0x31 => ("[D", false),
            0x33 => ("[Z", false),
            0x4f => ("[I", true),
            0x52 => ("[D", true),
            0x54 => ("[Z", true),
            _ => unreachable!("array element opcode is already selected"),
        };
        let boolean = descriptor == "[Z";
        let real = descriptor == "[D";
        let value = if write {
            if real {
                self.pop(Kind::Double)?;
                None
            } else {
                self.number(Kind::Int)?
            }
        } else {
            None
        };
        let index = self.number(Kind::Int)?;
        let (id, _) = self.pop_array()?;
        let array = &self.arrays[id];
        self.reader.expect(
            array.descriptor == descriptor,
            "array element opcode does not match the primitive type",
        )?;
        if let (Some(index), Some(length)) = (index, array.length) {
            self.reader.expect(
                (0..length).contains(&index),
                "array index is outside the supported bounds",
            )?;
        } else {
            self.check_array_index(id, write, real);
        }
        if descriptor == "[J" {
            // The only supported long arrays contain MachineHostIO text handles.
            self.code.push(Instruction::LoadElement);
            self.push(Value::Number(Kind::TextHandle, None))?;
            self.materialize(Some("text"));
            return Ok(());
        }
        if real {
            return if write {
                self.code.push(Instruction::StoreRealElement);
                Ok(())
            } else {
                self.push_double(Instruction::LoadRealElement, true)
            };
        }
        let array = &mut self.arrays[id];
        if write {
            if boolean && !matches!(value, Some(0 | 1)) {
                // bastore keeps the low bit, including for a negative input.
                self.code.extend([
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("remainder"),
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("add"),
                    Instruction::Push(2.0),
                    Instruction::Arithmetic("remainder"),
                ]);
            }
            let stored = value.map(|value| if boolean { value & 1 } else { value });
            if let Some(index) = index {
                array
                    .elements
                    .insert(index, if self.branch_depth == 0 { stored } else { None });
            } else {
                array.unknown_elements = true;
            }
            self.code.push(Instruction::StoreElement);
        } else {
            let value = index
                .filter(|_| !array.unknown_elements)
                .and_then(|index| array.elements.get(&index).copied().unwrap_or(Some(0)));
            self.push_integer(Kind::Int, value, Instruction::LoadElement, true)?;
        }
        Ok(())
    }

    fn check_array_index(&mut self, id: usize, write: bool, real: bool) {
        self.array_checks.index = true;
        let temporary = self.slot_names.len();
        if write {
            self.slot_names.push(format!("jvm_array_write{temporary}"));
            if real {
                self.set_slot_type(temporary, "real");
            }
            self.code.push(Instruction::Store(temporary));
        }
        let array = &self.arrays[id];
        if let Some(length) = array.length {
            self.code.push(Instruction::Push(length as f64));
        } else {
            self.code
                .extend([Instruction::Load(array.slot), Instruction::ArrayLength]);
        }
        self.code.push(Instruction::Call(ARRAY_INDEX.into(), 2));
        if write {
            self.code.push(Instruction::Load(temporary));
        }
    }
}

#[derive(Default)]
pub(super) struct ArrayChecks {
    length: bool,
    index: bool,
}

impl ArrayChecks {
    pub(super) fn append(&self, functions: &mut Vec<Procedure>) {
        if self.length {
            functions.push(array_check(ARRAY_LENGTH, vec!["length".into()]));
        }
        if self.index {
            functions.push(array_check(
                ARRAY_INDEX,
                vec!["index".into(), "length".into()],
            ));
        }
    }
}

fn array_check(name: &str, slots: Vec<String>) -> Procedure {
    use Instruction::{CompareJump, Jump, Label, Load, Push, Return, Trap};
    let mut code = vec![
        Load(0),
        Push(0.0),
        CompareJump("greaterOrEqual", "nonnegative".into()),
        Trap,
        Jump("lower_done".into()),
        Label("nonnegative".into()),
        Label("lower_done".into()),
    ];
    if name == ARRAY_INDEX {
        code.extend([
            Load(0),
            Load(1),
            CompareJump("less", "valid".into()),
            Trap,
            Jump("upper_done".into()),
            Label("valid".into()),
            Label("upper_done".into()),
        ]);
    }
    code.extend([Load(0), Return]);
    procedure(name.into(), slots.len(), slots, true, Vec::new(), code)
}
