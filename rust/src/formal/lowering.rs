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
//! Integers are 64-bit. Text exists only as literal parts of printed values,
//! so every program that prints text, integers and their interpolations and
//! computes with integer functions, loops and conditions can be lowered.
//! Arrays of integers live in local slots; an array literal is a new array
//! of zeros whose elements are stored one by one.

use std::collections::HashMap;

use crate::meta::GrammarError;
use crate::meta::Node;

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
    PrintInteger,
    PrintReal,
    PrintText(String),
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
    pub returns_real: bool,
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

type Result<T> = std::result::Result<T, GrammarError>;

fn unsupported(what: &str) -> GrammarError {
    GrammarError::new(format!("Machine targets cannot lower {what}"))
}

fn is_relation(operator: &str) -> bool {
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
    slots: HashMap<String, usize>,
    parameter_count: usize,
    types: HashMap<String, String>,
    code: Vec<Instruction>,
    origins: Vec<(usize, crate::emission_map::Origins)>,
    labels: usize,
    depth: i64,
    max_depth: i64,
}

impl<'a> FunctionLowering<'a> {
    fn new(
        name: &str,
        parameters: &[&Node],
        returns: bool,
        functions: &'a HashMap<String, Signature>,
    ) -> Self {
        let mut slots = HashMap::new();
        for (index, parameter) in parameters.iter().enumerate() {
            slots.insert(parameter.str("name").unwrap_or_default().to_owned(), index);
        }
        FunctionLowering {
            name: name.to_owned(),
            returns,
            functions,
            parameter_count: parameters.len(),
            slots,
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
            | Instruction::Dup => 1,
            Instruction::Store(_)
            | Instruction::Pop
            | Instruction::Arithmetic(_)
            | Instruction::RealArithmetic(_)
            | Instruction::Return
            | Instruction::PrintInteger
            | Instruction::PrintReal
            | Instruction::NewArray
            | Instruction::NewRealArray
            | Instruction::LoadElement
            | Instruction::LoadRealElement => -1,
            Instruction::CompareJump(..) | Instruction::CompareRealJump(..) => -2,
            Instruction::StoreElement | Instruction::StoreRealElement => -3,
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
                self.block(field(node, "body")?)?;
                self.emit(Instruction::Jump(top));
                self.emit(Instruction::Label(done));
            }
            "CountingLoop" => self.counting_loop(node)?,
            "Return" => match node.node("value") {
                Some(value) => {
                    let real = self
                        .functions
                        .get(&self.name)
                        .is_some_and(|signature| signature.kind == "real");
                    self.value_as(value, real)?;
                    self.emit(Instruction::Return);
                }
                None => self.emit(Instruction::ReturnNothing),
            },
            "Print" => self.print(node)?,
            "Evaluate" => {
                let expression = field(node, "expression")?;
                self.value(expression)?;
                if !expression.is("Call") || self.returns_value(expression) {
                    self.emit(Instruction::Pop);
                }
            }
            kind => return Err(unsupported(&format!("the {kind} statement"))),
        }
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
    fn array_literal(&mut self, node: &Node) -> Result<()> {
        let elements = node.nodes("elements");
        self.emit(Instruction::Push(elements.len() as f64));
        let real = node.str("type") == Some("array<real>");
        self.emit(if real {
            Instruction::PushReal(0.0)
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
        let slot = self.slot(node.str("variable").unwrap_or_default());
        let top = self.label();
        let done = self.label();
        self.value(field(node, "start")?)?;
        self.emit(Instruction::Store(slot));
        self.emit(Instruction::Label(top.clone()));
        self.emit(Instruction::Load(slot));
        self.value(field(node, "end")?)?;
        self.emit(Instruction::CompareJump("greaterOrEqual", done.clone()));
        self.block(field(node, "body")?)?;
        self.emit(Instruction::Load(slot));
        self.emit(Instruction::Push(1.0));
        self.emit(Instruction::Arithmetic("add"));
        self.emit(Instruction::Store(slot));
        self.emit(Instruction::Jump(top));
        self.emit(Instruction::Label(done));
        Ok(())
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
                if !text.is_empty() {
                    self.emit(Instruction::PrintText(text.to_owned()));
                }
            } else if matches!(part.str("type"), Some("integer" | "real")) {
                self.value(part)?;
                self.emit(if part.str("type") == Some("real") {
                    Instruction::PrintReal
                } else {
                    Instruction::PrintInteger
                });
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
            self.emit(Instruction::PushReal(node.number("value").unwrap_or(0.0)));
            return Ok(());
        }
        self.value(node)?;
        if real && node.str("type") != Some("real") {
            self.emit(Instruction::ToReal);
        }
        Ok(())
    }

    fn value(&mut self, node: &Node) -> Result<()> {
        match node.kind.as_str() {
            "Number" => {
                let value = node.number("value").unwrap_or(0.0);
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
                let real_parameters: Vec<_> = signature
                    .parameters
                    .iter()
                    .map(|kind| kind == "real")
                    .collect();
                let arguments = node.nodes("arguments");
                for (index, argument) in arguments.iter().enumerate() {
                    self.value_as(argument, real_parameters.get(index) == Some(&true))?;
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
                } else {
                    self.boolean_value(node)?;
                }
            }
            "Binary" => match arithmetic(node.str("operator").unwrap_or_default()) {
                Some(operation) => {
                    let real = node.str("type") == Some("real");
                    self.value_as(field(node, "left")?, real)?;
                    self.value_as(field(node, "right")?, real)?;
                    self.emit(if real {
                        Instruction::RealArithmetic(operation)
                    } else {
                        Instruction::Arithmetic(operation)
                    });
                }
                None => self.boolean_value(node)?,
            },
            "ArrayLiteral" => self.array_literal(node)?,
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

    fn branch(&mut self, node: &Node, target: &str, jump_when: bool) -> Result<()> {
        let operator = node.str("operator").unwrap_or_default();
        if node.is("Binary") && is_relation(operator) {
            let left = field(node, "left")?;
            let right = field(node, "right")?;
            let real = [left, right]
                .iter()
                .any(|side| side.str("type") == Some("real"));
            self.value_as(left, real)?;
            self.value_as(right, real)?;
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
            self.value(node)?;
            self.emit(Instruction::Push(0.0));
            let chosen = if jump_when { "notEqual" } else { "equal" };
            self.emit(Instruction::CompareJump(chosen, target.to_owned()));
        }
        Ok(())
    }

    fn finish(mut self, comments: Vec<String>) -> Procedure {
        if !self.returns && self.code.last() != Some(&Instruction::ReturnNothing) {
            self.emit(Instruction::ReturnNothing);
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
        let returns_real = self
            .functions
            .get(&self.name)
            .is_some_and(|signature| signature.kind == "real");
        crate::emission_map::register_instructions(&self.code, self.origins);
        Procedure {
            name: self.name,
            parameter_count: self.parameter_count,
            slot_count: slot_names.len(),
            slot_names,
            slot_arrays,
            slot_types,
            returns_real,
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
        if item
            .str("returnType")
            .is_some_and(|kind| kind.starts_with("array"))
        {
            return Err(unsupported(&format!(
                "the array returned by \"{}\"",
                item.str("name").unwrap_or_default()
            )));
        }
        for parameter in item.nodes("parameters") {
            if let Some(kind) = parameter.str("type")
                && !kind.is_empty()
                && !matches!(kind, "integer" | "real")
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
        let mut lowering =
            FunctionLowering::new(name, &item.nodes("parameters"), returns, &functions);
        lowering.block(field(item, "body")?)?;
        lowered.push(lowering.finish(crate::emission_map::comment_texts(item, "comments")));
    }
    let mut main = FunctionLowering::new("main", &[], false, &functions);
    main.block(field(program, "main")?)?;
    Ok(LoweredProgram {
        comments: crate::emission_map::comment_texts(program, "comments"),
        functions: lowered,
        main: main.finish(crate::emission_map::comment_texts(program, "mainComments")),
    })
}
