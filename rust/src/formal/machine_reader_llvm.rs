//! Reading of LLVM IR back into the stack machine code described in
//! [`super::lowering`]. The IR keeps every stack slot in an alloca and every
//! intermediate value in a temporary, so the reader rebuilds expression trees
//! from the temporaries and writes them out in the order the stack machine
//! evaluates them: operands first, then the operation. A temporary that is
//! used more than once (an array literal being filled) stays on the stack,
//! with a dup before each use but the last. A value saved in a "%stack.N"
//! alloca around a jump or a label is a value that stays on the stack.

use std::collections::{HashMap, HashSet};

use regex::{Captures, Regex};

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_io::HostIo;
use super::machine_reader_shared::{
    Result, decode_bytes, group, integer, leading_comments, pattern_regex, procedure, program,
    read_error, trimmed_lines,
};
use super::machine_reader_shared::{
    machine_types, merge_slot_types, real_arithmetic, real_bits, typed_procedure,
};
use super::machine_reals::{native_source, opposite};
use crate::emission_map::{
    Origins, active_origins, clone_source_line, current, line_origins, register_instructions,
};
use crate::meta::GrammarError;

fn llvm_relation(relation: &str) -> Option<&'static str> {
    Some(match relation {
        "eq" => "equal",
        "ne" => "notEqual",
        "slt" => "less",
        "sle" => "lessOrEqual",
        "sgt" => "greater",
        "sge" => "greaterOrEqual",
        _ => return None,
    })
}

fn llvm_arithmetic(operation: &str) -> &'static str {
    match operation {
        "add" => "add",
        "sub" => "subtract",
        "mul" => "multiply",
        "sdiv" => "divide",
        _ => "remainder",
    }
}

const PUTS_DECLARATION: &str = "declare i32 @puts(ptr)";
const PRINTF_DECLARATION: &str = "declare i32 @printf(ptr, ...)";
const RANDOM_DECLARATION: &str = "declare i64 @ut_host_random_below(i64)";
const BYTE_READER: &str = "ut_host_read_file_bytes";
const BYTE_WRITER: &str = "ut_host_write_file_bytes";
const STDERR_DECLARATION: &str = "declare void @ut_host_print_error_text(ptr, i64)";
const GLOBAL_NAME: &str = r"[-A-Za-z$._][-A-Za-z0-9$._]*";

fn llvm_string_bytes(body: &str) -> Option<Vec<u8>> {
    let source = body.as_bytes();
    let mut bytes = Vec::new();
    let mut index = 0;
    while index < source.len() {
        match source[index] {
            b'\\' if source.get(index + 1) == Some(&b'\\') => {
                bytes.push(b'\\');
                index += 2;
            }
            b'\\' => {
                let digits = body.get(index + 1..index + 3)?;
                if !digits.bytes().all(|byte| byte.is_ascii_hexdigit()) {
                    return None;
                }
                bytes.push(u8::from_str_radix(digits, 16).ok()?);
                index += 3;
            }
            byte if (b' '..=b'~').contains(&byte) && byte != b'"' => {
                bytes.push(byte);
                index += 1;
            }
            _ => return None,
        }
    }
    Some(bytes)
}

fn llvm_texts(lines: &[String]) -> HashMap<String, String> {
    let header = pattern_regex(r"^@(text\.\d+) = ");
    lines
        .iter()
        .filter_map(|line| {
            // `@text.0 = ... c"<body>"`: the body runs from the last ` c"`
            // to the closing quote (the JavaScript twin finds it the same way).
            let found = header.captures(line)?;
            let inner = line.strip_suffix('"')?;
            let start = inner.rfind(" c\"").filter(|&at| at >= found[0].len())?;
            let mut bytes = llvm_string_bytes(&inner[start + 3..])?;
            bytes.pop();
            Some((group(&found, 1).to_owned(), decode_bytes(&bytes)))
        })
        .collect()
}

fn llvm_byte_constants(lines: &[String]) -> HashMap<String, Vec<u8>> {
    let constant = pattern_regex(&format!(
        r#"^@({GLOBAL_NAME}) = private (?:unnamed_addr )?constant \[(\d+) x i8\] c"(.*)"(?:, align [1-9]\d*)?$"#
    ));
    lines
        .iter()
        .filter_map(|line| {
            let found = constant.captures(line)?;
            let size = group(&found, 2).parse::<usize>().ok()?;
            let bytes = llvm_string_bytes(group(&found, 3))?;
            (size == bytes.len()).then(|| (group(&found, 1).to_owned(), bytes))
        })
        .collect()
}

struct LlvmConstants {
    texts: HashMap<String, String>,
    bytes: HashMap<String, Vec<u8>>,
    puts: bool,
    printf: bool,
    random: bool,
    byte_read: bool,
    byte_write: bool,
    stderr: bool,
}

impl LlvmConstants {
    fn c_string(&self, label: &str) -> Option<&str> {
        let bytes = self.bytes.get(label)?;
        let end = bytes.iter().position(|&byte| byte == 0)?;
        std::str::from_utf8(&bytes[..end]).ok()
    }

    fn error_text(&self, arguments: &str) -> Option<&str> {
        let pattern = pattern_regex(&format!(r"^ptr @({GLOBAL_NAME}), i64 (\d+)$"));
        let found = pattern.captures(arguments).filter(|_| self.stderr)?;
        let length = group(&found, 2).parse::<usize>().ok()?;
        let bytes = self.bytes.get(group(&found, 1))?.get(..length)?;
        std::str::from_utf8(bytes).ok()
    }
}

