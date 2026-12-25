//! Fold non-escaping chains of addresses. Detached fragments retain live
//! cells, since their declarations and writes may be translated separately.
use super::lexer::{Token, TokenType};
use crate::meta::{GrammarError, Node};
use std::collections::HashMap;

fn stars(t: &Token) -> bool {
    t.kind == TokenType::Symbol && matches!(t.value.as_str(), "*" | "**")
}
fn binding(line: &[Token]) -> Option<Node> {
    if !matches!(
        line.first()?.value.as_str(),
        "int" | "long" | "short" | "char" | "float" | "double" | "bool"
    ) {
        return None;
    }
    let mut i = 1;
    let mut depth = 0;
    while line.get(i).is_some_and(stars) {
        depth += line[i].value.len();
        i += 1;
    }
    if depth == 0
        || line.len() != i + 5
        || line[i].kind != TokenType::Name
        || line[i + 1].value != "="
        || line[i + 2].value != "&"
        || line[i + 3].kind != TokenType::Name
        || line[i + 4].value != ";"
    {
        return None;
    }
    Some(
        Node::new("AddressBinding")
            .with("identifier", line[i].value.clone())
            .with("storage", line[i + 3].value.clone())
            .with("depth", depth as f64),
    )
}

fn resolve(line: &[Token], aliases: &HashMap<String, String>) -> Option<Vec<Token>> {
    let mut result = Vec::new();
    let mut i = 0;
    while i < line.len() {
        let t = &line[i];
        i += 1;
        if !stars(t) {
            if t.kind == TokenType::Name && aliases.contains_key(&t.value) {
                return None;
            }
            result.push(t.clone());
            continue;
        }
        let product = result.last().is_some_and(|p| {
            p.value != "return"
                && (matches!(
                    p.kind,
                    TokenType::Name | TokenType::Number | TokenType::Text
                ) || matches!(p.value.as_str(), ")" | "]"))
        });
        let mut depth = t.value.len() - usize::from(product);
        while line.get(i).is_some_and(stars) {
            depth += line[i].value.len();
            i += 1;
        }
        if product {
            let mut multiply = t.clone();
            multiply.value = "*".to_owned();
            result.push(multiply);
        }
        if depth == 0 {
            continue;
        }
        let mut value = line.get(i)?.clone();
        for _ in 0..depth {
            value.value = aliases.get(&value.value)?.clone();
        }
        if aliases.contains_key(&value.value) {
            return None;
        }
        value.raw_span = Some((t.raw_span?.0, value.raw_span?.1));
        result.push(value);
        i += 1;
    }
    Some(result)
}

pub(super) fn lower(tokens: &[Token], id: &str) -> Option<(Vec<Token>, Vec<Node>)> {
    if !matches!(id, "c" | "cpp") || !tokens.iter().any(|t| t.value == "&") {
        return None;
    }
    let mut output = Vec::new();
    let mut aliases = HashMap::new();
    let mut bindings = Vec::new();
    let mut start = 0;
    for (i, t) in tokens.iter().enumerate() {
        if matches!(t.kind, TokenType::Newline | TokenType::End)
            || (t.kind == TokenType::Symbol && matches!(t.value.as_str(), "{" | "}"))
        {
            if t.value == "}" {
                aliases.clear();
            }
            output.extend_from_slice(&tokens[start..=i]);
            start = i + 1;
        } else if t.kind == TokenType::Symbol && t.value == ";" {
            let line = &tokens[start..=i];
            if let Some(link) = binding(line) {
                let id = link.str("identifier")?;
                let storage = link.str("storage")?;
                if aliases.contains_key(id) || id == storage {
                    return None;
                }
                aliases.insert(id.to_owned(), storage.to_owned());
                bindings.push(link);
            } else if aliases.is_empty() {
                output.extend_from_slice(line);
            } else {
                output.extend(resolve(line, &aliases)?);
            }
            start = i + 1;
        }
    }
    (!bindings.is_empty() && output.iter().any(|t| t.value == ";")).then_some((output, bindings))
}

pub(super) fn fragment(tokens: &[Token]) -> Option<Node> {
    let line = tokens
        .iter()
        .filter(|t| !matches!(t.kind, TokenType::Newline | TokenType::End))
        .cloned()
        .collect::<Vec<_>>();
    let unit = Node::new("ReferenceFragment");
    if let Some(bind) = binding(&line) {
        return Some(unit.with("binding", bind));
    }
    let line = if line.last()?.value == ";" {
        &line[..line.len() - 1]
    } else {
        &line
    };
    if line.len() == 2 && line[0].value == "&" && line[1].kind == TokenType::Name {
        return Some(unit.with("storage", line[1].value.clone()));
    }
    let print = line.len() > 4
        && line[0].value == "cout"
        && line[1].value == "<<"
        && line[line.len() - 2].value == "<<"
        && line.last()?.value == "endl";
    let mut parts = Vec::new();
    let mut depth = 0;
    let mut operand = true;
    for t in if print {
        &line[2..line.len() - 2]
    } else {
        line
    } {
        if stars(t) {
            if !operand {
                parts.push(Node::new("ReferenceOperator").with("operator", "*"));
            }
            depth += t.value.len() - usize::from(!operand);
            operand = true;
        } else if operand && matches!(t.kind, TokenType::Name | TokenType::Number) {
            parts.push(
                Node::new("ReferenceRead")
                    .with("identifier", t.value.clone())
                    .with("depth", depth as f64),
            );
            depth = 0;
            operand = false;
        } else if !operand && matches!(t.value.as_str(), "=" | "+=" | "-=" | "+" | "-" | "/") {
            parts.push(Node::new("ReferenceOperator").with("operator", t.value.clone()));
            operand = true;
        } else {
            return None;
        }
    }
    (!operand
        && parts
            .iter()
            .any(|part| part.number("depth").is_some_and(|d| d > 0.0)))
    .then(|| unit.with("parts", parts).with("print", print))
}

pub(super) fn write(unit: &Node, target: &str) -> Result<String, GrammarError> {
    if !matches!(target, "javascript" | "typescript") {
        return Err(GrammarError::new(format!(
            "{target} needs an address binding for a detached reference"
        )));
    }
    if let Some(storage) = unit.node("binding").unwrap_or(unit).str("storage") {
        let parameter = if storage == "next" {
            "nextValue"
        } else {
            "next"
        };
        let cell = format!(
            "{{ get value() {{ return {storage}; }}, set value({parameter}) {{ {storage} = {parameter}; }} }}"
        );
        return Ok(
            if let Some(id) = unit.node("binding").and_then(|b| b.str("identifier")) {
                format!("const {id} = {cell};\n")
            } else {
                format!("({cell})\n")
            },
        );
    }
    let expression = unit
        .nodes("parts")
        .into_iter()
        .map(|p| {
            if let Some(op) = p.str("operator") {
                return Ok(op.to_owned());
            }
            let depth = p.number("depth").unwrap_or_default() as usize;
            if depth > 65536 {
                return Err(GrammarError::new(
                    "Reference depth exceeds the fragment limit",
                ));
            }
            Ok(format!(
                "{}{}",
                p.str("identifier").unwrap_or_default(),
                ".value".repeat(depth)
            ))
        })
        .collect::<Result<Vec<_>, GrammarError>>()?
        .join(" ");
    Ok(if unit.flag("print") == Some(true) {
        format!("console.log({expression});\n")
    } else {
        format!("{expression};\n")
    })
}
