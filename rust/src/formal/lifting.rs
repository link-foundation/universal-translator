//! Lifting of stack machine code (see [`super::lowering`]) back into a meta
//! program. This is the inverse of lowering: it rebuilds expressions with a
//! symbolic stack and recognizes the jump patterns that lowering writes for
//! conditions, "if", "while", counting loops and boolean values.
//!
//! Lowering patterns, with "→ X" meaning "compare-jump to X":
//!
//! ```text
//! while    label T; condition → F; body; jump T; label F
//! if       condition → O; then; jump D; label O; otherwise; label D
//! boolean  condition → F; push 1; jump D; label F; push 0; label D
//! ```
//!
//! A condition is a run of comparisons. Each comparison jumps to the false
//! label F or to a "skip" label placed right after the run (for "or" inside
//! "and", for example). Adjacent groups are combined first. Other arrangements
//! are rebuilt from the last comparison back to the first.

#[path = "machine_power.rs"]
mod machine_power;
use machine_power::fold_powers;
use std::cell::{Cell, RefCell};
use std::collections::{HashMap, HashSet};
use std::rc::Rc;
use std::sync::Arc;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_stepped_range::{SlotSpan, read_machine_range, slot_spans};
use super::names::read_machine_symbol;
use crate::emission_map::{Origins, active_instruction, current, instruction_origins};
use crate::meta::GrammarError;
use crate::meta::counting_loops::counting_loops;
use crate::meta::tree::is_literal_empty_array;
use crate::meta::truth::raise_truth_functions;
use crate::meta::{Node, Value, binary, block, name, number, text, walk};
use crate::source_origins::{combine_origins, expression_origins};

type Result<T> = std::result::Result<T, GrammarError>;

#[derive(Clone, Copy)]
struct LoopTargets<'a> {
    restart: Option<&'a str>,
    exit: &'a str,
}

impl LoopTargets<'_> {
    fn action(self, label: &str) -> Option<&'static str> {
        if self.restart == Some(label) {
            Some("continue")
        } else if label == self.exit {
            Some("break")
        } else {
            None
        }
    }
}

// Integer constants and boolean literals share the same representation.
// Only interpret them as flags when the destination declares a boolean.
fn slot_value(value: Node, kind: &str) -> Result<Node> {
    if kind != "boolean" || !value.is("Number") {
        return Ok(value);
    }
    if value.str("type") == Some("real") || !(value.is_number(0.0) || value.is_number(1.0)) {
        return Err(lift_error("expected zero or one in a boolean slot"));
    }
    let mut flag = Node::new("Boolean").with("value", value.is_number(1.0));
    flag.origin = value.origin;
    Ok(flag)
}

fn lift_error(message: impl AsRef<str>) -> GrammarError {
    GrammarError::new(format!("Cannot lift machine code: {}", message.as_ref()))
}

fn opposite(operator: &str) -> Option<&'static str> {
    Some(match operator {
        "equal" => "notEqual",
        "notEqual" => "equal",
        "less" => "greaterOrEqual",
        "lessOrEqual" => "greater",
        "greater" => "lessOrEqual",
        "greaterOrEqual" => "less",
        _ => return None,
    })
}

fn negate(condition: &Node) -> Node {
    let operator = condition.str("operator").unwrap_or_default();
    if condition.is("Binary") {
        if let Some(flipped) = opposite(operator)
            && (matches!(operator, "equal" | "notEqual")
                || !["left", "right"].iter().any(|side| {
                    condition
                        .node(side)
                        .is_some_and(|node| node.str("type") == Some("real"))
                }))
        {
            return condition.clone().with("operator", flipped);
        }
        if operator == "and" || operator == "or" {
            let side = |key| negate(condition.node(key).expect("binary operand"));
            let swapped = if operator == "and" { "or" } else { "and" };
            let mut result = binary(swapped, side("left"), side("right"));
            result.origin = condition.origin.clone();
            return result;
        }
    }
    if condition.is("Unary")
        && operator == "not"
        && let Some(operand) = condition.node("operand")
    {
        let mut result = operand.clone();
        let origins = [result.origin.clone(), condition.origin.clone()]
            .into_iter()
            .flatten()
            .collect::<Vec<_>>();
        result.origin = combine_origins(&origins);
        return result;
    }
    Node::new("Unary")
        .with("operator", "not")
        .with("operand", condition.clone())
}

