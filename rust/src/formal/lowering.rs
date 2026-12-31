//! Lowering of a typed meta program to a small stack machine, which the
//! machine writers spell as assembly (x86-64 NASM and GNU as, ARM64), CIL
//! (ILAsm), JVM bytecode (Jasmin), LLVM IR or WebAssembly text.
//!
//! The stack machine has these instructions:
//!
//! ```text
//! push n          load slot        store slot       pop
//! arithmetic op   (add subtract multiply divide remainder) negate
//! label L         jump L           compare-jump relation L
//! call name count return           return-nothing
//! print-integer   print-text value print-newline
//! comment text
//! new-array       (length, fill → array)       dup
//! element-index   (makes the integer on top an element index)
//! load-element    (array, index → value)       store-element (array,
//! array-length    (array → length)                 index, value → )
//! ```
//!
//! Integers are 64-bit. Machine runtimes provide text handles and host I/O.
//! Arrays live in local slots. An array literal is a new array of zeros
//! whose elements are stored one by one.

use std::collections::{HashMap, HashSet};

use super::languages::supports_machine_array_parameters;
use super::machine_io::HostIo;
use super::machine_stepped_range::{safe_range, slot_mentions};
use super::names::neutral_name;
use super::numbers::approximate_number;
use crate::meta::GrammarError;
use crate::meta::Node;
use crate::meta::loop_control::current_loop_continue;
use crate::meta::{number, walk};

/// One stack machine instruction.
#[derive(Clone, Debug, PartialEq)]
pub enum Instruction {
    Comment(String),
    Push(f64),
    PushReal(f64),
    ToReal,
    Load(usize),
    Store(usize),
    Pop,
    PopArray,
    Arithmetic(&'static str),
    RealArithmetic(&'static str),
    RealNegate,
    Negate,
    Label(String),
    Jump(String),
    CompareJump(&'static str, String),
    CompareRealJump(&'static str, String, bool),
    Call(String, usize),
    Return,
    ReturnNothing,
    Trap,
    PrintInteger,
    PrintReal,
    PrintText(String),
    PrintErrorText(String),
    PrintTextValue,
    TextValue(String),
    HostIo(HostIo),
    PrintNewline,
    NewArray,
    NewRealArray,
    Dup,
    ElementIndex,
    LoadElement,
    LoadRealElement,
    StoreElement,
    StoreRealElement,
    ArrayLength,
}

/// The stack machine code of one function (or of the main program).
#[derive(Clone, Debug, PartialEq)]
pub struct Procedure {
    pub name: String,
    pub parameter_count: usize,
    pub slot_count: usize,
    /// The variable name of each slot, in slot order.
    pub slot_names: Vec<String>,
    /// Whether each slot holds an array, in slot order.
    pub slot_arrays: Vec<bool>,
    pub slot_types: Vec<String>,
    pub return_type: String,
    pub returns: bool,
    pub max_depth: i64,
    pub comments: Vec<String>,
    pub code: Vec<Instruction>,
}

/// A lowered program: file comments, functions and the main procedure.
#[derive(Clone, Debug, PartialEq)]
pub struct LoweredProgram {
    pub comments: Vec<String>,
    pub functions: Vec<Procedure>,
    pub main: Procedure,
}

pub(super) fn require_platform_io(program: &LoweredProgram, target: &str) -> Result<()> {
    let unsupported = program
        .functions
        .iter()
        .chain(std::iter::once(&program.main))
        .flat_map(|procedure| &procedure.code)
        .any(|instruction| match instruction {
            Instruction::PrintErrorText(_) => {
                !matches!(target, "wat" | "jvm" | "cil")
                    && !super::machine_native_io::supports_error_text(target)
            }
            Instruction::PrintTextValue | Instruction::TextValue(_) | Instruction::HostIo(_) => {
                !super::machine_io::supports(target)
            }
            _ => false,
        });
    if unsupported {
        return Err(GrammarError::new(format!(
            "{target} has no machine runtime for host I/O"
        )));
    }
    Ok(())
}

type Result<T> = std::result::Result<T, GrammarError>;

fn unsupported(what: &str) -> GrammarError {
    GrammarError::new(format!("Machine targets cannot lower {what}"))
}

pub(super) fn is_relation(operator: &str) -> bool {
    matches!(
        operator,
        "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual"
    )
}

fn opposite(relation: &str) -> &'static str {
    match relation {
        "equal" => "notEqual",
        "notEqual" => "equal",
        "less" => "greaterOrEqual",
        "lessOrEqual" => "greater",
        "greater" => "lessOrEqual",
        _ => "less",
    }
}

fn relation(operator: &str) -> &'static str {
    match operator {
        "equal" => "equal",
        "notEqual" => "notEqual",
        "less" => "less",
        "lessOrEqual" => "lessOrEqual",
        "greater" => "greater",
        _ => "greaterOrEqual",
    }
}

fn arithmetic(operator: &str) -> Option<&'static str> {
    match operator {
        "add" => Some("add"),
        "subtract" => Some("subtract"),
        "multiply" => Some("multiply"),
        "divide" | "integerDivide" | "realDivide" => Some("divide"),
        "remainder" => Some("remainder"),
        _ => None,
    }
}

fn compound(operator: &str) -> Option<&'static str> {
    match operator {
        "+=" => Some("add"),
        "-=" => Some("subtract"),
        "*=" => Some("multiply"),
        "/=" => Some("divide"),
        "%=" => Some("remainder"),
        _ => None,
    }
}

