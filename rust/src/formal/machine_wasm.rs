//! WebAssembly text (WAT) written from the stack machine code of the
//! lowering. Every value is an i64; an array is the address of its first
//! element, with its length in the eight bytes before it. A label is a block
//! that ends where its code starts, so a forward jump is a branch out of that
//! block. A program with a backward jump runs inside a loop that re-enters
//! the blocks through a br_table on the label number. A value on the stack at
//! a jump or a label is kept in a "$.stack.N" local, because a block starts
//! with an empty stack. The host provides print_integer, print_text and
//! print_newline and optional I/O imports. Runtime text values are opaque
//! i64 handles that the host interns by text content.

use crate::emission_map::{SourceLines, active_instruction};
use std::collections::{BTreeMap, BTreeSet, HashMap};

use super::machine_reals::{floating_operator, real_literal, type_comment, uses};

const REAL_OPERANDS: [&str; 4] = [
    "local.set $.real",
    "f64.reinterpret_i64",
    "local.get $.real",
    "f64.reinterpret_i64",
];
use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_io::HostIo;
use super::machine_shared::{
    all_functions, comments, creates_arrays, label_names, printable, returns_by_name,
};
use crate::meta::{GrammarError, format_number};

type Result<T> = std::result::Result<T, GrammarError>;

// Private signatures carry a stack-neutral text annotation through plain wat2wasm.
pub(super) const WASM_TEXT_SIGNATURE_MARKER: i64 = i64::MIN;
pub(super) const WASM_HANDLE_SIGNATURE_MARKER: i64 = i64::MIN + 1;

// Slot zero is the result. Array references have the same i64 wire type
// as integers, so preserve their element type through plain wat2wasm.
pub(super) fn signature_lines(
    parameter_count: usize,
    return_type: &str,
    slot_types: &[String],
) -> Vec<String> {
    let entries: Vec<_> = std::iter::once(return_type)
        .chain(slot_types.iter().take(parameter_count).map(String::as_str))
        .enumerate()
        .filter_map(|(slot, kind)| {
            let tag = match kind {
                "text" => 1,
                "array" => 2,
                "array<text>" => 3,
                "array<real>" => 4,
                _ => return None,
            };
            Some([slot, tag])
        })
        .collect();
    if entries.iter().all(|[_, tag]| *tag == 1) {
        return text_signature_lines(parameter_count, return_type, slot_types);
    }
    let mut lines = vec![
        format!("i64.const {WASM_HANDLE_SIGNATURE_MARKER}"),
        "drop".into(),
    ];
    for value in std::iter::once(entries.len()).chain(entries.into_iter().flatten()) {
        lines.extend([format!("i32.const {value}"), "drop".into()]);
    }
    lines
}

pub(super) fn text_signature_lines(
    parameter_count: usize,
    return_type: &str,
    slot_types: &[String],
) -> Vec<String> {
    let entries: Vec<_> = (return_type == "text")
        .then_some(0)
        .into_iter()
        .chain(
            slot_types
                .iter()
                .take(parameter_count)
                .enumerate()
                .filter_map(|(slot, name)| (name == "text").then_some(slot + 1)),
        )
        .collect();
    if entries.is_empty() {
        return Vec::new();
    }
    let mut lines = vec![
        format!("i64.const {WASM_TEXT_SIGNATURE_MARKER}"),
        "drop".into(),
    ];
    for entry in std::iter::once(entries.len()).chain(entries) {
        lines.extend([format!("i32.const {entry}"), "drop".into()]);
    }
    lines
}

fn wat_relation(relation: &str) -> &'static str {
    match relation {
        "equal" => "i64.eq",
        "notEqual" => "i64.ne",
        "less" => "i64.lt_s",
        "lessOrEqual" => "i64.le_s",
        "greater" => "i64.gt_s",
        _ => "i64.ge_s",
    }
}