/// A condition while it is rebuilt. Conditions are compared by identity
/// (`Rc::ptr_eq`), because one condition object stands for one label.
enum Part {
    Always,
    Leaf(Node),
    Binary(&'static str, Cond, Cond),
}

type Cond = Rc<Part>;

fn leaf(test: Node) -> Cond {
    Rc::new(Part::Leaf(test))
}

fn both(left: Cond, right: Cond) -> Cond {
    if matches!(*right, Part::Always) {
        left
    } else {
        Rc::new(Part::Binary("and", left, right))
    }
}

fn either(left: Cond, right: Cond) -> Cond {
    if matches!(*right, Part::Always) {
        right
    } else {
        Rc::new(Part::Binary("or", left, right))
    }
}

fn cond_node(condition: &Part) -> Node {
    match condition {
        Part::Always => Node::new("Always"),
        Part::Leaf(node) => node.clone(),
        Part::Binary(operator, left, right) => {
            // Rebuild left-associative chains after resolving shared jump labels.
            let mut value = cond_node(left);
            let mut rest = right.as_ref();
            while let Part::Binary(next, head, tail) = rest
                && next == operator
            {
                value = binary(operator, value, cond_node(head));
                rest = tail.as_ref();
            }
            binary(operator, value, cond_node(rest))
        }
    }
}

/// What holds at a label: the false label of the whole condition, or a
/// rebuilt condition.
#[derive(Clone)]
enum AtLabel {
    False,
    Cond(Cond),
}

/// The condition under which execution continues after the comparison "if
/// test, jump to target" and later passes the end of the whole condition.
fn fall_through(test: &Node, when_target: &AtLabel, next: Cond) -> Cond {
    let when_target = match when_target {
        AtLabel::False => return both(leaf(negate(test)), next),
        AtLabel::Cond(condition) => condition.clone(),
    };
    if Rc::ptr_eq(&when_target, &next) {
        return next;
    }
    if matches!(*when_target, Part::Always) {
        return either(leaf(test.clone()), next);
    }
    // next = Y or P(target): reaching the target means P(target) decides.
    if let Part::Binary(operator, left, right) = &*next
        && Rc::ptr_eq(right, &when_target)
    {
        if *operator == "or" {
            return either(both(leaf(negate(test)), left.clone()), when_target);
        }
        return both(either(leaf(test.clone()), left.clone()), when_target);
    }
    either(
        both(leaf(test.clone()), when_target),
        both(leaf(negate(test)), next),
    )
}

#[derive(Clone)]
struct Comparison {
    test: Node,
    target: String,
    next: usize,
}

enum Step {
    Compare(Comparison),
    Label(String),
}

struct Found {
    condition: Node,
    false_label: String,
    end: usize,
}

/// Array instructions normally arrive in source order. Append disjoint
/// locations directly instead of sorting every earlier element again.
fn extend_literal_origin(literal: &mut Node, mut origins: Origins) {
    let Some(next) = combine_origins(&origins) else {
        return;
    };
    if let Some(previous) = literal.origin.as_mut().and_then(Arc::get_mut)
        && previous.source == next.source
        && previous
            .lines
            .last()
            .zip(next.lines.first())
            .is_none_or(|(a, b)| a < b)
        && previous
            .spans
            .last()
            .zip(next.spans.first())
            .is_none_or(|(a, b)| a.1 < b.0)
        && previous
            .covered
            .last()
            .zip(next.covered.first())
            .is_none_or(|(a, b)| a.1 < b.0)
    {
        previous.lines.extend_from_slice(&next.lines);
        previous.spans.extend_from_slice(&next.spans);
        previous.covered.extend_from_slice(&next.covered);
    } else {
        origins.extend(literal.origin.take());
        literal.origin = combine_origins(&origins);
    }
}

/// The statements of one block while they are lifted: the symbolic stack,
/// the names declared so far and the parts of a print without its newline.
struct BlockLifting {
    scope: HashSet<String>,
    statements: Vec<Node>,
    stack: Vec<Node>,
    prints: Vec<Node>,
    print_origins: Origins,
    /// Array literals whose elements are still being stored: their places
    /// on the stack and their lengths.
    building: Vec<(usize, usize)>,
}

impl BlockLifting {
    fn new(outer: &HashSet<String>) -> Self {
        Self {
            scope: outer.clone(),
            statements: Vec::new(),
            stack: Vec::new(),
            prints: Vec::new(),
            print_origins: Vec::new(),
            building: Vec::new(),
        }
    }

    fn pop(&mut self) -> Result<Node> {
        self.stack
            .pop()
            .ok_or_else(|| lift_error("a statement needs a value on the stack"))
    }

    fn flush(&mut self, newline: bool) {
        if self.prints.is_empty() && !newline {
            return;
        }
        let prints = std::mem::take(&mut self.prints);
        let value = match prints.len() {
            0 => text(""),
            1 => prints.into_iter().next().expect("one print"),
            _ => Node::new("Interpolation").with("parts", prints),
        };
        let mut statement = Node::new("Print")
            .with("value", value)
            .with("newline", newline);
        statement.origin = combine_origins(&std::mem::take(&mut self.print_origins));
        self.statements.push(statement);
    }

    fn add(&mut self, mut statement: Node) {
        self.flush(false);
        if statement.origin.is_none() {
            statement.origin = combine_origins(&current());
        }
        self.statements.push(statement);
    }

    fn store(&mut self, lifting: &FunctionLifting, variable: String, value: Node) -> Result<()> {
        if self.scope.contains(&variable) {
            self.save_stack_before_store(lifting, &variable)?;
        }
        if lifting.is_boolean(&value) {
            lifting.booleans.borrow_mut().insert(variable.clone());
        }
        if self.scope.contains(&variable) {
            self.add(
                Node::new("Assignment")
                    .with("name", variable)
                    .with("operator", "=")
                    .with("value", value),
            );
        } else {
            self.scope.insert(variable.clone());
            self.add(
                Node::new("Declaration")
                    .with("name", variable)
                    .with("value", value),
            );
        }
        Ok(())
    }

    /// Machine operands already on the stack must observe the old slot value.
    /// Save the affected prefix in stack order before assigning to that slot.
    fn save_stack_before_store(&mut self, lifting: &FunctionLifting, variable: &str) -> Result<()> {
        let last = self.stack.iter().rposition(|value| {
            let mut reads_slot = false;
            walk(value, |node| {
                reads_slot |= node.is("Name") && node.str("name") == Some(variable);
            });
            reads_slot
        });
        let Some(last) = last else {
            return Ok(());
        };
        for index in 0..=last {
            let value = &self.stack[index];
            if value.is("Building")
                || (value.is("ArrayLiteral")
                    && self.building.iter().any(|&(place, _)| place == index))
            {
                return Err(lift_error("a store interrupts an unfinished array literal"));
            }
            let saved = lifting.saved_stack_name();
            if lifting.is_boolean(value) {
                lifting.booleans.borrow_mut().insert(saved.clone());
            }
            self.scope.insert(saved.clone());
            let mut reference = name(&saved);
            reference.origin = value.origin.clone();
            if let Some(kind) = value.str("type") {
                reference.set("type", kind);
            }
            let value = std::mem::replace(&mut self.stack[index], reference);
            let origin = combine_origins(&expression_origins(&value));
            let mut declaration = Node::new("Declaration")
                .with("name", saved)
                .with("value", value);
            declaration.origin = origin;
            self.add(declaration);
        }
        Ok(())
    }

