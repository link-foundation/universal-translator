//! LLVM IR (opaque pointers, LLVM 15 or later) written from the stack machine
//! code of the lowering. Every stack slot is an alloca, so the code stays in
//! SSA form without phi nodes; the writer keeps the machine's stack as a list
//! of operands, and a stack that is not empty at a jump or a label is saved
//! in "%stack.N" allocas around it.

use crate::emission_map::{SourceLines, active_instruction};
use std::collections::HashMap;

use super::lowering::{Instruction, LoweredProgram, Procedure, require_platform_io};
use super::machine_io::HostIo;
use super::machine_native_io::{self, symbol};
use super::machine_reals::{floating_operator, native_runtime, real_bits, type_comment, uses};
use super::machine_shared::{all_functions, comments, creates_arrays, printable};
use crate::meta::{GrammarError, format_number};

type Result<T> = std::result::Result<T, GrammarError>;

fn llvm_relation(relation: &str) -> &'static str {
    match relation {
        "equal" => "eq",
        "notEqual" => "ne",
        "less" => "slt",
        "lessOrEqual" => "sle",
        "greater" => "sgt",
        _ => "sge",
    }
}

fn llvm_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "add",
        "subtract" => "sub",
        "multiply" => "mul",
        "divide" => "sdiv",
        _ => "srem",
    }
}

/// A constant string and its size: printable ASCII stays readable, other
/// bytes are hexadecimal escapes. Every string ends with a zero byte.
pub fn llvm_text(text: &str) -> String {
    let bytes = text.as_bytes();
    let body: String = bytes
        .iter()
        .map(|&byte| {
            if printable(byte) {
                (byte as char).to_string()
            } else {
                format!("\\{byte:02X}")
            }
        })
        .collect();
    format!("[{} x i8] c\"{body}\\00\"", bytes.len() + 1)
}

const PRINTF: &str = "call i32 (ptr, ...) @printf";

#[derive(Clone)]
struct Operand {
    value: String,
    kind: &'static str,
    reload: i64,
}

struct LlvmFunction<'a> {
    item: &'a Procedure,
    calls: &'a HashMap<&'a str, &'a Procedure>,
    texts: &'a mut Vec<String>,
    lines: SourceLines,
    stack: Vec<Operand>,
    temporaries: usize,
    blocks: usize,
    terminated: bool,
    label_types: HashMap<String, Vec<&'static str>>,
    spilled: Vec<String>,
    initialize_arguments: bool,
}

fn host_signature(name: &str) -> (&'static str, Vec<&'static str>) {
    match name {
        "start" => ("void", vec!["i32", "ptr"]),
        "thread_start" => ("i64", vec!["i64", "ptr"]),
        "text_value" => ("i64", vec!["ptr", "i64"]),
        "print_error_text" => ("void", vec!["ptr", "i64"]),
        "print_text_value" => ("void", vec!["i64"]),
        "write_file_bytes" => ("i64", vec!["i64", "ptr"]),
        _ => {
            let operation = HostIo::from_native_name(name).expect("known host operation");
            operation.host_types("i64", "double", "ptr")
        }
    }
}

fn spill_address(kind: &str, index: usize) -> String {
    if kind == "i64" {
        format!("%stack.{index}")
    } else {
        format!("%stack.{kind}.{index}")
    }
}

impl<'a> LlvmFunction<'a> {
    fn new(
        item: &'a Procedure,
        calls: &'a HashMap<&'a str, &'a Procedure>,
        texts: &'a mut Vec<String>,
        initialize_arguments: bool,
    ) -> Self {
        LlvmFunction {
            item,
            calls,
            texts,
            lines: SourceLines::default(),
            stack: Vec::new(),
            temporaries: 0,
            blocks: 0,
            terminated: false,
            label_types: HashMap::new(),
            spilled: Vec::new(),
            initialize_arguments,
        }
    }

    fn temporary(&mut self) -> String {
        self.temporaries += 1;
        format!("%t.{}", self.temporaries)
    }

    fn open(&mut self, name: &str) {
        self.lines.push(format!("{name}:"));
        self.terminated = false;
    }

