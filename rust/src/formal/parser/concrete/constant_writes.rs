//! Validate source bindings before assignment-based mutability inference.
use super::super::Parsed;
use crate::meta::{GrammarError, Node, Value};
use std::collections::BTreeMap;

fn bindings(node: &Node) -> BTreeMap<&str, bool> {
    let mut local = BTreeMap::new();
    for parameter in node.nodes("parameters") {
        if let Some(key) = parameter.str("name") {
            local.insert(key, false);
        }
    }
    if matches!(node.kind.as_str(), "ForEach" | "CountingLoop")
        && let Some(key) = node.str("variable")
    {
        local.insert(key, false);
    }
    let field = if node.is("SourceProgram") {
        "items"
    } else {
        "statements"
    };
    for line in node.nodes(field) {
        if line.is("Declaration")
            && let Some(key) = line.str("name")
        {
            local.insert(key, line.flag("mutable") == Some(false));
        }
    }
    local
}

fn written_name(node: &Node) -> Option<&str> {
    match node.kind.as_str() {
        "Assignment" | "AssignmentExpression" => node.str("name"),
        "Update" => node
            .node("operand")
            .filter(|operand| operand.is("Name"))?
            .str("name"),
        _ => None,
    }
}

type Scopes<'a> = Vec<BTreeMap<&'a str, bool>>;

fn visit_value<'a>(value: &'a Value, scopes: &mut Scopes<'a>) -> Parsed<()> {
    match value {
        Value::Node(node) => visit(node, scopes),
        Value::List(items) => items.iter().try_for_each(|v| visit_value(v, scopes)),
        _ => Ok(()),
    }
}

fn visit<'a>(node: &'a Node, scopes: &mut Scopes<'a>) -> Parsed<()> {
    if let Some(key) = written_name(node)
        && scopes.iter().rev().find_map(|scope| scope.get(key)) == Some(&true)
    {
        let mut error = GrammarError::new(format!("Cannot reassign constant {key}"));
        error.line = node
            .origin
            .as_ref()
            .and_then(|origin| origin.lines.first().copied());
        return Err(error);
    }
    let depth = scopes.len();
    let local = bindings(node);
    if !local.is_empty() {
        scopes.push(local);
    }
    for value in node.fields.values() {
        visit_value(value, scopes)?;
    }
    scopes.truncate(depth);
    Ok(())
}

pub(super) fn validate(tree: &Node) -> Parsed<()> {
    visit(tree, &mut Vec::new())
}
