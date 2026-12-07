//! Bounds check for dynamically indexed primitive JVM arrays.

use super::{Instruction, Kind, Local, MainBody, PrimitiveArray, Procedure, Result, Value};
use crate::formal::machine_reader_shared::procedure;
use std::collections::BTreeMap;

pub(super) const ARRAY_INDEX: &str = "jvm_array_index";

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
            10 => "[I",
            _ => {
                return Err(self
                    .reader
                    .error(format!("unsupported primitive array type {tag}")));
            }
        };
        let length = self
            .number(Kind::Int)?
            .filter(|length| *length >= 0)
            .ok_or_else(|| {
                self.reader
                    .error("variable or negative array length is outside the supported subset")
            })?;
        let slot = self.slot_names.len();
        let id = self.arrays.len();
        self.arrays.push(PrimitiveArray {
            descriptor,
            length,
            slot,
            elements: BTreeMap::new(),
            unknown_elements: false,
        });
        self.slot_names.push(format!("jvm_array{slot}"));
        self.code.extend([
            Instruction::Push(0.0),
            Instruction::NewArray,
            Instruction::Store(slot),
        ]);
        self.push_array(id)
    }

    pub(super) fn array_element(&mut self, opcode: u8) -> Result<()> {
        let write = matches!(opcode, 0x4f | 0x54);
        let boolean = matches!(opcode, 0x33 | 0x54);
        let value = if write {
            Some(self.number(Kind::Int)?)
        } else {
            None
        };
        let index = self.number(Kind::Int)?;
        let (id, _) = self.pop_array()?;
        let array = &self.arrays[id];
        self.reader.expect(
            array.descriptor == if boolean { "[Z" } else { "[I" },
            "array element opcode does not match the primitive type",
        )?;
        if let Some(index) = index {
            self.reader.expect(
                (0..array.length).contains(&index),
                "array index is outside the supported bounds",
            )?;
        } else {
            self.check_array_index(array.length, write);
        }
        let array = &mut self.arrays[id];
        if let Some(value) = value {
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

    pub(super) fn check_array_index(&mut self, length: i64, write: bool) {
        self.uses_array_index = true;
        let temporary = self.slot_names.len();
        if write {
            self.slot_names.push(format!("jvm_array_write{temporary}"));
            self.code.push(Instruction::Store(temporary));
        }
        self.code.extend([
            Instruction::Push(length as f64),
            Instruction::Call(ARRAY_INDEX.into(), 2),
        ]);
        if write {
            self.code.push(Instruction::Load(temporary));
        }
    }
}

pub(super) fn array_index_procedure() -> Procedure {
    use Instruction::{CompareJump, Jump, Label, Load, Push, Return, Trap};
    procedure(
        ARRAY_INDEX.into(),
        2,
        vec!["index".into(), "length".into()],
        true,
        Vec::new(),
        vec![
            Load(0),
            Push(0.0),
            CompareJump("greaterOrEqual", "nonnegative".into()),
            Trap,
            Jump("lower_done".into()),
            Label("nonnegative".into()),
            Label("lower_done".into()),
            Load(0),
            Load(1),
            CompareJump("less", "valid".into()),
            Trap,
            Jump("upper_done".into()),
            Label("valid".into()),
            Label("upper_done".into()),
            Load(0),
            Return,
        ],
    )
}
