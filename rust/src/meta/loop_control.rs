//! Lexical boundaries for the shared loop-transfer ontology.
use super::{GrammarError, Node, Value};

/// A captured range cannot model a classic condition that reads the counter
/// or a bound which the loop body reassigns.
pub(crate) fn stable_loop_bound<'a>(
    variable: &str,
    bound: &Node,
    statements: impl IntoIterator<Item = &'a Node>,
    length_methods: &[&str],
) -> bool {
    let mut names = std::collections::HashSet::new();
    let mut indexed = std::collections::HashSet::new();
    super::walk(bound, |item| {
        if item.is("Name")
            && let Some(name) = item.str("name")
        {
            // Parse-time names such as values.length become a Length
            // node with a Name child before lifting.
            names.insert(
                name.split_once('.')
                    .map_or(name, |(root, _)| root)
                    .to_owned(),
            );
        }
        if item.is("Call")
            && let Some((receiver, _)) = item.str("callee").and_then(|call| call.split_once('.'))
        {
            names.insert(receiver.to_owned());
        }
        if item.is("Index")
            && let Some(name) = item.node("array").and_then(|array| array.str("name"))
        {
            indexed.insert(name.to_owned());
        }
    });
    if !names.insert(variable.to_owned()) {
        return false;
    }
    for statement in statements {
        let mut assigned = false;
        super::walk(statement, |item| {
            let changed = match item.kind.as_str() {
                "Assignment" => item.str("name"),
                "IndexAssignment" => item.str("name").filter(|name| indexed.contains(*name)),
                "ArrayAppend" => item.node("array").and_then(|array| array.str("name")),
                "Call" => item
                    .str("callee")
                    .and_then(|call| call.split_once('.'))
                    // Overloaded length calls may await type inference.
                    .filter(|(_, method)| {
                        !item.nodes("arguments").is_empty() || !length_methods.contains(method)
                    })
                    .map(|(root, _)| root),
                _ => None,
            };
            assigned |= changed.is_some_and(|name| names.contains(name));
        });
        if assigned {
            return false;
        }
    }
    true
}

fn boundary(node: &Node) -> bool {
    matches!(
        node.kind.as_str(),
        "Function" | "Lambda" | "Method" | "Class" | "RattleClosure" | "RattleMethod"
    )
}

fn cycle(node: &Node) -> bool {
    matches!(
        node.kind.as_str(),
        "While" | "CountingLoop" | "ForEach" | "RattleFor" | "RattleLoop"
    ) || (node.is("RattleBlock") && node.flag("loop") == Some(true))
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

pub(crate) fn uses_conditional_restart(language: &str) -> bool {
    matches!(language, "ada" | "lua" | "rocq" | "scala")
}

fn is_continue(value: &Value) -> bool {
    matches!(value, Value::Node(node) if node.is("LoopControl") && node.str("action") == Some("continue"))
}

fn executable(value: &Value) -> bool {
    !matches!(value, Value::Node(node) if matches!(node.kind.as_str(), "Comment" | "Blank"))
}

// Only move statements whose bindings are unaffected by a new branch scope.
fn can_move_to_branch(node: &Node) -> bool {
    match node.kind.as_str() {
        "Block" => node.nodes("statements").into_iter().all(can_move_to_branch),
        "If" => {
            node.node("then").is_some_and(can_move_to_branch)
                && node.node("otherwise").is_none_or(can_move_to_branch)
        }
        "While" | "CountingLoop" | "ForEach" => node.node("body").is_some_and(can_move_to_branch),
        "Comment" | "Blank" | "Assignment" | "IndexAssignment" | "ArrayAppend" | "Evaluate"
        | "LoopControl" | "Print" | "Return" => true,
        _ => false,
    }
}

fn standalone_comment(value: Option<&mut Value>) {
    if let Some(Value::Node(node)) = value
        && node.is("Comment")
    {
        node.fields.remove("trailing");
    }
}

fn remove_tail_continue(branch: &mut Node) -> bool {
    if let Some(Value::List(statements)) = branch.fields.get_mut("statements")
        && let Some(index) = statements.iter().rposition(executable)
        && is_continue(&statements[index])
    {
        statements.remove(index);
        standalone_comment(statements.get_mut(index));
        return true;
    }
    false
}

fn move_suffix_to_else(conditional: &mut Node, reversed: &mut Vec<Value>) {
    if conditional.node("otherwise").is_some() {
        return;
    }
    if let Some(Value::Node(then)) = conditional.fields.get_mut("then")
        && remove_tail_continue(then)
    {
        lower_iteration(then);
        let mut suffix = std::mem::take(reversed);
        suffix.reverse();
        let origins: Vec<_> = suffix
            .iter()
            .filter_map(|value| value.as_node()?.origin.clone())
            .collect();
        let mut otherwise = Node::new("Block").with("statements", Value::List(suffix));
        otherwise.origin = crate::source_origins::combine_origins(&origins);
        conditional.set("otherwise", otherwise);
    }
}

// An iteration can fall through instead of restarting at its final statement.
// If an earlier conditional restarts, its suffix belongs to the false branch.
fn lower_iteration(branch: &mut Node) {
    if branch.is("If") {
        for field in ["then", "otherwise"] {
            if let Some(Value::Node(child)) = branch.fields.get_mut(field) {
                lower_iteration(child);
            }
        }
        return;
    }
    let Some(Value::List(statements)) = branch.fields.get_mut("statements") else {
        return;
    };
    let mut reversed = Vec::new();
    let mut at_end = true;
    let mut movable = true;
    for mut statement in std::mem::take(statements).into_iter().rev() {
        if at_end && is_continue(&statement) {
            standalone_comment(reversed.last_mut());
            continue;
        }
        if let Value::Node(node) = &mut statement {
            let can_move = movable && can_move_to_branch(node);
            if node.is("If") {
                if at_end {
                    lower_iteration(node);
                } else if movable {
                    move_suffix_to_else(node, &mut reversed);
                }
            }
            movable = can_move;
        }
        at_end &= !executable(&statement);
        reversed.push(statement);
    }
    reversed.reverse();
    *statements = reversed;
}

pub(crate) fn lower_conditional_restarts(program: Node) -> Node {
    super::tree::rewrite(program, |mut statement| {
        if cycle(&statement)
            && let Some(Value::Node(body)) = statement.fields.get_mut("body")
            && current_loop_continue(body).is_some()
        {
            lower_iteration(body);
        }
        statement
    })
}
