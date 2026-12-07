//! Private StringBuilder instances map to mutable text slots.

use super::{Instruction, Kind, Local, MainBody, Result, Value, Verification};
use crate::formal::machine_io::HostIo;

pub(super) const STRING_BUILDER: &str = "java/lang/StringBuilder";

pub(super) fn builder_verification(
    slot: usize,
    pending: Option<(usize, usize)>,
) -> Verification<'static> {
    match pending {
        Some((new, offset)) if new == slot => Verification::Uninitialized(offset),
        _ => Verification::Object(STRING_BUILDER),
    }
}

impl MainBody<'_, '_, '_> {
    pub(super) fn new_builder(&mut self) -> Result<()> {
        let offset = self.reader.offset - 1;
        let index = self.reader.u2()?;
        let owner = self.pool.class_name(&self.reader, index)?;
        self.reader.expect(
            owner == STRING_BUILDER && self.branch_depth == 0,
            &format!("unsupported object allocation {owner}"),
        )?;
        let slot = self.text_slot("jvm_builder");
        self.pending_builder = Some((slot, offset));
        self.push(Value::Builder(slot))
    }

    pub(super) fn initialize_builder(&mut self) -> Result<()> {
        let method = self.pool.member(&mut self.reader, 10)?;
        let slot = self.pop_builder()?;
        self.reader.expect(
            method == (STRING_BUILDER, "<init>", "()V")
                && self.pending_builder.is_some_and(|(new, _)| new == slot),
            "unsupported StringBuilder constructor",
        )?;
        self.pending_builder = None;
        self.code.extend([
            Instruction::TextValue(String::new()),
            Instruction::Store(slot),
        ]);
        Ok(())
    }

    pub(super) fn builder_local(
        &mut self,
        slot: usize,
        previous: Local,
        write: bool,
    ) -> Result<()> {
        if write {
            self.locals[slot] = Local::Builder(self.pop_builder()?);
            Ok(())
        } else if let Local::Builder(storage) = previous {
            self.push(Value::Builder(storage))
        } else {
            Err(self.reader.error("load before local initialization"))
        }
    }

    pub(super) fn builder_call(&mut self, name: &str, descriptor: &str) -> Result<()> {
        match (name, descriptor) {
            ("append", "(Ljava/lang/String;)Ljava/lang/StringBuilder;") => {
                self.pop(Kind::Text)?;
                let slot = self.pop_builder()?;
                // The argument has already been evaluated. The builder may have changed.
                let argument = self.text_slot("jvm_append_argument");
                self.code.extend([
                    Instruction::Store(argument),
                    Instruction::Load(slot),
                    Instruction::Load(argument),
                    Instruction::HostIo(HostIo::JoinText),
                    Instruction::Store(slot),
                ]);
                self.push(Value::Builder(slot))?;
            }
            ("toString", "()Ljava/lang/String;") => {
                let slot = self.pop_builder()?;
                self.push(Value::Text(None))?;
                self.code.push(Instruction::Load(slot));
                self.materialize(Some("text"));
            }
            _ => {
                return Err(self.reader.error(format!(
                    "unsupported virtual method {STRING_BUILDER}.{name}{descriptor}"
                )));
            }
        }
        Ok(())
    }

    fn pop_builder(&mut self) -> Result<usize> {
        match self.pop(Kind::Builder)? {
            Value::Builder(slot) => Ok(slot),
            _ => unreachable!("Kind::Builder is produced only by Value::Builder"),
        }
    }

    fn text_slot(&mut self, prefix: &str) -> usize {
        let slot = self.slot_names.len();
        self.slot_names.push(format!("{prefix}{slot}"));
        self.set_slot_type(slot, "text");
        slot
    }
}
