//! Bash words, packed arrays and substitutions in double quotes.

use super::{QUOTED_ESCAPES, ReadScope, is_word_character, substitution};
use crate::formal::lexer::{Token, TokenType, bash_delimiter_end, tokenize};
use crate::formal::numbers::{number_text, real_text};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, name, number, text, walk};
use std::collections::HashSet;

/// The colon builtin expands words without running their values as commands.
/// A separate -- preserves the boundary of an array of any length.
pub(super) fn read_evaluation(p: &mut Parser) -> Parsed {
    p.position += 2;
    let sequence = p.kind(0) == TokenType::Symbol && p.accept("--");
    let mut elements = Vec::new();
    while !super::at_command_end(p) {
        if p.is("(") {
            return Err(GrammarError::syntax(
                "Expected a Bash word",
                p.current().line,
            ));
        }
        elements.push(word(p)?);
    }
    if super::has_builtin_override(p, "builtin") || (!sequence && elements.len() != 1) {
        return Err(GrammarError::syntax(
            "Expected one Bash expression",
            p.current().line,
        ));
    }
    let expression = if sequence {
        Node::new("ArrayLiteral").with("elements", elements)
    } else {
        elements.remove(0)
    };
    Ok(Node::new("Evaluate").with("expression", expression))
}

pub(super) fn evaluate(e: &mut super::Emitter, expression: &Node) -> super::Result<()> {
    let mut line = String::from("builtin :");
    if expression.is("ArrayLiteral") {
        line.push_str(" --");
        let values = expression
            .nodes("elements")
            .into_iter()
            .map(|item| super::lift(e, item))
            .collect::<super::Result<Vec<_>>>()?;
        for item in values {
            line.push(' ');
            line.push_str(&super::word_of(e, &item, false)?);
        }
    } else {
        let value = super::lift(e, expression)?;
        line.push(' ');
        line.push_str(&super::word_of(e, &value, false)?);
    }
    e.line(&line);
    Ok(())
}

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
            let copy = name(identifier).with("bashArrayCopy", true);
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
        let digits = p.next()?.value;
        let value = number(-digits.parse::<f64>().unwrap_or(0.0));
        return Ok(if digits.contains(['.', 'e', 'E']) {
            value.with("type", "real")
        } else {
            value
        });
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

