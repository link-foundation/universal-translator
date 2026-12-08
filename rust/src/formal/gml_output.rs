//! Lower and lift bounded line buffers used with GameMaker's line-only output.

use std::collections::HashMap;

use crate::meta::counted_line_output::{
    RestartOutput, bound, interpolation_parts, is_continue, is_name, is_print, line_text,
    periodic_line_layout, restart_branch, restart_output,
};
use crate::meta::names::neutral_name;
use crate::meta::{Node, Settings, add, rewrite, text, walk};

fn is_empty_text(value: Option<&Node>) -> bool {
    value.is_some_and(|node| node.is("Text") && node.str("value") == Some(""))
}

/// Every iteration appends literal text and the range limits buffer memory.
fn is_bounded_line(outer: &Node, inner: &Node, value: &Node) -> bool {
    if !inner.is("CountingLoop")
        || inner.node("step").is_some()
        || outer.str("variable") == inner.str("variable")
    {
        return false;
    }
    let Some(literal) = line_text(value) else {
        return false;
    };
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

fn is_assignment(statement: &Node, name: &str) -> bool {
    statement.is("Assignment")
        && statement.str("name") == Some(name)
        && statement.str("operator") == Some("=")
}

fn allocate_line_name(names: &HashMap<String, usize>, suffix: &mut usize) -> String {
    loop {
        let candidate = format!("utLine{suffix}");
        *suffix += 1;
        if !names.contains_key(&neutral_name(&candidate)) {
            return candidate;
        }
    }
}

fn line_declaration(name: &str) -> Node {
    Node::new("Declaration")
        .with("name", name)
        .with("type", "text")
        .with("value", text(""))
        .with("mutable", true)
}

fn assignment(name: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", name)
        .with("operator", "=")
        .with("value", value)
}

fn line_name(name: &str) -> Node {
    Node::new("Name").with("name", name).with("type", "text")
}

fn lower_restarted_output(
    owner: &Node,
    names: &HashMap<String, usize>,
    suffix: &mut usize,
) -> Option<[Node; 2]> {
    let output = restart_output(owner)?;
    let RestartOutput {
        branch,
        flush,
        restart,
        term,
        separator,
        ..
    } = output;
    let then = branch.node("then")?;
    let name = allocate_line_name(names, suffix);
    let converted = Node::new("Call")
        .with("callee", "string")
        .with("arguments", vec![term.clone()])
        .with("type", "text");
    let value = add(line_name(&name), converted);
    let then = then.clone().with(
        "statements",
        vec![
            flush.clone().with("value", value.clone()),
            assignment(&name, text("")),
            restart.clone(),
        ],
    );
    let branch = branch.clone().with("then", then);
    let append = assignment(&name, add(value, separator.clone()));
    Some([
        line_declaration(&name),
        with_body(owner.clone(), vec![branch, append]),
    ])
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
    (is_print(flush, true)
        && is_empty_text(flush.node("value"))
        && is_print(write, false)
        && is_bounded_line(outer, inner, value))
    .then_some((inner, value, flush))
}

pub(super) fn lower(program: &Node) -> Node {
    let names = name_counts(program);
    let mut suffix = 0;
    rewrite(program.clone(), |outer| {
        if outer.is("Block") {
            let mut statements = Vec::new();
            for statement in outer.node_list("statements") {
                if let Some(buffered) = lower_restarted_output(&statement, &names, &mut suffix) {
                    statements.extend(buffered);
                } else {
                    statements.push(statement);
                }
            }
            return outer.with("statements", statements);
        }
        if !outer.is("CountingLoop") {
            return outer;
        }
        let Some((inner, value, flush)) = split_output(&outer) else {
            return outer;
        };
        let name = allocate_line_name(&names, &mut suffix);
        let row = line_name(&name);
        let begin = line_declaration(&name);
        let append = assignment(&name, add(row.clone(), value.clone()));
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
        && is_print(flush, true)
        && is_name(flush.node("value"), name)
        && is_assignment(append, name)
        && contents.is("Interpolation")
        && is_name(Some(row), name)
        && is_bounded_line(outer, inner, value))
    .then_some((inner, value, flush))
}

fn raise_restarted_output(
    begin: &Node,
    owner: &Node,
    names: &HashMap<String, usize>,
) -> Option<Node> {
    let name = begin.str("name")?;
    if !begin.is("Declaration")
        || !is_empty_text(begin.node("value"))
        || names.get(&neutral_name(name)) != Some(&5)
    {
        return None;
    }
    let (branch, write) = restart_branch(owner)?;
    let then = branch.node("then")?;
    let statements = then.nodes("statements");
    let [flush, clear, restart] = statements.as_slice() else {
        return None;
    };
    let printed = interpolation_parts(flush.node("value"));
    let [printed_row, printed_index] = printed.as_slice() else {
        return None;
    };
    let appended = interpolation_parts(write.node("value"));
    let [row, term, separator] = appended.as_slice() else {
        return None;
    };
    let variable = owner.str("variable")?;
    if !is_print(flush, true)
        || !is_name(Some(printed_row), name)
        || !is_name(Some(printed_index), variable)
        || !is_assignment(clear, name)
        || !is_empty_text(clear.node("value"))
        || !is_continue(restart)
        || !is_assignment(write, name)
        || !is_name(Some(row), name)
        || !is_name(Some(term), variable)
    {
        return None;
    }
    periodic_line_layout(owner, branch, separator)?;

    let flush = (*flush).clone().with("value", (*printed_index).clone());
    let then = then
        .clone()
        .with("statements", vec![flush, (*restart).clone()]);
    let branch = branch.clone().with("then", then);
    let value = Node::new("Interpolation")
        .with("parts", vec![(*term).clone(), (*separator).clone()])
        .with("type", "text");
    let write = Node::new("Print")
        .with("value", value)
        .with("newline", false);
    Some(with_body(owner.clone(), vec![branch, write]))
}

pub(super) fn raise(program: Node, settings: &Settings) -> Node {
    if settings.from != "gml" {
        return program;
    }
    let names = name_counts(&program);
    rewrite(program, |outer| {
        if outer.is("Block") {
            let mut statements = Vec::new();
            let mut source = outer.node_list("statements").into_iter().peekable();
            while let Some(statement) = source.next() {
                if let Some(lifted) = source
                    .peek()
                    .and_then(|owner| raise_restarted_output(&statement, owner, &names))
                {
                    statements.push(lifted);
                    source.next();
                } else {
                    statements.push(statement);
                }
            }
            return outer.with("statements", statements);
        }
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
