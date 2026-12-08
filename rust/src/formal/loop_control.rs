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

pub(super) fn reject_continue_before_update(node: &Node) -> Result<(), GrammarError> {
    if cycle(node) || boundary(node) {
        return Ok(());
    }
    if node.is("LoopControl") && node.str("action") == Some("continue") {
        return Err(error(
            node,
            "continue in a non-counting for loop requires a loop update",
        ));
    }
    for child in node.fields.values() {
        children(child, &mut reject_continue_before_update)?;
    }
    Ok(())
}