fn wat_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "i64.add",
        "subtract" => "i64.sub",
        "multiply" => "i64.mul",
        "divide" => "i64.div_s",
        _ => "i64.rem_s",
    }
}

/// How much each instruction changes the stack depth.
fn stack_effect(instruction: &Instruction) -> i64 {
    match instruction {
        Instruction::Push(_)
        | Instruction::PushReal(_)
        | Instruction::Load(_)
        | Instruction::Dup
        | Instruction::TextValue(_) => 1,
        Instruction::Store(_)
        | Instruction::Pop
        | Instruction::PopArray
        | Instruction::Arithmetic(_)
        | Instruction::RealArithmetic(_)
        | Instruction::Return
        | Instruction::PrintInteger
        | Instruction::PrintTextValue
        | Instruction::PrintReal
        | Instruction::NewArray
        | Instruction::NewRealArray
        | Instruction::LoadElement
        | Instruction::LoadRealElement => -1,
        // compare_jump already consumes operands before recording branch depths.
        Instruction::StoreElement | Instruction::StoreRealElement => -3,
        Instruction::HostIo(op) => 1 - op.parameters() as i64,
        _ => 0,
    }
}

/// The bytes of a string literal: printable ASCII stays readable, the other
/// bytes are hexadecimal escapes.
pub fn wat_text(text: &str) -> String {
    let body: String = text
        .bytes()
        .map(|byte| {
            if printable(byte) {
                (byte as char).to_string()
            } else {
                format!("\\{byte:02X}")
            }
        })
        .collect();
    format!("\"{body}\"")
}

fn spill_lines(depth: usize) -> Vec<String> {
    (0..depth)
        .rev()
        .map(|index| format!("local.set $.stack.{index}"))
        .collect()
}

fn reload(depth: usize) -> Vec<String> {
    (0..depth)
        .map(|index| format!("local.get $.stack.{index}"))
        .collect()
}

/// A jump to a label before the code that is being written needs the loop.
fn has_backward_jump(item: &Procedure) -> bool {
    let labels = label_names(item);
    let number = |label: &str| {
        labels
            .iter()
            .position(|name| name == label)
            .map_or(0, |i| i + 1)
    };
    let mut section = 0;
    item.code.iter().any(|instruction| match instruction {
        Instruction::Label(_) => {
            section += 1;
            false
        }
        Instruction::Jump(label)
        | Instruction::CompareJump(_, label)
        | Instruction::CompareRealJump(_, label, _) => number(label) <= section,
        _ => false,
    })
}

/// The position of each text in memory: its offset and its length.
#[derive(Default)]
struct Texts {
    entries: Vec<(String, usize, usize)>,
    size: usize,
}

impl Texts {
    fn place(&mut self, text: &str) -> (usize, usize) {
        if let Some((_, offset, length)) = self.entries.iter().find(|(known, ..)| known == text) {
            return (*offset, *length);
        }
        let length = text.len();
        self.entries.push((text.to_owned(), self.size, length));
        self.size += length;
        (self.size - length, length)
    }
}

struct WatFunction<'a> {
    item: &'a Procedure,
    calls: &'a HashMap<String, bool>,
    texts: &'a mut Texts,
    labels: Vec<String>,
    dispatch: bool,
    body: SourceLines,
    depth: usize,
    spilled: usize,
    terminated: bool,
    section: usize,
    label_depths: HashMap<String, usize>,
    helpers: BTreeSet<&'static str>,
}

impl<'a> WatFunction<'a> {
    fn new(item: &'a Procedure, calls: &'a HashMap<String, bool>, texts: &'a mut Texts) -> Self {
        WatFunction {
            item,
            calls,
            texts,
            labels: label_names(item),
            dispatch: has_backward_jump(item),
            body: SourceLines::default(),
            depth: 0,
            spilled: 0,
            terminated: false,
            section: 0,
            label_depths: HashMap::new(),
            helpers: BTreeSet::new(),
        }
    }

