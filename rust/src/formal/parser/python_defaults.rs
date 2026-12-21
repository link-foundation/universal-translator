//! Expand omitted arguments at direct calls in a closed Python program.
//! Literal scalars have no initialization effects or shared mutable state.
//! Supplying them explicitly keeps call order even with skipped parameters.

use super::{Parsed, Parser};
use crate::formal::lexer::TokenType;
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::meta::{GrammarError, Node, Value, walk};
use std::collections::{HashMap, HashSet};

struct Signature {
    parameters: Vec<(String, Option<Node>)>,
    line: usize,
    calls: usize,
    external: bool,
    references: usize,
}

fn reject(line: usize) -> GrammarError {
    GrammarError::syntax("Unsupported Python default argument binding", line)
}

fn scalar_type(value: &Node) -> Option<&'static str> {
    match value.kind.as_str() {
        "Boolean" => Some("boolean"),
        "Text" => Some("text"),
        "Number" => {
            let n = value.number("value").filter(|n| n.is_finite())?;
            Some(if value.str("type") == Some("real") || n.fract() != 0.0 {
                "real"
            } else {
                "integer"
            })
        }
        _ => None,
    }
}

// The common signature has one type per parameter. Do not silently give
// the declaration and its call sites incompatible literal types.
fn incompatible(default: &Node, argument: &Node) -> bool {
    if let Some(kind) = scalar_type(argument) {
        return Some(kind) != scalar_type(default);
    }
    matches!(
        argument.kind.as_str(),
        "ArrayLiteral" | "Lambda" | "BlockLambda"
    ) || (argument.is("Name") && argument.str("name") == Some("None"))
}

fn signature(function: &Node, line: usize) -> Parsed<Signature> {
    let mut keys = HashSet::new();
    let mut optional = false;
    let mut parameters = Vec::new();
    for parameter in function.nodes("parameters") {
        let name = parameter.str("name").unwrap_or_default();
        let key = neutral_name(name);
        let default = parameter.node("defaultValue");
        if key.is_empty()
            || !keys.insert(key)
            || avoid_reserved(name.to_owned(), "python") != name
            || default.map_or(optional, |value| {
                scalar_type(value).is_none()
                    || parameter
                        .str("type")
                        .is_some_and(|ty| Some(ty) != scalar_type(value))
            })
        {
            return Err(reject(line));
        }
        optional |= default.is_some();
        parameters.push((name.to_owned(), default.cloned()));
    }
    Ok(Signature {
        parameters,
        line,
        calls: 0,
        external: false,
        references: 0,
    })
}

// Reorder only a suffix of literal keywords. In-order calls with
// nonliteral expressions retain source evaluation order.
fn bind_keywords(args: &mut [Node], spec: &Signature) {
    let Some(first) = args.iter().position(|arg| arg.is("NamedArgument")) else {
        return;
    };
    let keywords = &mut args[first..];
    if keywords
        .iter()
        .all(|arg| arg.is("NamedArgument") && arg.node("value").and_then(scalar_type).is_some())
    {
        let positions: HashMap<_, _> = spec
            .parameters
            .iter()
            .enumerate()
            .map(|(i, (key, _))| (key.as_str(), i))
            .collect();
        keywords.sort_by_key(|arg| arg.str("name").and_then(|key| positions.get(key)).copied());
    }
}

fn supply(mut args: Vec<Node>, spec: &Signature) -> Parsed<Vec<Node>> {
    bind_keywords(&mut args, spec);
    let mut result = Vec::new();
    let mut named = false;
    let mut args = args.into_iter().peekable();
    for (name, default) in &spec.parameters {
        if let Some(arg) = args.peek() {
            if arg.is("NamedArgument") {
                named = true;
                if arg.str("name") == Some(name.as_str()) {
                    result.push(arg.node("value").ok_or_else(|| reject(spec.line))?.clone());
                    args.next();
                    continue;
                }
            } else if !named {
                result.push(args.next().expect("peeked argument"));
                continue;
            }
        }
        result.push(default.clone().ok_or_else(|| reject(spec.line))?);
    }
    if args.next().is_some()
        || spec
            .parameters
            .iter()
            .zip(&result)
            .any(|((_, default), arg)| {
                default
                    .as_ref()
                    .is_some_and(|value| incompatible(value, arg))
            })
    {
        return Err(reject(spec.line));
    }
    Ok(result)
}