pub(super) fn packed_vector(e: &mut super::Emitter, value: &Node) -> super::Result<String> {
    if let Some(literal) = packed_literal(value) {
        return Ok(literal);
    }
    let words = value
        .nodes("elements")
        .into_iter()
        .map(|item| super::word_of(e, item, true))
        .collect::<super::Result<Vec<_>>>()?;
    Ok(format!(r#""{}""#, words.join(" ")))
}

fn packed_literal(value: &Node) -> Option<String> {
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
    if n.is_finite() && word.contains(['.', 'e', 'E']) && real_text(n) == word {
        return Some(number(n).with("type", "real"));
    }
    (n.fract() == 0.0
        && n.abs() <= 9_007_199_254_740_991.0
        && n.to_string() == word
        && word != "-0")
        .then(|| number(n))
}

// Read only the exact whole-real form emitted by the Bash writer.
// Other uses of %.0f can round a fraction or repeat the conversion.
pub(super) fn whole_real_output(p: &mut Parser, newline: bool) -> Parsed {
    let negative = p.is("-") && adjacent(p.peek(0), p.peek(1));
    let token = p.peek(usize::from(negative));
    if token.kind != TokenType::Number
        || !token
            .value
            .parse::<f64>()
            .is_ok_and(|n| safe_whole(n) && token.value == real_text(n))
    {
        return Err(GrammarError::syntax(
            "Expected a whole real literal",
            token.line,
        ));
    }
    let literal = word(p)?;
    if !super::at_command_end(p) {
        return Err(GrammarError::syntax(
            "Expected one whole real literal",
            p.current().line,
        ));
    }
    Ok(Node::new("Print")
        .with("value", literal)
        .with("newline", newline))
}

pub(super) fn safe_whole(n: f64) -> bool {
    n.fract() == 0.0 && n.abs() <= crate::meta::MAX_SAFE_INTEGER
}

fn positional_local(p: &Parser) -> bool {
    let start = if p.is_at("(", 3) { 4 } else { 3 };
    p.is("local")
        && ((p.is_at("$", start) && p.kind(start + 1) == TokenType::Number)
            || (start == 4
                && p.peek(start).quote == Some('"')
                && p.value(start).starts_with("${@:")))
}

pub(super) fn parameters(p: &mut Parser, function: &str) -> Parsed<(Vec<Node>, Vec<Node>)> {
    let mut parameters = Vec::new();
    let mut statements = Vec::new();
    p.gather_comments(&mut statements);
    let mut scalar_parameters = HashSet::new();
    let mut vectors = HashSet::new();
    let mut names = HashSet::new();
    let mut texts = HashSet::new();
    let mut expected = 0;
    while positional_local(p) {
        p.position += 1;
        while p.kind(0) == TokenType::Name && p.is_at("=", 1) {
            let parameter = p.next()?.value;
            p.expect("=")?;
            let vector = p.accept("(");
            expected += 1;
            if vector
                && p.peek(0).quote == Some('"')
                && p.value(0) == format!("${{@:{}:${expected}}}", expected + 1)
            {
                if expected > 9 || !names.insert(parameter.clone()) {
                    return Err(GrammarError::syntax(
                        "Invalid Bash text array parameter",
                        p.current().line,
                    ));
                }
                texts.insert(parameters.len());
                parameters.push(
                    Node::new("Parameter")
                        .with("name", parameter)
                        .with("type", "array<text>"),
                );
                p.position += 1;
                for token in [")", ";", "builtin", "shift"] {
                    p.expect(token)?;
                }
                let count = p.next()?;
                if count.quote != Some('"') || count.value != format!("$((${expected}+{expected}))")
                {
                    return Err(GrammarError::syntax(
                        "Expected shift past Bash text array",
                        count.line,
                    ));
                }
                expected = 0;
                break;
            }
            p.expect("$")?;
            let argument = p.next()?;

            if expected > 9
                || argument.kind != TokenType::Number
                || argument.value != expected.to_string()
            {
                return Err(GrammarError::syntax(
                    format!("Expected Bash positional argument ${expected}"),
                    argument.line,
                ));
            }
            if !names.insert(parameter.clone()) {
                return Err(GrammarError::syntax(
                    format!("Duplicate Bash parameter \"{parameter}\""),
                    argument.line,
                ));
            }
            let binding = Node::new("Parameter").with("name", parameter.clone());
            if vector {
                p.expect(")")?;
                vectors.insert(parameters.len());
                parameters.push(binding.with("type", "array"));
            } else {
                scalar_parameters.insert(parameter);
                parameters.push(binding);
            }
        }
        if !p.is(";") && !matches!(p.kind(0), TokenType::Newline | TokenType::Comment) {
            return Err(GrammarError::syntax(
                "Expected end of Bash local declaration",
                p.current().line,
            ));
        }
        p.skip_lines_keeping(&mut statements);
        p.gather_comments(&mut statements);
    }
    p.state::<ReadScope>()
        .vector_positions
        .insert(function.to_owned(), vectors);
    p.state::<ReadScope>()
        .text_vectors
        .insert(function.to_owned(), texts);
    p.state::<ReadScope>().scalar_parameters = scalar_parameters;
    Ok((parameters, statements))
}

pub(super) fn emit_parameters(e: &mut super::Emitter, item: &Node) {
    let mut locals = Vec::new();
    for parameter in item.nodes("parameters") {
        let identifier = parameter.str("name").unwrap_or_default();
        let position = locals.len() + 1;
        match parameter.str("type") {
            Some("array<text>") => {
                locals.push(format!(
                    "{identifier}=(\"${{@:{}:${position}}}\")",
                    position + 1
                ));
                e.line(&format!(
                    "{}local {}; builtin shift \"$((${position}+{position}))\"",
                    e.unit,
                    locals.join(" ")
                ));
                locals.clear();
            }
            Some("array" | "array<real>") => locals.push(format!("{identifier}=(${position})")),
            _ => locals.push(format!("{identifier}=${position}")),
        }
    }
    if !locals.is_empty() {
        e.line(&format!("{}local {}", e.unit, locals.join(" ")));
    }
}

// Text arrays carry their count and each element in a separate word.
pub(super) fn text_vector(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    if token.quote == Some('"')
        && let Some(identifier) = token
            .value
            .strip_prefix("${#")
            .and_then(|s| s.strip_suffix("[@]}"))
        && array_expansion(p.peek(0), "[@]}") == Some(identifier)
    {
        p.position += 1;
        return Ok(name(identifier));
    }
    let Some(count) = token
        .value
        .parse::<usize>()
        .ok()
        .filter(|n| token.kind == TokenType::Number && n.to_string() == token.value)
    else {
        return Err(GrammarError::syntax(
            "Expected a Bash text array count",
            token.line,
        ));
    };
    let mut elements = Vec::new();
    while elements.len() < count {
        if super::at_command_end(p) || p.is(")") {
            return Err(GrammarError::syntax(
                "Missing Bash text array element",
                token.line,
            ));
        }
        elements.push(word(p)?);
    }
    Ok(Node::new("ArrayLiteral").with("elements", elements))
}

// Only literal spaces separate the elements. The quoted parser has
// already consumed any spaces inside array indices or arithmetic.
fn vector_elements(value: Node) -> Option<Vec<Node>> {
    let parts = if value.is("Interpolation") {
        value.node_list("parts")
    } else {
        vec![value]
    };
    let mut elements = Vec::new();
    let mut current = None;
    for part in parts {
        if !part.is("Text") {
            if current.is_some() {
                return None;
            }
            current = Some(part);
            continue;
        }
        for (index, word) in part.str("value")?.split(' ').enumerate() {
            if index != 0 {
                elements.push(current.take()?);
            }
            if !word.is_empty() {
                if current.is_some() {
                    return None;
                }
                current = Some(numeric_word(word)?);
            }
        }
    }
    elements.push(current?);
    Some(elements)
}

// Only an array binding unpacks a space-separated word of numbers.
pub(super) fn numeric_vector(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    if let Some(identifier) = array_expansion(&token, "[*]}") {
        return Ok(name(identifier));
    }
    if token.kind == TokenType::Text
        && token.quote == Some('"')
        && let Some(elements) = vector_elements(quoted(p, &token)?)
    {
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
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
            && (item.node("value").is_some_and(|v| v.is("ArrayLiteral"))
                || item.flag("bashArrayCopy") == Some(true))
            && let Some(id) = item.str("name")
        {
            arrays.insert(id);
        }
    }
    Ok(())
}

pub(super) fn ansi_quoted(value: &str) -> String {
    let escaped = value
        .replace('\\', "\\\\")
        .replace('\'', "\\'")
        .replace('\n', "\\n")
        .replace('\t', "\\t")
        .replace('\r', "\\r");
    format!("$'{escaped}'")
}

/// Text inside double quotes, where $, ", \ and ` need a backslash.
pub(super) fn escape_quoted(value: &str) -> String {
    let mut escaped = String::new();
    for character in value.chars() {
        if QUOTED_ESCAPES.contains(character) {
            escaped.push('\\');
        }
        escaped.push(character);
    }
    escaped
}
