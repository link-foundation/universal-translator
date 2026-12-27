//! Convert C stdio byte loops into explicit reads, tests and byte writes.
use super::runtime_operations::supports;
use crate::meta::{Node, number, runtime_operations::operation};
use crate::natural::is_natural_language;
use crate::source_origins::inherit;

// The normalized integer type alone does not prove EOF is representable.
fn stream_local(item: &Node) -> Option<&str> {
    if !item.is("Declaration")
        || item.str("type") != Some("integer")
        || item.node("value").is_some_and(|value| !value.is("Number"))
    {
        return None;
    }
    let origin = item.origin.as_ref()?;
    let &(start, end) = origin.spans.first()?;
    let declaration = origin.source.get(start..end)?.split(['=', ';']).next()?;
    let name = item.str("name")?;
    declaration
        .split_whitespace()
        .eq(["int", name])
        .then_some(name)
}

fn input(condition: &Node, name: &str) -> Option<Node> {
    if !condition.is("Binary") || condition.str("operator") != Some("notEqual") {
        return None;
    }
    let left = condition.node("left")?;
    let right = condition.node("right")?;
    let assignment = if right.is_name("EOF") {
        left
    } else if left.is_name("EOF") {
        right
    } else {
        return None;
    };
    if !assignment.is("AssignmentExpression") || assignment.str("name") != Some(name) {
        return None;
    }
    let call = assignment.node("value").filter(|v| v.is("Call"))?;
    match (call.str("callee")?, call.nodes("arguments").as_slice()) {
        ("getchar", []) => (),
        ("getc" | "fgetc", [stream]) if stream.is_name("stdin") => (),
        _ => return None,
    }
    Some(inherit(operation("ReadByte")?.expression(vec![])?, call))
}

fn byte_value(item: &Node, name: &str) -> bool {
    item.is_name(name)
        || (item.is("Number")
            && item.str("type") == Some("integer")
            && item
                .number("value")
                .is_some_and(|n| n.fract() == 0.0 && (0.0..=255.0).contains(&n)))
}

fn write(call: &Node, name: &str) -> Option<Node> {
    if !call.is("Call") {
        return None;
    }
    let args = call.nodes("arguments");
    let value = match (call.str("callee")?, args.as_slice()) {
        ("putchar", [value]) => *value,
        ("putc" | "fputc", [value, stream]) if stream.is_name("stdout") => *value,
        _ => return None,
    };
    if byte_value(value, name)
        || (value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract"))
            && byte_value(value.node("left")?, name)
            && byte_value(value.node("right")?, name))
    {
        return Some(inherit(
            operation("WriteByte")?.expression(vec![value.clone()])?,
            call,
        ));
    }
    None
}

// Only accept paths that reach the next read without changing its binding.
fn body_statement(item: &Node, name: &str) -> Option<Node> {
    match item.kind.as_str() {
        "Blank" | "Comment" => Some(item.clone()),
        "Evaluate" => Some(
            item.clone()
                .with("expression", write(item.node("expression")?, name)?),
        ),
        "If" => {
            let test = item.node("condition")?;
            if !test.is("Binary")
                || !matches!(
                    test.str("operator"),
                    Some(
                        "equal"
                            | "notEqual"
                            | "less"
                            | "lessOrEqual"
                            | "greater"
                            | "greaterOrEqual"
                    )
                )
                || !byte_value(test.node("left")?, name)
                || !byte_value(test.node("right")?, name)
            {
                return None;
            }
            let mut result = item.clone();
            for key in ["then", "otherwise"] {
                if let Some(branch) = item.node(key) {
                    result.set(key, body(branch, name, None)?);
                }
            }
            Some(result)
        }
        _ => None,
    }
}

fn body(block: &Node, name: &str, update: Option<Node>) -> Option<Node> {
    if !block.is("Block") {
        return None;
    }
    let mut statements = block
        .nodes("statements")
        .into_iter()
        .map(|item| body_statement(item, name))
        .collect::<Option<Vec<_>>>()?;
    statements.extend(update);
    Some(block.clone().with("statements", statements))
}

fn lower_loop(local: &Node, statement: &Node) -> Option<[Node; 2]> {
    let name = stream_local(local)?;
    if !statement.is("While") {
        return None;
    }
    let test = statement.node("condition")?;
    let read = input(test, name)?;
    let variable = inherit(
        Node::new("Name").with("name", name).with("type", "integer"),
        test,
    );
    let sentinel = inherit(number(-1.0).with("type", "integer"), test);
    let condition = test.clone().with("left", variable).with("right", sentinel);
    let update = inherit(
        Node::new("Assignment")
            .with("name", name)
            .with("operator", "=")
            .with("value", read.clone()),
        test,
    );
    let block = body(statement.node("body")?, name, Some(update))?;
    Some([
        local.clone().with("value", read).with("mutable", true),
        statement
            .clone()
            .with("condition", condition)
            .with("body", block),
    ])
}

fn lower_main(main: &Node) -> Option<Node> {
    let mut statements = Vec::new();
    let mut source = main.nodes("statements").into_iter();
    while let Some(item) = source.next() {
        if item.is("Blank") || item.is("Comment") {
            statements.push(item.clone());
        } else {
            statements.extend(lower_loop(item, source.next()?)?);
        }
    }
    Some(main.clone().with("statements", statements))
}

pub(super) fn lower(mut program: Node, to: &str) -> Node {
    if !matches!(to, "c" | "cpp" | "objc")
        && program.texts("imports") == ["#include <stdio.h>"]
        && program.nodes("functions").is_empty()
        && program.nodes("mainParameters").is_empty()
        && (is_natural_language(to) || supports("ReadByte", to))
        && let Some(main) = program.node("main").and_then(lower_main)
    {
        program.set("main", main);
    }
    program
}