    /// Lines that move the stack into its locals.
    fn spill(&mut self, depth: usize) -> Vec<String> {
        self.spilled = self.spilled.max(depth);
        spill_lines(depth)
    }

    fn add(&mut self, lines: Vec<String>) {
        self.body
            .extend(lines.into_iter().map(|line| format!("    {line}")));
    }

    fn change(&mut self, effect: i64) {
        self.depth = (self.depth as i64 + effect).max(0) as usize;
    }

    fn number(&self, label: &str) -> usize {
        self.labels
            .iter()
            .position(|name| name == label)
            .map_or(0, |index| index + 1)
    }

    /// Where a jump to the label with the stack as it is now ends up.
    fn record_depth(&mut self, label: &str) {
        let depth = self.depth;
        self.label_depths.entry(label.to_owned()).or_insert(depth);
    }

    fn backward(&mut self, label: &str) -> Vec<String> {
        self.helpers.insert(".pc");
        vec![
            format!("i32.const {}", self.number(label)),
            "local.set $.pc".into(),
            "br $dispatch".into(),
        ]
    }

    fn jump(&mut self, label: &str) {
        self.record_depth(label);
        let forward = self.number(label) > self.section;
        let mut lines = self.spill(self.depth);
        if forward {
            lines.push(format!("br ${label}"));
        } else {
            lines.extend(self.backward(label));
        }
        self.add(lines);
        self.terminated = true;
    }

    fn compare_jump(&mut self, relation: &str, label: &str, when: Option<bool>) {
        self.change(-2);
        let depth = self.depth;
        self.record_depth(label);
        let kept = depth > 0;
        if kept {
            self.helpers.insert(".cond");
        }
        let condition: Vec<String> = if kept {
            vec!["local.get $.cond".into()]
        } else {
            Vec::new()
        };
        let mut lines = if let Some(when) = when {
            self.helpers.insert(".real");
            let mut lines = REAL_OPERANDS.map(String::from).to_vec();
            lines.push(
                wat_relation(relation)
                    .replace("i64.", "f64.")
                    .replace("_s", ""),
            );
            if !when {
                lines.push("i32.eqz".into());
            }
            lines
        } else {
            vec![wat_relation(relation).into()]
        };
        if kept {
            lines.push("local.set $.cond".into());
            lines.extend(self.spill(depth));
        }
        self.add(lines);
        let mut lines = Vec::new();
        if self.number(label) > self.section {
            lines.extend(reload(depth));
            lines.extend(condition);
            lines.push(format!("br_if ${label}"));
        } else {
            lines.extend(condition);
            lines.push("if".into());
            lines.extend(self.backward(label));
            lines.push("end".into());
            lines.extend(reload(depth));
        }
        self.add(lines);
    }

    fn label(&mut self, name: &str) {
        if !self.terminated {
            self.record_depth(name);
            let lines = self.spill(self.depth);
            self.add(lines);
        }
        self.add(vec![format!("end ;; {name}")]);
        self.section += 1;
        self.depth = self.label_depths.get(name).copied().unwrap_or(0);
        self.add(reload(self.depth));
        self.terminated = false;
    }

    fn literal_text(&mut self, text: &str, callee: &str) {
        let (offset, length) = self.texts.place(text);
        self.add(vec![
            format!("i32.const {offset}"),
            format!("i32.const {length}"),
            format!("call ${callee}"),
        ]);
    }

