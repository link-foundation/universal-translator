//! Rocq: a program is a set of pure functions that compute its output as a
//! string. The runtime in the header of every program (rocq_runtime.rs)
//! gives statements a meaning: an action takes the output written so far
//! and either goes on with a state or returns a result. Statements are
//! joined with `;;`, a variable is a `let` that a later `let` shadows, and
//! an if or a loop hands the variables it assigns back as its state:
//!
//! ```text
//! '(sum, divisor) <- loop_while (fun '(sum, divisor) => c) (fun '(sum,
//! divisor) => ... pure (sum, divisor)) (sum, divisor) ;;
//! ```
//!
//! A function is a Fixpoint whose body is an action: `value (...)` keeps the
//! result of a function that returns one, and a procedure is the action
//! itself. The last command evaluates `run main`, which Rocq prints.

use std::collections::{HashMap, HashSet};

use super::shared::{blank_node, comment_node, default_value, each_statement};
use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::lexer::TokenType;
use crate::formal::numbers::{is_real, real_value, with_real_operands};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::loop_control::current_loop_control;
use crate::meta::{
    GrammarError, Node, Value, binary, block, callables::function_signature, later_calls, name,
    rewrite, text, walk,
};

pub(crate) struct Rocq;

/// Words that end an application: `if f x then`, `let x := f y in`.
const KEYWORDS: [&str; 11] = [
    "then", "else", "in", "with", "if", "let", "fun", "end", "match", "stop", "pure",
];

/// Marks `tt`, the argument of a function without parameters.
const UNIT_ARGUMENT: &str = "Unit";
const INPUT_PREFIX: &str = "ut_io_value_";

fn file_output(op: &crate::meta::io::Operation) -> bool {
    (op.stream || op.filesystem) && op.result == "nothing"
}

fn direct_output(kind: &str) -> bool {
    kind == "WriteByte"
        || crate::meta::io::OPERATIONS
            .get(kind)
            .is_some_and(file_output)
}

fn io_spelling(kind: &str) -> Option<String> {
    match kind {
        "ProcessArguments" => return Some("HostIO.process_arguments".into()),
        "ReadByte" => return Some("HostIO.read_byte".into()),
        "WriteByte" => return Some("HostIO.write_byte".into()),
        "RandomBelow" => return Some("HostIO.random_below".into()),
        _ => {}
    }
    let operation = &crate::meta::io::OPERATIONS.get(kind)?.name;
    Some(format!("HostIO.{}", operation.replace('-', "_")))
}

#[derive(Default)]
struct Reading {
    host_library_loaded: bool,
    input_references: Option<HashMap<String, usize>>,
    loop_exits: Vec<Option<Vec<String>>>,
}

#[derive(Default)]
struct ActionScope {
    inputs: HashMap<String, Node>,
    pending: Vec<(String, Node)>,
}

fn contains_draw(tree: &Node) -> bool {
    let mut found = false;
    walk(tree, |part| found |= part.is("RandomBelow"));
    found
}

fn has_loop_break(tree: &Node) -> bool {
    matches!(tree.kind.as_str(), "While" | "CountingLoop" | "ForEach")
        && tree
            .node("body")
            .is_some_and(|body| current_loop_control(body, "break").is_some())
}

// Only eager positions may inline a draw that already ran outside them.
fn eager_fields(tree: &Node) -> &[&str] {
    match tree.kind.as_str() {
        "ArrayLiteral" => &["elements"],
        "ArrayAppend" => &["value"],
        "Assignment" | "Declaration" | "Print" | "PrintError" | "Return" => &["value"],
        "Binary" if matches!(tree.str("operator"), Some("and" | "or")) => &["left"],
        "Binary" => &["left", "right"],
        "Call" => &["arguments"],
        "CountingLoop" => &["start", "end"],
        "Evaluate" => &["expression"],
        "ForEach" | "Length" => &["array"],
        "If" => &["condition"],
        "Index" => &["array", "index"],
        "IndexAssignment" => &["index", "value"],
        "NewArray" => &["length", "fill"],
        "Unary" => &["operand"],
        _ if host_primitive(tree) => &["arguments"],
        _ => &[],
    }
}

struct InputOrder<'a> {
    scope: &'a ActionScope,
    actions: HashMap<&'a str, &'a Node>,
    references: &'a HashMap<String, usize>,
    seen: HashSet<&'a str>,
    next: usize,
}

impl InputOrder<'_> {
    fn visit(&mut self, tree: &Node) -> bool {
        if tree.is("Name")
            && let Some(binding) = tree.str("name")
            && self.scope.inputs.contains_key(binding)
        {
            let Some((&name, &action)) = self.actions.get_key_value(binding) else {
                return false;
            };
            if !self.seen.insert(name) || !self.visit(action) {
                return false;
            }
            let expected = self
                .scope
                .pending
                .get(self.next)
                .map(|(name, _)| name.as_str());
            self.next += 1;
            return expected == Some(name) && self.references.get(name) == Some(&2);
        }
        eager_fields(tree).iter().all(|field| {
            if let Some(value) = tree.node(field) {
                self.visit(value)
            } else {
                tree.nodes(field).into_iter().all(|item| self.visit(item))
            }
        })
    }
}

/// The comparisons, which Rocq spells with a question mark.
pub(crate) fn comparison(operator: &str) -> Option<&'static str> {
    match operator {
        "less" => Some("<?"),
        "lessOrEqual" => Some("<=?"),
        "greater" => Some(">?"),
        "greaterOrEqual" => Some(">=?"),
        _ => None,
    }
}

fn empty() -> Node {
    Node::new("Statements").with("statements", Vec::<Node>::new())
}

fn literal_output(p: &mut Parser) -> Parsed {
    p.next()?; // Eval
    p.next()?; // compute or vm_compute
    p.expect("in")?;
    let output = atom(p)?;
    p.expect(".")?;
    let value = output.str("value").unwrap_or_default();
    if value.is_empty() {
        return Ok(empty());
    }
    let without_newline = value.strip_suffix('\n');
    Ok(Node::new("Print")
        .with("value", text(without_newline.unwrap_or(value)))
        .with("newline", without_newline.is_some()))
}

/// The meta type of a Rocq type spelling.
fn meta_type(spelled: &str) -> String {
    let spelled = spelled
        .strip_prefix("Action ( ")
        .and_then(|action| action.split_once(" ) (").map(|(result, _)| result))
        .unwrap_or(spelled);
    match spelled {
        "Z" => "integer",
        "string" => "text",
        "bool" => "boolean",
        "unit" | "Action unit unit" => "nothing",
        "list Z" => "array",
        "list string" => "array<text>",
        "list float" => "array<real>",
        "float" => "real",
        other => other,
    }
    .to_owned()
}

// ---- reading ----

/// The words of a type up to the symbol that ends it.
fn type_until(p: &mut Parser, stop: &str) -> Parsed<String> {
    super::proof_callbacks::proof_type(p, stop, "->", meta_type)
}

/// The words of a command up to the full stop that ends it.
fn skip_command(p: &mut Parser) -> Parsed<Vec<String>> {
    let mut words = Vec::new();
    while !p.is(".") && p.kind(0) != TokenType::End {
        words.push(p.next_value()?);
    }
    p.next()?;
    Ok(words)
}

/// The variables an if or a loop hands back: x <- or '(a, b) <-.
fn binder(p: &mut Parser) -> Parsed<Option<String>> {
    if p.is("'") {
        pattern(p)?;
        p.expect("<-")?;
    } else if p.kind(0) == TokenType::Name && p.is_at("<-", 1) {
        let binding = p.expect_name()?;
        p.expect("<-")?;
        return Ok(Some(binding));
    }
    Ok(None)
}

/// _, x or '(a, b): the state a function of a loop receives.
fn pattern(p: &mut Parser) -> Parsed<()> {
    if p.accept("'") {
        state(p)
    } else {
        p.next()?;
        Ok(())
    }
}

/// tt, x or (a, b): a state, which only threads variables through.
fn state(p: &mut Parser) -> Parsed<()> {
    if !p.accept("(") {
        p.next()?;
        return Ok(());
    }
    let mut depth = 1;
    while depth > 0 && p.kind(0) != TokenType::End {
        let token = p.next()?;
        if token.kind == TokenType::Symbol {
            match token.value.as_str() {
                "(" => depth += 1,
                ")" => depth -= 1,
                _ => {}
            }
        }
    }
    Ok(())
}