    /// An array literal is lowered as a new array of zeros whose elements are
    /// stored one by one, each after a dup of the array.
    fn duplicate(&mut self) -> Result<()> {
        let size = self.stack.len();
        self.building.retain(|&(at, _)| at < size);
        let Some(top) = self.stack.last() else {
            return Err(lift_error("a dup that does not build an array literal"));
        };
        let at = size - 1;
        if self.building.iter().any(|&(place, _)| place == at) && top.is("ArrayLiteral") {
            extend_literal_origin(&mut self.stack[at], current());
            self.stack.push(building(at));
            return Ok(());
        }
        let length = top.node("length");
        let length = match (length, top.node("fill")) {
            (Some(length), Some(fill))
                if top.is("NewArray")
                    && length.is("Number")
                    && (fill.is_number(0.0)
                        || (fill.is("Text") && fill.str("value") == Some(""))) =>
            {
                length.number("value").unwrap_or_default()
            }
            _ => return Err(lift_error("a dup that does not build an array literal")),
        };
        let mut origins = current();
        origins.extend(expression_origins(top));
        let mut literal = Node::new("ArrayLiteral").with("elements", Vec::<Node>::new());
        if top.str("type") == Some("array<real>") {
            literal.set("type", "array<real>");
        }
        self.stack[at] = literal;
        self.stack[at].origin = combine_origins(&origins);
        if length > 0.0 {
            self.building.push((at, length as usize));
        }
        self.stack.push(building(at));
        Ok(())
    }

    fn store_element(&mut self) -> Result<()> {
        let value = self.pop()?;
        let index = self.pop()?;
        let array = self.pop()?;
        if array.is("Building") {
            let at = array.number("at").unwrap_or_default() as usize;
            let literal = self
                .stack
                .get_mut(at)
                .filter(|literal| literal.is("ArrayLiteral"))
                .ok_or_else(|| lift_error("array literal elements out of order"))?;
            let Some(Value::List(elements)) = literal.fields.get_mut("elements") else {
                return Err(lift_error("array literal elements out of order"));
            };
            let count = elements.len();
            if !index.is_number(count as f64) {
                return Err(lift_error("array literal elements out of order"));
            }
            elements.push(Value::Node(value));
            let mut origins = current();
            origins.extend(index.origin.clone());
            origins.extend(array.origin.clone());
            extend_literal_origin(literal, origins);
            // A full literal is no longer being built.
            self.building
                .retain(|&(place, length)| place != at || count + 1 < length);
            return Ok(());
        }
        if !array.is("Name") {
            return Err(lift_error("an element stored into an unnamed array"));
        }
        self.add(
            Node::new("IndexAssignment")
                .with("name", array.str("name").unwrap_or_default())
                .with("index", index)
                .with("value", value),
        );
        Ok(())
    }

    fn print_text(&mut self, value: &str) {
        if let Some(last) = self.prints.last_mut()
            && last.is("Text")
        {
            let joined = format!("{}{value}", last.str("value").unwrap_or_default());
            let mut origins = current();
            origins.extend(last.origin.clone());
            *last = text(joined);
            last.origin = combine_origins(&origins);
        } else {
            let mut part = text(value);
            part.origin = combine_origins(&current());
            self.prints.push(part);
        }
    }

    fn instruction(
        &mut self,
        lifting: &FunctionLifting,
        instruction: &Instruction,
        targets: Option<LoopTargets<'_>>,
    ) -> Result<()> {
        let _origin = active_instruction(instruction);
        if matches!(
            instruction,
            Instruction::PrintInteger
                | Instruction::PrintReal
                | Instruction::PrintTextValue
                | Instruction::PrintText(_)
                | Instruction::PrintNewline
        ) {
            self.print_origins.extend(current());
        }
        match instruction {
            Instruction::Comment(comment) => {
                self.add(Node::new("Comment").with("text", comment.as_str()));
            }
            Instruction::Store(slot) => {
                let value = self.pop()?;
                if let Some(kind) = value.str("type") {
                    let mut types = lifting.slot_types.borrow_mut();
                    if types[*slot].is_empty() {
                        types[*slot] = kind.to_owned();
                    }
                }
                let value = slot_value(value, &lifting.slot_types.borrow()[*slot])?;
                self.store(lifting, lifting.name(*slot), value)?;
            }
            Instruction::Pop | Instruction::PopArray => {
                let expression = self.pop()?;
                self.add(Node::new("Evaluate").with("expression", expression));
            }
            Instruction::Return => {
                let value = self.pop()?;
                self.add(Node::new("Return").with("value", value));
            }
            Instruction::ReturnNothing => self.add(Node::new("Return")),
            Instruction::Trap => self.add(
                Node::new("Throw")
                    .with("mode", "value")
                    .with("value", Node::new("Text").with("value", "Machine trap")),
            ),
            Instruction::PrintInteger | Instruction::PrintReal | Instruction::PrintTextValue => {
                let mut value = self.pop()?;
                if matches!(instruction, Instruction::PrintReal) {
                    value.set("type", "real");
                }
                self.prints.push(value);
            }
            Instruction::PrintText(value) => self.print_text(value),
            Instruction::PrintNewline => self.flush(true),
            Instruction::PrintErrorText(value) => {
                let line = value.strip_suffix('\n');
                self.add(
                    Node::new("PrintError")
                        .with("value", text(line.unwrap_or(value)))
                        .with("newline", line.is_some()),
                );
            }
            Instruction::Dup => self.duplicate()?,
            Instruction::StoreElement | Instruction::StoreRealElement => self.store_element()?,
            Instruction::Jump(label) => {
                let Some(action) = targets
                    .and_then(|targets| targets.action(label))
                    .filter(|_| self.stack.is_empty())
                else {
                    return Err(lift_error(format!("an unexpected jump to \"{label}\"")));
                };
                self.add(Node::new("LoopControl").with("action", action));
            }
            other => {
                lifting.expression(&mut self.stack, other)?;
                // A call to a procedure that returns nothing is a statement.
                if let Instruction::Call(callee, _) = other
                    && !lifting.returns(callee)
                {
                    let expression = self.stack.pop().expect("the call result");
                    self.add(Node::new("Evaluate").with("expression", expression));
                }
            }
        }
        Ok(())
    }