    /// An instruction after a branch or a return starts a block that nothing
    /// jumps to.
    fn emit(&mut self, line: &str, terminates: bool) {
        if self.terminated {
            self.blocks += 1;
            let name = format!("dead.{}", self.blocks);
            self.open(&name);
        }
        self.lines.push(format!("  {line}"));
        self.terminated = terminates;
    }

    fn slot_type(&self, slot: usize) -> &'static str {
        Self::llvm_type(&self.item.slot_types[slot])
    }

    fn llvm_type(kind: &str) -> &'static str {
        match kind {
            "real" => "double",
            "array" | "array<real>" | "array<text>" => "ptr",
            _ => "i64",
        }
    }

    fn slot_address(&self, slot: usize) -> String {
        format!("%{}.addr", self.item.slot_names[slot])
    }

    fn push(&mut self, value: String, kind: &'static str) {
        self.stack.push(Operand {
            value,
            kind,
            reload: -1,
        });
    }

    fn define(&mut self, instruction: &str, kind: &'static str) {
        let result = self.temporary();
        self.emit(&format!("{result} = {instruction}"), false);
        self.push(result, kind);
    }

    fn pop(&mut self) -> String {
        self.stack
            .pop()
            .map(|entry| entry.value)
            .unwrap_or_default()
    }

    fn stack_types(&self) -> Vec<&'static str> {
        self.stack.iter().map(|entry| entry.kind).collect()
    }

    /// Save the stack in allocas so that a label can bring it back.
    fn save(&mut self, label: &str) {
        let types = self.stack_types();
        self.label_types.entry(label.to_owned()).or_insert(types);
        for (index, entry) in self.stack.clone().iter().enumerate() {
            if entry.reload != index as i64 {
                let address = spill_address(entry.kind, index);
                if !self.spilled.contains(&address) {
                    self.spilled.push(address.clone());
                }
                self.emit(
                    &format!("store {} {}, ptr {address}", entry.kind, entry.value),
                    false,
                );
            }
        }
    }

    fn restore(&mut self, types: &[&'static str]) {
        self.stack = Vec::new();
        for (index, kind) in types.iter().enumerate() {
            let result = self.temporary();
            self.emit(
                &format!("{result} = load {kind}, ptr {}", spill_address(kind, index)),
                false,
            );
            self.stack.push(Operand {
                value: result,
                kind,
                reload: index as i64,
            });
        }
    }

    fn label(&mut self, name: &str) {
        let mut types = self.label_types.get(name).cloned().unwrap_or_default();
        if !self.terminated {
            self.save(name);
            types = self.label_types.get(name).cloned().unwrap_or_default();
            self.emit(&format!("br label %{name}"), true);
        }
        self.open(name);
        self.restore(&types);
    }

    fn compare_jump(&mut self, relation: &str, label: &str, when: Option<bool>) {
        let right = self.pop();
        let left = self.pop();
        let condition = self.temporary();
        let comparison = if let Some(when) = when {
            let (yes, no) = match relation {
                "equal" => ("oeq", "une"),
                "notEqual" => ("une", "oeq"),
                "less" => ("olt", "uge"),
                "lessOrEqual" => ("ole", "ugt"),
                "greater" => ("ogt", "ule"),
                _ => ("oge", "ult"),
            };
            format!(
                "fcmp {} double {left}, {right}",
                if when { yes } else { no }
            )
        } else {
            format!("icmp {} i64 {left}, {right}", llvm_relation(relation))
        };
        self.emit(&format!("{condition} = {comparison}"), false);
        self.save(label);
        let types = self.stack_types();
        self.blocks += 1;
        let next = format!("next.{}", self.blocks);
        self.emit(
            &format!("br i1 {condition}, label %{label}, label %{next}"),
            true,
        );
        self.open(&next);
        self.restore(&types);
    }

    fn call(&mut self, name: &str, count: usize) {
        let values = self.stack.split_off(self.stack.len().saturating_sub(count));
        let arguments = values
            .iter()
            .map(|entry| format!("{} {}", entry.kind, entry.value))
            .collect::<Vec<_>>()
            .join(", ");
        let callee = self.calls[name];
        if callee.returns {
            let kind = Self::llvm_type(&callee.return_type);
            self.define(&format!("call {kind} @{name}({arguments})"), kind);
        } else {
            self.emit(&format!("call void @{name}({arguments})"), false);
        }
    }

    fn host_call(&mut self, name: &str, provided: Option<Vec<String>>) {
        let (result, types) = host_signature(name);
        let provided = if name == "thread_start" {
            Some(vec![self.pop(), "@ut_worker_dispatch".to_owned()])
        } else {
            provided
        };
        let values = provided.unwrap_or_else(|| {
            self.stack
                .split_off(self.stack.len() - types.len())
                .into_iter()
                .map(|operand| operand.value)
                .collect()
        });
        let arguments = types
            .iter()
            .zip(values)
            .map(|(kind, value)| format!("{kind} {value}"))
            .collect::<Vec<_>>()
            .join(", ");
        let call = format!("call {result} @{}({arguments})", symbol(name));
        if result == "void" {
            self.emit(&call, false);
        } else {
            self.define(&call, result);
        }
    }

    fn element(&mut self, array: &str, index: &str, kind: &str) -> String {
        let address = self.temporary();
        self.emit(
            &format!("{address} = getelementptr {kind}, ptr {array}, i64 {index}"),
            false,
        );
        address
    }

    fn text_name(&mut self, text: &str) -> String {
        let index = match self.texts.iter().position(|known| known == text) {
            Some(index) => index,
            None => {
                self.texts.push(text.to_owned());
                self.texts.len() - 1
            }
        };
        format!("text.{index}")
    }

    fn instruction(&mut self, instruction: &Instruction) {
        match instruction {
            Instruction::TextValue(text) => {
                let name = self.text_name(text);
                self.host_call(
                    "text_value",
                    Some(vec![format!("@{name}"), text.len().to_string()]),
                );
            }
            Instruction::PrintTextValue => self.host_call("print_text_value", None),
            Instruction::PrintErrorText(text) => {
                let name = self.text_name(text);
                self.host_call(
                    "print_error_text",
                    Some(vec![format!("@{name}"), text.len().to_string()]),
                );
            }
            Instruction::HostIo(operation) => self.host_call(operation.name(), None),
            Instruction::Trap => {
                self.emit("call void @llvm.trap()", false);
                self.emit("unreachable", true);
            }
            Instruction::Comment(text) => {
                self.lines
                    .extend(comments(";", std::slice::from_ref(text), "  "));
            }
            Instruction::Push(value) => self.push(format_number(*value), "i64"),
            Instruction::PushReal(value) => self.push(real_bits(*value), "double"),
            Instruction::ToReal => {
                let value = self.pop();
                self.define(&format!("sitofp i64 {value} to double"), "double");
            }
            Instruction::RealArithmetic(operator) => {
                let right = self.pop();
                let left = self.pop();
                self.define(
                    &format!("f{} double {left}, {right}", floating_operator(operator)),
                    "double",
                );
            }
            Instruction::RealNegate => {
                let value = self.pop();
                self.define(&format!("fneg double {value}"), "double");
            }
            Instruction::PrintReal => {
                let value = self.pop();
                self.emit(&format!("call void @ut_print_real(double {value})"), false);
            }
            Instruction::Load(slot) => {
                let kind = self.slot_type(*slot);
                let address = self.slot_address(*slot);
                self.define(&format!("load {kind}, ptr {address}"), kind);
            }
            Instruction::Store(slot) => {
                let kind = self.slot_type(*slot);
                let address = self.slot_address(*slot);
                let value = self.pop();
                self.emit(&format!("store {kind} {value}, ptr {address}"), false);
            }
            Instruction::Pop | Instruction::PopArray => {
                // Constants, spill reloads and initialized arrays need a
                // visible final use. Ordinary unused scalars already have one
                // unused definition that the reader drops on its own.
                if let Some(Operand {
                    value,
                    kind,
                    reload,
                }) = self.stack.pop()
                    && (reload >= 0 || kind == "ptr" || !value.starts_with('%'))
                {
                    let result = self.temporary();
                    self.emit(&format!("{result} = freeze {kind} {value}"), false);
                }
            }
            Instruction::Arithmetic(name) => {
                let right = self.pop();
                let left = self.pop();
                self.define(
                    &format!("{} i64 {left}, {right}", llvm_arithmetic(name)),
                    "i64",
                );
            }
            Instruction::Negate => {
                let value = self.pop();
                self.define(&format!("sub nsw i64 0, {value}"), "i64");
            }
            Instruction::Label(name) => self.label(name),
            Instruction::Jump(name) => {
                self.save(name);
                self.emit(&format!("br label %{name}"), true);
            }
            Instruction::CompareJump(relation, name) => self.compare_jump(relation, name, None),
            Instruction::CompareRealJump(relation, name, when) => {
                self.compare_jump(relation, name, Some(*when))
            }
            Instruction::Call(name, count) => self.call(name, *count),
            Instruction::Return => {
                let value = self.pop();
                if self.item.name == "main" {
                    // The integer stack is i64, but the host calls i32 main.
                    let status = self.temporary();
                    self.emit(&format!("{status} = trunc i64 {value} to i32"), false);
                    self.emit(&format!("ret i32 {status}"), true);
                } else {
                    let kind = Self::llvm_type(&self.item.return_type);
                    self.emit(&format!("ret {kind} {value}"), true);
                }
            }
            Instruction::ReturnNothing => {
                let line = if self.item.name == "main" {
                    "ret i32 0"
                } else {
                    "ret void"
                };
                self.emit(line, true);
            }
            Instruction::PrintInteger => {
                let value = self.pop();
                self.emit(
                    &format!("{PRINTF}(ptr @integer_format, i64 {value})"),
                    false,
                );
            }
            Instruction::PrintText(text) => {
                let name = self.text_name(text);
                self.emit(&format!("{PRINTF}(ptr @text_format, ptr @{name})"), false);
            }
            Instruction::PrintNewline => {
                self.emit(&format!("{PRINTF}(ptr @newline_format)"), false)
            }
            Instruction::NewArray | Instruction::NewRealArray => {
                let (helper, kind) = if *instruction == Instruction::NewRealArray {
                    ("new_real_array", "double")
                } else {
                    ("new_array", "i64")
                };
                let fill = self.pop();
                let length = self.pop();
                self.define(
                    &format!("call ptr @{helper}(i64 {length}, {kind} {fill})"),
                    "ptr",
                );
            }
            Instruction::Dup => {
                if let Some(top) = self.stack.last().cloned() {
                    self.stack.push(Operand { reload: -1, ..top });
                }
            }
            Instruction::ElementIndex => {}
            Instruction::LoadElement | Instruction::LoadRealElement => {
                let kind = if *instruction == Instruction::LoadRealElement {
                    "double"
                } else {
                    "i64"
                };
                let index = self.pop();
                let array = self.pop();
                let address = self.element(&array, &index, kind);
                self.define(&format!("load {kind}, ptr {address}"), kind);
            }
            Instruction::StoreElement | Instruction::StoreRealElement => {
                let kind = if *instruction == Instruction::StoreRealElement {
                    "double"
                } else {
                    "i64"
                };
                let value = self.pop();
                let index = self.pop();
                let array = self.pop();
                let address = self.element(&array, &index, kind);
                self.emit(&format!("store {kind} {value}, ptr {address}"), false);
            }
            Instruction::ArrayLength => {
                let address = self.temporary();
                let array = self.pop();
                self.emit(
                    &format!("{address} = getelementptr i8, ptr {array}, i64 -8"),
                    false,
                );
                self.define(&format!("load i64, ptr {address}"), "i64");
            }
        }
    }

    fn write(mut self) -> SourceLines {
        let item = self.item;
        let is_main = item.name == "main";
        for instruction in &item.code {
            let _origin = active_instruction(instruction);
            self.instruction(instruction);
        }
        if !self.terminated {
            self.emit("unreachable", true);
        }
        let names = &item.slot_names[..item.parameter_count];
        let host_entry = is_main && self.initialize_arguments;
        let parameters = if host_entry {
            "i32 %argc, ptr %argv".to_owned()
        } else {
            names
                .iter()
                .enumerate()
                .map(|(slot, name)| format!("{} %{name}", self.slot_type(slot)))
                .collect::<Vec<_>>()
                .join(", ")
        };
        let result = if is_main {
            "i32"
        } else if item.returns {
            Self::llvm_type(&item.return_type)
        } else {
            "void"
        };
        let mut lines: SourceLines = comments(";", &item.comments, "");
        lines.push(format!("define {result} @{}({parameters}) {{", item.name));
        lines.push("entry.0:".into());
        lines.extend(type_comment(item, ";", false).map(|line| format!("  {line}")));
        for (slot, name) in item.slot_names.iter().enumerate() {
            lines.push(format!("  %{name}.addr = alloca {}", self.slot_type(slot)));
        }
        for address in &self.spilled {
            let kind = if address.starts_with("%stack.ptr") {
                "ptr"
            } else if address.starts_with("%stack.double") {
                "double"
            } else {
                "i64"
            };
            lines.push(format!("  {address} = alloca {kind}"));
        }
        for (slot, name) in names.iter().enumerate() {
            lines.push(format!(
                "  store {} %{name}, ptr %{name}.addr",
                self.slot_type(slot)
            ));
        }
        if host_entry {
            lines.push(format!(
                "  call void @{}(i32 %argc, ptr %argv)",
                symbol("start")
            ));
        }
        lines.extend(self.lines);
        lines.push("}".into());
        lines
    }
}