const SPILL_SLOT: &str = r"^%stack\.(?:(?:ptr|double)\.)?([0-9]+)$";
const LOCAL_NAME: &str = r"%(?:[-A-Za-z$._][-A-Za-z0-9$._]*|\d+)";
const BLOCK_LABEL: &str = r"^([-A-Za-z0-9$._]+):(?:\s*;.*)?$";
const JUMP: &str = r"^br label %([-A-Za-z0-9$._]+)$";
const CONDITIONAL_JUMP: &str =
    r"^br i1 (\S+), label %([-A-Za-z0-9$._]+), label %([-A-Za-z0-9$._]+)$";

/// How often each temporary is used.
fn use_counts(lines: &[String]) -> HashMap<String, i64> {
    let reference = pattern_regex(LOCAL_NAME);
    let definition = pattern_regex(&format!("^{LOCAL_NAME} = "));
    let mut uses: HashMap<String, i64> = HashMap::new();
    for line in lines {
        if line.starts_with(';') {
            continue;
        }
        let operands = definition
            .find(line)
            .map_or(line.as_str(), |found| &line[found.end()..]);
        for found in reference.find_iter(operands) {
            *uses.entry(found.as_str().to_owned()).or_insert(0) += 1;
        }
    }
    uses
}

fn argument_list(text: &str) -> Vec<&str> {
    if text.is_empty() {
        Vec::new()
    } else {
        text.split(", ").collect()
    }
}

/// The value of an argument such as "i64 %t.1", without its type.
fn argument_value(text: &str) -> &str {
    match text.split_once(' ') {
        Some((first, rest)) if !first.is_empty() => rest,
        _ => text,
    }
}

#[derive(Clone)]
enum Operand {
    Push(f64),
    PushReal(f64),
    Temp(String),
}

#[derive(Clone)]
enum Node {
    OnStack,
    Load(usize),
    Binary(&'static str, Operand, Operand, bool),
    Negate(Operand, bool),
    ToReal(Operand),
    Call(String, Vec<Operand>),
    TextValue(String),
    HostIo(HostIo, Vec<Operand>),
    PrintTextValue(Operand),
    NewArray(Vec<Operand>, bool),
    LoadElement(String, bool),
    ArrayLength(Operand),
    Gep(Operand, Operand, bool),
    LengthAddress(Operand),
    Compare(&'static str, Operand, Operand, Option<bool>),
}

#[derive(Clone, Copy)]
enum Line {
    Comment,
    Discard,
    Load,
    Negate,
    Binary,
    Compare,
    RealCompare,
    ToReal,
    RealNegate,
    RealBinary,
    Gep,
    LengthAddress,
    CallValue,
    Store,
    CallVoid,
    Print,
    Puts,
    Branch,
    ConditionalBranch,
    MainStatus,
    ReturnNothing,
    ReturnValue,
    Unreachable,
    Label,
}

fn line_rules() -> Vec<(Line, Regex)> {
    let named = |pattern: &str| pattern_regex(&format!("^({LOCAL_NAME}) = {pattern}$"));
    vec![
        (Line::ToReal, named(r"sitofp i64 (\S+) to double")),
        (Line::RealNegate, named(r"fneg double (\S+)")),
        (
            Line::RealBinary,
            named(r"f(add|sub|mul|div|rem) double (\S+), (\S+)"),
        ),
        (Line::RealCompare, named(r"fcmp (\w+) double (\S+), (\S+)")),
        (Line::Comment, pattern_regex(r"^; ?(.*)$")),
        (Line::Discard, named(r"freeze (?:i64|double|ptr) (\S+)")),
        (Line::Load, named(r"load (?:i64|double|ptr), ptr (\S+)")),
        (Line::Negate, named(r"sub nsw i64 0, (\S+)")),
        (
            Line::Binary,
            named(r"(add|sub|mul|sdiv|srem) i64 (\S+), (\S+)"),
        ),
        (Line::Compare, named(r"icmp (\w+) i64 (\S+), (\S+)")),
        (
            Line::Gep,
            named(r"getelementptr (i64|double), ptr (\S+), i64 (\S+)"),
        ),
        (
            Line::LengthAddress,
            named(r"getelementptr i8, ptr (\S+), i64 -8"),
        ),
        (
            Line::CallValue,
            named(r"call (i64|double|ptr) @(\w+)\((.*)\)"),
        ),
        (
            Line::Store,
            pattern_regex(r"^store (?:i64|double|ptr) (\S+), ptr (\S+)$"),
        ),
        (Line::CallVoid, pattern_regex(r"^call void @(\w+)\((.*)\)$")),
        (
            Line::Print,
            pattern_regex(r"^call i32 \(ptr, \.\.\.\) @printf\((.*)\)$"),
        ),
        (
            Line::Puts,
            pattern_regex(&format!(r"^call i32 @puts\(ptr @({GLOBAL_NAME})\)$")),
        ),
        (Line::Branch, pattern_regex(JUMP)),
        (Line::ConditionalBranch, pattern_regex(CONDITIONAL_JUMP)),
        (Line::MainStatus, named(r"trunc i64 (\S+) to i32")),
        (Line::ReturnNothing, pattern_regex(r"^ret (?:void|i32 0)$")),
        (
            Line::ReturnValue,
            pattern_regex(r"^ret (?:i64|double|ptr) (\S+)$"),
        ),
        (Line::Unreachable, pattern_regex(r"^unreachable$")),
        (Line::Label, pattern_regex(BLOCK_LABEL)),
    ]
}

#[derive(Default)]
struct BranchLayout<'a> {
    branches: HashMap<usize, (&'a str, bool)>,
    destinations: HashSet<&'a str>,
    fallthroughs: HashSet<&'a str>,
}

fn branch_layout(lines: &[String]) -> Result<BranchLayout<'_>> {
    let conditional_jump = pattern_regex(CONDITIONAL_JUMP);
    let jump = pattern_regex(JUMP);
    let label = pattern_regex(BLOCK_LABEL);
    let mut layout = BranchLayout::default();
    for (index, line) in lines.iter().enumerate() {
        let Some(branch) = conditional_jump
            .captures(line)
            .or_else(|| jump.captures(line))
        else {
            continue;
        };
        let next = lines[index + 1..]
            .iter()
            .find(|line| !line.starts_with(';'))
            .and_then(|line| label.captures(line))
            .and_then(|found| found.get(1).map(|name| name.as_str()));
        if branch.len() == 2 {
            let target = branch.get(1).expect("jump target").as_str();
            if next == Some(target) {
                layout.fallthroughs.insert(target);
            } else {
                layout.destinations.insert(target);
                layout.branches.insert(index, (target, false));
            }
            continue;
        }
        let when_true = branch.get(2).expect("true branch target").as_str();
        let when_false = branch.get(3).expect("false branch target").as_str();
        if when_true == when_false {
            return Err(read_error("llvm", line, "both branch targets are the same"));
        }
        let (target, inverted, fallthrough) = match next {
            Some(next) if next == when_true => (when_false, true, next),
            Some(next) if next == when_false => (when_true, false, next),
            _ => {
                return Err(read_error(
                    "llvm",
                    line,
                    "neither branch target immediately follows the comparison",
                ));
            }
        };
        layout.branches.insert(index, (target, inverted));
        layout.destinations.insert(target);
        layout.fallthroughs.insert(fallthrough);
    }
    Ok(layout)
}

struct Initializer {
    address: String,
    value: Operand,
    origins: Origins,
}

struct LlvmBody<'a> {
    main: bool,
    lines: &'a [String],
    constants: &'a LlvmConstants,
    slots: &'a HashMap<String, usize>,
    parameters: &'a HashSet<String>,
    uses: HashMap<String, i64>,
    defs: HashMap<String, Node>,
    def_origins: HashMap<String, Origins>,
    emitted: HashSet<String>,
    remaining: HashMap<String, i64>,
    initializers: HashMap<String, Vec<Initializer>>,
    spills: Vec<(usize, Operand, Origins)>,
    code: Vec<Instruction>,
    code_origins: Vec<(usize, Origins)>,
    pending_origins: Origins,
    layout: BranchLayout<'a>,
    entry_line: Option<usize>,
    index: usize,
}

