//! Lexical boundaries for the shared loop-transfer ontology.
use super::{GrammarError, Node, Value};

fn boundary(node: &Node) -> bool {
    matches!(
        node.kind.as_str(),
        "Function" | "Lambda" | "Method" | "Class"
    )
}

fn cycle(node: &Node) -> bool {
    matches!(node.kind.as_str(), "While" | "CountingLoop" | "ForEach")
}

pub(crate) fn loop_control_error(node: &Node, message: impl Into<String>) -> GrammarError {
    let mut error = GrammarError::new(message);
    error.line = node
        .origin
        .as_ref()
        .and_then(|origin| origin.lines.first().copied());
    error
}

fn children(
    value: &Value,
    visit: &mut impl FnMut(&Node) -> Result<(), GrammarError>,
) -> Result<(), GrammarError> {
    match value {
        Value::Node(node) => visit(node),
        Value::List(items) => items.iter().try_for_each(|item| children(item, visit)),
        _ => Ok(()),
    }
}

pub(crate) fn validate(node: &Node, inside_loop: bool) -> Result<(), GrammarError> {
    if node.is("LoopControl") && !inside_loop {
        let control = node.str("action").unwrap_or("loop transfer");
        return Err(loop_control_error(
            node,
            format!("{control} requires an enclosing loop"),
        ));
    }
    let local = inside_loop && !boundary(node);
    for (field, child) in &node.fields {
        children(child, &mut |child| {
            validate(child, local || (field == "body" && cycle(node)))
        })?;
    }
    Ok(())
}

fn find_control<'a>(value: &'a Value, action: &str) -> Option<&'a Node> {
    match value {
        Value::Node(node) => current_loop_control(node, action),
        Value::List(items) => items.iter().find_map(|item| find_control(item, action)),
        _ => None,
    }
}

pub(crate) fn current_loop_control<'a>(node: &'a Node, action: &str) -> Option<&'a Node> {
    if cycle(node) || boundary(node) {
        return None;
    }
    if node.is("LoopControl") && node.str("action") == Some(action) {
        return Some(node);
    }
    node.fields
        .values()
        .find_map(|value| find_control(value, action))
}

pub(crate) fn current_loop_continue(node: &Node) -> Option<&Node> {
    current_loop_control(node, "continue")
}

/// Apply a loop update before each restart owned by this body.
pub(crate) fn update_before_continue(branch: &mut Node, update: &Node) {
    if branch.is("If") {
        for field in ["then", "otherwise"] {
            if let Some(Value::Node(child)) = branch.fields.get_mut(field) {
                update_before_continue(child, update);
            }
        }
    } else if matches!(branch.kind.as_str(), "Block" | "Statements")
        && let Some(Value::List(statements)) = branch.fields.get_mut("statements")
    {
        let mut updated = Vec::new();
        for mut statement in std::mem::take(statements) {
            if let Value::Node(node) = &mut statement {
                if node.is("LoopControl") && node.str("action") == Some("continue") {
                    updated.push(Value::Node(update.clone()));
                } else {
                    update_before_continue(node, update);
                }
            }
            updated.push(statement);
        }
        *statements = updated;
    }
}