/// new_array(length, fill): malloc room for the length and the elements,
/// then fill them. The memory lives until the program ends.
const LLVM_NEW_ARRAY: [&str; 21] = [
    "define private ptr @new_array(i64 %length, i64 %fill) {",
    "entry.0:",
    "  %bytes = shl i64 %length, 3",
    "  %size = add i64 %bytes, 8",
    "  %block = call ptr @malloc(i64 %size)",
    "  store i64 %length, ptr %block",
    "  %elements = getelementptr i64, ptr %block, i64 1",
    "  br label %fill.test",
    "fill.test:",
    "  %index = phi i64 [ 0, %entry.0 ], [ %next, %fill.body ]",
    "  %more = icmp slt i64 %index, %length",
    "  br i1 %more, label %fill.body, label %fill.done",
    "fill.body:",
    "  %address = getelementptr i64, ptr %elements, i64 %index",
    "  store i64 %fill, ptr %address",
    "  %next = add i64 %index, 1",
    "  br label %fill.test",
    "fill.done:",
    "  ret ptr %elements",
    "}",
    "",
];

pub fn write_llvm(program: &LoweredProgram) -> Result<String> {
    require_platform_io(program, "llvm")?;
    let mut texts = Vec::new();
    let calls = program
        .functions
        .iter()
        .map(|item| (item.name.as_str(), item))
        .collect();
    let host = machine_native_io::calls(program, "llvm");
    let mut functions = Vec::new();
    for item in all_functions(program) {
        functions.push(LlvmFunction::new(item, &calls, &mut texts, host.contains("start")).write());
    }
    let constant = |name: &str, text: &str| {
        format!(
            "@{name} = private unnamed_addr constant {}",
            llvm_text(text)
        )
    };
    let mut lines: SourceLines = comments(";", &program.comments, "");
    if !program.comments.is_empty() {
        lines.push(String::new());
    }
    lines.push("declare i32 @printf(ptr, ...)".into());
    if uses(program, &Instruction::Trap) {
        lines.push("declare void @llvm.trap()".into());
    }
    lines.extend(host.into_iter().map(|name| {
        let (result, types) = host_signature(name);
        format!("declare {result} @{}({})", symbol(name), types.join(", "))
    }));
    if creates_arrays(program) {
        lines.push("declare ptr @malloc(i64)".into());
    }
    lines.push(String::new());
    lines.push(constant("integer_format", "%lld"));
    lines.push(constant("text_format", "%s"));
    lines.push(constant("newline_format", "\n"));
    for (index, text) in texts.iter().enumerate() {
        lines.push(constant(&format!("text.{index}"), text));
    }
    lines.push(String::new());
    for function in functions {
        lines.extend(function);
        lines.push(String::new());
    }
    if uses(program, &Instruction::NewArray) {
        lines.extend(LLVM_NEW_ARRAY.map(String::from));
    }
    if uses(program, &Instruction::NewRealArray) {
        lines.extend(LLVM_NEW_ARRAY.iter().map(|line| {
            line.replace("@new_array", "@new_real_array")
                .replace("i64 %fill", "double %fill")
                .replace(
                    "getelementptr i64, ptr %elements",
                    "getelementptr double, ptr %elements",
                )
        }));
    }
    lines.extend(native_runtime(program, "llvm"));
    let text = lines.render_ending("llvm", "");
    Ok(format!("{}\n", text.trim_end_matches('\n')))
}
