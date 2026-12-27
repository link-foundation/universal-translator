//! Formatted extraction in the classic locale. One lookahead byte is
//! shared by the fields. No read may follow the terminal signed integer.
use super::runtime_operations::supports;
use crate::meta::{
    Node, block, names::neutral_name, number, runtime_operations::operation,
    stream_operations::stream_operation,
};
use crate::natural::is_natural_language;
use crate::source_origins::inherit;
use std::collections::HashSet;

#[derive(Default)]
struct Context<'a> {
    words: HashSet<&'a str>,
    result: Option<&'a str>,
    used: HashSet<String>,
}

impl Context<'_> {
    fn fresh(&mut self, base: &str) -> String {
        let mut name = base.to_owned();
        let mut suffix = 2;
        while !self.used.insert(neutral_name(&name)) {
            name = format!("{base}{suffix}");
            suffix += 1;
        }
        name
    }
}

fn integer_local(item: &Node) -> Option<&str> {
    if item.str("type") != Some("integer") || !item.node("value")?.is_number(0.0) {
        return None;
    }
    // The normalized type alone does not prove a signed 32-bit declaration.
    let origin = item.origin.as_ref()?;
    let &(start, end) = origin.spans.first()?;
    let prefix = origin.source.get(start..end)?.split(['=', ';']).next()?;
    let name = item.str("name")?;
    prefix.split_whitespace().eq(["int", name]).then_some(name)
}

fn fields(item: &Node) -> Option<Vec<&str>> {
    if !item.is("Evaluate") {
        return None;
    }
    let mut current = item.node("expression")?;
    let mut names = Vec::new();
    while current.is("Binary") && current.str("operator") == Some("rightShift") {
        names.push(
            current
                .node("right")
                .filter(|node| node.is("Name"))?
                .str("name")?,
        );
        current = current.node("left")?;
    }
    names.reverse();
    (current.is_name("std::cin") && !names.is_empty()).then_some(names)
}

fn byte_output(byte: u8) -> Node {
    let value = number(f64::from(byte)).with("type", "integer");
    let write = operation("WriteByte")
        .expect("known operation")
        .expression(vec![value])
        .expect("one argument");
    Node::new("Evaluate").with("expression", write)
}

fn output_bytes(
    part: &Node,
    context: &mut Context<'_>,
    exception: Option<(&str, &str)>,
) -> Option<Vec<Node>> {
    if part.is("Text") {
        let text = part.str("value")?;
        return (!text.contains(['\\', '\0'])).then(|| text.bytes().map(byte_output).collect());
    }
    let (key, word) = if part.is("Call") {
        let (name, message) = exception?;
        if part.str("callee")?.strip_suffix(".what")? != name || !part.nodes("arguments").is_empty()
        {
            return None;
        }
        ("write-terminated", message)
    } else if part.is("Name") {
        ("write-word", part.str("name")?)
    } else {
        return None;
    };
    if !context.words.contains(word) || exception.is_some_and(|(name, _)| name == word) {
        return None;
    }
    let position = context.fresh("position");
    Some(stream_operation(key, &[("word", word), ("position", &position)]).node_list("statements"))
}

// A text write may only occur after the final binary write.
fn output(
    item: &Node,
    context: &mut Context<'_>,
    exception: Option<(&str, &str)>,
) -> Option<Vec<Node>> {
    let value = item.node("value")?;
    let parts = if value.is("Interpolation") {
        value.nodes("parts")
    } else {
        vec![value]
    };
    let mut statements = Vec::new();
    let mut numeric = None;
    for part in parts {
        if numeric.is_some() {
            return None;
        }
        if part.is("Name")
            && part.str("name") == context.result
            && exception.map(|(name, _)| name) != context.result
        {
            numeric = Some(part);
        } else {
            statements.extend(output_bytes(part, context, exception)?);
        }
    }
    if let Some(value) = numeric {
        statements.push(item.clone().with("value", value.clone()));
    } else if item.flag("newline") == Some(true) {
        statements.push(byte_output(10));
    }
    Some(
        statements
            .into_iter()
            .map(|line| inherit(line, item))
            .collect(),
    )
}

fn comparison(test: &Node, result: &str) -> bool {
    test.is("Binary")
        && matches!(
            test.str("operator"),
            Some("equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual")
        )
        && ["left", "right"].iter().all(|key| {
            test.node(key).is_some_and(|part| {
                part.is_name(result)
                    || (part.is("Number")
                        && part.str("type") == Some("integer")
                        && part.number("value").is_some_and(|n| {
                            n.fract() == 0.0
                                && (f64::from(i32::MIN)..=f64::from(i32::MAX)).contains(&n)
                        }))
            })
        })
}