/// (if c then ... else ...), loop_while and for_range.
fn control(p: &mut Parser, binding: Option<&str>) -> Parsed {
    if p.accept("(") {
        let statement = if_statement(p)?;
        p.expect(")")?;
        return Ok(statement);
    }
    let host_loop = p.is("HostIO") && p.is_at(".", 1);
    let breaks = host_loop
        && (p.is_at("loop_while_break", 2)
            || p.is_at("for_range_break", 2)
            || p.is_at("for_each_text_break", 2));
    if breaks && !p.state::<Reading>().host_library_loaded {
        return Err(GrammarError::new(
            "Rocq loop exit requires Load common_library_io.",
        ));
    }
    let effectful = host_loop && (p.is_at("loop_while_break", 2) || p.is_at("loop_while_io", 2));
    if effectful || p.accept("loop_while") {
        if effectful {
            p.position += 3;
        }
        p.expect("(")?;
        p.expect("fun")?;
        loop_pattern(p, binding)?;
        p.expect("=>")?;
        let condition = if effectful {
            input_value(p)?
        } else {
            p.expression()?
        };
        p.expect(")")?;
        let (_, body) = loop_body(p, false, binding, breaks)?;
        return Ok(Node::new("While")
            .with("condition", condition)
            .with("body", body));
    }
    if host_loop && (p.is_at("for_each_text", 2) || p.is_at("for_each_text_break", 2)) {
        p.position += 3;
        let array = atom(p)?;
        let (variable, body) = loop_body(p, true, binding, breaks)?;
        return Ok(Node::new("ForEach")
            .with("array", array)
            .with_opt("variable", variable)
            .with("body", body));
    }
    if breaks {
        p.position += 3;
    } else {
        p.expect("for_range")?;
    }
    let start = atom(p)?;
    let end = atom(p)?;
    let (variable, body) = loop_body(p, true, binding, breaks)?;
    Ok(Node::new("CountingLoop")
        .with_opt("variable", variable)
        .with("start", start)
        .with("end", end)
        .with("body", body))
}

fn loop_pattern(p: &mut Parser, binding: Option<&str>) -> Parsed<()> {
    if let Some(binding) = binding {
        p.expect(binding)?;
        Ok(())
    } else {
        pattern(p)
    }
}

/// (fun '(a, b) => ...) state, with the counter first in a counting loop.
fn loop_body(
    p: &mut Parser,
    counting: bool,
    binding: Option<&str>,
    breaks: bool,
) -> Parsed<(Option<String>, Node)> {
    p.expect("(")?;
    p.expect("fun")?;
    let variable = if counting {
        Some(p.expect_name()?)
    } else {
        None
    };
    let start = p.position;
    loop_pattern(p, binding)?;
    let loop_exit = breaks.then(|| {
        let pattern = &p.tokens[start..p.position];
        match pattern.first().map(|token| token.value.as_str()) {
            Some("_") => vec!["tt".into()],
            Some("'") => pattern[1..]
                .iter()
                .map(|token| token.value.clone())
                .collect(),
            _ => pattern.iter().map(|token| token.value.clone()).collect(),
        }
    });
    p.state::<Reading>().loop_exits.push(loop_exit);
    p.expect("=>")?;
    let body = sequence(p, binding)?;
    p.state::<Reading>().loop_exits.pop();
    p.expect(")")?;
    if let Some(binding) = binding {
        p.expect(binding)?;
    } else {
        state(p)?;
    }
    Ok((variable, body))
}

/// if c then ... else if d then ... else ...
fn if_statement(p: &mut Parser) -> Parsed {
    p.expect("if")?;
    let condition = p.expression()?;
    p.expect("then")?;
    let then = sequence(p, None)?;
    p.expect("else")?;
    let mut scope = ActionScope::default();
    while input_binding(p, &mut scope)? {}
    let otherwise = if p.is("if") {
        let statement = if_statement(p)?;
        Some(consume_inputs(p, statement, &mut scope)?)
    } else {
        Some(sequence_with_scope(p, None, scope)?)
            .filter(|block| !block.nodes("statements").is_empty())
    };
    Ok(Node::new("If")
        .with("condition", condition)
        .with("then", then)
        .with_opt("otherwise", otherwise))
}

/// The statements of an action up to the `pure` that ends it, or up to a
/// `stop` that is not followed by more statements.
fn sequence(p: &mut Parser, loop_state: Option<&str>) -> Parsed {
    sequence_with_scope(p, loop_state, ActionScope::default())
}

// A later let sees the preceding value on its right. Reuse its slot
// within this action, keeping the declaration for the first binding.
fn bind_local(mut statement: Node, bindings: &mut HashMap<String, String>) -> Parsed {
    if statement.is("Declaration") {
        let name = statement.str("name").unwrap_or_default();
        let kind = statement.str("type").unwrap_or_default();
        if let Some(first) = bindings.get(name) {
            if first != kind {
                return Err(GrammarError::new(format!(
                    "Rocq binding {name} changes type in one action"
                )));
            }
            statement.kind = "Assignment".into();
            statement.remove("type");
            statement.set("operator", "=");
        } else {
            bindings.insert(name.to_owned(), kind.to_owned());
        }
    }
    Ok(statement)
}

fn sequence_with_scope(p: &mut Parser, loop_state: Option<&str>, mut scope: ActionScope) -> Parsed {
    let mut bindings = HashMap::new();
    let mut statements = Vec::new();
    while p.kind(0) != TokenType::End {
        match p.kind(0) {
            TokenType::Comment => {
                let token = p.next()?;
                statements.push(comment_node(p, &token));
            }
            TokenType::Newline => {
                let token = p.next()?;
                statements.extend(blank_node(&token, &statements));
            }
            _ if p.accept("pure") => {
                if let Some(binding) = loop_state {
                    let value = p.expression()?;
                    let value = consume_inputs(p, value, &mut scope)?;
                    if !value.is("Name") || value.str("name") != Some(binding) {
                        statements.push(
                            Node::new("Assignment")
                                .with("name", binding)
                                .with("operator", "=")
                                .with("value", value),
                        );
                    }
                } else {
                    state(p)?;
                    consume_inputs(p, Node::new(UNIT_ARGUMENT), &mut scope)?;
                }
                break;
            }
            _ if p.accept("stop") => {
                statements.push(stop_statement(p, &mut scope)?);
                if !p.accept(";;") {
                    break;
                }
            }
            _ => {
                if !input_binding(p, &mut scope)? {
                    let statement = p.statement()?;
                    let statement = consume_inputs(p, statement, &mut scope)?;
                    statements.push(bind_local(statement, &mut bindings)?);
                }
            }
        }
    }
    Ok(block(statements))
}

fn stop_statement(p: &mut Parser, scope: &mut ActionScope) -> Parsed {
    if p.is("(") && p.is_at("HostIO", 1) && p.is_at(".", 2) && p.is_at("break_loop", 3) {
        let Some(state) = p.state::<Reading>().loop_exits.last().cloned().flatten() else {
            return Err(GrammarError::new(
                "Rocq break requires an enclosing breakable loop",
            ));
        };
        p.position += 4;
        for token in state {
            p.expect(&token)?;
        }
        p.expect(")")?;
        consume_inputs(p, Node::new(UNIT_ARGUMENT), scope)?;
        return Ok(Node::new("LoopControl").with("action", "break"));
    }
    let value = p.expression()?;
    let mut value = consume_inputs(p, value, scope)?;
    if value.is("Call") && value.str("callee") == Some("HostIO.exit_status") {
        if !p.state::<Reading>().host_library_loaded || value.nodes("arguments").len() != 1 {
            return Err(GrammarError::new("Invalid Rocq exit status"));
        }
        value = value.node_list("arguments").remove(0);
    }
    for _ in 0..p.state::<Reading>().loop_exits.iter().flatten().count() {
        if !value.is("Call")
            || value.str("callee") != Some("HostIO.return_from_loop")
            || value.nodes("arguments").len() > 1
        {
            return Err(GrammarError::new(
                "Rocq return must propagate through enclosing breakable loops",
            ));
        }
        value = value
            .node_list("arguments")
            .into_iter()
            .next()
            .unwrap_or_else(|| Node::new(UNIT_ARGUMENT));
    }
    Ok(Node::new("Return").with_opt(
        "value",
        Some(value).filter(|value| !value.is(UNIT_ARGUMENT)),
    ))
}

fn random_binding(p: &Parser) -> bool {
    p.kind(0) == TokenType::Name
        && p.is_at("<-", 1)
        && p.is_at("HostIO", 2)
        && p.is_at(".", 3)
        && p.is_at("random_below", 4)
}

fn random_action(p: &mut Parser) -> Parsed {
    if !p.state::<Reading>().host_library_loaded {
        return Err(GrammarError::new(
            "Rocq bounded draws require Load common_library_io.",
        ));
    }
    let call = p.expression()?;
    if call.is("Call")
        && call.str("callee") == Some("HostIO.random_below")
        && let Some(draw) = crate::meta::runtime_operations::operation("RandomBelow")
            .and_then(|operation| operation.expression(call.node_list("arguments")))
    {
        return Ok(draw);
    }
    Err(GrammarError::new(
        "Rocq bounded draws require a valid constant bound",
    ))
}