fn is_array_value(value: &Node) -> bool {
    matches!(
        value.kind.as_str(),
        "ArrayLiteral" | "NewArray" | "ReadFileLines" | "ListDirectory" | "ProcessArguments"
    ) || value
        .str("type")
        .is_some_and(|kind| kind.starts_with("array"))
}

fn field<'a>(node: &'a Node, key: &str) -> Result<&'a Node> {
    node.node(key)
        .ok_or_else(|| unsupported(&format!("a {} without {key}", node.kind)))
}

struct Signature {
    returns: bool,
    kind: String,
    parameters: Vec<String>,
}

struct FunctionLowering<'a> {
    name: String,
    returns: bool,
    functions: &'a HashMap<String, Signature>,
    host_io: bool,
    target: &'a str,
    body: &'a Node,
    bindings: Option<HashMap<String, usize>>,
    used_bindings: Option<HashSet<String>>,
    slots: HashMap<String, usize>,
    parameter_count: usize,
    types: HashMap<String, String>,
    collection_types: HashMap<String, String>,
    branch_literals: Vec<(bool, usize)>,
    code: Vec<Instruction>,
    origins: Vec<(usize, crate::emission_map::Origins)>,
    loop_targets: Option<(String, Option<String>)>,
    labels: usize,
    depth: i64,
    max_depth: i64,
}

fn is_machine_array_type(kind: &str) -> bool {
    matches!(kind, "array" | "array<real>" | "array<text>")
}

impl<'a> FunctionLowering<'a> {
    fn new(
        name: &str,
        parameters: &[&Node],
        returns: bool,
        functions: &'a HashMap<String, Signature>,
        target: &'a str,
        body: &'a Node,
    ) -> Self {
        let mut slots = HashMap::new();
        for (index, parameter) in parameters.iter().enumerate() {
            slots.insert(parameter.str("name").unwrap_or_default().to_owned(), index);
        }
        FunctionLowering {
            name: name.to_owned(),
            returns,
            functions,
            host_io: super::machine_io::supports(target),
            target,
            body,
            bindings: None,
            used_bindings: None,
            parameter_count: parameters.len(),
            slots,
            collection_types: HashMap::new(),
            branch_literals: Vec::new(),
            types: parameters
                .iter()
                .map(|p| {
                    (
                        p.str("name").unwrap_or_default().to_owned(),
                        p.str("type").unwrap_or("integer").to_owned(),
                    )
                })
                .collect(),
            code: Vec::new(),
            labels: 0,
            depth: 0,
            max_depth: 0,
            origins: Vec::new(),
            loop_targets: None,
        }
    }

    fn emit(&mut self, instruction: Instruction) {
        let origins = crate::emission_map::current();
        if !origins.is_empty() {
            self.origins.push((self.code.len(), origins));
        }
        let effect = match &instruction {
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
            Instruction::CompareJump(..) | Instruction::CompareRealJump(..) => -2,
            Instruction::StoreElement | Instruction::StoreRealElement => -3,
            Instruction::HostIo(op) => 1 - op.parameters() as i64,
            Instruction::Call(callee, count) => {
                let returns = self
                    .functions
                    .get(callee)
                    .is_some_and(|signature| signature.returns);
                1 - *count as i64 - if returns { 0 } else { 1 }
            }
            _ => 0,
        };
        self.code.push(instruction);
        self.depth += effect;
        self.max_depth = self.max_depth.max(self.depth);
    }

    fn label(&mut self) -> String {
        self.labels += 1;
        format!("L{}", self.labels)
    }

    fn slot(&mut self, name: &str) -> usize {
        let next = self.slots.len();
        *self.slots.entry(name.to_owned()).or_insert(next)
    }

    fn known(&self, name: &str) -> Result<usize> {
        self.slots
            .get(name)
            .copied()
            .ok_or_else(|| GrammarError::new(format!("\"{name}\" is used before it is declared")))
    }

    fn block(&mut self, node: &Node) -> Result<()> {
        for statement in node.nodes("statements") {
            self.statement(statement)?;
        }
        Ok(())
    }