    fn finish(mut self) -> Result<Node> {
        self.flush(false);
        if !self.stack.is_empty() {
            return Err(lift_error("values are left on the stack"));
        }
        Ok(block(counting_loops(self.statements)))
    }
}

// Only inline private Boolean constants written once at entry. Numeric
// comparisons and slots with subsequent assignments retain their operands.
fn branch_literals(item: &Procedure, spans: &HashMap<usize, SlotSpan>) -> HashMap<usize, bool> {
    let mut literals = HashMap::new();
    for pair in item.code.as_chunks::<2>().0 {
        let [Instruction::Push(value), Instruction::Store(slot)] = pair else {
            break;
        };
        if ![0.0, 1.0].contains(value)
            || *slot < item.parameter_count
            || item.slot_types.get(*slot).map(String::as_str) != Some("boolean")
            || !item
                .slot_names
                .get(*slot)
                .and_then(|name| name.strip_prefix("utid_bool"))
                .is_some_and(|suffix| {
                    !suffix.is_empty() && suffix.bytes().all(|b| b.is_ascii_digit())
                })
            || !spans
                .get(slot)
                .is_some_and(|span| span.writes == 1 && span.count >= 2)
        {
            break;
        }
        literals.insert(*slot, *value == 1.0);
    }
    literals
}

struct FunctionLifting<'a> {
    item: &'a Procedure,
    functions: &'a HashMap<String, bool>,
    boolean_functions: &'a HashSet<String>,
    names: Vec<String>,
    labels: HashMap<String, usize>,
    slot_spans: HashMap<usize, SlotSpan>,
    branch_literals: HashMap<usize, bool>,
    booleans: RefCell<HashSet<String>>,
    slot_types: RefCell<Vec<String>>,
    saved_stack_count: Cell<usize>,
}

impl<'a> FunctionLifting<'a> {
    fn new(
        item: &'a Procedure,
        functions: &'a HashMap<String, bool>,
        boolean_functions: &'a HashSet<String>,
    ) -> Self {
        let labels = item
            .code
            .iter()
            .enumerate()
            .filter_map(|(index, instruction)| match instruction {
                Instruction::Label(label) => Some((label.clone(), index)),
                _ => None,
            })
            .collect();
        let spans = slot_spans(&item.code);
        Self {
            item,
            functions,
            boolean_functions,
            names: item
                .slot_names
                .iter()
                .map(|slot| read_machine_symbol(slot))
                .collect(),
            labels,
            branch_literals: branch_literals(item, &spans),
            slot_spans: spans,
            booleans: RefCell::new(HashSet::new()),
            slot_types: RefCell::new({
                let mut types = item.slot_types.clone();
                types.resize(item.slot_count, String::new());
                types
            }),
            saved_stack_count: Cell::new(0),
        }
    }

    fn saved_stack_name(&self) -> String {
        loop {
            let count = self.saved_stack_count.get() + 1;
            self.saved_stack_count.set(count);
            // The digits stay with the word when a camelCase reader sees the name.
            let name = format!("machine-saved-value{count}");
            let alternate = format!("machine-saved-value-{count}");
            let taken = |identifier: &str| identifier == name || identifier == alternate;
            if !self.names.iter().any(|name| taken(name))
                && !self
                    .functions
                    .keys()
                    .any(|callee| taken(&read_machine_symbol(callee)))
            {
                return name;
            }
        }
    }

    fn at(&self, index: usize) -> Option<&Instruction> {
        self.item.code.get(index)
    }

    fn name(&self, slot: usize) -> String {
        self.names.get(slot).cloned().unwrap_or_default()
    }

    fn returns(&self, callee: &str) -> bool {
        self.functions.get(callee).copied().unwrap_or(false)
    }

    fn label_index(&self, label: &str) -> Result<usize> {
        self.labels
            .get(label)
            .copied()
            .ok_or_else(|| lift_error(format!("the label \"{label}\" is missing")))
    }

    /// Read a stack expression that ends with a comparison jump, starting at
    /// `index`.
    fn comparison(&self, index: usize) -> Result<Option<Comparison>> {
        let mut values = Vec::new();
        let mut position = index;
        loop {
            match self.at(position) {
                Some(
                    instruction @ (Instruction::CompareJump(_, target)
                    | Instruction::CompareRealJump(_, target, _)),
                ) if values.len() == 2 => {
                    let right = values.pop().expect("two values");
                    let left = values.pop().expect("two values");
                    let mut test = self.branch_test(instruction, left, right);
                    let mut origins = self
                        .at(position)
                        .map(instruction_origins)
                        .unwrap_or_default();
                    origins.extend(test.origin.clone());
                    test.origin = combine_origins(&origins);
                    return Ok(Some(Comparison {
                        test,
                        target: target.clone(),
                        next: position + 1,
                    }));
                }
                Some(
                    instruction @ (Instruction::Push(_)
                    | Instruction::PushReal(_)
                    | Instruction::ToReal
                    | Instruction::RealArithmetic(_)
                    | Instruction::RealNegate
                    | Instruction::LoadRealElement
                    | Instruction::Load(_)
                    | Instruction::Arithmetic(_)
                    | Instruction::Negate
                    | Instruction::ElementIndex
                    | Instruction::LoadElement
                    | Instruction::ArrayLength
                    | Instruction::TextValue(_)
                    | Instruction::HostIo(_)),
                ) => self.expression(&mut values, instruction)?,
                Some(instruction @ Instruction::Call(callee, _)) if self.returns(callee) => {
                    self.expression(&mut values, instruction)?
                }
                _ => return Ok(None),
            }
            position += 1;
        }
    }

