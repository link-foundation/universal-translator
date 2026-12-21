//! Validate source bindings before assignment-based mutability inference.
use super::super::Parsed;
use crate::formal::lexer::{Token, TokenType};
use crate::formal::names::neutral_name;
use crate::meta::{GrammarError, Node, Value};
use std::collections::{BTreeMap, HashMap, HashSet};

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

// A file declaration becomes a local of main. Only allow reads where the
// declaration will still be visible, and reject rebinding in any scope.
struct Literals<'a> {
    constants: &'a HashMap<String, usize>,
    seen: HashSet<String>,
    first_line: usize,
}

fn invalid_literal_scope(line: usize) -> GrammarError {
    GrammarError::syntax("Unsupported constant write, shadowing or scope", line)
}

impl Literals<'_> {
    fn statements(&mut self, lines: Vec<&Node>, visible: &HashSet<String>) -> Parsed<()> {
        let mut local = visible.clone();
        for statement in lines {
            if statement.is("Declaration")
                && let Some(key) = statement.str("name")
                && let Some(line) = self.constants.get(key)
            {
                if !self.seen.insert(key.to_owned()) {
                    return Err(invalid_literal_scope(*line));
                }
                local.insert(key.to_owned());
            } else {
                self.check(statement, &local)?;
            }
        }
        Ok(())
    }

    fn check(&mut self, node: &Node, visible: &HashSet<String>) -> Parsed<()> {
        if node.is("SourceProgram") {
            return self.statements(node.nodes("items"), visible);
        }
        if node.is("Block") {
            return self.statements(node.nodes("statements"), visible);
        }
        let uses = |key| {
            node.str(key).is_some_and(|name| {
                self.constants
                    .contains_key(name.split('.').next().unwrap_or_default())
            })
        };
        if uses("variable")
            || uses("callee")
            || (uses("name")
                && (!node.is("Name") || !visible.contains(node.str("name").unwrap_or_default())))
        {
            let line = node
                .origin
                .as_ref()
                .and_then(|origin| origin.lines.first().copied());
            return Err(invalid_literal_scope(
                line.map_or(self.first_line, |index| index + 1),
            ));
        }
        let empty = HashSet::new();
        let scope = if node.is("Function") && node.str("name") != Some("main") {
            &empty
        } else {
            visible
        };
        for field in node.fields.values() {
            self.check_value(field, scope)?;
        }
        Ok(())
    }

    fn check_value(&mut self, value: &Value, visible: &HashSet<String>) -> Parsed<()> {
        match value {
            Value::Node(node) => self.check(node, visible),
            Value::List(items) => items.iter().try_for_each(|v| self.check_value(v, visible)),
            _ => Ok(()),
        }
    }
}

pub(super) fn validate_literals(
    tree: &Node,
    constants: &HashMap<String, usize>,
    tokens: &[Token],
) -> Parsed<()> {
    let Some(&first_line) = constants.values().min() else {
        return Ok(());
    };
    let names = constants
        .keys()
        .map(|name| (neutral_name(name), name.as_str()))
        .collect::<HashMap<_, _>>();
    for token in tokens {
        if token.kind == TokenType::Name
            && let Some(expected) = names.get(&neutral_name(&token.value))
            && *expected != token.value.as_str()
        {
            return Err(invalid_literal_scope(token.line));
        }
    }
    let mut validator = Literals {
        constants,
        seen: HashSet::new(),
        first_line,
    };
    validator.check(tree, &HashSet::new())?;
    if validator.seen.len() != constants.len() {
        return Err(invalid_literal_scope(first_line));
    }
    Ok(())
}