    fn statement(&mut self, node: &Node) -> Result<()> {
        let _origin = crate::emission_map::active(node);
        match node.kind.as_str() {
            "Comment" => {
                for line in node.str("text").unwrap_or_default().split('\n') {
                    self.emit(Instruction::Comment(line.to_owned()));
                }
            }
            // Machine code has no layout to keep.
            "Blank" => {}
            "Declaration" => {
                let value = field(node, "value")?;
                let name = node.str("name").unwrap_or_default();
                let kind = node.str("type").unwrap_or("integer");
                self.value_as(value, kind == "real")?;
                self.types.insert(name.to_owned(), kind.to_owned());
                let slot = self.slot(name);
                self.emit(Instruction::Store(slot));
            }
            "Assignment" => self.assignment(node)?,
            "IndexAssignment" => {
                let slot = self.known(node.str("name").unwrap_or_default())?;
                self.emit(Instruction::Load(slot));
                self.value(field(node, "index")?)?;
                self.emit(Instruction::ElementIndex);
                let real = self
                    .types
                    .get(node.str("name").unwrap_or_default())
                    .is_some_and(|kind| kind == "array<real>");
                self.value_as(field(node, "value")?, real)?;
                self.emit(if real {
                    Instruction::StoreRealElement
                } else {
                    Instruction::StoreElement
                });
            }
            "If" => {
                let otherwise = self.label();
                let done = self.label();
                self.when_false(field(node, "condition")?, &otherwise)?;
                self.block(field(node, "then")?)?;
                self.emit(Instruction::Jump(done.clone()));
                self.emit(Instruction::Label(otherwise));
                if let Some(otherwise) = node.node("otherwise") {
                    if otherwise.is("Block") {
                        self.block(otherwise)?;
                    } else {
                        self.statement(otherwise)?;
                    }
                }
                self.emit(Instruction::Label(done));
            }
            "While" => {
                let top = self.label();
                let done = self.label();
                self.emit(Instruction::Label(top.clone()));
                self.when_false(field(node, "condition")?, &done)?;
                self.loop_body(field(node, "body")?, &done, Some(&top))?;
                self.emit(Instruction::Jump(top));
                self.emit(Instruction::Label(done));
            }
            "CountingLoop" => self.counting_loop(node)?,
            "LoopControl" => self.loop_control(node)?,
            "Return" => match node.node("value") {
                Some(value) => {
                    let real = self
                        .functions
                        .get(&self.name)
                        .is_some_and(|signature| signature.kind == "real");
                    self.typed_operand(value, real)?;
                    self.emit(Instruction::Return);
                }
                None => self.emit(Instruction::ReturnNothing),
            },
            "Print" => self.print(node)?,
            "PrintError" => {
                let value = field(node, "value")?;
                if !value.is("Text") {
                    return Err(unsupported("printing a nonliteral value to standard error"));
                }
                let mut text = value.str("value").unwrap_or_default().to_owned();
                if node.flag("newline").unwrap_or(false) {
                    text.push('\n');
                }
                self.emit(Instruction::PrintErrorText(text));
            }
            "Evaluate" => {
                let expression = field(node, "expression")?;
                self.typed_operand(expression, false)?;
                if !expression.is("Call") || self.returns_value(expression) {
                    self.emit(if is_array_value(expression) {
                        Instruction::PopArray
                    } else {
                        Instruction::Pop
                    });
                }
            }
            kind => return Err(unsupported(&format!("the {kind} statement"))),
        }
        Ok(())
    }

    fn loop_body(&mut self, body: &Node, exit: &str, restart: Option<&str>) -> Result<()> {
        let previous = self
            .loop_targets
            .replace((exit.to_owned(), restart.map(str::to_owned)));
        let result = self.block(body);
        self.loop_targets = previous;
        result
    }

    fn loop_control(&mut self, node: &Node) -> Result<()> {
        let action = node.str("action").unwrap_or_default();
        let target = self
            .loop_targets
            .as_ref()
            .and_then(|(exit, restart)| match action {
                "break" => Some(exit),
                "continue" => restart.as_ref(),
                _ => None,
            });
        let Some(target) = target else {
            return Err(unsupported(&format!(
                "the {action} statement outside a supported loop"
            )));
        };
        self.emit(Instruction::Jump(target.clone()));
        Ok(())
    }

    fn assignment(&mut self, node: &Node) -> Result<()> {
        let slot = self.known(node.str("name").unwrap_or_default())?;
        let operator = node.str("operator").unwrap_or("undefined");
        let real = self
            .types
            .get(node.str("name").unwrap_or_default())
            .is_some_and(|kind| kind == "real");
        if operator == "=" {
            self.value_as(field(node, "value")?, real)?;
        } else if let Some(operation) = compound(operator) {
            self.emit(Instruction::Load(slot));
            self.value_as(field(node, "value")?, real)?;
            self.emit(if real {
                Instruction::RealArithmetic(operation)
            } else {
                Instruction::Arithmetic(operation)
            });
        } else {
            return Err(unsupported(&format!("the {operator} assignment")));
        }
        self.emit(Instruction::Store(slot));
        Ok(())
    }