impl<'a> LlvmBody<'a> {
    fn new(
        lines: &'a [String],
        constants: &'a LlvmConstants,
        slots: &'a HashMap<String, usize>,
        parameters: &'a HashSet<String>,
        main: bool,
    ) -> Result<Self> {
        Ok(LlvmBody {
            main,
            lines,
            constants,
            slots,
            parameters,
            uses: use_counts(lines),
            defs: HashMap::new(),
            def_origins: HashMap::new(),
            emitted: HashSet::new(),
            remaining: HashMap::new(),
            initializers: HashMap::new(),
            spills: Vec::new(),
            code: Vec::new(),
            code_origins: Vec::new(),
            pending_origins: Vec::new(),
            layout: branch_layout(lines)?,
            entry_line: lines.iter().position(|line| !line.starts_with(';')),
            index: 0,
        })
    }

    fn push(&mut self, instruction: Instruction) {
        self.code_origins.push((self.code.len(), current()));
        self.code.push(instruction);
    }

    fn attach_last(&mut self, origins: Origins) {
        if let Some((_, previous)) = self.code_origins.last_mut() {
            previous.extend(origins);
        }
    }

    fn operand(&self, token: &str) -> Result<Operand> {
        if pattern_regex(r"(?i)^0x[0-9a-f]{16}$").is_match(token) {
            return Ok(Operand::PushReal(real_bits(token)?));
        }
        if pattern_regex(r"^-?\d+$").is_match(token) {
            return Ok(Operand::Push(integer(token)?));
        }
        if self.defs.contains_key(token) {
            return Ok(Operand::Temp(token.to_owned()));
        }
        Err(read_error("llvm", token, "unknown value"))
    }

    fn slot(&self, address: &str) -> Result<usize> {
        address
            .strip_prefix('%')
            .and_then(|name| name.strip_suffix(".addr"))
            .and_then(|name| self.slots.get(name))
            .copied()
            .ok_or_else(|| read_error("llvm", address, "unknown stack slot"))
    }

    fn emit_operand(&mut self, operand: &Operand) -> Result<()> {
        match operand {
            Operand::Push(value) => self.push(Instruction::Push(*value)),
            Operand::PushReal(value) => self.push(Instruction::PushReal(*value)),
            Operand::Temp(name) => self.emit_temporary(name)?,
        }
        Ok(())
    }

