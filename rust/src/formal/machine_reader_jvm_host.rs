use super::{HostIo, Instruction, Kind, MainBody, Result, Value};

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
            ("read_line", "()J") => (&[], Some(TextHandle), Some(HostIo::ReadLine)),
            ("text_scalar_length", "(J)J") => {
                (&[TextHandle], Some(Long), Some(HostIo::TextScalarLength))
            }
            ("text_scalar_at", "(JJ)J") => (
                &[TextHandle, Long],
                Some(TextHandle),
                Some(HostIo::TextScalarAt),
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
            self.push(Value::Number(kind, None))?;
            self.materialize(kind.machine_type());
        }
        Ok(true)
    }
}
