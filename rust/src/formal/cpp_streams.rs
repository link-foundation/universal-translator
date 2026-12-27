//! Join consecutive simple stream insertions at line boundaries. Never
//! evaluate a call or a potentially failing expression across an output.
use super::rules::parts_to_value;
use crate::meta::{Node, rewrite, text};
use crate::source_origins::{combine_origins, inherit};

fn pure(field: &Node) -> bool {
    field.is("Text")
        || (field.is("Number")
            && field.str("type") == Some("integer")
            && field
                .number("value")
                .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0))
        || (field.is("Name") && matches!(field.str("type"), Some("integer" | "text")))
}

fn parts(value: &Node) -> Vec<&Node> {
    if value.is("Interpolation") {
        value.nodes("parts")
    } else {
        vec![value]
    }
}

fn flush(pending: &mut Vec<Node>, statements: &mut Vec<Node>, to: &str) {
    if pending.len() < 2 {
        statements.append(pending);
        return;
    }
    let origins: Vec<_> = pending.iter().filter_map(|s| s.origin.clone()).collect();
    let fields = pending
        .iter()
        .filter_map(|item| item.node("value"))
        .flat_map(parts)
        .map(|part| {
            if to == "bash"
                && let Some(n) = part.number("value")
            {
                inherit(text((n as i64).to_string()), part)
            } else {
                part.clone()
            }
        })
        .collect();
    let mut value = parts_to_value(fields);
    if value.str("type").is_none() {
        value = value.with("type", "text");
    }
    value.origin = combine_origins(&origins);
    let mut print = pending.pop().expect("nonempty line").with("value", value);
    print.origin = combine_origins(&origins);
    statements.push(print);
    pending.clear();
}

fn lines(block: Node, to: &str) -> Node {
    let mut statements = Vec::new();
    let mut pending = Vec::new();
    for item in block.node_list("statements") {
        if item.is("Print")
            && item
                .node("value")
                .is_some_and(|value| parts(value).into_iter().all(pure))
        {
            let newline = item.flag("newline") == Some(true);
            pending.push(item);
            if newline {
                flush(&mut pending, &mut statements, to);
            }
        } else {
            flush(&mut pending, &mut statements, to);
            statements.push(item);
        }
    }
    flush(&mut pending, &mut statements, to);
    block.with("statements", statements)
}

pub(super) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp"
        || !program
            .texts("imports")
            .iter()
            .any(|s| s == "#include <iostream>")
    {
        return program;
    }
    rewrite(program, |item| {
        if item.is("Block") {
            lines(item, to)
        } else {
            item
        }
    })
}