    /// A temporary with a single use is written at that use; a temporary
    /// with several uses is written at the first and stays on the stack.
    fn emit_temporary(&mut self, name: &str) -> Result<()> {
        // Each element address uses this same temporary. Remove the pending
        // stores before replaying them at the argument's position.
        if let Some(entries) = self.initializers.remove(name) {
            for entry in entries {
                self.store_element(&entry)?;
            }
        }
        let _origin = active_origins(self.def_origins.get(name).cloned().unwrap_or_default());
        let node = self
            .defs
            .get(name)
            .cloned()
            .ok_or_else(|| read_error("llvm", name, "unknown value"))?;
        let total = self.uses.get(name).copied().unwrap_or(0);
        if total <= 1 {
            // The consuming instruction records its own origin. Attaching
            // that line to each operand would merge distinct argument loads.
            return self.emit(&node);
        }
        if !self.emitted.contains(name) {
            self.emit(&node)?;
            self.emitted.insert(name.to_owned());
            self.remaining.insert(name.to_owned(), total);
        }
        let left = self.remaining.get(name).copied().unwrap_or(0) - 1;
        self.remaining.insert(name.to_owned(), left);
        if left > 0 {
            self.push(Instruction::Dup);
        }
        Ok(())
    }

    fn element(&mut self, address: &str) -> Result<()> {
        let _origin = active_origins(self.def_origins.get(address).cloned().unwrap_or_default());
        let Some(Node::Gep(array, index, _)) = self.defs.get(address).cloned() else {
            return Err(read_error("llvm", address, "not an element address"));
        };
        self.emit_operand(&array)?;
        self.emit_operand(&index)?;
        self.push(Instruction::ElementIndex);
        Ok(())
    }

    fn emit(&mut self, node: &Node) -> Result<()> {
        match node {
            Node::OnStack => self.attach_last(current()),
            Node::Gep(..) | Node::LengthAddress(_) | Node::Compare(..) => {}
            Node::Load(slot) => self.push(Instruction::Load(*slot)),
            Node::Binary(operation, left, right, real) => {
                self.emit_operand(left)?;
                self.emit_operand(right)?;
                self.push(if *real {
                    Instruction::RealArithmetic(operation)
                } else {
                    Instruction::Arithmetic(operation)
                });
            }
            Node::ToReal(value) => {
                self.emit_operand(value)?;
                self.push(Instruction::ToReal);
            }
            Node::Negate(value, real) => {
                self.emit_operand(value)?;
                self.push(if *real {
                    Instruction::RealNegate
                } else {
                    Instruction::Negate
                });
            }
            Node::Call(name, arguments) => {
                for argument in arguments {
                    self.emit_operand(argument)?;
                }
                self.push(Instruction::Call(name.clone(), arguments.len()));
            }
            Node::TextValue(text) => self.push(Instruction::TextValue(text.clone())),
            Node::HostIo(operation, arguments) => {
                for argument in arguments {
                    self.emit_operand(argument)?;
                }
                self.push(Instruction::HostIo(*operation));
            }
            Node::PrintTextValue(value) => {
                self.emit_operand(value)?;
                self.push(Instruction::PrintTextValue);
            }
            Node::NewArray(arguments, real) => {
                for argument in arguments {
                    self.emit_operand(argument)?;
                }
                self.push(if *real {
                    Instruction::NewRealArray
                } else {
                    Instruction::NewArray
                });
            }
            Node::LoadElement(address, real) => {
                self.element(address)?;
                self.push(if *real {
                    Instruction::LoadRealElement
                } else {
                    Instruction::LoadElement
                });
            }
            Node::ArrayLength(array) => {
                self.emit_operand(array)?;
                self.push(Instruction::ArrayLength);
            }
        }
        Ok(())
    }

    /// A value that is never used is dropped where it is made.
    fn define(&mut self, name: &str, node: Node) -> Result<()> {
        self.def_origins.insert(name.to_owned(), current());
        self.defs.insert(name.to_owned(), node.clone());
        let structural = matches!(
            node,
            // A spill reload creates no new stack value to drop.
            Node::Gep(..) | Node::LengthAddress(_) | Node::Compare(..) | Node::OnStack
        );
        if !structural && self.uses.get(name).copied().unwrap_or(0) == 0 {
            self.emit(&node)?;
            self.push(Instruction::Pop);
        }
        Ok(())
    }

    fn check_byte_call(&self, name: &str, ty: &str, callee: &str, args: &str) -> Result<()> {
        let read = callee == BYTE_READER;
        let valid = if read {
            self.constants.byte_read
                && ty == "ptr"
                && pattern_regex(&format!(r"^i64 {LOCAL_NAME}$")).is_match(args)
        } else {
            self.constants.byte_write
                && ty == "i64"
                && pattern_regex(&format!(r"^i64 {LOCAL_NAME}, ptr {LOCAL_NAME}$")).is_match(args)
        };
        if !valid {
            return Err(read_error("llvm", args, "invalid byte file host signature"));
        }
        // Evaluating an SSA value twice or across a branch changes file effects.
        let uses = self.uses.get(name).copied().unwrap_or(0);
        let immediate = self
            .lines
            .get(self.index + 1)
            .is_some_and(|line| line.split([' ', ',', '(', ')']).any(|token| token == name));
        if uses != 0 && (!read || uses != 1 || !immediate) {
            return Err(read_error(
                "llvm",
                name,
                "invalid use of byte file host result",
            ));
        }
        Ok(())
    }

    // Follow an uninterrupted chain of offsets/scales back to the
    // local load. This operand must still evaluate before the draw.
    fn draw_left(&self, value: &str) -> bool {
        let math = pattern_regex(&format!(
            r"^({LOCAL_NAME}) = (?:add|sub|mul) i64 (\S+), -?\d+$"
        ));
        let mut expected = value;
        for line in self.lines[..self.index].iter().rev() {
            if line.starts_with(&format!("{expected} = load i64, ptr ")) {
                return matches!(self.defs.get(expected), Some(Node::Load(_)));
            }
            let Some(parts) = math.captures(line) else {
                return false;
            };
            if &parts[1] != expected {
                return false;
            }
            expected = parts.get(2).unwrap().as_str();
        }
        false
    }

