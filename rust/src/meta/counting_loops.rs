//! Counter recognition and bound snapshots shared by all three input families.
use super::loop_control::{current_loop_continue, stable_loop_bound};
use super::names::neutral_name;
use super::{Node, rewrite, walk};
use crate::source_origins::{combine_origins, expression_origins};
use std::collections::HashSet;

fn is_name(expression: Option<&Node>, variable: &str) -> bool {
    expression.is_some_and(|expression| expression.is("Name") && expression.is_name(variable))
}

/// Whether any node of the trees has the name `variable`.
fn mentions<'n>(trees: impl IntoIterator<Item = &'n Node>, variable: &str) -> bool {
    trees.into_iter().any(|tree| {
        let mut found = false;
        walk(tree, |node| found |= node.str("name") == Some(variable));
        found
    })
}

/// "i = i + 1"
fn is_step(step: Option<&Node>, variable: &str) -> bool {
    let Some(step) = step else { return false };
    let Some(value) = step.node("value") else {
        return false;
    };
    step.is("Assignment")
        && step.str("name") == Some(variable)
        && value.is("Binary")
        && value.str("operator") == Some("add")
        && is_name(value.node("left"), variable)
        && value.node("right").is_some_and(|right| {
            right.is("Number") && right.str("type") != Some("real") && right.is_number(1.0)
        })
}

/// "while (i < end)" before checking the body and its effect on end.
fn is_bound(lifted: Option<&Node>, variable: &str) -> bool {
    let Some(condition) = lifted
        .filter(|lifted| lifted.is("While"))
        .and_then(|lifted| lifted.node("condition"))
    else {
        return false;
    };
    condition.is("Binary")
        && condition.str("operator") == Some("less")
        && is_name(condition.node("left"), variable)
}

/// "i = start; while (i < end) { ...; i = i + 1 }" is a counting loop when
/// the loop body does not change i otherwise and i is not used afterwards.
fn is_counting_loop(start: &Node, lifted: Option<&Node>) -> bool {
    let variable = start.str("name").unwrap_or_default();
    if !is_bound(lifted, variable)
        || start.str("type") == Some("real")
        || start.node("value").and_then(|value| value.str("type")) == Some("real")
    {
        return false;
    }
    let body = lifted
        .and_then(|lifted| lifted.node("body"))
        .map(|body| body.node_list("statements"))
        .unwrap_or_default();
    let Some((last, before)) = body.split_last() else {
        return false;
    };
    if !is_step(Some(last), variable) {
        return false;
    }
    lifted
        .and_then(|lifted| lifted.node("condition"))
        .and_then(|condition| condition.node("right"))
        .is_some_and(|bound| {
            bound.str("type") != Some("real") && stable_loop_bound(variable, bound, before, &[])
        })
        && !before
            .iter()
            .any(|statement| current_loop_continue(statement).is_some())
}

/// Machine targets may reuse a slot for non-overlapping counters. Every
/// subsequent use has to start an independent loop before we raise any.
fn counter_group(statements: &[Node], first: usize) -> Vec<usize> {
    let start = &statements[first];
    if !start.is("Declaration") || !is_counting_loop(start, statements.get(first + 1)) {
        return Vec::new();
    }
    let variable = start.str("name").unwrap_or_default();
    let mut group = vec![first];
    let mut index = first + 2;
    while let Some(next) = statements.get(index) {
        if mentions([next], variable) {
            if !next.is("Assignment")
                || next.str("name") != Some(variable)
                || next.str("operator") != Some("=")
                || mentions(next.node("value"), variable)
                || !is_counting_loop(next, statements.get(index + 1))
            {
                return Vec::new();
            }
            group.push(index);
            index += 1;
        }
        index += 1;
    }
    group
}