    /// `[a, b]` is a new array of two zeros whose elements become a and b.
    fn array_literal(&mut self, node: &Node, kind: Option<&str>) -> Result<()> {
        let real = kind == Some("array<real>");
        let elements = node.nodes("elements");
        self.emit(Instruction::Push(elements.len() as f64));
        self.emit(if real {
            Instruction::PushReal(0.0)
        } else if self.target == "wat" && kind == Some("array<text>") {
            Instruction::TextValue(String::new())
        } else {
            Instruction::Push(0.0)
        });
        self.emit(if real {
            Instruction::NewRealArray
        } else {
            Instruction::NewArray
        });
        for (index, element) in elements.into_iter().enumerate() {
            self.emit(Instruction::Dup);
            self.emit(Instruction::Push(index as f64));
            self.emit(Instruction::ElementIndex);
            self.value_as(element, real)?;
            self.emit(if real {
                Instruction::StoreRealElement
            } else {
                Instruction::StoreElement
            });
        }
        Ok(())
    }

    fn counting_loop(&mut self, node: &Node) -> Result<()> {
        let variable = node.str("variable").unwrap_or_default();
        let slot = self.slot(variable);
        let start = field(node, "start")?;
        let end = field(node, "end")?;
        let step = node.node("step");
        let body = field(node, "body")?;
        let (cursor, stride) = if let Some(step) = step {
            if !safe_range(start, end, step) {
                return Err(unsupported(
                    "stepped ranges without literal safe integer controls and a nonzero stride",
                ));
            }
            (
                self.range_cursor(node, variable, slot)?,
                step.number("value").unwrap_or_default(),
            )
        } else {
            (slot, 1.0)
        };
        let top = self.label();
        let done = self.label();
        let restart = current_loop_continue(body).is_some().then(|| self.label());
        if restart.is_some() && step.is_none() {
            self.check_counting_restart(node, body, variable, slot)?;
        }
        self.value(start)?;
        self.emit(Instruction::Store(cursor));
        self.emit(Instruction::Label(top.clone()));
        self.emit(Instruction::Load(cursor));
        self.value(end)?;
        let relation = if stride < 0.0 {
            "lessOrEqual"
        } else {
            "greaterOrEqual"
        };
        self.emit(Instruction::CompareJump(relation, done.clone()));
        if step.is_some() {
            self.emit(Instruction::Load(cursor));
            self.emit(Instruction::Store(slot));
        }
        self.loop_body(body, &done, restart.as_deref())?;
        if let Some(restart) = restart {
            self.emit(Instruction::Label(restart));
        }
        self.emit(Instruction::Load(cursor));
        self.emit(Instruction::Push(stride));
        self.emit(Instruction::Arithmetic("add"));
        self.emit(Instruction::Store(cursor));
        self.emit(Instruction::Jump(top));
        self.emit(Instruction::Label(done));
        Ok(())
    }

    fn check_counting_restart(
        &mut self,
        node: &Node,
        body: &Node,
        variable: &str,
        slot: usize,
    ) -> Result<()> {
        let bounds_are_safe = safe_range(field(node, "start")?, field(node, "end")?, &number(1.0));
        let mut assigns_term = false;
        walk(body, |statement| {
            assigns_term |= (statement.is("Assignment") || statement.is("Declaration"))
                && statement.str("name") == Some(variable);
        });
        if !bounds_are_safe || !self.has_local_range_variable(node, variable, slot) || assigns_term
        {
            return Err(unsupported(
                "continue with nonliteral bounds or a shared or changed counting variable",
            ));
        }
        Ok(())
    }

    fn has_local_range_variable(&mut self, node: &Node, variable: &str, slot: usize) -> bool {
        let bindings = self
            .bindings
            .get_or_insert_with(|| slot_mentions(self.body));
        slot >= self.parameter_count && bindings.get(variable) == slot_mentions(node).get(variable)
    }

    fn range_cursor(&mut self, node: &Node, variable: &str, slot: usize) -> Result<usize> {
        if !self.has_local_range_variable(node, variable, slot) {
            return Err(unsupported(
                "stepped ranges with an iteration variable shared outside the loop",
            ));
        }
        Ok(self.private_slot("machineRangeCursor", "integer"))
    }

    fn private_slot(&mut self, prefix: &str, kind: &str) -> usize {
        self.bindings
            .get_or_insert_with(|| slot_mentions(self.body));
        let used = self.used_bindings.get_or_insert_with(|| {
            self.bindings
                .iter()
                .flat_map(|bindings| bindings.keys())
                .chain(self.slots.keys())
                .map(|name| neutral_name(name))
                .collect()
        });
        let mut suffix = self.slots.len();
        let cursor = loop {
            let name = format!("{prefix}{suffix}");
            if used.insert(neutral_name(&name)) {
                break name;
            }
            suffix += 1;
        };
        self.types.insert(cursor.clone(), kind.to_owned());
        self.slot(&cursor)
    }