    // Follow at most one pure instruction. Its result must also have
    // exactly one immediate consumer, before any branch or other effect.
    fn consumes_draw(&self, name: &str) -> bool {
        let Some(next) = self.lines.get(self.index + 1) else {
            return false;
        };
        let consumer = pattern_regex(&format!(
            r"^(?:store i64 ({LOCAL_NAME}), ptr {LOCAL_NAME}\.addr|call i32 \(ptr, \.\.\.\) @printf\(ptr @{GLOBAL_NAME}, i64 ({LOCAL_NAME})\))$"
        ));
        let consumes = |line: &str, value: &str| {
            consumer
                .captures(line)
                .and_then(|found| found.get(1).or_else(|| found.get(2)))
                .is_some_and(|m| m.as_str() == value)
        };
        if consumes(next, name) {
            return true;
        }
        let Some(last) = self.lines.get(self.index + 2) else {
            return false;
        };
        let literal = pattern_regex(r"^-?\d+$");
        let comparison = pattern_regex(&format!(
            r"^({LOCAL_NAME}) = icmp (?:eq|ne|slt|sle|sgt|sge) i64 (\S+), (\S+)$"
        ));
        if let Some(parts) = comparison.captures(next) {
            return ((&parts[2] == name && literal.is_match(&parts[3]))
                || (&parts[3] == name && literal.is_match(&parts[2])))
                && self.uses.get(&parts[1]) == Some(&1)
                && pattern_regex(CONDITIONAL_JUMP)
                    .captures(last)
                    .is_some_and(|jump| jump[1] == parts[1]);
        }
        let math = pattern_regex(&format!(
            r"^({LOCAL_NAME}) = (?:add|sub|mul) i64 (\S+), (\S+)$"
        ));
        if let Some(parts) = math.captures(next) {
            let other = if &parts[2] == name {
                &parts[3]
            } else if &parts[3] == name {
                &parts[2]
            } else {
                return false;
            };
            return (literal.is_match(other) || (&parts[3] == name && self.draw_left(&parts[2])))
                && self.uses.get(&parts[1]) == Some(&1)
                && consumes(last, &parts[1]);
        }
        let address = pattern_regex(&format!(
            r"^({LOCAL_NAME}) = getelementptr i64, ptr ({LOCAL_NAME}), i64 (\S+)$"
        ));
        address.captures(next).is_some_and(|parts| {
            matches!(self.defs.get(&parts[2]), Some(Node::Load(_)))
                && (matches!(self.defs.get(&parts[3]), Some(Node::Load(_)))
                    || literal.is_match(&parts[3]))
                && self.uses.get(&parts[1]) == Some(&1)
                && last == &format!("store i64 {name}, ptr {}", &parts[1])
        })
    }

    fn call_value(&mut self, name: &str, ty: &str, callee: &str, args: &str) -> Result<()> {
        if matches!(callee, BYTE_READER | BYTE_WRITER) {
            self.check_byte_call(name, ty, callee, args)?;
        }
        if callee == "ut_host_random_below" {
            if !self.constants.random
                || ty != "i64"
                || !pattern_regex(r"^i64 -?\d+$").is_match(args)
            {
                return Err(read_error(
                    "llvm",
                    args,
                    "invalid native random draw signature",
                ));
            }
            // Delaying the SSA value to its use must not move this draw
            // across effects or control flow.
            if self
                .uses
                .get(name)
                .is_some_and(|&uses| uses != 0 && (uses != 1 || !self.consumes_draw(name)))
            {
                return Err(read_error(
                    "llvm",
                    name,
                    "random draw needs an immediate consumer",
                ));
            }
        }
        let node = self.call_node(callee, args)?;
        self.define(name, node)
    }

    fn call_node(&self, name: &str, arguments: &str) -> Result<Node> {
        if name == "ut_host_print_error_text" {
            return Err(read_error(
                "llvm",
                arguments,
                "standard error host call returns void",
            ));
        }
        let mut args = argument_list(arguments);
        if name == "ut_host_thread_start" && args.pop() != Some("ptr @ut_worker_dispatch") {
            return Err(read_error("llvm", arguments, "invalid worker dispatcher"));
        }
        if name == "ut_host_text_value" {
            let constant = match args.as_slice() {
                [address, length] => {
                    let label = argument_value(address).strip_prefix('@');
                    let bytes = argument_value(length).parse::<usize>().ok();
                    label
                        .and_then(|label| self.constants.texts.get(label))
                        .filter(|text| Some(text.len()) == bytes)
                }
                _ => None,
            };
            return constant
                .map(|text| Node::TextValue(text.clone()))
                .ok_or_else(|| read_error("llvm", arguments, "invalid host text constant"));
        }
        let values = args
            .into_iter()
            .map(|argument| self.operand(argument_value(argument)))
            .collect::<Result<Vec<_>>>()?;
        Ok(if name == "ut_host_print_text_value" && values.len() == 1 {
            Node::PrintTextValue(values.into_iter().next().expect("one argument"))
        } else if let Some(operation) = name
            .strip_prefix("ut_host_")
            .and_then(HostIo::from_native_name)
            && operation.parameters() == values.len()
        {
            Node::HostIo(operation, values)
        } else if matches!(name, "new_array" | "new_real_array") {
            Node::NewArray(values, name == "new_real_array")
        } else {
            Node::Call(name.to_owned(), values)
        })
    }

