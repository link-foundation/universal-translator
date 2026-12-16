//! Bash words, packed arrays and substitutions in double quotes.

use super::{QUOTED_ESCAPES, ReadScope, is_word_character, substitution};
use crate::formal::lexer::{Token, TokenType, bash_delimiter_end, tokenize};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, name, number, text};

/// One argument; a minus sign before a number belongs to it.
pub(super) fn word(p: &mut Parser) -> Parsed {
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

// Only an array binding unpacks a space-separated word of integers.
pub(super) fn integer_vector(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    if let Some(identifier) = array_expansion(&token, "[*]}") {
        return Ok(name(identifier));
    }
    if token.kind == TokenType::Text && token.quote == Some('\'') {
        let mut elements = Vec::new();
        for word in token.value.split(' ').filter(|_| !token.value.is_empty()) {
            let Some(n) = word
                .parse::<i64>()
                .ok()
                .filter(|n| n.unsigned_abs() <= 9_007_199_254_740_991 && n.to_string() == word)
            else {
                return Err(GrammarError::syntax(
                    "Expected a packed Bash integer array",
                    token.line,
                ));
            };
            elements.push(number(n as f64));
        }
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
    }
    Err(GrammarError::syntax(
        "Expected a packed Bash integer array",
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
    let mut index = 0;
    while index < value.len() {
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
        } else if rest.starts_with("${#") || rest.starts_with("$(") {
            let start = index + 2;
            let characters = value[start..]
                .char_indices()
                .map(|(index, character)| (start + index + character.len_utf8(), character));
            let end = if rest.starts_with("${#") {
                rest.find('}')
                    .map(|length| index + length + 1)
                    .ok_or_else(|| GrammarError::syntax("Unclosed Bash array length", token.line))?
            } else {
                bash_delimiter_end(characters, ')').ok_or_else(|| {
                    GrammarError::syntax("Unclosed \"(\" in Bash text", token.line)
                })?
            };
            flush(&mut literal, &mut parts);
            let syntax = p.syntax.clone();
            let mut inner = Parser::new(tokenize(&value[index..end], &syntax)?, syntax);
            *inner.state::<ReadScope>() = p.state::<ReadScope>().clone();
            parts.push(substitution(&mut inner)?);
            index = end;
        } else if let Some((identifier, length)) = variable_reference(rest) {
            flush(&mut literal, &mut parts);
            parts.push(name(identifier));
            index += length;
        } else {
            literal.push(first);
            index += first.len_utf8();
        }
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
