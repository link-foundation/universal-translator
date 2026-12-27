//! Bash words, packed arrays and substitutions in double quotes.

use super::{QUOTED_ESCAPES, ReadScope, is_word_character, substitution};
use crate::formal::lexer::{Token, TokenType, bash_delimiter_end, tokenize};
use crate::formal::numbers::{number_text, real_text};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, name, number, text, walk};
use std::collections::HashSet;

/// A single expansion such as "$count" reads back as the binding itself.
/// Text arguments need the decimal spelling of an integer binding.
pub(crate) fn text_arguments(current: Node) -> Node {
    let count = match current.kind.as_str() {
        "TextCompare" => 2,
        "TextLength" | "TextUtf8Length" | "TextUtf16Length" | "TextItem" | "TextSlice"
        | "TextCharacters" => 1,
        _ => return current,
    };
    let mut arguments = current.node_list("arguments");
    for part in arguments.iter_mut().take(count) {
        if part.str("type") == Some("integer") {
            *part = Node::new("Interpolation")
                .with("parts", vec![part.clone()])
                .with("type", "text");
        }
    }
    current.with("arguments", arguments)
}

/// One argument; a minus sign before a number belongs to it.
pub(super) fn word(p: &mut Parser) -> Parsed {
    let (yes, no) = p.syntax.words.unwrap_or(("1", "0"));
    if ["$", "(", "(", "!", "!"]
        .iter()
        .enumerate()
        .all(|(i, t)| p.is_at(t, i))
        && [yes, no].contains(&p.value(5))
        && p.is_at(")", 6)
        && p.is_at(")", 7)
    {
        let value = p.value(5) == yes;
        p.position += 8;
        return Ok(Node::new("Boolean").with("value", value));
    }
    // (a b c): an array of the words.
    if p.accept("(") {
        if p.is_at(")", 1)
            && let Some(identifier) = array_expansion(p.peek(0), "[@]}")
        {
            let copy = name(identifier);
            p.position += 2;
            return Ok(copy);
        }
        let mut elements = Vec::new();
        while !p.accept(")") {
            elements.push(word(p)?);
        }
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
    }
    if p.is("-") && p.kind(1) == TokenType::Number {
        p.position += 1;
        let value: f64 = p.next()?.value.parse().unwrap_or(0.0);
        return Ok(number(-value));
    }
    if p.kind(0) == TokenType::Name {
        return Ok(text(p.next()?.value));
    }
    p.primary()
}

fn array_expansion<'a>(token: &'a Token, suffix: &str) -> Option<&'a str> {
    if token.kind == TokenType::Text
        && token.quote == Some('"')
        && let Some(identifier) = token
            .value
            .strip_prefix("${")
            .and_then(|s| s.strip_suffix(suffix))
        && identifier.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        && identifier.chars().all(is_word_character)
    {
        return Some(if identifier == super::BYTE_REPLY {
            super::REPLY
        } else {
            identifier
        });
    }
    None
}

pub(super) fn packed_literal(value: &Node) -> Option<String> {
    if !value.is("ArrayLiteral") {
        return None;
    }
    let mut words = Vec::new();
    for item in value.nodes("elements") {
        let n = item.number("value")?;
        if !item.is("Number") || !n.is_finite() {
            return None;
        }
        if item.str("type") == Some("real") {
            words.push(real_text(n));
        } else if n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0 {
            words.push(number_text(item));
        } else {
            return None;
        }
    }
    Some(format!("'{}'", words.join(" ")))
}

fn numeric_word(word: &str) -> Option<Node> {
    let n = word.parse::<f64>().ok()?;
    if n.is_finite() && word.contains('.') && real_text(n) == word {
        return Some(number(n).with("type", "real"));
    }
    (n.fract() == 0.0
        && n.abs() <= 9_007_199_254_740_991.0
        && n.to_string() == word
        && word != "-0")
        .then(|| number(n))
}

// Only an array binding unpacks a space-separated word of numbers.
pub(super) fn numeric_vector(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    if let Some(identifier) = array_expansion(&token, "[*]}") {
        return Ok(name(identifier));
    }
    if token.kind == TokenType::Text && token.quote == Some('\'') {
        let mut elements = Vec::new();
        for word in token.value.split(' ').filter(|_| !token.value.is_empty()) {
            let Some(element) = numeric_word(word) else {
                return Err(GrammarError::syntax(
                    "Expected a packed Bash numeric array",
                    token.line,
                ));
            };
            elements.push(element);
        }
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
    }
    Err(GrammarError::syntax(
        "Expected a packed Bash numeric array",
        token.line,
    ))
}

