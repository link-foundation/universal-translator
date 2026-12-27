//! Lower read-only C++ integer optionals in closed scalar scopes.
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
type Functions<'a> = HashMap<&'a str, &'a Node>;

struct Environment<'a> {
    functions: &'a Functions<'a>,
    optionals: HashMap<String, Binding>,
    scalars: HashMap<String, &'static str>,
}

fn literal(item: &Node, unsigned: bool) -> bool {
    item.is("Number")
        && item.str("type") == Some("integer")
        && item
            .number("value")
            .is_some_and(|n| n.fract() == 0.0 && n.abs() <= 32767.0 && (!unsigned || n >= 0.0))
}

// Require exact scalar types. Wider integers and unsigned conversions
// can change the payload of an optional<int>.
fn scalar_type(item: &Node) -> Option<&'static str> {
    match (item.str("type")?, item.str("cppType")) {
        ("integer", None | Some("source:int" | "source:const int")) => Some("integer"),
        ("text", None | Some("source:std :: string" | "source:const std :: string")) => {
            Some("text")
        }
        _ => None,
    }
}

fn scalar(item: &Node, env: &Environment<'_>) -> Option<&'static str> {
    match item.kind.as_str() {
        "Number" if literal(item, false) => Some("integer"),
        "Text" if !item.str("value")?.contains('\0') => Some("text"),
        "Name" => env.scalars.get(item.str("name")?).copied(),
        _ => None,
    }
}

fn binding(item: &Node, args: &[&Node], env: &Environment<'_>) -> Option<Binding> {
    if item.flag("cppTemplateType") != Some(true) {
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
    let value = match args {
        [] => None,
        [arg] if arg.is_name("std::nullopt") => None,
        [arg] if !nested => {
            let safe = if unsigned {
                literal(arg, true)
            } else {
                scalar(arg, env) == Some("integer")
            };
            if !safe {
                return None;
            }
            Some((*arg).clone())
        }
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
    env: &'b mut Environment<'_>,
) -> Option<(&'a str, &'a str, &'b mut Binding)> {
    if !item.is("Call") {
        return None;
    }
    let (id, operation) = item.str("callee")?.split_once('.')?;
    Some((id, operation, env.optionals.get_mut(id)?))
}

fn guard(condition: &Node, env: &mut Environment<'_>) -> Option<Node> {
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

fn read(item: &Node, env: &mut Environment<'_>) -> Option<Node> {
    if scalar(item, env).is_some() {
        return Some(item.clone());
    }
    if item.is("Interpolation") {
        let parts = item
            .nodes("parts")
            .into_iter()
            .map(|part| read(part, env))
            .collect::<Option<Vec<_>>>()?;
        return Some(item.clone().with("parts", parts));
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

fn direct_call(call: &Node, env: &Environment<'_>) -> Option<()> {
    let id = call.str("callee")?;
    if !call.is("Call") || env.scalars.contains_key(id) || env.optionals.contains_key(id) {
        return None;
    }
    let params = env.functions.get(id)?.nodes("parameters");
    let args = call.nodes("arguments");
    (params.len() == args.len()
        && params
            .into_iter()
            .zip(args)
            .all(|(p, arg)| p.str("type") == scalar(arg, env)))
    .then_some(())
}

fn statement(item: &Node, env: &mut Environment<'_>) -> Option<Node> {
    match item.kind.as_str() {
        "Evaluate" => {
            direct_call(item.node("expression")?, env)?;
            Some(item.clone())
        }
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

fn declare(item: &Node, env: &mut Environment<'_>) -> Option<(&'static str, Option<Node>)> {
    let id = item.str("name")?;
    if item.flag("mutable") == Some(true)
        || item.get("cppFileOrder").is_some()
        || env.scalars.contains_key(id)
        || env.optionals.contains_key(id)
    {
        return None;
    }
    let args = match item.node("value") {
        None => vec![],
        Some(value) if value.is("CppDirectInitializer") => value.nodes("arguments"),
        Some(value) if value.is("CppInitializerList") => value.nodes("elements"),
        Some(value) => vec![value],
    };
    if let (Some(ty), [arg]) = (scalar_type(item), args.as_slice())
        && scalar(arg, env) == Some(ty)
    {
        // Copy initialization can erase the original integer width and sign.
        if ty == "integer" && item.str("cppType").is_none() && !literal(arg, true) {
            return None;
        }
        env.scalars.insert(id.to_owned(), ty);
        return Some((ty, Some((*arg).clone())));
    }
    let entry = binding(item, &args, env)?;
    let value = entry.value.clone();
    env.optionals.insert(id.to_owned(), entry);
    Some(("integer", value))
}

fn lower_block(block: &Node, env: &mut Environment<'_>, root: bool) -> Option<Node> {
    if !block.is("Block") {
        return None;
    }
    let mut statements = Vec::new();
    for item in block.nodes("statements") {
        if root && item.is("Declaration") {
            let (ty, value) = declare(item, env)?;
            if let Some(value) = value {
                let mut scalar = item.clone().with("type", ty).with("value", value);
                scalar.remove("cppType");
                scalar.remove("cppTemplateType");
                statements.push(scalar);
            }
        } else {
            statements.push(statement(item, env)?);
        }
    }
    statements.retain(|s| {
        !s.is("Declaration")
            || s.str("name")
                .and_then(|id| env.optionals.get(id))
                .is_none_or(|entry| entry.read)
    });
    Some(block.clone().with("statements", statements))
}

fn lower_scope(
    block: &Node,
    parameters: Vec<&Node>,
    functions: &Functions<'_>,
) -> Option<(Node, usize)> {
    let mut env = Environment {
        functions,
        optionals: HashMap::new(),
        scalars: HashMap::new(),
    };
    for p in parameters {
        if env
            .scalars
            .insert(p.str("name")?.to_owned(), scalar_type(p)?)
            .is_some()
        {
            return None;
        }
    }
    let body = lower_block(block, &mut env, true)?;
    env.optionals
        .values()
        .all(|entry| entry.observed)
        .then_some((body, env.optionals.len()))
}

// Prove each scope independently, then commit only if every path is safe.
fn lower_scopes(program: &Node) -> Option<(Node, Vec<Node>)> {
    let functions = program.nodes("functions");
    let mut signatures = HashMap::new();
    for function in &functions {
        if function.str("returnType")? != "nothing"
            || signatures
                .insert(function.str("name")?, *function)
                .is_some()
        {
            return None;
        }
    }
    let (main, mut count) = lower_scope(program.node("main")?, vec![], &signatures)?;
    let mut lowered = Vec::new();
    for function in functions {
        let (body, total) = lower_scope(
            function.node("body")?,
            function.nodes("parameters"),
            &signatures,
        )?;
        count += total;
        lowered.push(function.clone().with("body", body));
    }
    (count > 0).then_some((main, lowered))
}

pub(super) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp"
        || !program.nodes("mainParameters").is_empty()
        || !program
            .texts("imports")
            .iter()
            .any(|line| line == "#include <optional>")
    {
        return program;
    }
    if let Some((main, functions)) = lower_scopes(&program) {
        return program.with("main", main).with("functions", functions);
    }
    program
}
