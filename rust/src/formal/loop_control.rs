//! Shared break and continue spellings and lexical validation.
use crate::meta::{GrammarError, Node, Value};

pub(super) fn word(id: &str, action: &str) -> Option<&'static str> {
    let ruby = id == "ruby";
    let conventional = matches!(
        id,
        "c" | "cpp" | "csharp" | "java" | "javascript" | "typescript" | "python" | "rust"
    );
    match action {
        "break" if ruby || conventional => Some("break"),
        "continue" if ruby => Some("next"),
        "continue" if conventional => Some("continue"),
        _ => None,
    }
}

pub(super) fn action(id: &str, surface: &str) -> Option<&'static str> {
    ["break", "continue"]
        .into_iter()
        .find(|control| word(id, control) == Some(surface))
}

fn boundary(node: &Node) -> bool {
    matches!(
        node.kind.as_str(),
        "Function" | "Lambda" | "Method" | "Class"
    )
}

fn cycle(node: &Node) -> bool {
    matches!(node.kind.as_str(), "While" | "CountingLoop" | "ForEach")
}

fn error(node: &Node, message: impl Into<String>) -> GrammarError {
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

pub(super) fn validate(node: &Node, inside_loop: bool) -> Result<(), GrammarError> {
    if node.is("LoopControl") && !inside_loop {
        let control = node.str("action").unwrap_or("loop transfer");
        return Err(error(node, format!("{control} requires an enclosing loop")));
    }
    let local = inside_loop && !boundary(node);
    for (field, child) in &node.fields {
        children(child, &mut |child| {
            validate(child, local || (field == "body" && cycle(node)))
        })?;
    }
    Ok(())
}

fn find_continue(value: &Value) -> Option<&Node> {
    match value {
        Value::Node(node) => current_loop_continue(node),
        Value::List(items) => items.iter().find_map(find_continue),
        _ => None,
    }
}

pub(super) fn current_loop_continue(node: &Node) -> Option<&Node> {
    if cycle(node) || boundary(node) {
        return None;
    }
    if node.is("LoopControl") && node.str("action") == Some("continue") {
        return Some(node);
    }
    node.fields.values().find_map(find_continue)
}

pub(super) fn reject_continue_before_update(node: &Node) -> Result<(), GrammarError> {
    if let Some(statement) = current_loop_continue(node) {
        return Err(error(
            statement,
            "continue in a non-counting for loop requires a loop update",
        ));
    }
    Ok(())
}