    fn instruction(&mut self, instruction: &Instruction) {
        let slot_name = |slot: usize| format!("${}", self.item.slot_names[slot]);
        let lines: Vec<String> = match instruction {
            Instruction::Comment(text) => comments(";;", std::slice::from_ref(text), "").to_vec(),
            Instruction::Load(slot) => vec![format!("local.get {}", slot_name(*slot))],
            Instruction::Store(slot) => vec![format!("local.set {}", slot_name(*slot))],
            Instruction::Label(name) => {
                self.label(name);
                Vec::new()
            }
            Instruction::Jump(name) => {
                self.jump(name);
                Vec::new()
            }
            Instruction::CompareJump(relation, name) => {
                self.compare_jump(relation, name, None);
                Vec::new()
            }
            Instruction::CompareRealJump(relation, name, when) => {
                self.compare_jump(relation, name, Some(*when));
                Vec::new()
            }
            Instruction::PushReal(value) => vec![
                format!(
                    "f64.const {}",
                    real_literal(*value)
                        .replace(".0e", "e")
                        .trim_end_matches(".0")
                ),
                "i64.reinterpret_f64".into(),
            ],
            Instruction::ToReal => ["f64.convert_i64_s", "i64.reinterpret_f64"]
                .map(String::from)
                .to_vec(),
            Instruction::RealNegate => ["f64.reinterpret_i64", "f64.neg", "i64.reinterpret_f64"]
                .map(String::from)
                .to_vec(),
            Instruction::RealArithmetic(operation) => {
                self.helpers.insert(".real");
                let mut lines = REAL_OPERANDS.map(String::from).to_vec();
                lines.push(if *operation == "remainder" {
                    "call $real_remainder".into()
                } else {
                    format!("f64.{}", floating_operator(operation))
                });
                lines.push("i64.reinterpret_f64".into());
                lines
            }
            Instruction::PrintReal => ["f64.reinterpret_i64", "call $print_real"]
                .map(String::from)
                .to_vec(),
            Instruction::LoadRealElement => {
                ["i64.add", "i32.wrap_i64", "f64.load", "i64.reinterpret_f64"]
                    .map(String::from)
                    .to_vec()
            }
            Instruction::Return | Instruction::ReturnNothing => vec!["return".into()],
            Instruction::Trap => vec!["unreachable".into()],
            Instruction::PrintText(text) => {
                self.literal_text(text, "print_text");
                Vec::new()
            }
            Instruction::PrintErrorText(text) => {
                self.literal_text(text, "ut.print_error_text");
                Vec::new()
            }
            Instruction::TextValue(text) => {
                self.literal_text(text, "ut.text_value");
                Vec::new()
            }
            Instruction::HostIo(op) => vec![format!("call $ut.{}", op.name())],
            Instruction::PrintTextValue => vec!["call $ut.print_text_value".into()],
            Instruction::Push(value) => vec![format!("i64.const {}", format_number(*value))],
            Instruction::Pop | Instruction::PopArray => vec!["drop".into()],
            Instruction::Arithmetic(name) => vec![wat_arithmetic(name).into()],
            Instruction::Negate => ["i64.const -1", "i64.xor", "i64.const 1", "i64.add"]
                .map(String::from)
                .to_vec(),
            Instruction::Call(name, _) => vec![format!("call ${name}")],
            Instruction::PrintInteger => vec!["call $print_integer".into()],
            Instruction::PrintNewline => vec!["call $print_newline".into()],
            Instruction::NewArray | Instruction::NewRealArray => vec!["call $new_array".into()],
            Instruction::Dup => {
                self.helpers.insert(".dup");
                vec!["local.tee $.dup".into(), "local.get $.dup".into()]
            }
            Instruction::ElementIndex => vec!["i64.const 3".into(), "i64.shl".into()],
            Instruction::LoadElement => ["i64.add", "i32.wrap_i64", "i64.load"]
                .map(String::from)
                .to_vec(),
            Instruction::StoreElement | Instruction::StoreRealElement => {
                self.helpers.insert(".value");
                let mut lines = [
                    "local.set $.value",
                    "i64.add",
                    "i32.wrap_i64",
                    "local.get $.value",
                ]
                .map(String::from)
                .to_vec();
                if *instruction == Instruction::StoreRealElement {
                    lines.extend(["f64.reinterpret_i64", "f64.store"].map(String::from));
                } else {
                    lines.push("i64.store".into());
                }
                lines
            }
            Instruction::ArrayLength => ["i64.const 8", "i64.sub", "i32.wrap_i64", "i64.load"]
                .map(String::from)
                .to_vec(),
        };
        if !lines.is_empty() {
            self.add(lines);
        }
        if let Instruction::Call(name, count) = instruction {
            let returns = i64::from(!self.calls.get(name).copied().unwrap_or(false));
            self.change(1 - *count as i64 - returns);
        } else {
            self.change(stack_effect(instruction));
        }
        if matches!(
            instruction,
            Instruction::Return | Instruction::ReturnNothing | Instruction::Trap
        ) {
            self.terminated = true;
        }
    }