fn byte_action(p: &mut Parser, kind: &str, call: &Node) -> Parsed {
    if p.state::<Reading>().host_library_loaded
        && let Some(action) = crate::meta::runtime_operations::operation(kind)
            .and_then(|operation| operation.expression(call.node_list("arguments")))
    {
        return Ok(action);
    }
    Err(GrammarError::new("Invalid Rocq byte operation"))
}

fn input_binding(p: &mut Parser, scope: &mut ActionScope) -> Parsed<bool> {
    let member = p.value(4);
    let collection = ["map_", "stack_", "queue_"]
        .iter()
        .any(|prefix| member.starts_with(prefix));
    let known = collection
        || matches!(
            member,
            "result"
                | "and_values"
                | "or_values"
                | "process_arguments"
                | "random_below"
                | "read_byte"
        )
        || crate::meta::io::OPERATIONS
            .values()
            .any(|operation| operation.name.replace('-', "_") == member);
    if !p.value(0).starts_with(INPUT_PREFIX)
        || !p.is_at("<-", 1)
        || !p.is_at("HostIO", 2)
        || !p.is_at(".", 3)
        || !known
    {
        return Ok(false);
    }
    let variable = p.next_value()?;
    p.expect("<-")?;
    let operation = match p.value(2) {
        "and_values" => Some("and"),
        "or_values" => Some("or"),
        _ => None,
    };
    let mut action = if let Some(operation) = operation {
        p.position += 3;
        p.expect("(")?;
        let left = input_value(p)?;
        p.expect(")")?;
        p.expect("(")?;
        let right = input_value(p)?;
        p.expect(")")?;
        binary(operation, left, right)
    } else if p.is_at("random_below", 2) {
        random_action(p)?
    } else {
        p.expression()?
    };
    if collection && action.is("Call") {
        if !p.state::<Reading>().host_library_loaded {
            return Err(GrammarError::new(
                "Rocq collections require Load common_library_io.",
            ));
        }
        let callee =
            action
                .str("callee")
                .unwrap_or_default()
                .replacen("HostIO.", "CommonLibrary.", 1);
        action.set("callee", callee);
    }
    if action.is("Call") && action.str("callee") == Some("HostIO.read_byte") {
        action = byte_action(p, "ReadByte", &action)?;
    }
    scope.pending.push((variable.clone(), action.clone()));
    let resolved = resolve_inputs(action, &scope.inputs);
    scope.inputs.insert(variable, resolved);
    p.expect(";;")?;
    Ok(true)
}

fn input_value(p: &mut Parser) -> Parsed {
    let mut scope = ActionScope::default();
    while input_binding(p, &mut scope)? {}
    p.expect("pure")?;
    let value = atom(p)?;
    consume_inputs(p, value, &mut scope)
}

fn consume_inputs(p: &mut Parser, tree: Node, scope: &mut ActionScope) -> Parsed {
    if !scope.pending.is_empty()
        && (contains_draw(&tree)
            || scope
                .pending
                .iter()
                .any(|(_, action)| contains_draw(action)))
    {
        if p.state::<Reading>().input_references.is_none() {
            let mut references = HashMap::new();
            for token in &p.tokens {
                if token.kind == TokenType::Name && token.value.starts_with(INPUT_PREFIX) {
                    *references.entry(token.value.clone()).or_default() += 1;
                }
            }
            p.state::<Reading>().input_references = Some(references);
        }
        let references = p.state::<Reading>().input_references.as_ref().unwrap();
        let mut order = InputOrder {
            scope,
            actions: scope
                .pending
                .iter()
                .map(|(name, action)| (name.as_str(), action))
                .collect(),
            references,
            seen: HashSet::new(),
            next: 0,
        };
        if !order.visit(&tree) || order.next != scope.pending.len() {
            return Err(GrammarError::new(
                "Rocq bounded draw binds must run once, in source order",
            ));
        }
    }
    scope.pending.clear();
    Ok(resolve_inputs(tree, &scope.inputs))
}

fn resolve_inputs(expression: Node, inputs: &HashMap<String, Node>) -> Node {
    if inputs.is_empty() {
        return expression;
    }
    rewrite(expression, |part| {
        if part.is("Name")
            && let Some(bound) = part.str("name").and_then(|name| inputs.get(name))
        {
            return bound.clone();
        }
        part
    })
}

/// let x : Z := v in, let x := v in and let _ := f x in.
fn let_statement(p: &mut Parser) -> Parsed {
    p.next()?;
    let variable = p.expect_name()?;
    let kind = if p.accept(":") {
        Some(type_until(p, ":=")?)
    } else {
        None
    };
    p.expect(":=")?;
    let value = p.expression()?;
    p.expect("in")?;
    if variable == "_" {
        return Ok(Node::new("Evaluate").with("expression", value));
    }
    if let Some(kind) = kind {
        return Ok(Node::new("Declaration")
            .with("name", variable)
            .with("type", kind)
            .with("value", value));
    }
    let arguments = value.node_list("arguments");
    if value.is("Call")
        && value.str("callee") == Some("List.app")
        && let [array, tail] = arguments.as_slice()
        && array.is_name(&variable)
        && tail.is("ArrayLiteral")
        && let [element] = tail.nodes("elements").as_slice()
    {
        return Ok(Node::new("ArrayAppend")
            .with("array", array.clone())
            .with("value", (*element).clone()));
    }
    if value.is("Call")
        && matches!(
            value.str("callee"),
            Some("with_item" | "real_with_item" | "HostIO.text_with_item")
        )
        && arguments
            .first()
            .and_then(|array| array.str("name"))
            .is_some_and(|array| array == variable)
    {
        let mut rest = arguments.into_iter().skip(1);
        let index = rest.next().unwrap_or(Node::new("Number"));
        let element = rest.next().unwrap_or(Node::new("Number"));
        return Ok(Node::new("IndexAssignment")
            .with("name", variable)
            .with("index", index)
            .with("value", element));
    }
    Ok(Node::new("Assignment")
        .with("name", variable)
        .with("operator", "=")
        .with("value", value))
}

fn result_statement(p: &mut Parser) -> Parsed {
    p.skip_newlines();
    let conditional = p.accept("if");
    let value = p.expression()?;
    p.skip_newlines();
    if !conditional {
        return Ok(Node::new("Return").with("value", value));
    }
    p.expect("then")?;
    let then = block(vec![result_statement(p)?]);
    p.expect("else")?;
    let otherwise = block(vec![result_statement(p)?]);
    Ok(Node::new("If")
        .with("condition", value)
        .with("then", then)
        .with("otherwise", otherwise))
}

/// Definitions and fixpoints can return a pure term or an action result.
fn definition(p: &mut Parser) -> Parsed {
    p.next()?;
    let function_name = p.expect_name()?;
    let mut parameters = Vec::new();
    while p.accept("(") {
        let parameter = p.expect_name()?;
        p.expect(":")?;
        let kind = type_until(p, ")")?;
        p.expect(")")?;
        // (no_arguments : unit) stands for no parameters.
        if kind != "nothing" && !(parameter == "ut_struct" && kind == "nat") {
            parameters.push(
                Node::new("Parameter")
                    .with("name", parameter)
                    .with("type", kind),
            );
        }
    }
    if p.accept("{") {
        type_until(p, "}")?;
        p.expect("}")?;
    }
    p.expect(":")?;
    let action = p.is("Action");
    let return_type = type_until(p, ":=")?;
    p.expect(":=")?;
    p.skip_newlines();
    let wrapped = p.is("value") && p.is_at("(", 1);
    if !wrapped && !action && return_type != "nothing" {
        let result = result_statement(p)?;
        if !p.is("with") {
            p.expect(".")?;
        }
        return Ok(Node::new("Function")
            .with("name", function_name)
            .with("parameters", parameters)
            .with("returnType", return_type)
            .with("body", block(vec![result])));
    }
    if wrapped {
        p.next()?;
    }
    p.expect("(")?;
    let mut statements = sequence(p, None)?.node_list("statements");
    p.expect(")")?;
    p.accept(".");
    // `stop default` only gives a value to a function whose last statement
    // does not return.
    if statements.last().is_some_and(|last| {
        last.is("Return")
            && last
                .node("value")
                .and_then(|value| value.str("name"))
                .is_some_and(|value| value == "default")
    }) {
        statements.pop();
    }
    Ok(Node::new("Function")
        .with("name", function_name)
        .with("parameters", parameters)
        .with("returnType", return_type)
        .with("body", block(statements)))
}

/// Whether the next token starts an argument of an application.
fn starts_atom(p: &Parser) -> bool {
    match p.kind(0) {
        TokenType::Number | TokenType::Text => true,
        TokenType::Name => !KEYWORDS.contains(&p.value(0)),
        _ => p.is("(") || p.is("["),
    }
}

