use std::collections::{BTreeSet, HashMap};

use super::lowering::{Instruction, LoweredProgram};
use super::machine_io::HostIo;
use super::machine_reader_shared::{ReadRule, exact, fixed, rule};
use super::machine_shared::{all_functions, text_index};

pub(super) fn calls(program: &LoweredProgram) -> BTreeSet<&'static str> {
    let mut calls = BTreeSet::new();
    for instruction in all_functions(program).flat_map(|item| &item.code) {
        match instruction {
            Instruction::HostIo(op) => {
                calls.insert(op.name());
                if *op == HostIo::ProcessArguments {
                    calls.insert("start");
                }
            }
            Instruction::TextValue(_) => {
                calls.insert("text_value");
            }
            Instruction::PrintTextValue => {
                calls.insert("print_text_value");
            }
            _ => {}
        }
    }
    calls
}

pub(super) fn symbol(name: &str) -> String {
    format!("ut_host_{name}")
}

fn wrapper(name: &str) -> String {
    format!("ut_bridge_{name}")
}

#[derive(Clone, Copy)]
pub(super) enum NativeAbi {
    Nasm,
    Gas,
    Arm64,
}

impl NativeAbi {
    fn arguments(self, arity: usize) -> impl Iterator<Item = String> {
        let registers = match self {
            Self::Nasm | Self::Gas => ["rdi", "rsi"],
            Self::Arm64 => ["x0", "x1"],
        };
        registers
            .into_iter()
            .take(arity)
            .rev()
            .map(move |register| match self {
                Self::Nasm => format!("pop {register}"),
                Self::Gas => format!("popq %{register}"),
                Self::Arm64 => format!("ldr {register}, [sp], #16"),
            })
    }

    fn result(self) -> &'static str {
        match self {
            Self::Nasm => "push rax",
            Self::Gas => "pushq %rax",
            Self::Arm64 => "str x0, [sp, #-16]!",
        }
    }

    fn literal(self, label: &str, length: impl std::fmt::Display) -> Vec<String> {
        match self {
            Self::Nasm => vec![format!("lea rdi, [{label}]"), format!("mov rsi, {length}")],
            Self::Gas => vec![
                format!("leaq {label}(%rip), %rdi"),
                format!("movq ${length}, %rsi"),
            ],
            Self::Arm64 => vec![
                format!("adrp x0, {label}"),
                format!("add x0, x0, :lo12:{label}"),
                format!("ldr x1, ={length}"),
            ],
        }
    }

    fn invoke(self, name: &str) -> String {
        match self {
            Self::Nasm | Self::Gas => format!("call {}", wrapper(name)),
            Self::Arm64 => format!("bl {}", symbol(name)),
        }
    }

    pub(super) fn entry(self) -> String {
        self.invoke("start")
    }

    fn operation(self, name: &str, arity: usize, returns: bool) -> Vec<String> {
        self.arguments(arity)
            .chain(std::iter::once(self.invoke(name)))
            .chain(returns.then(|| self.result().to_owned()))
            .collect()
    }

    pub(super) fn emit(self, instruction: &Instruction, texts: &mut Vec<String>) -> Vec<String> {
        match instruction {
            Instruction::HostIo(op) => self.operation(op.name(), op.parameters(), true),
            Instruction::PrintTextValue => self.operation("print_text_value", 1, false),
            Instruction::TextValue(text) => {
                let index = text_index(texts, text);
                let mut lines = self.literal(&format!("text_{index}"), text.len());
                lines.extend([self.invoke("text_value"), self.result().into()]);
                lines
            }
            _ => unreachable!("only host instructions use the native ABI"),
        }
    }

    // The x86 operand stack can be one word out of alignment at a call.
    // These bridges realign it before entering the System V C runtime.
    pub(super) fn bridges(self, calls: &BTreeSet<&str>) -> Vec<String> {
        calls
            .iter()
            .flat_map(|name| {
                let symbol = symbol(name);
                let (prologue, call) = match self {
                    Self::Nasm => (
                        ["    push rbp", "    mov rbp, rsp", "    and rsp, -16"],
                        format!("    call {symbol} wrt ..plt"),
                    ),
                    Self::Gas => (
                        [
                            "    pushq %rbp",
                            "    movq %rsp, %rbp",
                            "    andq $-16, %rsp",
                        ],
                        format!("    call {symbol}@PLT"),
                    ),
                    Self::Arm64 => return Vec::new(),
                };
                let mut lines = vec![format!("{}:", wrapper(name))];
                lines.extend(prologue.map(String::from));
                lines.extend([call, "    leave".into(), "    ret".into(), String::new()]);
                lines
            })
            .collect()
    }

    pub(super) fn rules(self, texts: &HashMap<String, String>) -> Vec<ReadRule<'_>> {
        let literal = self.literal("TEXT_LABEL", "TEXT_LENGTH");
        let length_line = literal.len() - 1;
        let mut patterns = literal
            .iter()
            .map(|line| {
                exact(line)
                    .replace("TEXT_LABEL", r"(text_\d+)")
                    .replace("TEXT_LENGTH", r"(\d+)")
            })
            .collect::<Vec<_>>();
        patterns.extend([exact(&self.invoke("text_value")), exact(self.result())]);
        let mut rules = vec![rule(&patterns, move |m| {
            let label = &m[0][1];
            let length = m[length_line][1].parse::<usize>().ok();
            let text = texts.get(label).filter(|text| {
                Some(text.len()) == length && (length_line != 2 || &m[1][1] == label)
            });
            Ok(text.map(|text| vec![Some(Instruction::TextValue(text.clone()))]))
        })];
        let operation = |name, arity, returns, instruction| {
            let patterns = self
                .operation(name, arity, returns)
                .iter()
                .map(|line| exact(line))
                .collect::<Vec<_>>();
            fixed(&patterns, vec![instruction])
        };
        rules.push(operation(
            "print_text_value",
            1,
            false,
            Instruction::PrintTextValue,
        ));
        rules.extend(
            HostIo::all_native()
                .map(|op| operation(op.name(), op.parameters(), true, Instruction::HostIo(op))),
        );
        rules
    }
}
