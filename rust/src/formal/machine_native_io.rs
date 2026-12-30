use std::collections::{BTreeSet, HashMap};

use super::lowering::{Instruction, LoweredProgram};
use super::machine_io::HostIo;
use super::machine_reader_shared::{
    ReadRule, exact, fixed, group, pattern_regex, read_error, rule,
};
use super::machine_shared::{all_functions, text_index};

const ERROR_TEXT: &str = "print_error_text";

pub(super) fn supports_error_text(target: &str) -> bool {
    matches!(target, "nasm" | "gas" | "arm64" | "llvm")
}

pub(super) fn calls(program: &LoweredProgram, target: &str) -> BTreeSet<&'static str> {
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
            Instruction::PrintErrorText(_) if supports_error_text(target) => {
                calls.insert(ERROR_TEXT);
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

pub(super) type ReadOnlyData = HashMap<String, Vec<u8>>;

pub(super) fn c_strings(data: &ReadOnlyData) -> HashMap<String, String> {
    data.iter()
        .filter_map(|(label, bytes)| {
            let end = bytes.iter().position(|&byte| byte == 0)?;
            let text = std::str::from_utf8(&bytes[..end]).ok()?;
            Some((label.clone(), text.to_owned()))
        })
        .collect()
}

pub(super) struct ErrorTextReader<'a> {
    abi: NativeAbi,
    data: &'a ReadOnlyData,
    calls: Vec<String>,
}

impl ErrorTextReader<'_> {
    pub(super) fn rules(&self) -> Vec<ReadRule<'_>> {
        let literal = self.abi.error_text_literal("TEXT_LABEL", "TEXT_LENGTH");
        let mut patterns: Vec<_> = literal
            .iter()
            .map(|line| {
                exact(line)
                    .replace("TEXT_LABEL", r"([$.A-Za-z_][$.A-Za-z0-9_]*)")
                    .replace("TEXT_LENGTH", r"(\d+)")
            })
            .collect();
        let length_line = patterns.len() - 1;
        if matches!(self.abi, NativeAbi::Arm64) {
            patterns[length_line] = r"^(?:ldr x1, =|mov x1, #)(\d+)$".into();
        }
        self.calls
            .iter()
            .map(|call| {
                let mut patterns = patterns.clone();
                patterns.push(exact(call));
                rule(&patterns, move |m| {
                    let label = group(&m[0], 1);
                    let text = self
                        .data
                        .get(label)
                        .filter(|_| length_line != 2 || group(&m[1], 1) == label)
                        .and_then(|bytes| {
                            bytes.get(..group(&m[length_line], 1).parse::<usize>().ok()?)
                        })
                        .and_then(|bytes| std::str::from_utf8(bytes).ok())
                        .ok_or_else(|| {
                            read_error(
                                self.abi.target(),
                                group(&m[0], 0),
                                "invalid standard error byte range",
                            )
                        })?;
                    Ok(Some(vec![Some(Instruction::PrintErrorText(
                        text.to_owned(),
                    ))]))
                })
            })
            .collect()
    }
}

impl NativeAbi {
    fn target(self) -> &'static str {
        match self {
            Self::Nasm => "nasm",
            Self::Gas => "gas",
            Self::Arm64 => "arm64",
        }
    }

    fn arguments(self, arity: usize) -> impl Iterator<Item = String> {
        let registers = match self {
            Self::Nasm | Self::Gas => ["rdi", "rsi", "rdx"],
            Self::Arm64 => ["x0", "x1", "x2"],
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

    fn error_text_literal(self, label: &str, length: impl std::fmt::Display) -> Vec<String> {
        match self {
            Self::Nasm => self.literal(&format!("rel {label}"), length),
            _ => self.literal(label, length),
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
        let mut lines = self.arguments(arity).collect::<Vec<_>>();
        if name == "thread_start" {
            match self {
                Self::Nasm => lines.push("lea rsi, [rel ut_worker_dispatch]".into()),
                Self::Gas => lines.push("leaq ut_worker_dispatch(%rip), %rsi".into()),
                Self::Arm64 => lines.extend([
                    "adrp x1, ut_worker_dispatch".to_owned(),
                    "add x1, x1, :lo12:ut_worker_dispatch".to_owned(),
                ]),
            }
        }
        lines
            .into_iter()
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
            Instruction::PrintErrorText(text) => {
                let index = text_index(texts, text);
                let mut lines = self.error_text_literal(&format!("text_{index}"), text.len());
                lines.push(self.invoke(ERROR_TEXT));
                lines
            }
            _ => unreachable!("only host instructions use the native ABI"),
        }
    }

    // The x86 operand stack can be one word out of alignment at a call.
    // These bridges realign it before entering the System V C runtime.
    fn external(self, name: &str) -> String {
        let symbol = symbol(name);
        match self {
            Self::Nasm => format!("call {symbol} wrt ..plt"),
            Self::Gas => format!("call {symbol}@PLT"),
            Self::Arm64 => format!("bl {symbol}"),
        }
    }

    fn bridge(self, name: &str) -> Vec<String> {
        let prologue = match self {
            Self::Nasm => ["push rbp", "mov rbp, rsp", "and rsp, -16"],
            Self::Gas => ["pushq %rbp", "movq %rsp, %rbp", "andq $-16, %rsp"],
            Self::Arm64 => return Vec::new(),
        };
        let mut lines = vec![format!("{}:", wrapper(name))];
        lines.extend(prologue.map(String::from));
        lines.extend([self.external(name), "leave".into(), "ret".into()]);
        lines
    }

    pub(super) fn bridges(self, calls: &BTreeSet<&str>) -> Vec<String> {
        calls
            .iter()
            .flat_map(|name| {
                let mut lines = self.bridge(name);
                if !lines.is_empty() {
                    for line in &mut lines[1..] {
                        line.insert_str(0, "    ");
                    }
                    lines.push(String::new());
                }
                lines
            })
            .collect()
    }

    pub(super) fn error_text_reader<'a>(
        self,
        data: &'a ReadOnlyData,
        source: &[String],
    ) -> ErrorTextReader<'a> {
        let mut calls = Vec::new();
        let direct = self.external(ERROR_TEXT);
        if source.contains(&direct) {
            let symbol = symbol(ERROR_TEXT);
            let shadowed = pattern_regex(&format!(
                r"^(?:{symbol}\s*[:=]|\.(?:set|equ|equiv|eqv|weakref|comm|lcomm)\s+{symbol}\s*,)"
            ));
            let declared =
                !matches!(self, Self::Nasm) || source.contains(&format!("extern {symbol}"));
            if declared && !source.iter().any(|line| shadowed.is_match(line)) {
                calls.push(direct);
                let bridge = self.bridge(ERROR_TEXT);
                if !bridge.is_empty() && source.windows(bridge.len()).any(|body| body == bridge) {
                    calls.push(self.invoke(ERROR_TEXT));
                }
            }
        }
        ErrorTextReader {
            abi: self,
            data,
            calls,
        }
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
            HostIo::all_native(false)
                .map(|op| operation(op.name(), op.parameters(), true, Instruction::HostIo(op))),
        );
        rules
    }
}