    fn branch_test(&self, instruction: &Instruction, left: Node, right: Node) -> Node {
        match instruction {
            Instruction::CompareJump(relation, _) => self.relation(relation, left, right),
            Instruction::CompareRealJump(relation, _, when) => {
                let test = binary(
                    relation,
                    left.with("type", "real"),
                    right.with("type", "real"),
                );
                if *when { test } else { negate(&test) }
            }
            _ => unreachable!("a comparison instruction"),
        }
    }

    /// "flag != 0" is how lowering tests a boolean value.
    fn relation(&self, operator: &str, left: Node, right: Node) -> Node {
        if right.is("Number")
            && right.is_number(0.0)
            && self.is_boolean(&left)
            && (operator == "equal" || operator == "notEqual")
        {
            let mut origins = expression_origins(&left);
            origins.extend(expression_origins(&right));
            let mut result = if operator == "notEqual" {
                left
            } else {
                negate(&left)
            };
            result.origin = combine_origins(&origins);
            return result;
        }
        binary(operator, left, right)
    }

    fn is_boolean(&self, expression: &Node) -> bool {
        if expression.is("Name") {
            return expression.str("type") == Some("boolean")
                || self
                    .booleans
                    .borrow()
                    .contains(expression.str("name").unwrap_or_default());
        }
        is_truth_value(expression, self.boolean_functions)
    }

    /// Read the whole condition that starts with the comparison at `index`
    /// (or with the comparison already read as `first`).
    fn condition(&self, index: usize, first: Option<Comparison>) -> Result<Found> {
        let mut steps: Vec<Step> = Vec::new();
        let mut open: HashMap<String, usize> = HashMap::new();
        let mut best: Option<(usize, usize, String)> = None;
        let mut position = index;
        let mut comparison = match first {
            Some(first) => Some(first),
            None => self.comparison(position)?,
        };
        if comparison.is_none() {
            return Err(lift_error(format!("no condition at instruction {index}")));
        }
        loop {
            if let Some(found) = comparison.take() {
                *open.entry(found.target.clone()).or_insert(0) += 1;
                position = found.next;
                steps.push(Step::Compare(found));
            } else {
                let label = match self.at(position) {
                    Some(Instruction::Label(label)) => label.clone(),
                    _ => String::new(),
                };
                open.remove(&label);
                steps.push(Step::Label(label));
                position += 1;
            }
            if open.len() == 1 {
                let false_label = open.keys().next().cloned().expect("one open label");
                best = Some((steps.len(), position, false_label));
            }
            if let Some(Instruction::Label(label)) = self.at(position)
                && open.contains_key(label)
            {
                continue;
            }
            comparison = self.comparison(position)?;
            if comparison.is_none() {
                break;
            }
        }
        let (count, end, false_label) = best.ok_or_else(|| {
            lift_error(format!(
                "the condition at instruction {index} has no single false label"
            ))
        })?;
        steps.truncate(count);
        Ok(Found {
            condition: rebuild(&steps, &false_label)?,
            false_label,
            end,
        })
    }

    fn expression(&self, stack: &mut Vec<Node>, instruction: &Instruction) -> Result<()> {
        let operation = operation_name(instruction);
        let pop = |stack: &mut Vec<Node>| {
            stack
                .pop()
                .ok_or_else(|| lift_error(format!("\"{operation}\" needs a value on the stack")))
        };
        match instruction {
            Instruction::Push(value) => stack.push(number(*value)),
            Instruction::TextValue(text) => {
                stack.push(Node::new("Text").with("value", text.as_str()))
            }
            Instruction::HostIo(super::machine_io::HostIo::ShowBoolean) => {
                let value = pop(stack)?;
                stack.push(slot_value(value, "boolean")?);
            }
            Instruction::HostIo(operation) => {
                let count = operation.parameters();
                if stack.len() < count {
                    return Err(lift_error(format!(
                        "\"{}\" needs {count} values on the stack",
                        operation.name()
                    )));
                }
                let args = stack.split_off(stack.len() - count);
                stack.push(operation.lift(args)?);
            }
            Instruction::PushReal(value) => stack.push(number(*value).with("type", "real")),
            Instruction::ToReal => {
                let operand = pop(stack)?;
                stack.push(operand.with("type", "real"));
            }
            Instruction::Load(slot) if self.branch_literals.contains_key(slot) => {
                stack.push(Node::new("Boolean").with("value", self.branch_literals[slot]));
            }
            Instruction::Load(slot) => {
                let kind = &self.slot_types.borrow()[*slot];
                let expression = name(self.name(*slot));
                stack.push(if kind.is_empty() {
                    expression
                } else {
                    expression.with("type", kind.as_str())
                });
            }
            Instruction::Arithmetic(operator) | Instruction::RealArithmetic(operator) => {
                let right = pop(stack)?;
                let left = pop(stack)?;
                let real = matches!(instruction, Instruction::RealArithmetic(_))
                    || [&left, &right]
                        .iter()
                        .any(|operand| operand.str("type") == Some("real"));
                let operator = if real && *operator == "divide" {
                    "realDivide"
                } else {
                    operator
                };
                let expression = binary(operator, left, right);
                stack.push(if real {
                    expression.with("type", "real")
                } else {
                    expression
                });
            }
            Instruction::Negate | Instruction::RealNegate => {
                let operand = pop(stack)?;
                let real = matches!(instruction, Instruction::RealNegate)
                    || operand.str("type") == Some("real");
                let literal = operand
                    .is("Number")
                    .then(|| operand.number("value"))
                    .flatten();
                let expression = match literal {
                    Some(value) if !real && value == 0.0 => number(0.0),
                    Some(value) => number(-value),
                    None => Node::new("Unary")
                        .with("operator", "negate")
                        .with("operand", operand),
                };
                stack.push(if real {
                    expression.with("type", "real")
                } else {
                    expression
                });
            }
            Instruction::ElementIndex => {}
            Instruction::NewArray | Instruction::NewRealArray => {
                let fill = pop(stack)?;
                let length = pop(stack)?;
                let real = matches!(instruction, Instruction::NewRealArray)
                    || fill.str("type") == Some("real");
                let array = if is_literal_empty_array(&length, &fill) {
                    Node::new("ArrayLiteral").with("elements", Vec::<Node>::new())
                } else {
                    Node::new("NewArray")
                        .with("length", length)
                        .with("fill", fill)
                };
                stack.push(if real {
                    array.with("type", "array<real>")
                } else {
                    array
                });
            }
            Instruction::LoadElement | Instruction::LoadRealElement => {
                let index = pop(stack)?;
                let array = pop(stack)?;
                let real = matches!(instruction, Instruction::LoadRealElement)
                    || array.str("type") == Some("array<real>");
                let expression = Node::new("Index").with("array", array).with("index", index);
                stack.push(if real {
                    expression.with("type", "real")
                } else {
                    expression
                });
            }
            Instruction::ArrayLength => {
                let array = pop(stack)?;
                stack.push(Node::new("Length").with("array", array));
            }
            Instruction::Call(callee, count) => {
                if stack.len() < *count {
                    return Err(lift_error(format!(
                        "the call to \"{callee}\" needs {count} values"
                    )));
                }
                let arguments = stack.split_off(stack.len() - count);
                stack.push(
                    Node::new("Call")
                        .with("callee", read_machine_symbol(callee))
                        .with("arguments", arguments),
                );
            }
            _ => return Err(lift_error(format!("\"{operation}\" is not an expression"))),
        }
        if let Some(value) = stack.last_mut() {
            let mut origins = instruction_origins(instruction);
            origins.extend(value.origin.clone());
            value.origin = combine_origins(&origins);
        }
        Ok(())
    }