/// "Text with $name, ${name} and $((arithmetic))".
pub(super) fn quoted(p: &mut Parser, token: &Token) -> Parsed {
    let value = token.value.as_str();
    let mut parts = Vec::new();
    let mut literal = String::new();
    let flush = |literal: &mut String, parts: &mut Vec<Node>| {
        if !literal.is_empty() {
            parts.push(text(std::mem::take(literal)));
        }
    };
    let content = p.literal_start(token);
    let mut offset = 0;
    let mut index = 0;
    while index < value.len() {
        let before = index;
        let rest = &value[index..];
        let mut characters = rest.chars();
        let first = characters.next().unwrap_or_default();
        let second = characters.next();
        if first == '\\' {
            match second {
                Some(escaped) if QUOTED_ESCAPES.contains(escaped) => literal.push(escaped),
                _ => literal.push_str(&rest[..1 + second.map_or(0, char::len_utf8)]),
            }
            index += 1 + second.map_or(0, char::len_utf8);
        } else if rest.starts_with("${") || rest.starts_with("$(") {
            let start = index + 2;
            let characters = value[start..]
                .char_indices()
                .map(|(index, character)| (start + index + character.len_utf8(), character));
            let end = if rest.starts_with("${") {
                bash_delimiter_end(characters, '}')
                    .ok_or_else(|| GrammarError::syntax("Unclosed Bash array length", token.line))?
            } else {
                bash_delimiter_end(characters, ')').ok_or_else(|| {
                    GrammarError::syntax("Unclosed \"(\" in Bash text", token.line)
                })?
            };
            flush(&mut literal, &mut parts);
            let syntax = p.syntax.clone();
            let tokens = tokenize(&value[index..end], &syntax)?;
            let mut inner =
                p.nested_parser(Parser::new(tokens, syntax), content.map(|pos| pos + offset));
            *inner.state::<ReadScope>() = p.state::<ReadScope>().clone();
            parts.push(inner.concrete_rule("substitution", substitution)?);
            index = end;
        } else if let Some((identifier, length)) = variable_reference(rest) {
            flush(&mut literal, &mut parts);
            let mut variable = name(identifier);
            if let Some(start) = content {
                variable.origin = p.field_origin(start + offset, length);
            }
            parts.push(variable);
            index += length;
        } else {
            literal.push(first);
            index += first.len_utf8();
        }
        offset += value[before..index].chars().count();
    }
    flush(&mut literal, &mut parts);
    if parts.len() <= 1 {
        return Ok(parts.pop().unwrap_or_else(|| text("")));
    }
    Ok(Node::new("Interpolation").with("parts", parts))
}

/// $name or ${name} at the start of the text, with its length.
fn variable_reference(rest: &str) -> Option<(&str, usize)> {
    let after = rest.strip_prefix('$')?;
    let (inside, braced) = match after.strip_prefix('{') {
        Some(inside) => (inside, true),
        None => (after, false),
    };
    if !inside
        .chars()
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == '_')
    {
        return None;
    }
    let length = inside
        .find(|character: char| !is_word_character(character))
        .unwrap_or(inside.len());
    let identifier = &inside[..length];
    if !braced {
        return Some((identifier, 1 + length));
    }
    inside[length..]
        .starts_with('}')
        .then_some((identifier, 3 + length))
}

/// A single word in parentheses appends one element. Scalar concatenation
/// and expanding another array require different semantics.
pub(super) fn append(p: &mut Parser) -> Parsed {
    let array = name(p.expect_name()?);
    p.expect("+=")?;
    let splits =
        p.is_at("$", 1) && p.peek(1).quote.is_none() && !(p.is_at("(", 2) && p.is_at("(", 3));
    let words = word(p)?;
    if words.is("ArrayLiteral")
        && let [value] = words.nodes("elements").as_slice()
        && !splits
        && !value.is("ArrayLiteral")
        && super::at_command_end(p)
    {
        return Ok(Node::new("ArrayAppend")
            .with("array", array)
            .with("value", (*value).clone()));
    }
    Err(GrammarError::syntax(
        "Expected one Bash element",
        p.current().line,
    ))
}

pub(super) fn validate_length_bindings(body: &Node, line: usize) -> Parsed<()> {
    let mut updated = HashSet::new();
    let mut measured = Vec::new();
    walk(body, |term| match term.kind.as_str() {
        "Declaration" | "Assignment" | "IndexAssignment" | "CountingLoop" => {
            if let Some(binding) = term.str("name").or_else(|| term.str("variable")) {
                updated.insert(binding.to_owned());
            }
        }
        "ArrayAppend" => {
            if let Some(binding) = term.node("array").and_then(|a| a.str("name")) {
                updated.insert(binding.to_owned());
            }
        }
        "TextLength" | "TextUtf8Length" => {
            if let Some(binding) = term
                .node_list("arguments")
                .first()
                .and_then(|arg| arg.str("name"))
            {
                measured.push(binding.to_owned());
            }
        }
        _ => {}
    });
    if let Some(binding) = measured.iter().find(|binding| updated.contains(*binding)) {
        return Err(GrammarError::syntax(
            format!("Bash text length requires an unchanged scalar parameter \"{binding}\""),
            line,
        ));
    }
    Ok(())
}

pub(super) fn adjacent(left: &Token, right: &Token) -> bool {
    left.raw_span
        .zip(right.raw_span)
        .is_some_and(|((_, end), (start, _))| end == start)
}

/// Only direct initializers establish an array on every path to an append.
pub(super) fn validate_appends(items: Vec<&Node>, line: usize) -> Parsed<()> {
    let mut arrays = HashSet::new();
    for item in items {
        if item.is("Function")
            && let Some(body) = item.node("body")
        {
            validate_appends(body.nodes("statements"), line)?;
            continue;
        }
        let mut invalid = false;
        walk(item, |term| match term.kind.as_str() {
            "Declaration" | "Assignment" | "CountingLoop" => {
                if let Some(binding) = term.str("name").or_else(|| term.str("variable")) {
                    arrays.remove(binding);
                }
            }
            "ArrayAppend" => {
                invalid |= !term
                    .node("array")
                    .and_then(|a| a.str("name"))
                    .is_some_and(|id| arrays.contains(id));
            }
            _ => {}
        });
        if invalid {
            return Err(GrammarError::syntax("Expected Bash array binding", line));
        }
        if (item.is("Declaration") || item.is("Assignment"))
            && item.node("value").is_some_and(|v| v.is("ArrayLiteral"))
            && let Some(id) = item.str("name")
        {
            arrays.insert(id);
        }
    }
    Ok(())
}