    fn print(&mut self, node: &Node) -> Result<()> {
        let value = field(node, "value")?;
        let parts = if value.is("Interpolation") {
            value.nodes("parts")
        } else {
            vec![value]
        };
        for part in parts {
            if part.is("Text") {
                let text = part.str("value").unwrap_or_default();
                if self.host_io && text.contains('\0') {
                    self.emit(Instruction::TextValue(text.to_owned()));
                    self.emit(Instruction::PrintTextValue);
                } else if !text.is_empty() {
                    self.emit(Instruction::PrintText(text.to_owned()));
                }
            } else if matches!(part.str("type"), Some("integer" | "real")) {
                self.value(part)?;
                self.emit(if part.str("type") == Some("real") {
                    Instruction::PrintReal
                } else {
                    Instruction::PrintInteger
                });
            } else if self.host_io && matches!(part.str("type"), Some("text" | "boolean")) {
                self.value(part)?;
                if part.str("type") == Some("boolean") {
                    self.emit(Instruction::HostIo(HostIo::ShowBoolean));
                }
                self.emit(Instruction::PrintTextValue);
            } else {
                let kind = part.str("type").unwrap_or("untyped");
                return Err(unsupported(&format!("printing a {kind} value")));
            }
        }
        if node.flag("newline").unwrap_or(false) {
            self.emit(Instruction::PrintNewline);
        }
        Ok(())
    }

    fn returns_value(&self, call: &Node) -> bool {
        call.str("callee")
            .and_then(|callee| self.functions.get(callee))
            .is_some_and(|signature| signature.returns)
    }

    fn value_as(&mut self, node: &Node, real: bool) -> Result<()> {
        if real && node.is("Number") {
            self.emit(Instruction::PushReal(
                approximate_number(node).unwrap_or_default(),
            ));
            return Ok(());
        }
        self.value(node)?;
        if real && node.str("type") != Some("real") {
            self.emit(Instruction::ToReal);
        }
        Ok(())
    }

    fn host_value(&mut self, node: &Node) -> Result<()> {
        match node.kind.as_str() {
            "Text" => self.emit(Instruction::TextValue(
                node.str("value").unwrap_or_default().into(),
            )),
            "Interpolation" => {
                let parts = node.nodes("parts");
                if let Some((first, rest)) = parts.split_first() {
                    self.text_part(first)?;
                    for part in rest {
                        self.text_part(part)?;
                        self.emit(Instruction::HostIo(HostIo::JoinText));
                    }
                } else {
                    self.emit(Instruction::TextValue(String::new()));
                }
            }
            "ProcessArguments" => {
                let flag = node.flag("includeProgram").unwrap_or(false);
                self.emit(Instruction::Push(f64::from(u8::from(flag))));
                self.emit(Instruction::HostIo(HostIo::ProcessArguments));
            }
            kind => {
                let operation = HostIo::for_target(kind, self.target)
                    .or_else(|| {
                        HostIo::machine_value(node, self.target, &mut self.collection_types)
                    })
                    .ok_or_else(|| unsupported(&format!("a {kind} value")))?;
                let arguments = node.nodes("arguments");
                if operation == HostIo::WriteFileBytes
                    && !matches!(
                        arguments.get(1).and_then(|argument| argument.str("type")),
                        Some("array" | "array<integer>")
                    )
                {
                    return Err(unsupported("writing a file from a non-integer byte array"));
                }
                for argument in arguments {
                    self.value(argument)?;
                }
                self.emit(Instruction::HostIo(operation));
            }
        }
        Ok(())
    }

    fn text_part(&mut self, part: &Node) -> Result<()> {
        self.value(part)?;
        match part.str("type") {
            Some("integer") => self.emit(Instruction::HostIo(HostIo::ShowInteger)),
            Some("text") => {}
            None if part.is("Number") => self.emit(Instruction::HostIo(HostIo::ShowInteger)),
            _ if part.is("Text") => {}
            kind => {
                return Err(unsupported(&format!(
                    "combining a {} value with text",
                    kind.unwrap_or("untyped")
                )));
            }
        }
        Ok(())
    }