    /// Lift the instructions in `start..end` into a block.
    fn block(
        &self,
        start: usize,
        end: usize,
        outer: &HashSet<String>,
        targets: Option<LoopTargets<'_>>,
    ) -> Result<Node> {
        let mut lifted = BlockLifting::new(outer);
        let mut index = start;
        while index < end {
            let previous = index;
            let Some(instruction) = self.at(index) else {
                break;
            };
            let _origin = active_instruction(instruction);
            match instruction {
                Instruction::Label(_) => index = self.while_loop(index, &mut lifted)?,
                Instruction::CompareJump(_, target)
                | Instruction::CompareRealJump(_, target, _) => {
                    let right = lifted.pop()?;
                    let left = lifted.pop()?;
                    let mut test = self.branch_test(instruction, left, right);
                    let mut origins = current();
                    origins.extend(test.origin.clone());
                    test.origin = combine_origins(&origins);
                    let first = Comparison {
                        test,
                        target: target.clone(),
                        next: index + 1,
                    };
                    let found = self.condition(index, Some(first))?;
                    if self.is_boolean_value(&found) {
                        index = found.end + 5;
                        let mut condition = found.condition;
                        let mut origins = condition.origin.clone().into_iter().collect::<Vec<_>>();
                        for instruction in &self.item.code[found.end..index] {
                            origins.extend(instruction_origins(instruction));
                        }
                        condition.origin = combine_origins(&origins);
                        lifted.stack.push(condition);
                    } else {
                        index = self.branch(found, &mut lifted, end, targets)?;
                    }
                }
                other => {
                    lifted.instruction(self, other, targets)?;
                    index += 1;
                }
            }
            if index <= previous {
                return Err(lift_error(format!(
                    "expected forward progress after instruction {previous}"
                )));
            }
        }
        lifted.finish()
    }

    fn is_boolean_value(&self, found: &Found) -> bool {
        let at = |offset: usize| self.at(found.end + offset);
        matches!(
            (at(0), at(1), at(2), at(3), at(4)),
            (
                Some(Instruction::Push(one)),
                Some(Instruction::Jump(done)),
                Some(Instruction::Label(otherwise)),
                Some(Instruction::Push(zero)),
                Some(Instruction::Label(end)),
            ) if *one == 1.0 && *zero == 0.0 && *otherwise == found.false_label && end == done
        )
    }

    /// condition → O; then; jump D; label O; otherwise; label D
    /// A single arm can end in a return, break or complete statement.
    /// A nested arm may end at its own join. The enclosing arm can join
    /// at the exact range update label even though it ends the body.
    fn branch(
        &self,
        found: Found,
        lifted: &mut BlockLifting,
        limit: usize,
        targets: Option<LoopTargets<'_>>,
    ) -> Result<usize> {
        let otherwise = self.label_index(&found.false_label)?;
        let inside = otherwise < limit
            || (otherwise == limit
                && targets.and_then(|scope| scope.action(&found.false_label)) == Some("continue"));
        let (then_end, done_index) = match otherwise.checked_sub(1).and_then(|at| self.at(at)) {
            Some(Instruction::Jump(target))
                if found.end < otherwise
                    && inside
                    && targets.and_then(|scope| scope.action(target)) == Some("break") =>
            {
                (otherwise, otherwise)
            }
            Some(Instruction::Jump(done)) => (otherwise - 1, self.label_index(done)?),
            // Discarding the dummy result of a host effect completes a
            // statement. An arbitrary pop need not end a branch.
            Some(Instruction::Pop)
                if inside
                    && otherwise >= found.end + 2
                    && matches!(
                        self.at(otherwise - 2),
                        Some(Instruction::HostIo(op))
                            if op.is_file_effect() || *op == super::machine_io::HostIo::WriteByte
                    ) =>
            {
                (otherwise, otherwise)
            }
            Some(
                Instruction::Return
                | Instruction::ReturnNothing
                | Instruction::Store(_)
                | Instruction::PrintNewline
                | Instruction::Label(_),
            ) if found.end < otherwise && inside => (otherwise, otherwise),
            _ => {
                return Err(lift_error(format!(
                    "the \"if\" before \"{}\" has no jump to its end",
                    found.false_label
                )));
            }
        };
        let then = self.block(found.end, then_end, &lifted.scope, targets)?;
        let mut statement = Node::new("If")
            .with("condition", found.condition)
            .with("then", then);
        let mut origins = current();
        for index in [otherwise - 1, otherwise, done_index] {
            origins.extend(instruction_origins(&self.item.code[index]));
        }
        statement.origin = combine_origins(&origins);
        if then_end != otherwise {
            let rest = self.block(otherwise + 1, done_index, &lifted.scope, targets)?;
            let mut rest_statements = rest.node_list("statements");
            if rest_statements.len() == 1 && rest_statements[0].is("If") {
                statement.set("otherwise", rest_statements.remove(0));
            } else if !rest_statements.is_empty() {
                statement.set("otherwise", rest);
            }
        }
        lifted.add(statement);
        Ok(done_index + 1)
    }

