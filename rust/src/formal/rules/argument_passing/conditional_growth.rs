//! Reserve one slot per possible append in a loop-free program that also
//! updates the original elements. Only the logical length is observable.
use super::{Node, rewrite, walk};
use crate::meta::{add, name, number};
use crate::source_origins::inherit;

const COUNT: &str = "utcount0";

fn natural(item: &Node) -> bool {
    item.is("Number")
        && item.str("type") == Some("integer")
        && item.number("value").is_some_and(|n| {
            n >= 0.0 && n.fract() == 0.0 && n <= crate::meta::tree::MAX_SAFE_INTEGER
        })
}

fn receiver(item: &Node, array: &str) -> bool {
    item.node("array").is_some_and(|a| a.is_name(array))
}

fn plan(main: &Node) -> Option<(String, usize, usize)> {
    let lines = main.nodes("statements");
    let mut candidate = None;
    for branch in lines.iter().filter(|s| s.is("If")) {
        walk(branch, |item| {
            if item.is("ArrayAppend") && candidate.is_none() {
                candidate = item
                    .node("array")
                    .and_then(|a| a.str("name"))
                    .map(str::to_owned);
            }
        });
    }
    let array = candidate?;
    let declaration = lines
        .iter()
        .copied()
        .find(|s| s.is("Declaration") && s.str("name") == Some(array.as_str()))?;
    let literal = declaration.node("value")?;
    let elements = literal.nodes("elements");
    if declaration.str("type") != Some("array")
        || !literal.is("ArrayLiteral")
        || elements.is_empty()
        || !elements.iter().all(|v| natural(v))
    {
        return None;
    }
    let initial = elements.len();
    let in_bounds = |item: &Node| {
        item.node("index")
            .is_some_and(|i| natural(i) && i.number("value").is_some_and(|n| n < initial as f64))
    };
    let mut stores = false;
    let mut length_read = false;
    let mut appends = 0;
    let mut references = 0;
    let mut receivers = 0;
    let mut defined = false;
    let mut safe = true;
    for line in lines {
        walk(line, |item| {
            if item
                .str("name")
                .is_some_and(|id| id.eq_ignore_ascii_case(COUNT))
            {
                safe = false;
            }
            if matches!(item.kind.as_str(), "Index" | "Length" | "ArrayAppend")
                && receiver(item, &array)
            {
                receivers += 1;
                length_read |= item.is("Length");
                safe &= !item.is("Index") || in_bounds(item);
            }
            safe &= match item.kind.as_str() {
                "Declaration" if item.str("name") == Some(array.as_str()) => {
                    defined = std::ptr::eq(item, declaration);
                    defined
                }
                "Name" if item.is_name(&array) => {
                    references += 1;
                    defined
                }
                "IndexAssignment" if item.str("name") == Some(array.as_str()) => {
                    stores = true;
                    defined && in_bounds(item)
                }
                "ArrayAppend" => {
                    appends += 1;
                    receiver(item, &array)
                        && item.node("value").and_then(|v| v.str("type")) == Some("integer")
                }
                "Declaration" | "If" | "Block" | "ArrayLiteral" | "IndexAssignment" | "Print"
                | "Number" | "Text" | "Boolean" | "Name" | "Index" | "Length" | "Binary"
                | "Unary" => true,
                _ => false,
            };
        });
        if !safe {
            return None;
        }
    }
    // A bare use (including another alias) could expose the unused suffix.
    (stores && length_read && references == receivers && initial + appends <= 16_384)
        .then_some((array, initial, appends))
}

fn integer(n: usize) -> Node {
    number(n as f64).with("type", "integer")
}

fn count() -> Node {
    name(COUNT).with("type", "integer")
}

pub(super) fn lower(program: Node) -> Node {
    if !program.nodes("functions").is_empty() {
        return program;
    }
    let Some(main) = program.node("main") else {
        return program;
    };
    let Some((array, initial, appends)) = plan(main) else {
        return program;
    };
    let changed = rewrite(main.clone(), |item| {
        if item.is("Length") && receiver(&item, &array) {
            return inherit(count(), &item);
        }
        if !item.is("Block") {
            return item;
        }
        let mut lines = Vec::new();
        for line in item.node_list("statements") {
            if line.is("Declaration") && line.str("name") == Some(array.as_str()) {
                let value = line.node("value").unwrap().clone();
                let mut elements = value.node_list("elements");
                elements.resize(initial + appends, integer(0));
                lines.push(
                    line.with("value", value.with("elements", elements))
                        .with("elementsAssigned", true)
                        .with("mutable", false),
                );
                lines.push(
                    Node::new("Declaration")
                        .with("name", COUNT)
                        .with("mutable", true)
                        .with("type", "integer")
                        .with("value", integer(initial)),
                );
            } else if line.is("ArrayAppend") {
                let store = Node::new("IndexAssignment")
                    .with("name", array.as_str())
                    .with("index", count())
                    .with("value", line.node("value").unwrap().clone());
                lines.push(inherit(store, &line));
                lines.push(
                    Node::new("Assignment")
                        .with("name", COUNT)
                        .with("operator", "=")
                        .with("value", add(count(), integer(1)).with("type", "integer")),
                );
            } else {
                lines.push(line);
            }
        }
        item.with("statements", lines)
    });
    program.with("main", changed)
}