    fn opening(&self) -> Vec<String> {
        let mut lines: Vec<String> = self
            .labels
            .iter()
            .rev()
            .map(|name| format!("block ${name}"))
            .collect();
        if !self.dispatch {
            return lines;
        }
        let mut targets = vec!["$start".to_owned()];
        targets.extend(self.labels.iter().map(|name| format!("${name}")));
        let mut opening = vec!["loop $dispatch".to_owned()];
        opening.append(&mut lines);
        opening.extend([
            "block $start".to_owned(),
            "local.get $.pc".to_owned(),
            format!("br_table {} $start", targets.join(" ")),
            "end ;; start".to_owned(),
        ]);
        opening
    }

    fn declarations(&self) -> Vec<String> {
        let item = self.item;
        let mut lines: Vec<String> = item.slot_names[item.parameter_count..]
            .iter()
            .map(|name| format!("(local ${name} i64)"))
            .collect();
        for name in [".pc", ".cond", ".dup", ".value", ".real"] {
            if self.helpers.contains(name) {
                let kind = if name == ".pc" || name == ".cond" {
                    "i32"
                } else {
                    "i64"
                };
                lines.push(format!("(local ${name} {kind})"));
            }
        }
        lines.extend((0..self.spilled).map(|index| format!("(local $.stack.{index} i64)")));
        lines
    }

    fn write(mut self) -> SourceLines {
        let item = self.item;
        let prologue = self.opening();
        let mut initializers = SourceLines::default();
        for instruction in &item.code {
            let _origin = active_instruction(instruction);
            self.instruction(instruction);
            // Initialize text handles outside the first control block so binary
            // readers can prove that no branch skips their assignment.
            if let Instruction::Store(slot) = instruction
                && item
                    .slot_types
                    .get(*slot)
                    .is_some_and(|kind| kind == "array<text>")
                && self.depth == 0
                && !self.dispatch
                && self.section == 0
                && self.label_depths.is_empty()
            {
                initializers.extend(std::mem::take(&mut self.body));
            }
        }
        let last_is_return = matches!(item.code.last(), Some(Instruction::Return));
        let needs_end = item.returns && (self.dispatch || !last_is_return);
        let parameters: String = item.slot_names[..item.parameter_count]
            .iter()
            .map(|name| format!(" (param ${name} i64)"))
            .collect();
        let result = if item.returns { " (result i64)" } else { "" };
        let exported = if item.name == "main" {
            " (export \"main\")"
        } else {
            ""
        };
        let mut lines: SourceLines = comments(";;", &item.comments, "  ");
        lines.push(format!(
            "  (func ${}{exported}{parameters}{result}",
            item.name
        ));
        lines.extend(type_comment(item, ";;", false).map(|line| format!("    {line}")));
        lines.extend(
            self.declarations()
                .into_iter()
                .map(|line| format!("    {line}")),
        );
        lines.extend(
            signature_lines(item.parameter_count, &item.return_type, &item.slot_types)
                .into_iter()
                .map(|line| format!("    {line}")),
        );
        lines.extend(initializers);
        lines.extend(prologue.into_iter().map(|line| format!("    {line}")));
        lines.extend(self.body);
        if self.dispatch {
            lines.push("    end ;; dispatch".into());
        }
        if needs_end {
            lines.push("    unreachable".into());
        }
        lines.push("  )".into());
        lines
    }
}