fn guarded_message<'a>(guard: &'a Node, context: &Context<'_>) -> Option<&'a str> {
    if !guard.is("If")
        || guard.node("otherwise").is_some()
        || !comparison(guard.node("condition")?, context.result?)
    {
        return None;
    }
    let failures = guard.node("then")?.nodes("statements");
    let [failure] = failures.as_slice() else {
        return None;
    };
    let call = failure.node("value")?;
    if !failure.is("Throw") || !call.is("Call") || call.str("callee")? != "std::invalid_argument" {
        return None;
    }
    let arguments = call.nodes("arguments");
    let [message] = arguments.as_slice() else {
        return None;
    };
    let name = message.str("name")?;
    (message.is("Name") && context.words.contains(name)).then_some(name)
}

// A matching handler is the continuation of each guarded throw. Refuse
// unknown observers, mismatched types and any other fallible operations.
fn continuation(items: &[&Node], context: &mut Context<'_>) -> Option<Vec<Node>> {
    let [item] = items else { return None };
    if item.is("Print") {
        return output(item, context, None);
    }
    if !item.is("Try") || item.node("success").is_some() || item.node("finalizer").is_some() {
        return None;
    }
    let handlers = item.nodes("handlers");
    let [handler] = handlers.as_slice() else {
        return None;
    };
    let prints = handler.node("body")?.nodes("statements");
    let [print] = prints.as_slice() else {
        return None;
    };
    if !print.is("Print") || handler.str("type")? != "source:std :: invalid_argument &" {
        return None;
    }
    let body = item.node("body")?.nodes("statements");
    let (last, guards) = body.split_last()?;
    if guards.is_empty() || !last.is("Print") {
        return None;
    }
    let mut rest = output(last, context, None)?;
    for &guard in guards.iter().rev() {
        let message = guarded_message(guard, context)?;
        let caught = output(print, context, Some((handler.str("name")?, message)))?;
        rest = vec![
            guard
                .clone()
                .with("then", block(caught))
                .with("otherwise", block(rest)),
        ];
    }
    Some(rest)
}

fn extraction(main: &Node) -> Option<Node> {
    let source = main.nodes("statements");
    let mut locals = HashSet::new();
    let mut context = Context::default();
    let mut statements = Vec::new();
    for &item in &source {
        if !item.is("Declaration") {
            break;
        }
        let name = item.str("name")?;
        if !locals.insert(name) || item.get("cppFileOrder").is_some() {
            return None;
        }
        context.used.insert(neutral_name(name));
        let value = item.node("value")?;
        if item.str("type") == Some("text") && value.is("Text") && value.str("value") == Some("") {
            context.words.insert(name);
            let array = Node::new("ArrayLiteral")
                .with("type", "array")
                .with("elements", Vec::<Node>::new());
            statements.push(
                item.clone()
                    .with("type", "array")
                    .with("value", array)
                    .with("elementsAssigned", true),
            );
        } else if context.result.is_none() {
            context.result = Some(integer_local(item)?);
            statements.push(item.clone().with("mutable", true));
        } else {
            return None;
        }
    }
    let read = *source.get(locals.len())?;
    let names = fields(read)?;
    if names.len() != locals.len()
        || names.iter().copied().collect::<HashSet<_>>() != locals
        || (context.result.is_some() && names.last().copied() != context.result)
    {
        return None;
    }
    let byte = context.fresh("octet");
    let mut sequence = vec![stream_operation("start", &[("byte", &byte)])];
    for name in names {
        sequence.push(stream_operation("skip-space", &[("byte", &byte)]));
        if Some(name) == context.result {
            let negative = context.fresh("negative");
            sequence.extend(
                stream_operation(
                    "read-signed-32",
                    &[("byte", &byte), ("result", name), ("negative", &negative)],
                )
                .node_list("statements"),
            );
        } else {
            sequence.push(stream_operation(
                "read-word",
                &[("byte", &byte), ("word", name)],
            ));
        }
    }
    statements.extend(sequence.into_iter().map(|line| inherit(line, read)));
    statements.extend(continuation(&source[locals.len() + 1..], &mut context)?);
    Some(main.clone().with("statements", statements))
}

pub(super) fn lower(mut program: Node, to: &str) -> Node {
    if to != "cpp"
        && program.nodes("functions").is_empty()
        && program.nodes("mainParameters").is_empty()
        && program
            .texts("imports")
            .iter()
            .any(|line| line == "#include <iostream>")
        && (is_natural_language(to) || supports("ReadByte", to))
        && let Some(main) = program.node("main").and_then(extraction)
    {
        program.set("main", main);
    }
    program
}