/// The runtime functions the emitter writes for meta operations.
const REAL_OPERATIONS: &[(&str, &str)] = &[
    ("add", "PrimFloat.add"),
    ("subtract", "PrimFloat.sub"),
    ("multiply", "PrimFloat.mul"),
    ("realDivide", "PrimFloat.div"),
    ("remainder", "real_remainder"),
    ("equal", "PrimFloat.eqb"),
    ("less", "PrimFloat.ltb"),
    ("lessOrEqual", "PrimFloat.leb"),
    ("greater", "real_gt"),
    ("greaterOrEqual", "real_ge"),
];

fn real_power(value: &Node) -> bool {
    value.is("Binary") && value.str("operator") == Some("power") && is_real(value)
}

fn power_operand(value: &Node) -> Node {
    if is_real(value) {
        value.clone()
    } else {
        Node::new("ToReal")
            .with("operand", value.clone())
            .with("type", "real")
    }
}

fn real_array(value: &Node) -> bool {
    value.str("type") == Some("array<real>")
}

fn application(callee: String, mut values: Vec<Node>) -> Node {
    if callee == "String.append"
        && let [prefix, value] = values.as_slice()
        && prefix.is("Text")
        && prefix.str("value") == Some("")
    {
        return Node::new("Interpolation").with("parts", vec![value.clone()]);
    }
    if values.first().is_some_and(|value| {
        value.is("Name") && matches!(value.str("name"), Some("ut_struct" | "ut_struct_zero"))
    }) {
        values.remove(0);
    }
    if values.is_empty() {
        return Node::new("Call")
            .with("callee", callee)
            .with("arguments", values);
    }
    let mut values = values.into_iter();
    let first = values.next().unwrap_or(Node::new("Number"));
    let mut second = || values.next().unwrap_or(Node::new("Number"));
    if let Some((operator, _)) = REAL_OPERATIONS
        .iter()
        .find(|(_, spelling)| *spelling == callee)
    {
        return binary(operator, first, second());
    }
    let operation = callee
        .strip_prefix("ut_scalar_characters")
        .and_then(|rest| {
            rest.trim_start_matches(|c: char| c.is_ascii_digit())
                .strip_prefix('_')
        })
        .filter(|op| matches!(*op, "item" | "size"))
        .unwrap_or(&callee);
    match operation {
        "real_of_integer" => first,
        "PrimFloat.opp" if first.is("Number") => first
            .clone()
            .with("value", -first.number("value").unwrap_or(0.0)),
        "PrimFloat.opp" => Node::new("Unary")
            .with("operator", "negate")
            .with("operand", first)
            .with("type", "real"),
        "Bool.eqb" | "String.eqb" => binary("equal", first, second()),
        "Z.quot" => binary("divide", first, second()),
        "Z.rem" => binary("remainder", first, second()),
        "show" | "HostIO.result" => first,
        "item" | "real_item" | "HostIO.text_item" => Node::new("Index")
            .with("array", first)
            .with("index", second()),
        "size" | "real_size" | "HostIO.text_size" => Node::new("Length").with("array", first),
        "filled" | "real_filled" | "HostIO.text_filled" => {
            let array = Node::new("NewArray")
                .with("length", first)
                .with("fill", second());
            if callee == "HostIO.text_filled" {
                array.with("type", "array<text>")
            } else if callee == "real_filled" {
                array.with("type", "array<real>")
            } else {
                array
            }
        }
        _ => Node::new("Call").with("callee", callee).with(
            "arguments",
            std::iter::once(first).chain(values).collect::<Vec<_>>(),
        ),
    }
}

/// A literal, a parenthesized expression, a list [a; b] or a dotted name.
fn atom(p: &mut Parser) -> Parsed {
    // Juxtaposed arguments bypass expression(), so locate each atom independently.
    p.concrete_rule("atom", read_atom)
}

fn read_atom(p: &mut Parser) -> Parsed {
    if p.accept("fun") {
        return super::proof_callbacks::proof_lambda(p, type_until);
    }
    if p.accept("(") {
        let inner = p.expression()?;
        p.expect(")")?;
        return Ok(inner);
    }

    if p.accept("[") {
        let mut elements = Vec::new();
        while !p.accept("]") {
            elements.push(p.expression()?);
            p.accept(";");
        }
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
    }
    if p.kind(0) == TokenType::Number && p.is_at("%", 1) && p.is_at("float", 2) {
        let value = p.base_primary()?;
        p.expect("%")?;
        p.expect("float")?;
        return Ok(value.with("type", "real"));
    }
    if p.kind(0) != TokenType::Name {
        return p.base_primary();
    }
    if p.is("true") || p.is("false") {
        return Ok(Node::new("Boolean").with("value", p.next_value()? == "true"));
    }
    if p.accept("tt") {
        return Ok(Node::new(UNIT_ARGUMENT));
    }
    let mut written = p.next_value()?;
    while p.is(".") && p.kind(1) == TokenType::Name {
        p.next()?;
        written = format!("{written}.{}", p.next_value()?);
    }
    Ok(name(written))
}

/// negb (a =? b) is a != b.
pub(crate) fn not_equal(expression: Node) -> Node {
    let comparison = expression
        .node("operand")
        .filter(|operand| operand.is("Binary") && operand.str("operator") == Some("equal"));
    match comparison {
        Some(operand) if expression.is("Unary") && expression.str("operator") == Some("not") => {
            operand.clone().with("operator", "notEqual")
        }
        _ => expression,
    }
}

impl ParserDialect for Rocq {
    fn item(&self, p: &mut Parser) -> Parsed {
        if p.kind(0) == TokenType::Comment {
            let token = p.next()?;
            return Ok(comment_node(p, &token));
        }
        if p.is("Load") {
            let words = skip_command(p)?;
            p.state::<Reading>().host_library_loaded |= words == ["Load", "common_library_io"];
            return Ok(Node::new("Import").with("text", format!("{}.", words.join(" "))));
        }
        // #[bypass_check(guard)] lets a function call itself freely.
        if p.is("#") && p.is_at("[", 1) {
            while !p.accept("]") {
                p.next()?;
            }
            return Ok(empty());
        }
        if p.is("Fixpoint") || p.is("with") || p.is("Definition") {
            return definition(p);
        }
        if p.is("Eval") && (p.is_at("compute", 1) || p.is_at("vm_compute", 1)) && p.is_at("in", 2) {
            if p.kind(3) == TokenType::Text && p.is_at(".", 4) {
                return literal_output(p);
            }
            if let Some(close) = p.closing_parenthesis(3)
                && p.is_at(":", close - 2)
                && p.is_at("Z", close - 1)
                && p.is_at(".", close + 1)
            {
                p.position += 4;
                let value = p.expression()?;
                p.expect(":")?;
                p.expect("Z")?;
                p.expect(")")?;
                p.expect(".")?;
                return Ok(Node::new("Print")
                    .with("value", value)
                    .with("newline", true));
            }
        }
        // The generated Eval command displays output from the main action.
        skip_command(p)?;
        Ok(empty())
    }

    fn statement(&self, p: &mut Parser) -> Parsed {
        if random_binding(p) {
            let variable = p.expect_name()?;
            p.expect("<-")?;
            let value = random_action(p)?;
            p.expect(";;")?;
            return Ok(if variable == "_" {
                Node::new("Evaluate").with("expression", value)
            } else {
                Node::new("Declaration")
                    .with("name", variable)
                    .with("type", "integer")
                    .with("value", value)
            });
        }
        if p.is("let") {
            return let_statement(p);
        }
        let standard_error = p.is("HostIO")
            && p.is_at(".", 1)
            && (p.is_at("print_error", 2) || p.is_at("print_error_line", 2));
        if standard_error || p.is("print_line") || p.is("print") {
            if standard_error {
                if !p.state::<Reading>().host_library_loaded {
                    return Err(GrammarError::new(
                        "Rocq standard error requires Load common_library_io.",
                    ));
                }
                p.position += 2;
            }
            let newline = p.next_value()?.ends_with("_line");
            let value = atom(p)?;
            p.expect(";;")?;
            let kind = if standard_error {
                "PrintError"
            } else {
                "Print"
            };
            return Ok(Node::new(kind)
                .with("value", value)
                .with("newline", newline));
        }
        if p.accept("call") {
            let expression = atom(p)?;
            p.expect(";;")?;
            return Ok(Node::new("Evaluate").with("expression", expression));
        }
        if p.is("HostIO")
            && p.is_at(".", 1)
            && (p.is_at("write_byte", 2)
                || crate::meta::io::OPERATIONS
                    .values()
                    .any(|op| file_output(op) && op.name.replace('-', "_") == p.value(2)))
        {
            let mut expression = p.expression()?;
            if expression.str("callee") == Some("HostIO.write_byte") {
                expression = byte_action(p, "WriteByte", &expression)?;
            }
            p.expect(";;")?;
            return Ok(Node::new("Evaluate").with("expression", expression));
        }
        let binding = binder(p)?;
        let statement = control(p, binding.as_deref())?;
        p.expect(";;")?;
        Ok(statement)
    }