    /// Push a value on the machine stack.
    fn value(&mut self, node: &Node) -> Result<()> {
        match node.kind.as_str() {
            "Number" => {
                let value = approximate_number(node).unwrap_or_default();
                self.emit(if node.str("type") == Some("real") {
                    Instruction::PushReal(value)
                } else {
                    Instruction::Push(value)
                });
            }
            "Boolean" => {
                let value = if node.flag("value").unwrap_or(false) {
                    1.0
                } else {
                    0.0
                };
                self.emit(Instruction::Push(value));
            }
            "Name" => {
                let slot = self.known(node.str("name").unwrap_or_default())?;
                self.emit(Instruction::Load(slot));
            }
            "Call" => {
                let callee = node.str("callee").unwrap_or_default();
                let Some(signature) = self.functions.get(callee) else {
                    return Err(unsupported(&format!(
                        "a call to the unknown function \"{callee}\""
                    )));
                };
                let arguments = node.nodes("arguments");
                if supports_machine_array_parameters(self.target) {
                    for (index, kind) in signature.parameters.iter().enumerate() {
                        if is_machine_array_type(kind)
                            && arguments.get(index).is_none_or(|argument| {
                                argument.str("type") != Some(kind.as_str())
                                    && !(argument.is("ArrayLiteral")
                                        && argument.nodes("elements").is_empty())
                            })
                        {
                            return Err(unsupported(&format!(
                                "argument {} of \"{callee}\" as {kind}",
                                index + 1
                            )));
                        }
                    }
                }
                for (index, argument) in arguments.iter().enumerate() {
                    let kind = signature.parameters.get(index).map(String::as_str);
                    if supports_machine_array_parameters(self.target)
                        && matches!(kind, Some("array<real>" | "array<text>"))
                        && argument.is("ArrayLiteral")
                        && argument.nodes("elements").is_empty()
                    {
                        self.array_literal(argument, kind)?;
                    } else if kind == Some("boolean") {
                        self.typed_operand(argument, false)?;
                    } else {
                        self.value_as(argument, kind == Some("real"))?;
                    }
                }
                self.emit(Instruction::Call(callee.to_owned(), arguments.len()));
            }
            "Unary" => {
                if node.str("operator") == Some("negate") {
                    self.value(field(node, "operand")?)?;
                    self.emit(if node.str("type") == Some("real") {
                        Instruction::RealNegate
                    } else {
                        Instruction::Negate
                    });
                } else if node.str("operator") == Some("not") {
                    self.boolean_value(node)?;
                } else {
                    let operator = node.str("operator").unwrap_or_default();
                    return Err(unsupported(&format!("the unary operator \"{operator}\"")));
                }
            }
            "Binary"
                if self.host_io
                    && node.str("operator") == Some("add")
                    && node.str("type") == Some("text") =>
            {
                self.text_part(field(node, "left")?)?;
                self.text_part(field(node, "right")?)?;
                self.emit(Instruction::HostIo(HostIo::JoinText));
            }
            "Binary" => {
                let operator = node.str("operator").unwrap_or_default();
                if operator == "power" {
                    let left = field(node, "left")?;
                    let right = field(node, "right")?;
                    if !matches!(left.str("type"), Some("integer" | "real")) {
                        return Err(unsupported("the binary operator \"power\""));
                    }
                    let Some(exponent) = super::stepped_range::integer_literal(right)
                        .filter(|n| *n >= 0 && right.str("type") == Some("integer"))
                    else {
                        if !self.host_io
                            || node.str("type") != Some("real")
                            || !matches!(right.str("type"), Some("integer" | "real"))
                        {
                            return Err(unsupported("the binary operator \"power\""));
                        }
                        self.value(left)?;
                        self.value(right)?;
                        if right.str("type") == Some("integer") {
                            self.emit(Instruction::ToReal);
                        }
                        self.emit(Instruction::HostIo(HostIo::power(
                            left.str("type") == Some("integer"),
                            self.target,
                        )));
                        return Ok(());
                    };
                    self.value(left)?;
                    let kind = left.str("type").unwrap_or("integer");
                    let base = self.private_slot("machinePower", kind);
                    let result = self.private_slot("machineFactor", kind);
                    for instruction in power_code(base, result, exponent, kind == "real") {
                        self.emit(instruction);
                    }
                } else if let Some(operation) = arithmetic(operator) {
                    let real = node.str("type") == Some("real");
                    self.value_as(field(node, "left")?, real)?;
                    self.value_as(field(node, "right")?, real)?;
                    self.emit(if real {
                        Instruction::RealArithmetic(operation)
                    } else {
                        Instruction::Arithmetic(operation)
                    });
                } else if is_relation(operator) || matches!(operator, "and" | "or") {
                    self.boolean_value(node)?;
                } else {
                    // Branching on an unknown operator would evaluate this same node again.
                    return Err(unsupported(&format!("the binary operator \"{operator}\"")));
                }
            }
            "ArrayLiteral" => self.array_literal(node, node.str("type"))?,
            "NewArray" => {
                self.value(field(node, "length")?)?;
                let real = node.str("type") == Some("array<real>");
                self.value_as(field(node, "fill")?, real)?;
                self.emit(if real {
                    Instruction::NewRealArray
                } else {
                    Instruction::NewArray
                });
            }
            "ToReal" => self.value_as(field(node, "operand")?, true)?,
            "Index" => {
                self.value(field(node, "array")?)?;
                self.value(field(node, "index")?)?;
                self.emit(Instruction::ElementIndex);
                self.emit(if node.str("type") == Some("real") {
                    Instruction::LoadRealElement
                } else {
                    Instruction::LoadElement
                });
            }
            "Length" => {
                self.value(field(node, "array")?)?;
                self.emit(Instruction::ArrayLength);
            }
            _ if self.host_io => self.host_value(node)?,
            kind => return Err(unsupported(&format!("a {kind} value"))),
        }
        Ok(())
    }