pub(crate) fn counting_loops(statements: Vec<Node>) -> Vec<Node> {
    let mut counters = HashSet::new();
    let mut result = Vec::new();
    let mut index = 0;
    while index < statements.len() {
        let start = &statements[index];
        let lifted = statements.get(index + 1);
        counters.extend(counter_group(&statements, index));
        if !counters.contains(&index) {
            result.push(start.clone());
            index += 1;
            continue;
        }
        let lifted = lifted.expect("the loop");
        let mut body = lifted.node("body").cloned().expect("the loop body");
        let mut inner = body.node_list("statements");
        let step = inner.pop();
        body.set("statements", inner);
        let end = lifted
            .node("condition")
            .and_then(|condition| condition.node("right"))
            .cloned()
            .expect("the loop bound");
        let mut counting = Node::new("CountingLoop")
            .with("variable", start.str("name").unwrap_or_default())
            .with("end", end)
            .with("body", body);
        let mut origins = expression_origins(start);
        origins.extend(expression_origins(lifted));
        if let Some(step) = step {
            origins.extend(expression_origins(&step));
        }
        counting.origin = combine_origins(&origins);
        if let Some(value) = start.get("value") {
            counting.set("start", value.clone());
        }
        result.push(counting);
        index += 2;
    }
    result
}

/// `i = a; while (i < b) { ...; i += 1 }` is the counting loop `for i in a..b`
/// written at a lower level, as languages without a counting loop over a
/// computed range (R, for example) spell it. Raising it lets every language
/// write its own counting loop again.
pub fn raise_counting_loops(program: Node) -> Node {
    rewrite(program, |mut current| {
        if current.is("Block") {
            let statements = counting_loops(current.node_list("statements"));
            current.set("statements", statements);
        }
        current
    })
}

// A range captures its arguments in source order. A classic loop with
// a changing bound was read as While and must keep testing the expression.
fn changing_range(item: &Node, length_methods: &[&str]) -> bool {
    if !item.is("CountingLoop") || item.node("step").is_some() {
        return false;
    }
    let (Some(variable), Some(end), Some(body)) =
        (item.str("variable"), item.node("end"), item.node("body"))
    else {
        return false;
    };
    !end.is("Number")
        && !crate::meta::loop_control::stable_loop_bound(
            variable,
            end,
            body.nodes("statements"),
            length_methods,
        )
}

fn capture_bound(
    value: &Node,
    base: &str,
    used: &mut HashSet<String>,
    statements: &mut Vec<Node>,
) -> Node {
    if value.is("Number") {
        return value.clone();
    }
    let mut id = base.to_owned();
    let mut suffix = 2;
    while !used.insert(neutral_name(&id)) {
        id = format!("{base}{suffix}");
        suffix += 1;
    }
    let mut declaration = Node::new("Declaration")
        .with("name", id.clone())
        .with("value", value.clone());
    declaration.origin = value.origin.clone();
    statements.push(declaration);
    let mut reference = crate::meta::name(id);
    reference.origin = value.origin.clone();
    reference
}

pub(crate) fn capture_range_bounds(program: Node, language: &str) -> Node {
    let length_methods = if matches!(language, "rust" | "rattle") {
        crate::meta::ontology::library_spellings("library-array-length", "method", Some(language))
    } else {
        Vec::new()
    };
    let mut needed = false;
    walk(&program, |item| {
        needed = needed || changing_range(item, &length_methods);
    });
    if !needed {
        return program;
    }
    let mut used = super::names::declared_names(&program)
        .iter()
        .map(|name| neutral_name(name))
        .collect::<HashSet<_>>();
    rewrite(program, |mut item| {
        if !item.is("Block") {
            return item;
        }
        let mut statements = Vec::new();
        for mut statement in item.node_list("statements") {
            if changing_range(&statement, &length_methods) {
                // Natural input already uses neutral names.
                let bounds = if language.is_empty() {
                    [("start", "range-start"), ("end", "range-end")]
                } else {
                    [("start", "range_start"), ("end", "range_end")]
                };
                for (field, base) in bounds {
                    if let Some(value) = statement.node(field) {
                        let captured = capture_bound(value, base, &mut used, &mut statements);
                        statement.set(field, captured);
                    }
                }
            }
            statements.push(statement);
        }
        item.set("statements", statements);
        item
    })
}