    /// f a b: a name applied to the atoms after it.
    fn primary(&self, p: &mut Parser) -> Parsed {
        let head = atom(p)?;
        if !matches!(head.kind.as_str(), "Name" | "Call" | "Invoke" | "Lambda") || !starts_atom(p) {
            return Ok(head);
        }
        let mut values = Vec::new();
        let mut has_unit = false;
        while starts_atom(p) {
            let value = atom(p)?;
            if !value.is(UNIT_ARGUMENT) {
                values.push(value);
            } else {
                has_unit = true;
            }
        }
        if !head.is("Name") {
            return Ok(Node::new("Invoke")
                .with("target", head)
                .with("arguments", values));
        }
        let callee = head.str("name").unwrap_or_default().to_owned();
        if matches!(
            callee.as_str(),
            "HostIO.text_filled" | "HostIO.text_with_item"
        ) {
            let arity = if callee == "HostIO.text_filled" { 2 } else { 3 };
            let structural = values
                .first()
                .is_some_and(|arg| arg.is_name("ut_struct") || arg.is_name("ut_struct_zero"));
            if !p.state::<Reading>().host_library_loaded
                || values.len() != arity
                || has_unit
                || structural
            {
                return Err(GrammarError::new(format!(
                    "{callee} requires Load common_library_io and {arity} arguments"
                )));
            }
        }
        if callee == "HostIO.real_power" {
            if !p.state::<Reading>().host_library_loaded || values.len() != 2 {
                return Err(GrammarError::new(
                    "HostIO.real_power requires Load common_library_io and two arguments",
                ));
            }
            return Ok(binary("power", values.remove(0), values.remove(0)).with("type", "real"));
        }
        if values.is_empty() {
            return Ok(Node::new("Call")
                .with("callee", callee)
                .with("arguments", Vec::<Node>::new()));
        }
        Ok(application(callee, values))
    }
}

// ---- writing ----

/// The names of the functions in a group that call each other.
#[derive(Default)]
struct Writing {
    group: Vec<String>,
    variables: HashMap<String, String>,
    functions: HashMap<String, Node>,
    structural: Vec<String>,
    current: String,
    return_type: String,
    used_names: HashSet<String>,
    input_count: usize,
    host_io: bool,
    io_functions: HashSet<String>,
    loop_exits: Vec<String>,
}

fn host_primitive(node: &Node) -> bool {
    matches!(
        node.kind.as_str(),
        "ProcessArguments" | "ReadByte" | "WriteByte" | "RandomBelow" | "CollectionCall"
    ) || crate::meta::io::OPERATIONS.contains_key(&node.kind)
}

fn host_call(node: &Node, functions: &HashSet<String>) -> bool {
    node.is("Call")
        && node
            .str("callee")
            .is_some_and(|callee| functions.contains(callee))
}

fn has_host_io(program: &Node, functions: &HashSet<String>) -> bool {
    let mut found = false;
    walk(program, |part| {
        found |= part.is("PrintError") || host_primitive(part) || host_call(part, functions)
    });
    found
}

// A pure value discards the output buffer. Procedures already return actions.
fn prints_value_function(item: &Node) -> bool {
    let mut prints = false;
    if !is_procedure(item) {
        walk(item, |part| prints |= part.is("Print"));
    }
    prints
}

fn host_functions(functions: &[Node]) -> HashSet<String> {
    let mut effects = HashSet::new();
    loop {
        let count = effects.len();
        for item in functions {
            if let Some(name) = item.str("name").filter(|name| !effects.contains(*name))
                && (has_host_io(item, &effects) || prints_value_function(item))
            {
                effects.insert(name.to_owned());
            }
        }
        if count == effects.len() {
            return effects;
        }
    }
}

fn io_action(e: &mut Emitter, expression: &Node) -> Result<String> {
    if expression.is("CollectionCall") {
        let callee =
            expression
                .str("callee")
                .unwrap_or_default()
                .replacen("CommonLibrary.", "HostIO.", 1);
        return call(e, &callee, &expression.nodes("arguments"), 0.0);
    }
    if expression.is("Call") {
        return Ok(format!(
            "HostIO.result {}",
            e.expression_in(expression, 8.0)?
        ));
    }
    let callee = io_spelling(&expression.kind)
        .ok_or_else(|| GrammarError::new(format!("Unknown {} action", expression.kind)))?;
    if expression.is("ProcessArguments") {
        let value =
            Node::new("Boolean").with("value", expression.flag("includeProgram").unwrap_or(false));
        return call(e, &callee, &[&value], 0.0);
    }
    call(e, &callee, &expression.nodes("arguments"), 0.0)
}

fn bind_inputs(e: &mut Emitter, statement: &Node) -> Result<Node> {
    let mut bound = statement.clone();
    let mut fields = vec!["index", "value", "expression", "start", "end", "array"];
    if statement.is("If") {
        fields.push("condition");
    }
    for field in fields {
        if let Some(value) = statement.node(field) {
            let mut lines = Vec::new();
            let direct_write = statement.is("Evaluate") && field == "expression";
            let value = bind_expression(e, value.clone(), &mut lines, direct_write)?;
            for line in lines {
                e.line(&line);
            }
            bound = bound.with(field, value);
        }
    }
    Ok(bound)
}

fn bind_value(e: &mut Emitter, value: Value, lines: &mut Vec<String>) -> Result<Value> {
    match value {
        Value::Node(node) => bind_expression(e, node, lines, false).map(Value::Node),
        Value::List(items) => items
            .into_iter()
            .map(|item| bind_value(e, item, lines))
            .collect::<Result<Vec<_>>>()
            .map(Value::List),
        other => Ok(other),
    }
}

fn bind_expression(
    e: &mut Emitter,
    mut expression: Node,
    lines: &mut Vec<String>,
    direct_write: bool,
) -> Result<Node> {
    let guarded = expression
        .str("operator")
        .filter(|operator| matches!(*operator, "and" | "or"));
    let action = if expression.is("Binary")
        && let Some(operator) = guarded
        && has_host_io(
            field(&expression, "right")?,
            &e.state::<Writing>().io_functions,
        ) {
        let left = input_expression(e, field(&expression, "left")?)?;
        let right = input_expression(e, field(&expression, "right")?)?;
        format!("HostIO.{operator}_values ({left}) ({right})")
    } else {
        let mut fields = std::mem::take(&mut expression.fields);
        // The array length is evaluated before the fill value.
        if expression.is("NewArray")
            && let Some(length) = fields.remove("length")
        {
            expression
                .fields
                .insert("length".into(), bind_value(e, length, lines)?);
        }
        for (field, value) in fields {
            expression
                .fields
                .insert(field, bind_value(e, value, lines)?);
        }
        if (host_primitive(&expression) && (!direct_write || !direct_output(&expression.kind)))
            || host_call(&expression, &e.state::<Writing>().io_functions)
        {
            io_action(e, &expression)?
        } else {
            return Ok(expression);
        }
    };
    let writing = e.state::<Writing>();
    let variable = loop {
        writing.input_count += 1;
        let variable = format!("{INPUT_PREFIX}{}", writing.input_count);
        if !writing.used_names.contains(&variable) {
            break variable;
        }
    };
    lines.push(format!("{variable} <- {action} ;;"));
    Ok(Node::new("RocqBoundValue")
        .with("name", variable)
        .with_opt("type", expression.str("type").map(str::to_owned)))
}

fn input_expression(e: &mut Emitter, expression: &Node) -> Result<String> {
    let mut lines = Vec::new();
    let value = bind_expression(e, expression.clone(), &mut lines, false)?;
    lines.push(format!("pure ({})", e.expression(&value)?));
    Ok(lines.join(" "))
}

/// The variables a block assigns that it did not declare, in order: the
/// state an if or a loop hands back.
fn assigned_variables(body: &Node) -> Vec<String> {
    let mut declared: Vec<String> = Vec::new();
    let mut assigned: Vec<String> = Vec::new();
    each_statement(body, &mut |statement| {
        let variable = if statement.is("ArrayAppend") {
            statement.node("array").and_then(|array| array.str("name"))
        } else {
            statement.str("name")
        }
        .unwrap_or_default()
        .to_owned();
        if statement.is("Declaration") {
            declared.push(variable);
        } else if statement.is("CountingLoop") {
            declared.push(statement.str("variable").unwrap_or_default().to_owned());
        } else if matches!(
            statement.kind.as_str(),
            "Assignment" | "IndexAssignment" | "ArrayAppend"
        ) && !declared.contains(&variable)
            && !assigned.contains(&variable)
        {
            assigned.push(variable);
        }
    });
    assigned
}

