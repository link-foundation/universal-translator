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
        let print = name == "print_text_value";
        let array = matches!(
            name,
            "process_arguments" | "read_file_lines" | "read_file_bytes"
        );
        let arity = if print {
            1
        } else {
            HostIo::all_native()
                .find(|operation| operation.name() == name)
                .expect("known host operation")
                .parameters()
        };
        match self {
            Self::Cil => {
                let result = if print {
                    "void"
                } else if array {
                    "int64[]"
                } else {
                    "int64"
                };
                let args = vec!["int64"; arity].join(", ");
                format!("call {result} [MachineHostIO]MachineHostIO::{name}({args})")
            }
            Self::Jvm => {
                let result = if print {
                    "V"
                } else if array {
                    "[J"
                } else {
                    "J"
                };
                format!(
                    "invokestatic MachineHostIO/{name}({}){result}",
                    "J".repeat(arity)
                )
            }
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
        rules.extend(HostIo::all_native().map(|operation| {
            fixed(
                &[exact(&self.call(operation.name()))],
                vec![Instruction::HostIo(operation)],
            )
        }));
        rules
    }
}