    /// A condition used as a value becomes 1 or 0.
    fn boolean_value(&mut self, node: &Node) -> Result<()> {
        let otherwise = self.label();
        let done = self.label();
        self.when_false(node, &otherwise)?;
        self.emit(Instruction::Push(1.0));
        self.emit(Instruction::Jump(done.clone()));
        self.emit(Instruction::Label(otherwise));
        self.depth -= 1;
        self.emit(Instruction::Push(0.0));
        self.emit(Instruction::Label(done));
        Ok(())
    }

    /// Jump to the label when the condition is false; fall through otherwise.
    fn when_false(&mut self, node: &Node, target: &str) -> Result<()> {
        self.branch(node, target, false)
    }

    // Comparisons, returns and discarded values have no typed destination.
    // A plain zero in a comparison is the implicit truth test for a flag.
    // An explicit Boolean operand gets an immutable local in the reserved
    // machine namespace so flag == false remains distinct from !flag.
    fn typed_operand(&mut self, node: &Node, real: bool) -> Result<()> {
        if !node.is("Boolean") {
            return self.value_as(node, real);
        }
        let value = node.flag("value").unwrap_or(false);
        let slot =
            if let Some((_, slot)) = self.branch_literals.iter().find(|(flag, _)| *flag == value) {
                *slot
            } else {
                let slot = self.private_slot("utid_bool", "boolean");
                self.branch_literals.push((value, slot));
                slot
            };
        self.emit(Instruction::Load(slot));
        Ok(())
    }

    fn branch(&mut self, node: &Node, target: &str, jump_when: bool) -> Result<()> {
        let operator = node.str("operator").unwrap_or_default();
        if node.is("Binary") && is_relation(operator) {
            let left = field(node, "left")?;
            let right = field(node, "right")?;
            if left.str("type") == Some("text") || right.str("type") == Some("text") {
                if !matches!(operator, "equal" | "notEqual") {
                    return Err(unsupported("ordering text"));
                }
                if left.str("type") != right.str("type") {
                    return Err(unsupported("comparing text with another type"));
                }
            }
            let real = [left, right]
                .iter()
                .any(|side| side.str("type") == Some("real"));
            self.typed_operand(left, real)?;
            self.typed_operand(right, real)?;
            if real {
                self.emit(Instruction::CompareRealJump(
                    relation(operator),
                    target.to_owned(),
                    jump_when,
                ));
            } else {
                let chosen = if jump_when {
                    relation(operator)
                } else {
                    opposite(operator)
                };
                self.emit(Instruction::CompareJump(chosen, target.to_owned()));
            }
        } else if node.is("Unary") && operator == "not" {
            self.branch(field(node, "operand")?, target, !jump_when)?;
        } else if node.is("Binary") && (operator == "and" || operator == "or") {
            // "a and b" is false when either part is false; "a or b" is true
            // when either part is true. Otherwise the second part decides.
            let short_circuit = (operator == "and") != jump_when;
            if short_circuit {
                self.branch(field(node, "left")?, target, jump_when)?;
                self.branch(field(node, "right")?, target, jump_when)?;
            } else {
                let skip = self.label();
                self.branch(field(node, "left")?, &skip, !jump_when)?;
                self.branch(field(node, "right")?, target, jump_when)?;
                self.emit(Instruction::Label(skip));
            }
        } else {
            self.typed_operand(node, false)?;
            if self.host_io && node.str("type") == Some("text") {
                self.emit(Instruction::TextValue(String::new()));
            } else {
                self.emit(Instruction::Push(0.0));
            }
            let chosen = if jump_when { "notEqual" } else { "equal" };
            self.emit(Instruction::CompareJump(chosen, target.to_owned()));
        }
        Ok(())
    }