fn complete_calls(
    item: &mut Node,
    specs: &mut HashMap<String, Signature>,
    owner: Option<&str>,
) -> Parsed<()> {
    let own_name = item
        .is("Function")
        .then(|| item.str("name").unwrap_or_default().to_owned());
    let owner = own_name.as_deref().or(owner);
    let reference = if item.is("Name") {
        item.str("name")
    } else {
        item.str("callee")
    };
    if let Some(name) = reference
        && let Some(root) = name.split('.').next()
        && let Some(spec) = specs.get(root)
        && (!item.is("Call") || root != name)
    {
        return Err(reject(spec.line));
    }
    if item.is("Parameter") {
        item.remove("defaultValue");
    }
    if item.is("Call")
        && let Some(spec) = item.str("callee").and_then(|name| specs.get_mut(name))
    {
        item.set("arguments", supply(item.node_list("arguments"), spec)?);
        spec.calls += 1;
        spec.external |= item.str("callee") != owner;
    }
    for field in item.fields.values_mut() {
        match field {
            Value::Node(child) => complete_calls(child, specs, owner)?,
            Value::List(children) => {
                for child in children {
                    if let Value::Node(child) = child {
                        complete_calls(child, specs, owner)?;
                    }
                }
            }
            _ => {}
        }
    }
    Ok(())
}

impl Parser {
    pub(super) fn complete_python_defaults(&self, mut program: Node) -> Parsed {
        let mut remaining = self.python_default_count;
        let mut named = HashSet::new();
        walk(&program, |item| {
            if item.is("Call")
                && item
                    .nodes("arguments")
                    .iter()
                    .any(|arg| arg.is("NamedArgument"))
                && let Some(id) = item.str("callee")
            {
                named.insert(id.to_owned());
            }
        });
        let mut specs = HashMap::new();
        for function in program.nodes("items") {
            if !function.is("Function") {
                continue;
            }
            let count = function
                .nodes("parameters")
                .iter()
                .filter(|p| p.node("defaultValue").is_some())
                .count();
            let name = function.str("name").unwrap_or_default();
            if count == 0 && !named.contains(name) {
                continue;
            }
            let first = self
                .tokens
                .iter()
                .position(|t| t.kind == TokenType::Name && t.value == name)
                .ok_or_else(|| reject(self.current().line))?;
            let line = self.tokens[first].line;
            if first == 0
                || self.tokens[first - 1].value != "def"
                || !function.nodes("annotations").is_empty()
                || specs.contains_key(name)
                || avoid_reserved(name.to_owned(), "python") != name
                || matches!(name, "len" | "range" | "str" | "int" | "bool" | "float")
            {
                return Err(reject(line));
            }
            remaining = remaining.checked_sub(count).ok_or_else(|| reject(line))?;
            specs.insert(name.to_owned(), signature(function, line)?);
        }
        if remaining > 0 {
            return Err(reject(self.current().line));
        }
        if specs.is_empty() {
            return Ok(program);
        }
        // One definition plus the direct calls must account for every occurrence.
        // This excludes aliases, rebinding, implicit uses and shadowing.
        for (index, token) in self.tokens.iter().enumerate() {
            if token.kind == TokenType::Name {
                if matches!(
                    token.value.as_str(),
                    "eval" | "exec" | "getattr" | "globals" | "locals" | "vars"
                ) || (token.value == "import"
                    && self.tokens.get(index + 1).is_some_and(|t| t.value == "*"))
                {
                    return Err(reject(token.line));
                }
                if let Some(spec) = specs.get_mut(&token.value) {
                    spec.references += 1;
                }
            }
        }
        complete_calls(&mut program, &mut specs, None)?;
        for spec in specs.values() {
            if !spec.external || spec.calls + 1 != spec.references {
                return Err(reject(spec.line));
            }
        }
        Ok(program)
    }
}