/// Whether a block ends by returning, so it hands back no state.
fn terminates(statement: &Node) -> bool {
    statement.is("Return")
        || statement.is("LoopControl") && statement.str("action") == Some("break")
}

fn returns(block: Option<&Node>) -> bool {
    block
        .and_then(|block| {
            block
                .nodes("statements")
                .last()
                .map(|last| terminates(last))
        })
        .unwrap_or(false)
}

/// Whether every path through an if returns.
fn always_returns(statement: &Node) -> bool {
    if !returns(statement.node("then")) {
        return false;
    }
    match statement.node("otherwise") {
        Some(rest) if rest.is("If") => always_returns(rest),
        rest => returns(rest),
    }
}

/// How a state of the given variables is bound, received and handed back.
struct State {
    binder: String,
    pattern: String,
    value: String,
}

fn state_spellings(variables: &[String]) -> State {
    match variables {
        [] => State {
            binder: String::new(),
            pattern: "_".into(),
            value: "tt".into(),
        },
        [only] => State {
            binder: format!("{only} <- "),
            pattern: only.clone(),
            value: only.clone(),
        },
        _ => {
            let tuple = format!("({})", variables.join(", "));
            State {
                binder: format!("'{tuple} <- "),
                pattern: format!("'{tuple}"),
                value: tuple,
            }
        }
    }
}

/// Adds text to the last line written.
fn append(e: &mut Emitter, text: &str) {
    if let Some(last) = e.lines.last_mut() {
        last.push_str(text);
    }
}

/// Statements of which a last return ends the action: no `;;` follows.
fn statements(e: &mut Emitter, statements: &[&Node]) -> Result<()> {
    for (index, statement) in statements.iter().enumerate() {
        if index == statements.len() - 1 && terminates(statement) {
            e.statement(&(*statement).clone().with("final", true))?;
        } else {
            e.statement(statement)?;
        }
    }
    Ok(())
}

/// The statements of a block, one level deeper, and then `ending` unless
/// the block returns.
fn action(e: &mut Emitter, block: Option<&Node>, ending: &str) -> Result<()> {
    e.depth += 1;
    let list = block
        .map(|block| block.nodes("statements"))
        .unwrap_or_default();
    statements(e, &list)?;
    if !returns(block) {
        e.line(ending);
    }
    e.depth -= 1;
    Ok(())
}

/// A printed value is text: a literal, joined parts or a shown value.
fn printed(e: &mut Emitter, value: &Node) -> Result<String> {
    if value.is("Text") {
        return Ok(e.quote(value.str("value").unwrap_or_default()));
    }
    if value.is("Interpolation") {
        return e.expression_in(value, 8.0);
    }
    Ok(format!("(show {})", e.expression_in(value, 8.0)?))
}

fn declaration(e: &mut Emitter, statement: &Node) -> Result<String> {
    let variable = statement.str("name").unwrap_or_default();
    let value = statement.node("value");
    let kind = statement.str("type").unwrap_or("integer");
    e.state::<Writing>()
        .variables
        .insert(variable.to_owned(), kind.to_owned());
    let initial = match value {
        Some(value) => e.initial_value(value, kind)?,
        None if kind == "array<real>" => "[]".into(),
        None => e.initial_value(&default_value(kind), kind)?,
    };
    Ok(format!(
        "let {variable} : {} := {initial} in",
        e.type_name(kind)
    ))
}

fn if_statement_lines(e: &mut Emitter, statement: &Node) -> Result<()> {
    let variables = if always_returns(statement) {
        Vec::new()
    } else {
        assigned_variables(&block(vec![statement.clone()]))
    };
    let state = state_spellings(&variables);
    let ending = format!("pure {}", state.value);
    let condition = e.expression(field(statement, "condition")?)?;
    e.line(&format!("{}(if {condition} then", state.binder));
    action(e, statement.node("then"), &ending)?;
    let mut rest = statement.node("otherwise");
    while let Some(next) = rest.filter(|next| next.is("If")) {
        let value = field(next, "condition")?;
        if has_host_io(value, &e.state::<Writing>().io_functions) {
            let mut lines = Vec::new();
            let value = bind_expression(e, value.clone(), &mut lines, false)?;
            e.line("else");
            e.depth += 1;
            for line in lines {
                e.line(&line);
            }
            let condition = e.expression(&value)?;
            e.line(&format!("if {condition} then"));
            e.depth -= 1;
        } else {
            let condition = e.expression(value)?;
            e.line(&format!("else if {condition} then"));
        }
        action(e, next.node("then"), &ending)?;
        rest = next.node("otherwise");
    }
    e.line("else");
    action(e, rest, &ending)?;
    append(e, ") ;;");
    Ok(())
}

fn while_lines(e: &mut Emitter, statement: &Node) -> Result<()> {
    let body = field(statement, "body")?;
    let state = state_spellings(&assigned_variables(body));
    let value = field(statement, "condition")?;
    let breaks = has_loop_break(statement);
    let (callee, condition) = if breaks {
        ("HostIO.loop_while_break", input_expression(e, value)?)
    } else if has_host_io(value, &e.state::<Writing>().io_functions) {
        ("HostIO.loop_while_io", input_expression(e, value)?)
    } else {
        ("loop_while", e.expression(value)?)
    };
    e.line(&format!(
        "{}{callee} (fun {} => {condition}) (fun {} =>",
        state.binder, state.pattern, state.pattern
    ));
    emit_loop_body(e, body, &state, breaks)
}

fn emit_loop_body(e: &mut Emitter, body: &Node, state: &State, breaks: bool) -> Result<()> {
    if breaks {
        e.state::<Writing>().loop_exits.push(state.value.clone());
    }
    action(e, Some(body), &format!("pure {}", state.value))?;
    if breaks {
        e.state::<Writing>().loop_exits.pop();
    }
    append(e, &format!(") {} ;;", state.value));
    Ok(())
}

fn counting_lines(e: &mut Emitter, statement: &Node) -> Result<()> {
    let body = field(statement, "body")?;
    let breaks = has_loop_break(statement);
    let callee = if breaks {
        "HostIO.for_range_break"
    } else {
        "for_range"
    };
    let state = state_spellings(&assigned_variables(body));
    let variable = statement.str("variable").unwrap_or_default();
    let start = e.expression_in(field(statement, "start")?, 8.0)?;
    let end = e.expression_in(field(statement, "end")?, 8.0)?;
    e.line(&format!(
        "{}{callee} {start} {end} (fun {variable} {} =>",
        state.binder, state.pattern
    ));
    emit_loop_body(e, body, &state, breaks)
}

fn for_each_lines(e: &mut Emitter, statement: &Node) -> Result<()> {
    let body = field(statement, "body")?;
    let breaks = has_loop_break(statement);
    let callee = if breaks {
        "HostIO.for_each_text_break"
    } else {
        "HostIO.for_each_text"
    };
    let state = state_spellings(&assigned_variables(body));
    let variable = statement.str("variable").unwrap_or_default();
    let array = e.expression_in(field(statement, "array")?, 8.0)?;
    e.line(&format!(
        "{}{callee} {array} (fun {variable} {} =>",
        state.binder, state.pattern
    ));
    emit_loop_body(e, body, &state, breaks)
}

/// Applications bind tighter than every operator.
fn applied(written: String, parent: f64) -> String {
    if parent > 6.0 {
        format!("({written})")
    } else {
        written
    }
}

/// An application whose arguments that are not single words are
/// parenthesized.
pub(in crate::formal) fn call(
    e: &mut Emitter,
    callee: &str,
    values: &[&Node],
    parent: f64,
) -> Result<String> {
    let written = if values.is_empty() {
        "tt".to_owned()
    } else {
        values
            .iter()
            .map(|value| e.expression_in(value, 8.0))
            .collect::<Result<Vec<_>>>()?
            .join(" ")
    };
    Ok(applied(format!("{callee} {written}"), parent))
}

fn argument(e: &mut Emitter, value: &Node, kind: &str, parent: f64) -> Result<String> {
    let converted = real_value(value, kind, &e.syntax);
    e.expression_in(converted.as_ref().unwrap_or(value), parent)
}

fn parenthesized(written: String, parent: f64) -> String {
    if parent > 0.0 {
        format!("({written})")
    } else {
        written
    }
}

/// Rocq's && and || bind as tightly as + and *, and comparisons more
/// loosely, so an operand that is an operation keeps its parentheses.
fn logical(e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
    let mut operand = |part: &Node| -> Result<String> {
        let written = e.expression(part)?;
        Ok(if part.is("Binary") {
            format!("({written})")
        } else {
            written
        })
    };
    let left = operand(field(expression, "left")?)?;
    let right = operand(field(expression, "right")?)?;
    let spelled = e
        .syntax
        .operator(expression.str("operator").unwrap_or_default())
        .unwrap_or_default();
    Ok(parenthesized(format!("{left} {spelled} {right}"), parent))
}

