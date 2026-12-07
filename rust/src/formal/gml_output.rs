//! Lower and lift a bounded line assembled from literal parts in GameMaker.

use std::collections::HashMap;

use crate::meta::names::neutral_name;
use crate::meta::{Node, Settings, add, rewrite, text, walk};

fn is_name(value: Option<&Node>, name: &str) -> bool {
    value.is_some_and(|node| node.is("Name") && node.str("name") == Some(name))
}

fn is_empty_text(value: Option<&Node>) -> bool {
    value.is_some_and(|node| node.is("Text") && node.str("value") == Some(""))
}

fn bound(value: Option<&Node>) -> Option<f64> {
    let node = value.filter(|node| node.is("Number"))?;
    node.number("value")
        .filter(|value| value.fract() == 0.0 && (0.0..=9007199254740991.0).contains(value))
}

/// Every iteration appends literal text and the range limits buffer memory.
fn is_bounded_line(outer: &Node, inner: &Node, value: &Node) -> bool {
    if !inner.is("CountingLoop")
        || inner.node("step").is_some()
        || outer.str("variable") == inner.str("variable")
        || !value.is("Text")
    {
        return false;
    }
    let literal = value.str("value").unwrap_or_default();
    if literal.is_empty() || literal.contains(['\0', '\r', '\n']) {
        return false;
    }
    let Some(start) = bound(inner.node("start")) else {
        return false;
    };
    let end = if is_name(inner.node("end"), outer.str("variable").unwrap_or_default()) {
        if outer.node("step").is_some() || bound(outer.node("start")).is_none() {
            return false;
        }
        outer.node("end")
    } else {
        inner.node("end")
    };
    bound(end).is_some_and(|end| {
        (end - start).max(0.0) * literal.encode_utf16().count() as f64 <= 65536.0
    })
}

fn name_counts(program: &Node) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    let mut count = |value: &str| {
        let head = value.split('.').next().unwrap_or(value);
        *counts.entry(neutral_name(head)).or_default() += 1;
    };
    walk(program, |node| {
        for field in ["name", "variable", "callee"] {
            if let Some(value) = node.str(field) {
                count(value);
            }
        }
        for field in ["parameters", "mainParameters"] {
            if let Some(values) = node.get(field).and_then(|value| value.as_list()) {
                for value in values {
                    if let Some(name) = value.as_str().or_else(|| value.as_node()?.str("name")) {
                        count(name);
                    }
                }
            }
        }
    });
    counts
}

fn with_body(mut owner: Node, statements: Vec<Node>) -> Node {
    let body = owner.node("body").expect("checked loop body").clone();
    owner.set("body", body.with("statements", statements));
    owner
}

fn split_output(outer: &Node) -> Option<(&Node, &Node, &Node)> {
    let statements = outer.node("body")?.nodes("statements");
    let [inner, flush] = statements.as_slice() else {
        return None;
    };
    let inner_statements = inner.node("body")?.nodes("statements");
    let [write] = inner_statements.as_slice() else {
        return None;
    };
    let value = write.node("value")?;
    (flush.is("Print")
        && flush.flag("newline") == Some(true)
        && is_empty_text(flush.node("value"))
        && write.is("Print")
        && write.flag("newline") == Some(false)
        && is_bounded_line(outer, inner, value))
    .then_some((inner, value, flush))
}

pub(super) fn lower(program: &Node) -> Node {
    let names = name_counts(program);
    let mut suffix = 0;
    rewrite(program.clone(), |outer| {
        if !outer.is("CountingLoop") {
            return outer;
        }
        let Some((inner, value, flush)) = split_output(&outer) else {
            return outer;
        };
        let name = loop {
            let candidate = format!("utLine{suffix}");
            suffix += 1;
            if !names.contains_key(&neutral_name(&candidate)) {
                break candidate;
            }
        };
        let row = Node::new("Name")
            .with("name", name.clone())
            .with("type", "text");
        let begin = Node::new("Declaration")
            .with("name", name.clone())
            .with("type", "text")
            .with("value", text(""))
            .with("mutable", true);
        let append = Node::new("Assignment")
            .with("name", name)
            .with("operator", "=")
            .with("value", add(row.clone(), value.clone()));
        let inner = with_body(inner.clone(), vec![append]);
        let flush = flush.clone().with("value", row);
        with_body(outer, vec![begin, inner, flush])
    })
}

fn buffered_output<'a>(
    outer: &'a Node,
    names: &HashMap<String, usize>,
) -> Option<(&'a Node, &'a Node, &'a Node)> {
    let statements = outer.node("body")?.nodes("statements");
    let [begin, inner, flush] = statements.as_slice() else {
        return None;
    };
    let inner_statements = inner.node("body")?.nodes("statements");
    let [append] = inner_statements.as_slice() else {
        return None;
    };
    let name = begin.str("name")?;
    let contents = append.node("value")?;
    let parts = contents.nodes("parts");
    let [row, value] = parts.as_slice() else {
        return None;
    };
    (begin.is("Declaration")
        && is_empty_text(begin.node("value"))
        && names.get(&neutral_name(name)) == Some(&4)
        && flush.is("Print")
        && flush.flag("newline") == Some(true)
        && is_name(flush.node("value"), name)
        && append.is("Assignment")
        && append.str("name") == Some(name)
        && append.str("operator") == Some("=")
        && contents.is("Interpolation")
        && is_name(Some(row), name)
        && is_bounded_line(outer, inner, value))
    .then_some((inner, value, flush))
}

pub(super) fn raise(program: Node, settings: &Settings) -> Node {
    if settings.from != "gml" {
        return program;
    }
    let names = name_counts(&program);
    rewrite(program, |outer| {
        if !outer.is("CountingLoop") {
            return outer;
        }
        let Some((inner, value, flush)) = buffered_output(&outer, &names) else {
            return outer;
        };
        let write = Node::new("Print")
            .with("value", value.clone())
            .with("newline", false);
        let inner = with_body(inner.clone(), vec![write]);
        let flush = flush.clone().with("value", text("").with("type", "text"));
        with_body(outer, vec![inner, flush])
    })
}
