use super::lowering::Instruction;
use super::machine_io::HostIo;
use super::machine_reader_shared::{ReadRule, exact, fixed, rule};

pub(super) const CIL_ERROR_STREAM: &str =
    "call class [System.Runtime]System.IO.TextWriter [System.Console]System.Console::get_Error()";
pub(super) fn cil_write_error(method: &str) -> String {
    format!("callvirt instance void [System.Runtime]System.IO.TextWriter::{method}(string)")
}

#[derive(Clone, Copy)]
pub(super) enum ManagedAbi {
    Cil,
    Jvm,
}

impl ManagedAbi {
    pub(super) fn call(self, name: &str) -> String {
        match (self, name) {
            (Self::Cil, "start") => {
                return "call void [MachineHostIO]MachineHostIO::start(string[])".into();
            }
            (Self::Jvm, "start") => {
                return "invokestatic MachineHostIO/start([Ljava/lang/String;)V".into();
            }
            (Self::Cil, "text_value") => {
                return "call int64 [MachineHostIO]MachineHostIO::text_value(string)".into();
            }
            (Self::Jvm, "text_value") => {
                return "invokestatic MachineHostIO/text_value(Ljava/lang/String;)J".into();
            }
            (Self::Cil, "write_file_bytes") => {
                return "call int64 [MachineHostIO]MachineHostIO::write_file_bytes(int64, int64[])"
                    .into();
            }
            (Self::Jvm, "write_file_bytes") => {
                return "invokestatic MachineHostIO/write_file_bytes(J[J)J".into();
            }
            _ => {}
        }
        let (integer, real, array, void) = match self {
            Self::Cil => ("int64", "float64", "int64[]", "void"),
            Self::Jvm => ("J", "D", "[J", "V"),
        };
        let (result, args) = if name == "print_text_value" {
            (void, vec![integer])
        } else {
            HostIo::from_native_name(name)
                .expect("known host operation")
                .host_types(integer, real, array)
        };
        match self {
            Self::Cil => format!(
                "call {result} [MachineHostIO]MachineHostIO::{name}({})",
                args.join(", ")
            ),
            Self::Jvm => format!(
                "invokestatic MachineHostIO/{name}({}){result}",
                args.concat()
            ),
        }
    }

    pub(super) fn entry(self) -> [String; 2] {
        let load = match self {
            Self::Cil => "ldarg 0",
            Self::Jvm => "aload_0",
        };
        [load.to_owned(), self.call("start")]
    }

    pub(super) fn rules<'a>(self, decode_text: fn(&str) -> String) -> Vec<ReadRule<'a>> {
        let literal = match self {
            Self::Cil => r"^ldstr (.*)$",
            Self::Jvm => r#"^ldc (".*")$"#,
        };
        let mut rules = vec![
            rule(
                &[literal.to_owned(), exact(&self.call("text_value"))],
                move |m| {
                    Ok(Some(vec![Some(Instruction::TextValue(decode_text(
                        &m[0][1],
                    )))]))
                },
            ),
            fixed(
                &[exact(&self.call("print_text_value"))],
                vec![Instruction::PrintTextValue],
            ),
        ];
        rules.extend(HostIo::all_native(true).map(|operation| {
            fixed(
                &[exact(&self.call(operation.name()))],
                vec![Instruction::HostIo(operation)],
            )
        }));
        rules
    }
}
