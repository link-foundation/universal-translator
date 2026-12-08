//! GameMaker Language: a script with JavaScript's statements and
//! functions, whose output is `show_debug_message` and whose template
//! strings are `$"text {value}"`. Arrays are spelled in array_spellings.rs.

use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Format, Result, field};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, binary, block, name, number, text};

const STDOUT: &str = "/dev/stdout";
const OPEN: &str = "file_text_open_append";
const WRITE: &str = "file_text_write_string";
const LINE_END: &str = "file_text_writeln";
const CLOSE: &str = "file_text_close";

fn is_layout(node: &Node) -> bool {
    matches!(node.kind.as_str(), "Comment" | "Blank")
}

fn is_text(node: &Node) -> bool {
    node.is("Text") && node.str("value").is_some_and(|s| !s.contains('\0'))
}

fn is_name(node: &Node, binding: &str) -> bool {
    node.is("Name") && node.str("name") == Some(binding)
}

fn call(callee: &str, arguments: Vec<Node>) -> Node {
    Node::new("Call")
        .with("callee", callee)
        .with("arguments", arguments)
}

fn evaluate(callee: &str, arguments: Vec<Node>) -> Node {
    Node::new("Evaluate").with("expression", call(callee, arguments))
}

fn arguments<'a>(node: &'a Node, callee: &str, arity: usize) -> Option<Vec<&'a Node>> {
    let args = node.nodes("arguments");
    (node.is("Call") && node.str("callee") == Some(callee) && args.len() == arity).then_some(args)
}

fn handle_arguments<'a>(
    node: &'a Node,
    callee: &str,
    binding: &str,
    arity: usize,
) -> Option<Vec<&'a Node>> {
    if !node.is("Evaluate") {
        return None;
    }
    let args = arguments(node.node("expression")?, callee, arity)?;
    is_name(args[0], binding).then_some(args)
}

/// Lift a closed sequence of literal writes to the headless runner's stdout.
fn stdout_writes(program: &Node) -> Option<Vec<Node>> {
    let items = program.nodes("items");
    let mut executable = items.iter().copied().filter(|item| !is_layout(item));
    let handle = executable.next()?;
    let guard = executable.next()?;
    if executable.next().is_some()
        || !handle.is("Declaration")
        || handle.flag("mutable") != Some(true)
        || !guard.is("If")
        || guard.node("otherwise").is_some()
    {
        return None;
    }
    let destination = arguments(handle.node("value")?, OPEN, 1)?[0];
    let binding = handle.str("name")?;
    let condition = guard.node("condition")?;
    let zero = condition.node("right")?;
    if !destination.is("Text")
        || destination.str("value") != Some(STDOUT)
        || !condition.is("Binary")
        || condition.str("operator") != Some("greaterOrEqual")
        || !is_name(condition.node("left")?, binding)
        || !zero.is("Number")
        || zero.number("value") != Some(0.0)
    {
        return None;
    }
    let body = guard.node("then")?.nodes("statements");
    let last = body.iter().rposition(|statement| !is_layout(statement))?;
    handle_arguments(body[last], CLOSE, binding, 1)?;
    let mut output = Vec::new();
    let mut statements = body.into_iter().enumerate().peekable();
    while let Some((index, statement)) = statements.next() {
        if is_layout(statement) {
            output.push(statement.clone());
        } else if index != last {
            let value = handle_arguments(statement, WRITE, binding, 2)?[1];
            if !is_text(value) {
                return None;
            }
            let newline = statements
                .peek()
                .is_some_and(|(_, next)| handle_arguments(next, LINE_END, binding, 1).is_some());
            if newline {
                statements.next();
            }
            let mut written = Node::new("Print")
                .with("value", value.clone())
                .with("newline", newline);
            written.origin = statement.origin.clone();
            output.push(written);
        }
    }
    let mut result = Vec::new();
    for item in items {
        if std::ptr::eq(item, guard) {
            result.append(&mut output);
        } else if !std::ptr::eq(item, handle) {
            result.push(item.clone());
        }
    }
    Some(result)
}

fn lower_stdout_writes(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    let statements = main.nodes("statements");
    if !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.texts("imports").is_empty()
        || !statements
            .iter()
            .any(|item| item.is("Print") && item.flag("newline") == Some(false))
    {
        return None;
    }
    let handle = "utOutput";
    let mut body = Vec::new();
    for statement in statements {
        if is_layout(statement) {
            body.push(statement.clone());
            continue;
        }
        let value = statement.node("value")?;
        if !statement.is("Print") || !is_text(value) {
            return None;
        }
        let mut written = evaluate(WRITE, vec![name(handle), value.clone()]);
        written.origin = statement.origin.clone();
        body.push(written);
        if statement.flag("newline") == Some(true) {
            body.push(evaluate(LINE_END, vec![name(handle)]));
        }
    }
    body.push(evaluate(CLOSE, vec![name(handle)]));
    let open = Node::new("Declaration")
        .with("name", handle)
        .with("value", call(OPEN, vec![text(STDOUT)]))
        .with("mutable", true);
    let guard = Node::new("If")
        .with(
            "condition",
            binary("greaterOrEqual", name(handle), number(0.0)),
        )
        .with("then", block(body));
    Some(
        program
            .clone()
            .with("main", main.clone().with("statements", vec![open, guard])),
    )
}

pub(crate) struct GameMaker;

impl ParserDialect for GameMaker {
    fn program(&self, p: &mut Parser) -> Parsed {
        let mut program = p.base_program()?;
        if let Some(items) = stdout_writes(&program) {
            program.set("items", items);
        }
        Ok(program)
    }
}

impl EmitterDialect for GameMaker {
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let output = lower_stdout_writes(program)
            .unwrap_or_else(|| crate::formal::gml_output::lower(program));
        e.base_program(&output)
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if statement.node("step").is_some() {
            return Err(GrammarError::new(
                "GameMaker counting loops require a unit step",
            ));
        }
        let variable = statement.str("variable").unwrap_or_default();
        let initial = e.expression(field(statement, "start")?)?;
        let limit = e.expression_in(field(statement, "end")?, 5.0)?;
        e.open_block(&format!(
            "for (var {variable} = {initial}; {variable} < {limit}; {variable}++)"
        ));
        e.body(field(statement, "body")?)?;
        e.close_block();
        Ok(())
    }

    fn quote(&self, e: &Emitter, value: &str) -> String {
        if !value.contains('\0') {
            return e.base_quote(value);
        }
        let parts = value
            .split('\0')
            .map(|part| e.base_quote(part))
            .collect::<Vec<_>>();
        format!("({})", parts.join(" + chr(0) + "))
    }

    /// `show_debug_message` ends every line it writes.
    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if statement.flag("newline") != Some(true) {
            return Err(GrammarError::new(format!(
                "{} writes whole lines only (show_debug_message)",
                e.syntax.label
            )));
        }
        let value = e.expression(field(statement, "value")?)?;
        Ok(format!("show_debug_message({value});"))
    }

    /// Join text with literal braces or NUL explicitly.
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let needs_concatenation = parts.iter().any(|part| {
            part.is("Text")
                && part
                    .str("value")
                    .is_some_and(|value| value.contains(['{', '}', '\0']))
        });
        if needs_concatenation {
            return e.concatenation(parts);
        }
        Ok(format!("${}", e.render(parts, "{", "}", Format::None)?))
    }
}
