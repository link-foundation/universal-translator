//! GameMaker Language: a script with JavaScript's statements and
//! functions, whose output is `show_debug_message` and whose template
//! strings are `$"text {value}"`. Arrays are spelled in array_spellings.rs.

use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, binary, block, name, number, text};

const STDOUT: &str = "/dev/stdout";
const STDERR: &str = "/dev/stderr";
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

// Plain OpenGML strings use the GML 1.4 lexer and preserve backslashes.
fn quote_native_text(value: &str) -> String {
    if !value.contains('"') {
        return format!("\"{value}\"");
    }
    if !value.contains('\'') {
        return format!("'{value}'");
    }
    let parts = value
        .split('"')
        .map(|part| format!("\"{part}\""))
        .collect::<Vec<_>>();
    format!("({})", parts.join(r#" + '"' + "#))
}

fn console_literal(value: &Node) -> Option<Node> {
    if is_text(value) {
        return Some(value.clone());
    }
    let mut pending = vec![value];
    let mut literal = String::new();
    while let Some(part) = pending.pop() {
        if is_text(part) {
            literal.push_str(part.str("value")?);
        } else if part.is("Binary") && part.str("operator") == Some("add") {
            pending.push(part.node("right")?);
            pending.push(part.node("left")?);
        } else {
            return None;
        }
    }
    Some(text(literal))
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

/// Lift a closed sequence of literal writes to an inherited stream.
fn read_console_pair(handle: &Node, guard: &Node) -> Option<Vec<Node>> {
    if !handle.is("Declaration")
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
        || !condition.is("Binary")
        || condition.str("operator") != Some("greaterOrEqual")
        || !is_name(condition.node("left")?, binding)
        || !zero.is("Number")
        || zero.number("value") != Some(0.0)
    {
        return None;
    }
    let kind = match destination.str("value")? {
        STDOUT => "Print",
        STDERR => "PrintError",
        _ => return None,
    };
    let body = guard.node("then")?.nodes("statements");
    let last = body.iter().rposition(|statement| !is_layout(statement))?;
    handle_arguments(body[last], CLOSE, binding, 1)?;
    let mut output = Vec::new();
    let mut statements = body.into_iter().enumerate().peekable();
    while let Some((index, statement)) = statements.next() {
        if is_layout(statement) {
            output.push(statement.clone());
        } else if index != last {
            let value = console_literal(handle_arguments(statement, WRITE, binding, 2)?[1])?;
            let newline = statements
                .peek()
                .is_some_and(|(_, next)| handle_arguments(next, LINE_END, binding, 1).is_some());
            if newline {
                statements.next();
            }
            let mut written = Node::new(kind)
                .with("value", value)
                .with("newline", newline);
            written.origin = statement.origin.clone();
            output.push(written);
        }
    }
    Some(output)
}

fn console_writes(program: &Node) -> Option<Vec<Node>> {
    let mut output = Vec::new();
    let mut items = program.nodes("items").into_iter();
    while let Some(handle) = items.next() {
        if is_layout(handle) {
            output.push(handle.clone());
            continue;
        }
        let guard = loop {
            let item = items.next()?;
            if !is_layout(item) {
                break item;
            }
            output.push(item.clone());
        };
        output.extend(read_console_pair(handle, guard)?);
    }
    Some(output)
}

fn write_console_pair(kind: &str, statements: Vec<&Node>, index: usize) -> Option<[Node; 2]> {
    let handle = if index == 0 {
        "utOutput".to_owned()
    } else {
        format!("utOutput{index}")
    };
    let destination = if kind == "PrintError" { STDERR } else { STDOUT };
    let mut body = Vec::new();
    for statement in statements {
        if is_layout(statement) {
            body.push(statement.clone());
            continue;
        }
        let value = statement.node("value")?;
        let mut written = evaluate(WRITE, vec![name(&handle), value.clone()]);
        written.origin = statement.origin.clone();
        body.push(written);
        if statement.flag("newline") == Some(true) {
            body.push(evaluate(LINE_END, vec![name(&handle)]));
        }
    }
    body.push(evaluate(CLOSE, vec![name(&handle)]));
    let open = Node::new("Declaration")
        .with("name", handle.clone())
        .with("value", call(OPEN, vec![text(destination)]))
        .with("mutable", true);
    let guard = Node::new("If")
        .with(
            "condition",
            binary("greaterOrEqual", name(handle), number(0.0)),
        )
        .with("then", block(body));
    Some([open, guard])
}

fn lower_console_writes(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    let statements = main.nodes("statements");
    if !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.texts("imports").is_empty()
        || !statements.iter().any(|item| {
            item.is("PrintError") || (item.is("Print") && item.flag("newline") == Some(false))
        })
    {
        return None;
    }
    let mut groups: Vec<(&str, Vec<&Node>)> = Vec::new();
    let mut output = Vec::new();
    for statement in statements {
        if is_layout(statement) {
            match groups.last_mut() {
                Some((_, group)) => group.push(statement),
                None => output.push(statement.clone()),
            }
            continue;
        }
        let kind = statement.kind.as_str();
        if !matches!(kind, "Print" | "PrintError") || !is_text(statement.node("value")?) {
            return None;
        }
        match groups.last_mut() {
            Some((channel, group)) if *channel == kind => group.push(statement),
            _ => groups.push((kind, vec![statement])),
        }
    }
    for (index, (kind, group)) in groups.into_iter().enumerate() {
        output.extend(write_console_pair(kind, group, index)?);
    }
    Some(
        program
            .clone()
            .with("main", main.clone().with("statements", output)),
    )
}

pub(crate) struct GameMaker;

impl ParserDialect for GameMaker {
    fn program(&self, p: &mut Parser) -> Parsed {
        let mut program = p.base_program()?;
        if let Some(items) = console_writes(&program) {
            program.set("items", items);
        }
        Ok(program)
    }
}

impl EmitterDialect for GameMaker {
    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let output = lower_console_writes(program)
            .unwrap_or_else(|| crate::formal::gml_output::lower(program));
        e.base_program(&output)
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        // OpenGML's ++ narrows subsequent sums involving the index to i32.
        if statement.node("step").is_some() {
            return Err(GrammarError::new(
                "GameMaker counting loops require a unit step",
            ));
        }
        let variable = statement.str("variable").unwrap_or_default();
        let initial = e.expression(field(statement, "start")?)?;
        let limit = e.expression_in(field(statement, "end")?, 5.0)?;
        e.open_block(&format!(
            "for (var {variable} = {initial}; {variable} < {limit}; {variable} += 1)"
        ));
        e.body(field(statement, "body")?)?;
        e.close_block();
        Ok(())
    }

    fn quote(&self, _: &Emitter, value: &str) -> String {
        if !value.contains('\0') {
            return quote_native_text(value);
        }
        let parts = value.split('\0').map(quote_native_text).collect::<Vec<_>>();
        format!("({})", parts.join(" + chr(0) + "))
    }

    /// `show_debug_message` ends every line it writes.
    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        // The integer helper writes string(value) through a file handle.
        // Keep literal separators on the same stream between integers.
        let separator = statement.flag("newline") == Some(false)
            && statement.node("value").is_some_and(is_text)
            && e.runtime_operations
                .iter()
                .any(|(kind, _)| *kind == "PrintInteger");
        if separator || crate::formal::runtime_operations::integer_fragment(statement) {
            let item = Node::new("PrintInteger")
                .with("arguments", vec![field(statement, "value")?.clone()]);
            let call = crate::formal::runtime_operations::write(e, &item)?;
            return Ok(format!("{call};"));
        }
        if statement.flag("newline") != Some(true) {
            return Err(GrammarError::new(format!(
                "{} writes whole lines only (show_debug_message)",
                e.syntax.label
            )));
        }
        let value = crate::formal::real_printing::printed(e, field(statement, "value")?, 0.0)?;
        Ok(format!("show_debug_message({value});"))
    }

    /// OpenGML predates the template literal syntax accepted by the reader.
    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        e.concatenation(parts)
    }
}