    fn load(&mut self, name: &str, address: &str) -> Result<()> {
        if pattern_regex(SPILL_SLOT).is_match(address) {
            return self.define(name, Node::OnStack);
        }
        let node = match self.defs.get(address) {
            Some(Node::Gep(_, _, real)) => Node::LoadElement(address.to_owned(), *real),
            Some(Node::LengthAddress(array)) => Node::ArrayLength(array.clone()),
            _ => Node::Load(self.slot(address)?),
        };
        self.define(name, node)
    }

    /// Keep a fresh array literal together until the consumer emits its
    /// operands in order. Other stores still happen at the original address.
    fn initializer_array(&self, address: &str) -> Option<String> {
        let Node::Gep(Operand::Temp(name), Operand::Push(index), _) = self.defs.get(address)?
        else {
            return None;
        };
        let Node::NewArray(arguments, _) = self.defs.get(name)? else {
            return None;
        };
        let Operand::Push(length) = arguments.first()? else {
            return None;
        };
        let count = self.initializers.get(name).map_or(0, Vec::len);
        (*length + 1.0 == *self.uses.get(name)? as f64
            && self.uses.get(address) == Some(&1)
            && !self.emitted.contains(name)
            && *index == count as f64
            && index < length)
            .then(|| name.clone())
    }

    fn store_element(&mut self, entry: &Initializer) -> Result<()> {
        let _origin = active_origins(entry.origins.clone());
        self.element(&entry.address)?;
        self.emit_operand(&entry.value)?;
        self.push(
            if matches!(self.defs.get(&entry.address), Some(Node::Gep(_, _, true))) {
                Instruction::StoreRealElement
            } else {
                Instruction::StoreElement
            },
        );
        Ok(())
    }

    fn store(&mut self, value: &str, address: &str) -> Result<()> {
        if self.parameters.contains(value) {
            return Ok(());
        }
        let spill = pattern_regex(SPILL_SLOT);
        if let Some(found) = spill.captures(address) {
            let index = group(&found, 1).parse::<usize>().unwrap_or(0);
            let node = self.operand(value)?;
            self.spills.push((index, node, current()));
        } else if matches!(self.defs.get(address), Some(Node::Gep(..))) {
            let entry = Initializer {
                address: address.to_owned(),
                value: self.operand(value)?,
                origins: current(),
            };
            if let Some(name) = self.initializer_array(address) {
                self.initializers.entry(name).or_default().push(entry);
            } else {
                self.store_element(&entry)?;
            }
        } else {
            let operand = self.operand(value)?;
            self.emit_operand(&operand)?;
            self.push(Instruction::Store(self.slot(address)?));
        }
        Ok(())
    }

    /// The values saved around a jump go on the stack in the order of their
    /// positions.
    fn flush_spills(&mut self) -> Result<()> {
        let mut spills = std::mem::take(&mut self.spills);
        spills.sort_by_key(|(index, _, _)| *index);
        for (_, operand, origins) in spills {
            let _origin = active_origins(origins.clone());
            self.emit_operand(&operand)?;
            self.attach_last(origins);
        }
        Ok(())
    }

    fn branch(&mut self) -> Result<()> {
        self.flush_spills()?;
        if let Some(&(target, _)) = self.layout.branches.get(&self.index) {
            self.push(Instruction::Jump(target.to_owned()));
        } else {
            self.pending_origins.extend(current());
        }
        Ok(())
    }

    fn conditional_branch(&mut self, condition: &str) -> Result<()> {
        let mut origins = current();
        origins.extend(self.def_origins.get(condition).cloned().unwrap_or_default());
        let _origin = active_origins(origins);
        self.flush_spills()?;
        let Some(Node::Compare(relation, left, right, when)) = self.defs.get(condition).cloned()
        else {
            return Err(read_error("llvm", condition, "not a comparison"));
        };
        self.emit_operand(&left)?;
        self.emit_operand(&right)?;
        let (target, inverted) = self.layout.branches[&self.index];
        self.push(match when {
            Some(when) => {
                Instruction::CompareRealJump(relation, target.to_owned(), when ^ inverted)
            }
            None => Instruction::CompareJump(
                if inverted {
                    opposite(relation)
                } else {
                    relation
                },
                target.to_owned(),
            ),
        });
        Ok(())
    }

    fn c_string(&self, argument: &str) -> Option<&str> {
        let label = argument.strip_prefix("ptr @")?;
        self.constants.c_string(label)
    }

    fn print(&mut self, line: &str, arguments: &str) -> Result<()> {
        let unsupported = || read_error("llvm", line, "unsupported printf format or arguments");
        let arguments = argument_list(arguments);
        let (address, args) = arguments.split_first().ok_or_else(unsupported)?;
        let format = match self.constants.printf {
            true => self.c_string(address).ok_or_else(unsupported)?,
            false => return Err(unsupported()),
        };
        let trailing_newline = format.ends_with('\n');
        let conversion = format.strip_suffix('\n').unwrap_or(format);
        match (conversion, args) {
            ("%lld", [value]) => {
                let operand = self.operand(value.strip_prefix("i64 ").ok_or_else(unsupported)?)?;
                self.emit_operand(&operand)?;
                self.push(Instruction::PrintInteger);
            }
            ("%s", [value]) => {
                let text = self.c_string(value).ok_or_else(unsupported)?.to_owned();
                self.push(Instruction::PrintText(text));
            }
            (_, []) if !format.contains('%') => {
                let instruction = if format == "\n" {
                    Instruction::PrintNewline
                } else {
                    Instruction::PrintText(format.to_owned())
                };
                self.push(instruction);
                return Ok(());
            }
            _ => return Err(unsupported()),
        }
        if trailing_newline {
            self.push(Instruction::PrintNewline);
        }
        Ok(())
    }

