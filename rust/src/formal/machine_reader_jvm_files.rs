//! JVM default NIO file operations with byte-preserving contents.

use super::super::machine_io::HostIo;
use super::{Instruction, Kind, Local, MainBody, Result, Value};

const PATH: &str = "java/nio/file/Path";
const BYTES: &str = "[B";
const STRINGS: &str = "[Ljava/lang/String;";
const OPTIONS: &str = "[Ljava/nio/file/OpenOption;";

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) struct Reference {
    descriptor: &'static str,
    slot: usize,
}

impl Reference {
    pub(super) fn descriptor(self) -> &'static str {
        self.descriptor
    }
}

impl MainBody<'_, '_, '_> {
    fn file_straight_line(&self) -> Result<()> {
        self.reader.expect(
            self.branch_depth == 0,
            "file operations require straight-line JVM code",
        )
    }

    fn pop_reference(&mut self) -> Result<Reference> {
        match self.pop(Kind::FileReference)? {
            Value::FileReference(reference) => Ok(reference),
            _ => unreachable!("checked file reference"),
        }
    }

    fn expect_file_reference(&mut self, descriptor: &'static str) -> Result<Reference> {
        let reference = self.pop_reference()?;
        if reference.descriptor != descriptor {
            return Err(self
                .reader
                .error(format!("expected JVM file reference {descriptor}")));
        }
        Ok(reference)
    }

    fn capture_file_value(&mut self, descriptor: &'static str, kind: &str) -> Result<()> {
        let slot = self.slot_names.len();
        self.slot_names.push(format!("jvm_file{slot}"));
        self.set_slot_type(slot, kind);
        self.code.push(Instruction::Store(slot));
        self.push(Value::FileReference(Reference { descriptor, slot }))
    }

    pub(super) fn file_local(&mut self, slot: usize, previous: Local, write: bool) -> Result<()> {
        if write {
            let reference = self.pop_reference()?;
            self.reader.expect(
                self.branch_depth == 0
                    && !matches!(previous, Local::FileReference(old) if old.descriptor != reference.descriptor),
                "invalid JVM file reference assignment",
            )?;
            self.locals[slot] = Local::FileReference(reference);
        } else if let Local::FileReference(reference) = previous {
            self.push(Value::FileReference(reference))?;
        } else {
            return Err(self.reader.error("load before local initialization"));
        }
        Ok(())
    }

    pub(super) fn new_file_arguments(&mut self) -> Result<()> {
        self.file_straight_line()?;
        let index = usize::from(self.reader.u2()?);
        let descriptor = match self.pool.class_name(&self.reader, index)? {
            "java/lang/String" => STRINGS,
            "java/nio/file/OpenOption" => OPTIONS,
            _ => {
                return Err(self
                    .reader
                    .error("expected an empty JVM file varargs array"));
            }
        };
        let size = self.number(Kind::Int)?;
        self.reader
            .expect(size == Some(0), "expected an empty JVM file varargs array")?;
        if matches!(self.code.last(), Some(Instruction::Push(0.0))) {
            self.code.pop();
        } else {
            self.code.push(Instruction::Pop);
        }
        self.push(Value::FileReference(Reference {
            descriptor,
            slot: 0,
        }))
    }

    pub(super) fn invoke_file_method(
        &mut self,
        owner: &str,
        name: &str,
        descriptor: &str,
    ) -> Result<bool> {
        match (owner, name, descriptor) {
            (
                "java/nio/file/Paths",
                "get",
                "(Ljava/lang/String;[Ljava/lang/String;)Ljava/nio/file/Path;",
            ) => {
                self.file_straight_line()?;
                self.expect_file_reference(STRINGS)?;
                let value = self.pop(Kind::Text)?;
                // Keep the host path equivalent to the default Java filesystem path.
                self.reader.expect(
                    matches!(value, Value::Text(Some(path)) if !path.is_empty() && !path.contains(['\\', '\0']) && !path.contains("//") && !path.ends_with('/')),
                    "expected a portable literal JVM file path",
                )?;
                self.capture_file_value(PATH, "text")?;
            }
            ("java/nio/file/Files", "readAllBytes", "(Ljava/nio/file/Path;)[B") => {
                self.file_straight_line()?;
                let path = self.expect_file_reference(PATH)?;
                self.code.extend([
                    Instruction::Load(path.slot),
                    Instruction::HostIo(HostIo::ReadFileBytes),
                ]);
                self.capture_file_value(BYTES, "array")?;
            }
            (
                "java/nio/file/Files",
                "write",
                "(Ljava/nio/file/Path;[B[Ljava/nio/file/OpenOption;)Ljava/nio/file/Path;",
            ) => {
                self.file_straight_line()?;
                self.expect_file_reference(OPTIONS)?;
                let bytes = self.expect_file_reference(BYTES)?;
                let path = self.expect_file_reference(PATH)?;
                self.code.extend([
                    Instruction::Load(path.slot),
                    Instruction::Load(bytes.slot),
                    Instruction::HostIo(HostIo::WriteFileBytes),
                    Instruction::Pop,
                ]);
                self.push(Value::FileReference(path))?;
            }
            _ => return Ok(false),
        }
        Ok(true)
    }
}