fn is_procedure(item: &Node) -> bool {
    item.str("returnType").is_none_or(|kind| kind == "nothing")
}

fn standalone_callable(item: &Node) -> bool {
    let higher_order = item
        .nodes("parameters")
        .first()
        .and_then(|param| param.str("type"))
        .and_then(function_signature)
        .is_some();
    let starts_with_real = item
        .nodes("parameters")
        .first()
        .is_some_and(|param| is_real(param));
    if !higher_order && !starts_with_real {
        return false;
    }
    let name = item.str("name");
    let mut recursive = false;
    walk(item, |part| {
        recursive |= (part.is("Call") && part.str("callee") == name)
            || (part.is("FunctionReference") && part.str("name") == name);
    });
    !recursive
}

fn signature(e: &mut Emitter, item: &Node, first: bool, definition: bool) -> String {
    let parameters = item.nodes("parameters");
    let mut written = Vec::new();
    let mut structural = "no_arguments".to_owned();
    let dummy = !definition
        && parameters
            .first()
            .is_some_and(|parameter| is_real(parameter));
    if dummy {
        structural = "ut_struct".to_owned();
        written.push("(ut_struct : nat)".to_owned());
    }
    if parameters.is_empty() {
        written.push("(no_arguments : unit)".to_owned());
    }
    for (index, parameter) in parameters.iter().enumerate() {
        let parameter_name = parameter.str("name").unwrap_or_default();
        if index == 0 && !dummy {
            structural = parameter_name.to_owned();
        }
        let kind = e.type_name(parameter.str("type").unwrap_or_default());
        written.push(format!("({parameter_name} : {kind})"));
    }
    let opening = if definition {
        "Definition"
    } else if first {
        "Fixpoint"
    } else {
        "with"
    };
    let function_name = item.str("name").unwrap_or_default();
    let mut head = format!("{opening} {function_name} {}", written.join(" "));
    if !definition {
        head.push_str(&format!(" {{struct {structural}}}"));
    }
    if is_procedure(item) {
        format!("{head} : Action unit unit := (")
    } else {
        let returns = e.type_name(item.str("returnType").unwrap_or_default());
        if e.state::<Writing>().io_functions.contains(function_name) {
            format!("{head} : Action ({returns}) ({returns}) := (")
        } else {
            format!("{head} : {returns} := value (")
        }
    }
}