    fn run(&mut self, kind: Line, found: &Captures) -> Result<()> {
        let at = |index: usize| group(found, index);
        match kind {
            Line::Comment => self.push(Instruction::Comment(at(1).into())),
            Line::Discard => {
                if self.uses.contains_key(at(1)) {
                    return Err(read_error("llvm", at(0), "used freeze result"));
                }
                let value = self.operand(at(2))?;
                self.emit_operand(&value)?;
                self.push(Instruction::Pop);
            }
            Line::Load => self.load(at(1), at(2))?,
            Line::ToReal => {
                let value = self.operand(at(2))?;
                self.define(at(1), Node::ToReal(value))?;
            }
            Line::Negate | Line::RealNegate => {
                let value = self.operand(at(2))?;
                self.define(at(1), Node::Negate(value, matches!(kind, Line::RealNegate)))?;
            }
            Line::Binary | Line::RealBinary => {
                let real = matches!(kind, Line::RealBinary);
                let node = Node::Binary(
                    if real {
                        real_arithmetic(at(2))
                    } else {
                        llvm_arithmetic(at(2))
                    },
                    self.operand(at(3))?,
                    self.operand(at(4))?,
                    real,
                );
                self.define(at(1), node)?;
            }
            Line::Compare | Line::RealCompare => {
                let comparison = if matches!(kind, Line::Compare) {
                    llvm_relation(at(2)).map(|relation| (relation, None))
                } else {
                    Some(match at(2) {
                        "oeq" => ("equal", Some(true)),
                        "une" => ("notEqual", Some(true)),
                        "olt" => ("less", Some(true)),
                        "ole" => ("lessOrEqual", Some(true)),
                        "ogt" => ("greater", Some(true)),
                        "oge" => ("greaterOrEqual", Some(true)),
                        "uge" => ("less", Some(false)),
                        "ugt" => ("lessOrEqual", Some(false)),
                        "ule" => ("greater", Some(false)),
                        "ult" => ("greaterOrEqual", Some(false)),
                        _ => return Err(read_error("llvm", at(0), "unknown real comparison")),
                    })
                };
                let (relation, when) =
                    comparison.ok_or_else(|| read_error("llvm", at(0), "unknown comparison"))?;
                let node =
                    Node::Compare(relation, self.operand(at(3))?, self.operand(at(4))?, when);
                self.define(at(1), node)?;
            }
            Line::Gep => {
                let node = Node::Gep(
                    self.operand(at(3))?,
                    self.operand(at(4))?,
                    at(2) == "double",
                );
                self.define(at(1), node)?;
            }
            Line::LengthAddress => {
                let node = Node::LengthAddress(self.operand(at(2))?);
                self.define(at(1), node)?;
            }
            Line::CallValue => self.call_value(at(1), at(2), at(3), at(4))?,
            Line::Store => self.store(at(1), at(2))?,
            Line::CallVoid if at(1) == "ut_print_real" => {
                let value = self.operand(argument_value(at(2)))?;
                self.emit_operand(&value)?;
                self.push(Instruction::PrintReal);
            }
            Line::CallVoid => {
                if matches!(at(1), BYTE_READER | BYTE_WRITER) {
                    return Err(read_error(
                        "llvm",
                        at(0),
                        "invalid byte file host signature",
                    ));
                }
                if at(1) == "ut_host_print_error_text" {
                    let text = self.constants.error_text(at(2)).ok_or_else(|| {
                        read_error(
                            "llvm",
                            at(0),
                            "invalid standard error byte range or host declaration",
                        )
                    })?;
                    self.push(Instruction::PrintErrorText(text.to_owned()));
                    return Ok(());
                }
                if at(1) == "ut_host_random_below" {
                    return Err(read_error(
                        "llvm",
                        at(0),
                        "invalid native random draw signature",
                    ));
                }
                let node = self.call_node(at(1), at(2))?;
                self.emit(&node)?;
            }
            Line::Print => self.print(at(0), at(1))?,
            Line::Puts => {
                let text = self
                    .constants
                    .c_string(at(1))
                    .filter(|_| self.constants.puts)
                    .map(str::to_owned)
                    .ok_or_else(|| {
                        read_error(
                            "llvm",
                            at(0),
                            "puts requires a private UTF-8 constant and the external declaration",
                        )
                    })?;
                self.push(Instruction::PrintText(text));
                self.push(Instruction::PrintNewline);
            }
            Line::Branch => self.branch()?,
            Line::ConditionalBranch => self.conditional_branch(at(1))?,
            Line::MainStatus => {
                let expected = format!("ret i32 {}", at(1));
                if !self.main || self.lines.get(self.index + 1) != Some(&expected) {
                    return Err(read_error("llvm", at(0), "expected a main status return"));
                }
                self.index += 1;
                let mut origins = current();
                origins.extend(line_origins(&self.lines[self.index]));
                let _origin = active_origins(origins);
                let operand = self.operand(at(2))?;
                self.emit_operand(&operand)?;
                self.push(Instruction::Return);
            }
            Line::ReturnNothing => self.push(Instruction::ReturnNothing),
            Line::ReturnValue => {
                let operand = self.operand(at(1))?;
                self.emit_operand(&operand)?;
                self.push(Instruction::Return);
            }
            Line::Unreachable => {}
            Line::Label => {
                let label = at(1);
                if self.entry_line != Some(self.index)
                    && (self.layout.destinations.contains(label)
                        || (!self.layout.fallthroughs.contains(label)
                            && !pattern_regex(r"^(entry|next|dead)\.\d+$").is_match(label)))
                {
                    self.push(Instruction::Label(label.into()));
                } else {
                    self.attach_last(current());
                }
            }
        }
        Ok(())
    }

