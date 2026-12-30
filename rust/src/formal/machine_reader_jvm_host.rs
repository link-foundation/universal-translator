use super::{HostIo, Instruction, IntegerBounds, Kind, MainBody, PrimitiveArray, Result, Value};

impl MainBody<'_, '_, '_> {
    pub(super) fn invoke_host_method(
        &mut self,
        owner: &str,
        name: &str,
        descriptor: &str,
    ) -> Result<bool> {
        use Kind::{Array, Long, Text, TextHandle};

        if owner != "MachineHostIO" || owner == self.owner {
            return Ok(false);
        }
        let (parameters, result, instruction): (&[Kind], _, _) = match (name, descriptor) {
            ("read_byte", "()J") => (&[], Some(Long), Some(HostIo::ReadByte)),
            ("write_byte", "(J)J") => (&[Long], Some(Long), Some(HostIo::WriteByte)),
            ("read_character", "()J") => (&[], Some(TextHandle), Some(HostIo::ReadCharacter)),
            ("read_line", "()J") => (&[], Some(TextHandle), Some(HostIo::ReadLine)),
            ("read_file", "(J)J") => (&[TextHandle], Some(TextHandle), Some(HostIo::ReadFile)),
            ("real_path", "(J)J") => (&[TextHandle], Some(TextHandle), Some(HostIo::RealPath)),
            ("file_size", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::FileSize)),
            ("write_file", "(JJ)J") => (
                &[TextHandle, TextHandle],
                Some(Long),
                Some(HostIo::WriteFile),
            ),
            ("append_file", "(JJ)J") => (
                &[TextHandle, TextHandle],
                Some(Long),
                Some(HostIo::AppendFile),
            ),
            ("make_directory", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::MakeDirectory)),
            ("remove_file", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::RemoveFile)),
            ("remove_directory", "(J)J") => {
                (&[TextHandle], Some(Long), Some(HostIo::RemoveDirectory))
            }
            ("rename_path", "(JJ)J") => (
                &[TextHandle, TextHandle],
                Some(Long),
                Some(HostIo::RenamePath),
            ),
            ("is_file", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::IsFile)),
            ("is_directory", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::IsDirectory)),
            ("is_symlink", "(J)J") => (&[TextHandle], Some(Long), Some(HostIo::IsSymlink)),
            ("try_truncate_file", "(JJ)J") => (
                &[TextHandle, Long],
                Some(Long),
                Some(HostIo::TryTruncateFile),
            ),
            ("list_directory", "(J)[J") => {
                (&[TextHandle], Some(Array), Some(HostIo::ListDirectory))
            }
            ("random_below", "(J)J") => (&[Long], Some(Long), Some(HostIo::RandomBelow)),
            ("text_scalar_length", "(J)J") => {
                (&[TextHandle], Some(Long), Some(HostIo::TextScalarLength))
            }
            ("text_scalar_at", "(JJ)J") => (
                &[TextHandle, Long],
                Some(TextHandle),
                Some(HostIo::TextScalarAt),
            ),
            ("text_scalar_slice", "(JJJ)J") => (
                &[TextHandle, Long, Long],
                Some(TextHandle),
                Some(HostIo::TextScalarSlice),
            ),
            ("text_scalar_compare", "(JJ)J") => (
                &[TextHandle, TextHandle],
                Some(Long),
                Some(HostIo::TextScalarCompare),
            ),
            ("text_value", "(Ljava/lang/String;)J") => (&[Text], Some(TextHandle), None),
            ("print_text_value", "(J)V") => (&[TextHandle], None, None),
            _ => return Ok(false),
        };
        for &kind in parameters.iter().rev() {
            self.pop(kind)?;
        }
        let effect = instruction.is_some_and(|op| op.is_file_effect() || op == HostIo::WriteByte);
        if let Some(operation) = instruction {
            self.code.push(Instruction::HostIo(operation));
            if effect {
                self.code.extend([Instruction::Pop, Instruction::Push(0.0)]);
            }
        } else if name == "print_text_value" {
            self.code.push(Instruction::PrintTextValue);
        }
        if result == Some(Array) {
            let slot = self.slot_names.len();
            let id = self.arrays.len();
            self.arrays.push(PrimitiveArray::new("[J", slot, None));
            self.slot_names.push(format!("jvm_array{slot}"));
            self.set_slot_type(slot, "array<text>");
            self.code.push(Instruction::Store(slot));
            self.push_array(id)?;
        } else if let Some(kind) = result {
            let bounds = match name {
                "read_byte" => Some(IntegerBounds {
                    lower: -1,
                    upper: 255,
                }),
                _ if effect => Some(IntegerBounds { lower: 0, upper: 0 }),
                "is_file" | "is_directory" | "is_symlink" | "try_truncate_file" => {
                    // JVM callers can print or compute with the numeric result.
                    use Instruction::{CompareJump, Label, Load, Push, Store};
                    let slot = self.slot_names.len();
                    let done = format!("jvm_predicate_done{slot}");
                    self.slot_names.push(format!("jvm_predicate{slot}"));
                    self.code.extend([
                        Push(0.0),
                        Store(slot),
                        Push(0.0),
                        CompareJump("equal", done.clone()),
                        Push(1.0),
                        Store(slot),
                        Label(done),
                        Load(slot),
                    ]);
                    self.push(Value::Number(
                        Long,
                        Some(IntegerBounds { lower: 0, upper: 1 }),
                    ))?;
                    return Ok(true);
                }
                "text_scalar_length" => Some(IntegerBounds {
                    lower: 0,
                    upper: i64::from(i32::MAX),
                }),
                "random_below" => Some(IntegerBounds {
                    lower: 0,
                    upper: i64::from(i32::MAX) - 1,
                }),
                "text_scalar_compare" => Some(IntegerBounds {
                    lower: -1,
                    upper: 1,
                }),
                _ => None,
            };
            self.push(Value::Number(kind, bounds))?;
            self.materialize(kind.machine_type());
        }
        Ok(true)
    }
}