fn host_imports(program: &LoweredProgram) -> BTreeMap<&'static str, String> {
    let mut imports = BTreeMap::new();
    for instruction in all_functions(program).flat_map(|item| &item.code) {
        match instruction {
            Instruction::TextValue(_) => {
                imports.insert("text_value", "(param i32 i32) (result i64)".to_owned());
            }
            Instruction::PrintTextValue => {
                imports.insert("print_text_value", "(param i64)".to_owned());
            }
            Instruction::PrintErrorText(_) => {
                imports.insert("print_error_text", "(param i32 i32)".to_owned());
            }
            Instruction::HostIo(op) => {
                imports.insert(op.name(), op.wat_signature());
            }
            _ => {}
        }
    }
    imports
}

pub fn write_wat(program: &LoweredProgram) -> Result<String> {
    let mut texts = Texts::default();
    let calls = returns_by_name(program);
    let functions: Vec<SourceLines> = all_functions(program)
        .map(|item| WatFunction::new(item, &calls, &mut texts).write())
        .collect();
    let imports = host_imports(program);
    let host_arrays = imports
        .keys()
        .any(|name| HostIo::from_wat_name(name).is_some_and(HostIo::returns_array));
    let arrays = creates_arrays(program) || host_arrays;
    let heap = texts.size.div_ceil(8) * 8;
    let mut lines: SourceLines = comments(";;", &program.comments, "");
    if !program.comments.is_empty() {
        lines.push(String::new());
    }
    lines.push("(module".into());
    lines.push("  (import \"env\" \"print_integer\" (func $print_integer (param i64)))".into());
    if uses(program, &Instruction::PrintReal) {
        lines.push("  (import \"env\" \"print_real\" (func $print_real (param f64)))".into());
    }
    lines.extend(
        [
            "  (import \"env\" \"print_text\" (func $print_text (param i32 i32)))",
            "  (import \"env\" \"print_newline\" (func $print_newline))",
        ]
        .map(String::from),
    );
    let workers = imports.contains_key("thread_start");
    for (name, signature) in imports {
        let external = HostIo::from_wat_name(name).map_or(name, HostIo::wat_import);
        lines.push(format!(
            "  (import \"env\" \"{external}\" (func $ut.{name} {signature}))"
        ));
    }
    lines.push("  (memory (export \"memory\") 256)".into());
    if workers {
        lines.push(r#"  (export "ut_worker_dispatch" (func $ut_worker_dispatch))"#.into());
    }
    for (text, offset, _) in &texts.entries {
        lines.push(format!("  (data (i32.const {offset}) {})", wat_text(text)));
    }
    if arrays {
        lines.push(format!("  (global $heap (mut i32) (i32.const {heap}))"));
    }
    if host_arrays {
        lines.push("  (export \"array_heap\" (global $heap))".into());
        lines.push("  (export \"allocate_array\" (func $new_array))".into());
    }
    lines.push(String::new());
    for (index, function) in functions.into_iter().enumerate() {
        if index > 0 {
            lines.push(String::new());
        }
        lines.extend(function);
    }
    if arrays {
        lines.push(String::new());
        // The shared allocator checks that the length and eight-byte header fit
        // before converting to i32. It grows memory in 64 KiB pages as needed.
        let runtime: Vec<String> =
            serde_json::from_str(include_str!("../../../data/runtime/wasm-array.json"))
                .expect("valid WebAssembly array runtime");
        lines.extend(runtime);
    }
    if uses(program, &Instruction::RealArithmetic("remainder")) {
        let runtime: String =
            serde_json::from_str(include_str!("../../../data/runtime/wasm-remainder.json"))
                .expect("valid WebAssembly remainder runtime");
        lines.push(String::new());
        lines.extend(runtime.lines().map(str::to_owned));
    }
    lines.push(")".into());
    lines.push(String::new());
    Ok(lines.render_ending("wat", ""))
}