    /// label T; condition → F; body; jump T; label F
    fn while_loop(&self, index: usize, lifted: &mut BlockLifting) -> Result<usize> {
        let top = match self.at(index) {
            Some(Instruction::Label(label)) => label.clone(),
            _ => String::new(),
        };
        let found = self.condition(index + 1, None)?;
        let exit = self.label_index(&found.false_label)?;
        match exit.checked_sub(1).and_then(|at| self.at(at)) {
            Some(Instruction::Jump(target)) if *target == top => {}
            _ => {
                return Err(lift_error(format!(
                    "the label \"{top}\" does not start a loop"
                )));
            }
        }
        let (mut statement, origins) = if let Some(range) =
            read_machine_range(self.item, &self.slot_spans, index, found.end, exit)
            && let Some(cursor) = self.names.get(range.cursor)
            && let Some(variable) = self.names.get(range.variable)
            && (range.cursor == range.variable || !lifted.scope.contains(variable))
            && lifted
                .statements
                .last()
                .is_some_and(|node| node.is("Declaration") && node.str("name") == Some(cursor))
        {
            lifted.scope.remove(cursor);
            let mut scope = lifted.scope.clone();
            scope.insert(variable.clone());
            let targets = LoopTargets {
                restart: range.restart,
                exit: &found.false_label,
            };
            let body = self.block(range.body_start, range.body_end, &scope, Some(targets))?;
            let statement = Node::new("CountingLoop")
                .with("variable", variable.clone())
                .with("start", range.start)
                .with("end", range.end)
                .with_opt("step", range.step)
                .with("body", body);
            let mut origins = lifted
                .statements
                .pop()
                .iter()
                .flat_map(expression_origins)
                .collect::<Vec<_>>();
            for instruction in self.item.code[index..range.body_start]
                .iter()
                .chain(&self.item.code[range.body_end..=exit])
            {
                origins.extend(instruction_origins(instruction));
            }
            (statement, origins)
        } else {
            let targets = LoopTargets {
                restart: Some(&top),
                exit: &found.false_label,
            };
            let body = self.block(found.end, exit - 1, &lifted.scope, Some(targets))?;
            let statement = Node::new("While")
                .with("condition", found.condition)
                .with("body", body);
            let mut origins = current();
            for instruction in &self.item.code[exit - 1..=exit] {
                origins.extend(instruction_origins(instruction));
            }
            (statement, origins)
        };
        statement.origin = combine_origins(&origins);
        lifted.add(statement);
        Ok(exit + 1)
    }

    fn lift(&self) -> Result<(Vec<Node>, Node)> {
        let parameters: Vec<String> = self
            .names
            .iter()
            .take(self.item.parameter_count)
            .cloned()
            .collect();
        let mut body = self.block(
            self.branch_literals.len() * 2,
            self.item.code.len(),
            &parameters.iter().cloned().collect(),
            None,
        )?;
        let mut statements = body.node_list("statements");
        if statements
            .last()
            .is_some_and(|last| last.is("Return") && last.get("value").is_none())
        {
            statements.pop();
            body.set("statements", statements);
        }
        let parameters = parameters
            .into_iter()
            .enumerate()
            .map(|(slot, parameter)| {
                let types = self.slot_types.borrow();
                let kind = if types[slot].is_empty() {
                    "integer"
                } else {
                    types[slot].as_str()
                };
                Node::new("Parameter")
                    .with("name", parameter)
                    .with("type", kind)
            })
            .collect();
        Ok((parameters, body))
    }
}

// Equal destinations require both tests to fall through. A skip label
// joins the preceding test to the skipped group with OR. Keep each operand
// once, including effectful calls in (a || (b && c)) && d.
fn structured_condition(steps: &[Step], false_label: &str) -> Option<Node> {
    let mut pending: Vec<(&str, Node)> = Vec::new();
    for step in steps {
        let (target, mut pass) = match step {
            Step::Compare(comparison) => (comparison.target.as_str(), negate(&comparison.test)),
            Step::Label(label) => {
                let (target, right) = pending.pop()?;
                let (skip, left) = pending.pop()?;
                if skip != label.as_str() {
                    return None;
                }
                (target, binary("or", negate(&left), right))
            }
        };
        if pending
            .last()
            .is_some_and(|(previous, _)| *previous == target)
        {
            let (_, left) = pending.pop()?;
            pass = binary("and", left, pass);
        }
        pending.push((target, pass));
    }
    let (target, pass) = pending.pop()?;
    (pending.is_empty() && target == false_label).then_some(pass)
}

fn rebuild(steps: &[Step], false_label: &str) -> Result<Node> {
    if let Some(condition) = structured_condition(steps, false_label) {
        return Ok(condition);
    }
    // Hand-written control flow can use other arrangements of the labels.
    let mut at_label: HashMap<String, AtLabel> =
        HashMap::from([(false_label.to_owned(), AtLabel::False)]);
    let mut next: Cond = Rc::new(Part::Always);
    for step in steps.iter().rev() {
        match step {
            Step::Label(label) => {
                at_label.insert(label.clone(), AtLabel::Cond(next.clone()));
            }
            Step::Compare(comparison) => {
                let when_target = at_label.get(&comparison.target).ok_or_else(|| {
                    lift_error(format!(
                        "the jump to \"{}\" leaves the condition",
                        comparison.target
                    ))
                })?;
                next = fall_through(&comparison.test, when_target, next);
            }
        }
    }
    if matches!(*next, Part::Always) {
        return Err(lift_error("a condition that is always true"));
    }
    Ok(cond_node(&next))
}

