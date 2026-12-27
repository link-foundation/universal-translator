//! Lower read-only C++ integer optionals in a closed main program.
use crate::meta::{Node, name};
use crate::source_origins::inherit;
use std::collections::HashMap;

#[derive(Default)]
struct Binding {
    unsigned: bool,
    nested: bool,
    value: Option<Node>,
    observed: bool,
    read: bool,
}
type Environment = HashMap<String, Binding>;

fn literal(item: &Node, unsigned: bool) -> bool {
    item.is("Number")
        && item.str("type") == Some("integer")
        && item
            .number("value")
            .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 32767.0 && (!unsigned || n >= 0.0))
}

fn binding(item: &Node) -> Option<Binding> {
    if item.flag("cppTemplateType") != Some(true)
        || item.flag("mutable") == Some(true)
        || item.get("cppFileOrder").is_some()
    {
        return None;
    }
    let ty = item
        .str("type")?
        .strip_prefix("source:")?
        .replace(" >>", " > >");
    let outer = ty
        .strip_prefix("const ")
        .unwrap_or(&ty)
        .strip_prefix("std :: optional < ")?
        .strip_suffix(" >")?;
    let inner = outer
        .strip_prefix("std :: optional < ")
        .and_then(|s| s.strip_suffix(" >"));
    let unsigned = match inner.unwrap_or(outer) {
        "int" => false,
        "unsigned" | "unsigned int" => true,
        _ => return None,
    };
    let nested = inner.is_some();
    let args = match item.node("value") {
        None => vec![],
        Some(value) if value.is("CppDirectInitializer") => value.nodes("arguments"),
        Some(value) if value.is("CppInitializerList") => value.nodes("elements"),
        Some(value) => vec![value],
    };
    let value = match args.as_slice() {
        [] => None,
        [arg] if arg.is_name("std::nullopt") => None,
        [arg] if !nested && literal(arg, unsigned) => Some((*arg).clone()),
        _ => return None,
    };
    Some(Binding {
        unsigned,
        nested,
        value,
        ..Default::default()
    })
}

fn member<'a, 'b>(
    item: &'a Node,
    env: &'b mut Environment,
) -> Option<(&'a str, &'a str, &'b mut Binding)> {
    if !item.is("Call") {
        return None;
    }
    let (id, operation) = item.str("callee")?.split_once('.')?;
    Some((id, operation, env.get_mut(id)?))
}

fn guard(condition: &Node, env: &mut Environment) -> Option<Node> {
    let negate = condition.is("Unary") && condition.str("operator") == Some("not");
    let call = if negate {
        condition.node("operand")?
    } else {
        condition
    };
    let (_, "has_value", entry) = member(call, env)? else {
        return None;
    };
    if !call.nodes("arguments").is_empty() {
        return None;
    }
    entry.observed = true;
    Some(inherit(
        Node::new("Boolean")
            .with("type", "boolean")
            .with("value", entry.value.is_some() != negate),
        condition,
    ))
}

fn read(item: &Node, env: &mut Environment) -> Option<Node> {
    if literal(item, false) {
        return Some(item.clone());
    }
    let (id, operation, entry) = member(item, env)?;
    if entry.nested {
        return None;
    }
    entry.observed = true;
    // An unused value_or argument is still evaluated in C++.
    match (operation, item.nodes("arguments").as_slice()) {
        ("value_or", [fallback]) if literal(fallback, entry.unsigned) => {
            if entry.value.is_none() {
                return Some((*fallback).clone());
            }
        }
        ("value", []) if entry.value.is_some() => {}
        _ => return None,
    }
    entry.read = true;
    Some(inherit(name(id).with("type", "integer"), item))
}

fn statement(item: &Node, env: &mut Environment) -> Option<Node> {
    match item.kind.as_str() {
        "Blank" | "Comment" => Some(item.clone()),
        "Print" => Some(item.clone().with("value", read(item.node("value")?, env)?)),
        "If" => {
            let mut branch = item
                .clone()
                .with("condition", guard(item.node("condition")?, env)?)
                .with("then", lower_block(item.node("then")?, env, false)?);
            if let Some(otherwise) = item.node("otherwise") {
                branch.set("otherwise", lower_block(otherwise, env, false)?);
            }
            Some(branch)
        }
        _ => None,
    }
}

fn lower_block(block: &Node, env: &mut Environment, main: bool) -> Option<Node> {
    if !block.is("Block") {
        return None;
    }
    let mut statements = Vec::new();
    for item in block.nodes("statements") {
        if main && item.is("Declaration") {
            let id = item.str("name")?;
            let entry = binding(item)?;
            if let Some(value) = &entry.value {
                let mut scalar = item
                    .clone()
                    .with("type", "integer")
                    .with("value", value.clone());
                scalar.remove("cppType");
                scalar.remove("cppTemplateType");
                statements.push(scalar);
            }
            if env.insert(id.to_owned(), entry).is_some() {
                return None;
            }
        } else {
            statements.push(statement(item, env)?);
        }
    }
    statements.retain(|s| {
        !s.is("Declaration")
            || s.str("name")
                .and_then(|id| env.get(id))
                .is_some_and(|entry| entry.read)
    });
    Some(block.clone().with("statements", statements))
}

// Reject the whole transformation if any path mutates, shadows or leaks
// a binding, or an optional declaration is never observed.
pub(super) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp"
        || !program.nodes("functions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !program
            .texts("imports")
            .iter()
            .any(|line| line == "#include <optional>")
    {
        return program;
    }
    let mut env = Environment::new();
    if let Some(main) = program
        .node("main")
        .and_then(|block| lower_block(block, &mut env, true))
        && !env.is_empty()
        && env.values().all(|entry| entry.observed)
    {
        return program.with("main", main);
    }
    program
}