impl EmitterDialect for Rocq {
    fn quote(&self, _e: &Emitter, value: &str) -> String {
        format!("\"{}\"", value.replace('"', "\"\""))
    }

    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if real_power(expression) {
            let left = power_operand(field(expression, "left")?);
            let right = power_operand(field(expression, "right")?);
            return call(e, "HostIO.real_power", &[&left, &right], parent);
        }
        match expression.kind.as_str() {
            "Interpolation" => {
                let parts = expression.node_list("parts");
                let written = e.interpolation(&parts)?;
                Ok(parenthesized(written, parent))
            }
            "RocqBoundValue" => Ok(expression.str("name").unwrap_or_default().into()),
            "Unary" if expression.str("operator") == Some("negate") && is_real(expression) => {
                call(e, "PrimFloat.opp", &[field(expression, "operand")?], parent)
            }
            "Call" => {
                let callee = expression.str("callee").unwrap_or_default();
                let state = e.state::<Writing>();
                let function = state.functions.get(callee).cloned();
                let structural = state.structural.iter().any(|name| name == callee);
                let current = state.structural.contains(&state.current);
                let parameters = function
                    .as_ref()
                    .map(|node| node.nodes("parameters"))
                    .unwrap_or_default();
                let arguments = expression.nodes("arguments");
                let mut written = Vec::new();
                if structural {
                    written.push(
                        if current {
                            "ut_struct"
                        } else {
                            "ut_struct_zero"
                        }
                        .to_owned(),
                    );
                }
                for (index, value) in arguments.iter().enumerate() {
                    let kind = parameters
                        .get(index)
                        .and_then(|parameter| parameter.str("type"))
                        .unwrap_or_default();
                    written.push(argument(e, value, kind, 8.0)?);
                }
                if written.is_empty() {
                    written.push("tt".to_owned());
                }
                Ok(applied(format!("{callee} {}", written.join(" ")), parent))
            }
            "ArrayLiteral" => {
                let kind = if real_array(expression) {
                    "real"
                } else {
                    "integer"
                };
                Ok(format!(
                    "[{}]",
                    expression
                        .nodes("elements")
                        .iter()
                        .map(|element| argument(e, element, kind, 0.0))
                        .collect::<Result<Vec<_>>>()?
                        .join("; ")
                ))
            }
            "NewArray" => {
                let length = field(expression, "length")?;
                let fill = field(expression, "fill")?;
                let convert = if real_array(expression) {
                    real_value(fill, "real", &e.syntax)
                } else {
                    None
                };
                let operation = if expression.str("type") == Some("array<text>") {
                    "HostIO.text_filled"
                } else if real_array(expression) {
                    "real_filled"
                } else {
                    "filled"
                };
                call(
                    e,
                    operation,
                    &[length, convert.as_ref().unwrap_or(fill)],
                    parent,
                )
            }
            "Index" => {
                let array = field(expression, "array")?;
                let index = field(expression, "index")?;
                let callee =
                    if e.state::<Writing>().host_io && array.str("type") == Some("array<text>") {
                        "HostIO.text_item"
                    } else if array.str("type") == Some("array<text>")
                        && let Some((_, binding)) = e
                            .runtime_operations
                            .iter()
                            .find(|(k, _)| *k == "TextCharacters")
                    {
                        return call(e, &format!("{binding}_item"), &[array, index], parent);
                    } else if real_array(array) {
                        "real_item"
                    } else {
                        "item"
                    };
                call(e, callee, &[array, index], parent)
            }
            "Length" => {
                let array = field(expression, "array")?;
                let callee =
                    if e.state::<Writing>().host_io && array.str("type") == Some("array<text>") {
                        "HostIO.text_size"
                    } else if array.str("type") == Some("array<text>")
                        && let Some((_, binding)) = e
                            .runtime_operations
                            .iter()
                            .find(|(k, _)| *k == "TextCharacters")
                    {
                        return call(e, &format!("{binding}_size"), &[array], parent);
                    } else if real_array(array) {
                        "real_size"
                    } else {
                        "size"
                    };
                call(e, callee, &[array], parent)
            }
            _ => e.base_expression_in(expression, parent),
        }
    }

    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let converted = with_real_operands(expression, &e.syntax);
        let expression = converted.as_ref().unwrap_or(expression);
        let operator = expression.str("operator").unwrap_or_default();
        let left = field(expression, "left")?;
        let right = field(expression, "right")?;
        if (operator == "realDivide" || is_real(left) || is_real(right))
            && let Some((_, operation)) = REAL_OPERATIONS.iter().find(|(kind, _)| *kind == operator)
        {
            return call(e, operation, &[left, right], parent);
        }
        match operator {
            "equal" if left.str("type") == Some("boolean") => {
                return call(e, "Bool.eqb", &[left, right], parent);
            }
            "equal" if left.str("type") == Some("text") => {
                return call(e, "String.eqb", &[left, right], parent);
            }
            "divide" => return call(e, "Z.quot", &[left, right], parent),
            "remainder" => return call(e, "Z.rem", &[left, right], parent),
            "and" | "or" => return logical(e, expression, parent),
            "notEqual" => {
                let equal = expression.clone().with("operator", "equal");
                let written = e.binary(&equal, 0.0)?;
                return Ok(applied(format!("negb ({written})"), parent));
            }
            _ => {}
        }
        let spelled = comparison(operator).or(if operator == "equal" {
            e.syntax.operators.equal
        } else {
            None
        });
        match spelled {
            Some(spelled) => {
                let left = e.expression_in(left, 5.0)?;
                let right = e.expression_in(right, 5.0)?;
                Ok(parenthesized(format!("{left} {spelled} {right}"), parent))
            }
            None => e.base_binary(expression, parent),
        }
    }

    /// "text " ++ show value: text joined with the shown values.
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        // Bare show is also the print adapter and is unwrapped on input.
        if let [part] = parts
            && !part.is("Text")
        {
            return Ok(format!(
                "String.append \"\" (show {})",
                e.expression_in(part, 8.0)?
            ));
        }
        Ok(parts
            .iter()
            .map(|part| {
                if part.is("Text") {
                    Ok(e.quote(part.str("value").unwrap_or_default()))
                } else {
                    Ok(format!("show {}", e.expression_in(part, 8.0)?))
                }
            })
            .collect::<Result<Vec<_>>>()?
            .join(" ++ "))
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let bound;
        let statement = if e.state::<Writing>().host_io {
            bound = bind_inputs(e, statement)?;
            &bound
        } else {
            statement
        };
        match statement.kind.as_str() {
            "Print" | "PrintError" => {
                let printer = if statement.is("PrintError") {
                    "HostIO.print_error"
                } else {
                    "print"
                };
                let suffix = if statement.flag("newline") == Some(true) {
                    "_line"
                } else {
                    ""
                };
                let value = printed(e, field(statement, "value")?)?;
                e.line(&format!("{printer}{suffix} {value} ;;"));
            }
            "Evaluate" => {
                // A value nobody reads is bound to _.
                let expression = field(statement, "expression")?;
                let line = if direct_output(&expression.kind) {
                    format!("{} ;;", io_action(e, expression)?)
                } else if expression.is("RocqBoundValue")
                    || expression.str("type").is_some_and(|kind| kind != "nothing")
                {
                    format!("let _ := {} in", e.expression(expression)?)
                } else {
                    format!("call {} ;;", e.expression_in(expression, 8.0)?)
                };
                e.line(&line);
            }
            "Return" => {
                let mut value = match statement.node("value") {
                    Some(value) => {
                        let kind = e.state::<Writing>().return_type.clone();
                        argument(e, value, &kind, 8.0)?
                    }
                    None => "tt".to_owned(),
                };
                let writing = e.state::<Writing>();
                if writing.host_io
                    && writing.current.is_empty()
                    && statement.node("value").is_some()
                {
                    value = format!("(HostIO.exit_status {value})");
                }
                for _ in &writing.loop_exits {
                    value = format!("(HostIO.return_from_loop {value})");
                }
                let more = if statement.flag("final") == Some(true) {
                    ""
                } else {
                    " ;;"
                };
                e.line(&format!("stop {value}{more}"));
            }
            "LoopControl" if statement.str("action") == Some("break") => {
                let state = e.state::<Writing>().loop_exits.last().ok_or_else(|| {
                    GrammarError::new("Rocq break requires an enclosing breakable loop")
                })?;
                let more = if statement.flag("final") == Some(true) {
                    ""
                } else {
                    " ;;"
                };
                let line = format!("stop (HostIO.break_loop {state}){more}");
                e.line(&line);
            }
            "Declaration" => {
                let line = declaration(e, statement)?;
                e.line(&line);
            }
            "Assignment" => {
                let variable = statement.str("name").unwrap_or_default();
                let kind = e
                    .state::<Writing>()
                    .variables
                    .get(variable)
                    .cloned()
                    .unwrap_or_default();
                let value = argument(e, field(statement, "value")?, &kind, 0.0)?;
                e.line(&format!("let {variable} := {value} in"));
            }
            "ArrayAppend" => {
                let array = field(statement, "array")?;
                let value = field(statement, "value")?;
                if !array.is("Name")
                    || !matches!(
                        (array.str("type"), value.str("type")),
                        (Some("array"), Some("integer"))
                            | (Some("array<text>"), Some("text"))
                            | (Some("array<real>"), Some("real"))
                    )
                {
                    return Err(GrammarError::new(
                        "Rocq append requires a named list with a matching element type",
                    ));
                }
                let variable = array.str("name").unwrap_or_default();
                let item = e.expression_in(value, 0.0)?;
                e.line(&format!(
                    "let {variable} := List.app {variable} [{item}] in"
                ));
            }
            "IndexAssignment" => {
                let array = statement.str("name").unwrap_or_default();
                let index = e.expression_in(field(statement, "index")?, 8.0)?;
                let (operation, kind) = match e
                    .state::<Writing>()
                    .variables
                    .get(array)
                    .map(String::as_str)
                {
                    Some("array<text>") => ("HostIO.text_with_item", "text"),
                    Some("array<real>") => ("real_with_item", "real"),
                    _ => ("with_item", "integer"),
                };
                let value = argument(e, field(statement, "value")?, kind, 8.0)?;
                e.line(&format!(
                    "let {array} := {operation} {array} {index} {value} in"
                ));
            }
            "If" => if_statement_lines(e, statement)?,
            "While" => while_lines(e, statement)?,
            "CountingLoop" => counting_lines(e, statement)?,
            "ForEach" => for_each_lines(e, statement)?,
            _ => e.base_statement(statement)?,
        }
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let function_name = item.str("name").unwrap_or_default();
        let group = e.state::<Writing>().group.clone();
        let grouped = group.iter().any(|name| name == function_name);
        let first = !grouped || group.first().is_some_and(|name| name == function_name);
        let last = !grouped || group.last().is_some_and(|name| name == function_name);
        let definition = !grouped && standalone_callable(item);
        let writing = e.state::<Writing>();
        writing.variables = item
            .nodes("parameters")
            .into_iter()
            .map(|parameter| {
                (
                    parameter.str("name").unwrap_or_default().to_owned(),
                    parameter.str("type").unwrap_or_default().to_owned(),
                )
            })
            .collect();
        writing.current = function_name.to_owned();
        writing.return_type = item.str("returnType").unwrap_or_default().to_owned();
        if first && !definition {
            e.line("#[bypass_check(guard)]");
        }
        let heading = signature(e, item, first, definition);
        e.line(&heading);
        let ending = if is_procedure(item) {
            "pure tt"
        } else {
            "stop default"
        };
        action(e, Some(field(item, "body")?), ending)?;
        append(e, if last { ")." } else { ")" });
        Ok(())
    }

    /// Functions up to the last one called before its definition are one
    /// group; the functions after it stand on their own.
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        e.unit = "  ";
        let mut host_io = has_host_io(program, &HashSet::new());
        walk(program, |part| {
            host_io |= real_power(part)
                || has_loop_break(part)
                || ((part.is("ArrayLiteral") || part.is("NewArray"))
                    && part.str("type") == Some("array<text>"))
                || (part.is("IndexAssignment")
                    && part
                        .node("value")
                        .is_some_and(|v| v.str("type") == Some("text")))
        });
        let functions = program.node_list("functions");
        let state = e.state::<Writing>();
        state.io_functions = host_functions(&functions);
        host_io |= !state.io_functions.is_empty();
        state.host_io = host_io;
        if host_io {
            walk(program, |part| {
                for field in ["name", "variable"] {
                    if let Some(name) = part.str(field) {
                        state.used_names.insert(name.into());
                    }
                }
            });
        }
        let names: Vec<String> = functions
            .iter()
            .map(|item| item.str("name").unwrap_or_default().to_owned())
            .collect();
        let called = later_calls(&functions)
            .last()
            .and_then(|item| item.str("name").map(str::to_owned));
        e.state::<Writing>().group = called
            .and_then(|called| names.iter().position(|name| *name == called))
            .map(|end| names[..=end].to_vec())
            .unwrap_or_default();
        let writing = e.state::<Writing>();
        writing.structural = functions
            .iter()
            .filter(|item| {
                let name = item.str("name").unwrap_or_default();
                item.nodes("parameters")
                    .first()
                    .is_some_and(|parameter| is_real(parameter))
                    && (writing.group.iter().any(|entry| entry == name)
                        || !standalone_callable(item))
            })
            .filter_map(|item| item.str("name").map(str::to_owned))
            .collect();
        writing.functions = functions
            .into_iter()
            .map(|item| (item.str("name").unwrap_or_default().to_owned(), item))
            .collect();
        let mut real = false;
        walk(program, |item| {
            real |= is_real(item)
                || real_array(item)
                || item.str("returnType") == Some("real")
                || item.str("operator") == Some("realDivide");
        });
        let written = e.base_program(program)?;
        let library = if host_io {
            "Load common_library_io.\n\n"
        } else {
            ""
        };
        let header = e.syntax.header.unwrap_or_default();
        if real {
            Ok(format!(
                "{header}\n{}\n\n{library}{written}",
                crate::formal::rocq_runtime::rocq_reals()
            ))
        } else {
            Ok(format!("{header}\n{library}{written}"))
        }
    }

    fn main(&self, e: &mut Emitter, program: &Node) -> Result<()> {
        let writing = e.state::<Writing>();
        writing.variables.clear();
        writing.current.clear();
        writing.return_type.clear();
        e.comments(program, "mainComments");
        let host_io = e.state::<Writing>().host_io;
        let argument = if host_io { " (_ : unit)" } else { "" };
        e.line(&format!(
            "Definition main{argument} : Action unit unit := ("
        ));
        action(e, Some(field(program, "main")?), "pure tt")?;
        append(e, ").");
        e.line("");
        e.line(if host_io {
            "Extraction \"extracted.ml\" main."
        } else {
            "Eval vm_compute in run main."
        });
        Ok(())
    }
}