    fn read(mut self) -> Result<Vec<Instruction>> {
        let rules = line_rules();
        let lines = self.lines;
        while self.index < lines.len() {
            let line = &lines[self.index];
            let _origin = active_origins(line_origins(line));
            let (kind, found) = rules
                .iter()
                .find_map(|(kind, pattern)| pattern.captures(line).map(|found| (*kind, found)))
                .ok_or_else(|| read_error("llvm", line, "unknown instruction"))?;
            let start = self.code.len();
            self.run(kind, &found)?;
            if self.code.len() > start
                && !self.pending_origins.is_empty()
                && let Some((_, origins)) = self.code_origins.get_mut(start)
            {
                origins.extend(std::mem::take(&mut self.pending_origins));
            }
            self.index += 1;
        }
        register_instructions(&self.code, self.code_origins);
        Ok(self.code)
    }
}

fn read_llvm_function(
    header: &Captures,
    comments: Vec<String>,
    lines: &[String],
    constants: &LlvmConstants,
) -> Result<Procedure> {
    let result = group(header, 1);
    let name = group(header, 2);
    let parameter_list = group(header, 3);
    let host_entry = name == "main" && parameter_list == "i32 %argc, ptr %argv";
    let declarations = argument_list(if host_entry { "" } else { parameter_list });
    let parameters: HashSet<String> = declarations
        .iter()
        .map(|item| argument_value(item).to_owned())
        .collect();
    let array_parameters: HashSet<&str> = declarations
        .iter()
        .filter_map(|item| item.strip_prefix("ptr %"))
        .collect();
    let slot = pattern_regex(r"^%(.+)\.addr = alloca (\w+)$");
    let alloca = pattern_regex(r"^%\S+ = alloca \w+$");
    let mut slots: HashMap<String, usize> = HashMap::new();
    let mut slot_names: Vec<String> = Vec::new();
    let mut slot_types = Vec::new();
    let mut body: Vec<String> = Vec::new();
    for line in lines {
        if let Some(found) = slot.captures(line) {
            let binding = group(&found, 1);
            slots.insert(binding.to_owned(), slots.len());
            slot_names.push(binding.to_owned());
            let kind = match group(&found, 2) {
                "double" => "real",
                "ptr" if array_parameters.contains(binding) => "array",
                _ => "",
            };
            slot_types.push(kind.to_owned());
        } else if !line.is_empty()
            && !alloca.is_match(line)
            && !(host_entry && line == "call void @ut_host_start(i32 %argc, ptr %argv)")
        {
            body.push(clone_source_line(line));
        }
    }
    let (mut return_type, types) = machine_types(&mut body);
    if return_type.is_empty() {
        return_type = match result {
            "double" => "real".into(),
            "ptr" => "array".into(),
            _ => String::new(),
        };
    }
    let code = LlvmBody::new(
        &body,
        constants,
        &slots,
        &parameters,
        name == "main" && result == "i32",
    )?
    .read()?;
    Ok(typed_procedure(
        procedure(
            name.to_owned(),
            declarations.len(),
            slot_names,
            matches!(result, "i64" | "double" | "ptr"),
            comments,
            code,
        ),
        return_type,
        merge_slot_types(slot_types, types),
    ))
}

/// Read LLVM IR written in the style of the LLVM writer.
pub fn read_llvm(source: &str) -> Result<LoweredProgram> {
    let source = native_source(source, "llvm");
    let lines = trimmed_lines(&source);
    let (comments, rest) = leading_comments(&lines, ";", r"^(?:@|declare |define )");
    let constants = LlvmConstants {
        texts: llvm_texts(&rest),
        bytes: llvm_byte_constants(&rest),
        puts: rest.iter().any(|line| line == PUTS_DECLARATION),
        printf: rest.iter().any(|line| line == PRINTF_DECLARATION),
        random: rest.iter().any(|line| line == RANDOM_DECLARATION),
        byte_read: rest
            .iter()
            .any(|line| line == "declare ptr @ut_host_read_file_bytes(i64)"),
        byte_write: rest
            .iter()
            .any(|line| line == "declare i64 @ut_host_write_file_bytes(i64, ptr)"),
        stderr: rest.iter().any(|line| line == STDERR_DECLARATION),
    };
    let header = pattern_regex(r"^define (i32|i64|double|ptr|void) @(\w+)\((.*)\) \{$");
    let mut items = Vec::new();
    let mut pending: Vec<String> = Vec::new();
    let mut index = 0;
    while index < rest.len() {
        let line = &rest[index];
        if let Some(text) = line.strip_prefix(';') {
            pending.push(crate::emission_map::map_source_line(line, |_| {
                text.strip_prefix(' ').unwrap_or(text).to_owned()
            }));
        } else if let Some(found) = header.captures(line) {
            let end = rest[index..]
                .iter()
                .position(|item| item == "}")
                .map(|offset| index + offset)
                .ok_or_else(|| GrammarError::new("The LLVM function has no closing brace"))?;
            items.push(read_llvm_function(
                &found,
                std::mem::take(&mut pending),
                &rest[index + 1..end],
                &constants,
            )?);
            index = end;
        } else if !line.is_empty() {
            pending.clear();
        }
        index += 1;
    }
    program(comments, items)
}
