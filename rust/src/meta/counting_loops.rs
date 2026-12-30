//! Counter recognition and bound snapshots shared by all three input families.
use super::loop_control::{current_loop_continue, stable_loop_bound};
use super::names::neutral_name;
use super::{Node, Value, rewrite, walk};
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

fn counting_loop(start: &Node, lifted: &Node) -> Node {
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
    counting
}

type CounterEdit = (usize, usize, Node);

fn apply_edits(statements: &mut Vec<Node>, edits: Vec<CounterEdit>) {
    for (index, count, replacement) in edits.into_iter().rev() {
        statements.splice(index..index + count, [replacement]);
    }
}

/// A machine slot can be reused inside a later branch or loop. Stage the
/// entire group so a read of the old or final counter cancels every edit.
fn counter_restarts(statements: &[Node], first: usize, variable: &str) -> Option<Vec<CounterEdit>> {
    let mut edits = Vec::new();
    let mut index = first;
    while let Some(next) = statements.get(index) {
        if !mentions([next], variable) {
            index += 1;
            continue;
        }
        if next.is("Assignment")
            && next.str("name") == Some(variable)
            && next.str("operator") == Some("=")
            && !mentions(next.node("value"), variable)
            && is_counting_loop(next, statements.get(index + 1))
        {
            edits.push((index, 2, counting_loop(next, &statements[index + 1])));
            index += 2;
            continue;
        }
        edits.push((index, 1, counter_container(next.clone(), variable)?));
        index += 1;
    }
    Some(edits)
}

/// An else-if is another If directly, without an intervening Block.
fn counter_container(mut header: Node, variable: &str) -> Option<Node> {
    let mut children = Vec::new();
    for key in ["body", "then", "otherwise"] {
        if !header
            .node(key)
            .is_some_and(|node| node.is("If") || node.is("Block"))
        {
            continue;
        }
        let Value::Node(mut child) = header.remove(key)? else {
            return None;
        };
        if child.is("If") {
            child = counter_container(child, variable)?;
        } else {
            let mut inner = child.node_list("statements");
            let edits = counter_restarts(&inner, 0, variable)?;
            apply_edits(&mut inner, edits);
            child.set("statements", inner);
        }
        children.push((key, child));
    }
    if mentions([&header], variable) {
        return None;
    }
    for (key, child) in children {
        header.set(key, child);
    }
    Some(header)
}

pub(crate) fn counting_loops(mut statements: Vec<Node>) -> Vec<Node> {
    let mut index = 0;
    while let Some(start) = statements.get(index) {
        if start.is("Declaration")
            && is_counting_loop(start, statements.get(index + 1))
            && let Some(edits) = counter_restarts(
                &statements,
                index + 2,
                start.str("name").unwrap_or_default(),
            )
        {
            let counting = counting_loop(start, &statements[index + 1]);
            apply_edits(&mut statements, edits);
            statements.splice(index..index + 2, [counting]);
        }
        index += 1;
    }
    statements
}

/// `i = a; while (i < b) { ...; i += 1 }` is the counting loop `for i in a..b`
/// written at a lower level, as languages without a counting loop over a
/// computed range (R, for example) spell it. Raising it lets every language
/// write its own counting loop again.
pub fn raise_counting_loops(program: Node) -> Node {
    // Native Rattle types and proof positions refer to the original let binding.
    if program.flag("nativeRattle") == Some(true) {
        return program;
    }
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