    fn finish(mut self, comments: Vec<String>) -> Procedure {
        if self.target == "wat"
            && self.name == "main"
            && self.code.last() == Some(&Instruction::Return)
            && !self.code.contains(&Instruction::ReturnNothing)
        {
            self.returns = true;
        }
        // Lifting removes the implicit epilogue. Emit it separately even when
        // the source ends with an explicit bare return, including in main.
        if !self.returns {
            self.emit(Instruction::ReturnNothing);
        }
        if !self.branch_literals.is_empty() {
            for (index, _) in &mut self.origins {
                *index += 2 * self.branch_literals.len();
            }
            let prologue = self.branch_literals.into_iter().flat_map(|(value, slot)| {
                [
                    Instruction::Push(if value { 1.0 } else { 0.0 }),
                    Instruction::Store(slot),
                ]
            });
            self.code.splice(..0, prologue);
        }
        let mut named: Vec<(usize, String)> = self
            .slots
            .into_iter()
            .map(|(name, slot)| (slot, name))
            .collect();
        named.sort();
        let slot_names: Vec<String> = named.into_iter().map(|(_, name)| name).collect();
        let slot_types: Vec<_> = slot_names
            .iter()
            .map(|name| {
                self.types
                    .get(name)
                    .map_or("integer", String::as_str)
                    .to_owned()
            })
            .collect();
        let slot_arrays = slot_types
            .iter()
            .map(|kind| kind.starts_with("array"))
            .collect();
        let return_type = self
            .functions
            .get(&self.name)
            .map(|signature| signature.kind.clone())
            .unwrap_or_default();
        crate::emission_map::register_instructions(&self.code, self.origins);
        Procedure {
            name: self.name,
            parameter_count: self.parameter_count,
            slot_count: slot_names.len(),
            slot_names,
            slot_arrays,
            slot_types,
            return_type,
            returns: self.returns,
            max_depth: self.max_depth,
            comments,
            code: self.code,
        }
    }
}

/// Lower a typed meta program (after the context rules) to stack machine
/// code.
pub fn lower_program(program: &Node) -> Result<LoweredProgram> {
    lower_for_target(program, "")
}

pub(super) fn lower_for_target(program: &Node, target: &str) -> Result<LoweredProgram> {
    let host_io = super::machine_io::supports(target);
    let items = program.nodes("functions");
    let functions: HashMap<String, Signature> = items
        .iter()
        .map(|item| {
            let returns = item
                .str("returnType")
                .is_some_and(|kind| !kind.is_empty() && kind != "nothing");
            (
                item.str("name").unwrap_or_default().to_owned(),
                Signature {
                    returns,
                    kind: item.str("returnType").unwrap_or_default().to_owned(),
                    parameters: item
                        .nodes("parameters")
                        .iter()
                        .map(|parameter| parameter.str("type").unwrap_or("integer").to_owned())
                        .collect(),
                },
            )
        })
        .collect();
    for item in &items {
        if item.str("returnType").is_some_and(|kind| {
            kind.starts_with("array")
                && !(supports_machine_array_parameters(target) && is_machine_array_type(kind))
        }) {
            return Err(unsupported(&format!(
                "the array returned by \"{}\"",
                item.str("name").unwrap_or_default()
            )));
        }
        for parameter in item.nodes("parameters") {
            if let Some(kind) = parameter.str("type")
                && !kind.is_empty()
                && !matches!(kind, "integer" | "real" | "boolean")
                && !(host_io
                    && matches!(
                        kind,
                        "text" | "tcp-stream" | "tcp-listener" | "thread-handle"
                    ))
                && !(supports_machine_array_parameters(target) && is_machine_array_type(kind))
            {
                return Err(unsupported(&format!(
                    "the {kind} parameter \"{}\"",
                    parameter.str("name").unwrap_or_default()
                )));
            }
        }
    }
    let mut lowered = Vec::new();
    for item in &items {
        let name = item.str("name").unwrap_or_default();
        let returns = functions
            .get(name)
            .is_some_and(|signature| signature.returns);
        let body = field(item, "body")?;
        let mut lowering = FunctionLowering::new(
            name,
            &item.nodes("parameters"),
            returns,
            &functions,
            target,
            body,
        );
        lowering.block(body)?;
        lowered.push(lowering.finish(crate::emission_map::comment_texts(item, "comments")));
    }
    let body = field(program, "main")?;
    let returns = target == "wat" && body.str("returnType") == Some("integer");
    let mut main = FunctionLowering::new("main", &[], returns, &functions, target, body);
    main.block(body)?;
    Ok(LoweredProgram {
        comments: crate::emission_map::comment_texts(program, "comments"),
        functions: lowered,
        main: main.finish(crate::emission_map::comment_texts(program, "mainComments")),
    })
}

// Keep the original base immutable. Each bit squares the running result
// and a set bit multiplies it once more by the base.
pub(super) fn power_code(
    base: usize,
    result: usize,
    exponent: i64,
    real: bool,
) -> Vec<Instruction> {
    use Instruction::{Arithmetic, Load, RealArithmetic, Store};
    let multiply = if real {
        RealArithmetic("multiply")
    } else {
        Arithmetic("multiply")
    };
    // Always consume the base, even when the power is the constant one.
    let initial = match (exponent, real) {
        (0, true) => Instruction::PushReal(1.0),
        (0, false) => Instruction::Push(1.0),
        _ => Load(base),
    };
    let mut code = vec![Store(base), initial, Store(result)];
    for bit in format!("{exponent:b}").bytes().skip(1) {
        code.extend([Load(result), Load(result), multiply.clone()]);
        if bit == b'1' {
            code.extend([Load(base), multiply.clone()]);
        }
        code.push(Store(result));
    }
    code.push(Load(result));
    code
}
