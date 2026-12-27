use super::{HostIo, Instruction, IntegerBounds, Kind, MainBody, Result, Value};

impl MainBody<'_, '_, '_> {
    pub(super) fn invoke_host_method(
        &mut self,
        owner: &str,
        name: &str,
        descriptor: &str,
    ) -> Result<bool> {
        use Kind::{Long, Text, TextHandle};

        if owner != "MachineHostIO" || owner == self.owner {
            return Ok(false);
        }
        let (parameters, result, instruction): (&[Kind], _, _) = match (name, descriptor) {
            ("read_byte", "()J") => (&[], Some(Long), Some(HostIo::ReadByte)),
            ("write_byte", "(J)J") => (&[Long], Some(Long), Some(HostIo::WriteByte)),
            ("read_character", "()J") => (&[], Some(TextHandle), Some(HostIo::ReadCharacter)),
            ("read_line", "()J") => (&[], Some(TextHandle), Some(HostIo::ReadLine)),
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
        if let Some(operation) = instruction {
            self.code.push(Instruction::HostIo(operation));
        } else if name == "print_text_value" {
            self.code.push(Instruction::PrintTextValue);
        }
        if let Some(kind) = result {
            let bounds = match name {
                "read_byte" => Some(IntegerBounds {
                    lower: -1,
                    upper: 255,
                }),
                "write_byte" => Some(IntegerBounds { lower: 0, upper: 0 }),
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