/// The marker a dup leaves on the stack while an array literal is built:
/// it stands for the literal at the place `at`.
fn building(at: usize) -> Node {
    Node::new("Building").with("at", at as f64)
}

fn operation_name(instruction: &Instruction) -> &'static str {
    match instruction {
        Instruction::PushReal(_) => "push-real",
        Instruction::ToReal => "to-real",
        Instruction::RealArithmetic(_) => "real-arithmetic",
        Instruction::RealNegate => "real-negate",
        Instruction::CompareRealJump(..) => "compare-real-jump",
        Instruction::PrintReal => "print-real",
        Instruction::NewRealArray => "new-real-array",
        Instruction::LoadRealElement => "load-real-element",
        Instruction::StoreRealElement => "store-real-element",
        Instruction::Comment(_) => "comment",
        Instruction::Push(_) => "push",
        Instruction::Load(_) => "load",
        Instruction::Store(_) => "store",
        Instruction::Pop | Instruction::PopArray => "pop",
        Instruction::Arithmetic(_) => "arithmetic",
        Instruction::Negate => "negate",
        Instruction::Label(_) => "label",
        Instruction::Jump(_) => "jump",
        Instruction::CompareJump(..) => "compare-jump",
        Instruction::Call(..) => "call",
        Instruction::Return => "return",
        Instruction::ReturnNothing => "return-nothing",
        Instruction::Trap => "trap",
        Instruction::PrintInteger => "print-integer",
        Instruction::PrintText(_) => "print-text",
        Instruction::PrintErrorText(_) => "print-error-text",
        Instruction::PrintTextValue => "print-text-value",
        Instruction::TextValue(_) => "text-value",
        Instruction::HostIo(operation) => operation.name(),
        Instruction::PrintNewline => "print-newline",
        Instruction::NewArray => "new-array",
        Instruction::Dup => "dup",
        Instruction::ElementIndex => "element-index",
        Instruction::LoadElement => "load-element",
        Instruction::StoreElement => "store-element",
        Instruction::ArrayLength => "array-length",
    }
}

/// Lift a machine program read by [`super::machine_reader`] into a meta
/// program before type inference.
/// A comparison, a logical operation or a call to a function that returns
/// one. Machine code keeps all of them as the integers 0 and 1.
fn is_truth_value(expression: &Node, boolean_functions: &HashSet<String>) -> bool {
    let operator = expression.str("operator").unwrap_or_default();
    match expression.kind.as_str() {
        "Boolean" => true,
        "Name" => expression.str("type") == Some("boolean"),
        "CollectionCall" => expression.str("operation") == Some("map-has"),
        "Unary" => operator == "not",
        "Call" => boolean_functions.contains(expression.str("callee").unwrap_or_default()),
        "Binary" => opposite(operator).is_some() || operator == "and" || operator == "or",
        _ => crate::meta::io::result(&expression.kind) == Some("boolean"),
    }
}

/// A function whose every returned value is a truth value returns a boolean.
fn returns_truth_value(body: &Node, boolean_functions: &HashSet<String>) -> bool {
    let mut values = 0;
    let mut all = true;
    walk(body, |node| {
        if node.is("Return") {
            values += 1;
            all &= node
                .node("value")
                .is_some_and(|value| is_truth_value(value, boolean_functions));
        }
    });
    values > 0 && all
}

pub fn lift_program(machine: &LoweredProgram) -> Result<Node> {
    let functions: HashMap<String, bool> = machine
        .functions
        .iter()
        .map(|item| (item.name.clone(), item.returns))
        .collect();
    // Machine code returns booleans as integers. Which functions return truth
    // values decides how their callers are read, so lifting repeats until
    // that set no longer changes.
    let mut boolean_functions: HashSet<String> = HashSet::new();
    let lift_all = |boolean_functions: &HashSet<String>| -> Result<Vec<(Vec<Node>, Node)>> {
        machine
            .functions
            .iter()
            .map(|item| {
                FunctionLifting::new(&fold_powers(item), &functions, boolean_functions).lift()
            })
            .collect()
    };
    let mut lifted = lift_all(&boolean_functions)?;
    for _ in 0..=machine.functions.len() {
        let found: HashSet<String> = machine
            .functions
            .iter()
            .zip(&lifted)
            .filter(|(item, (_, body))| {
                item.returns && returns_truth_value(body, &boolean_functions)
            })
            .map(|(item, _)| read_machine_symbol(&item.name))
            .collect();
        if found == boolean_functions {
            break;
        }
        boolean_functions = found;
        lifted = lift_all(&boolean_functions)?;
    }
    let mut lifted_functions = Vec::new();
    for (item, (parameters, body)) in machine.functions.iter().zip(lifted) {
        let return_type = if !item.returns {
            "nothing"
        } else if matches!(item.return_type.as_str(), "text" | "real")
            || item.return_type.starts_with("array")
        {
            &item.return_type
        } else if boolean_functions.contains(&read_machine_symbol(&item.name)) {
            "boolean"
        } else {
            "integer"
        };
        lifted_functions.push(crate::source_origins::attach_comment_texts(
            Node::new("Function")
                .with("name", read_machine_symbol(&item.name))
                .with("parameters", parameters)
                .with("body", body)
                .with("returnType", return_type),
            "comments",
            &item.comments,
        ));
    }
    let (_, main) =
        FunctionLifting::new(&fold_powers(&machine.main), &functions, &boolean_functions).lift()?;
    Ok(raise_truth_functions(
        crate::source_origins::attach_comment_texts(
            crate::source_origins::attach_comment_texts(
                Node::new("Program")
                    .with("imports", Value::List(Vec::new()))
                    .with("functions", lifted_functions)
                    .with("main", main),
                "comments",
                &machine.comments,
            ),
            "mainComments",
            &machine.main.comments,
        ),
    ))
}
