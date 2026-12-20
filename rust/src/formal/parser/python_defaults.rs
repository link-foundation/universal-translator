//! Expand omitted arguments at direct calls in a closed Python program.
//! Literal scalars have no initialization effects or shared mutable state.
//! Supplying them explicitly keeps call order even with skipped parameters.

use super::{Parsed, Parser};
use crate::formal::lexer::TokenType;
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::meta::{GrammarError, Node, Value};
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

fn scalar(value: &Node) -> bool {
    matches!(value.kind.as_str(), "Boolean" | "Text")
        || (value.is("Number") && value.number("value").is_some_and(f64::is_finite))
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
            || default.map_or(optional, |value| !scalar(value))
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

fn supply(args: Vec<Node>, spec: &Signature) -> Parsed<Vec<Node>> {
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
    if args.next().is_some() {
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
    if item.is("Name")
        && let Some(spec) = item.str("name").and_then(|name| specs.get(name))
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
            if count == 0 {
                continue;
            }
            let name = function.str("name").unwrap_or_default();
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
