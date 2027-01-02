//! Shared types for fields, generic routines, traits and implementations.
use super::{GrammarError, Node, Token, identifier, invalid, pattern_text, token};
use crate::formal::parser::Parser;
use std::collections::HashSet;
use std::fmt::Write;

// Rejoin adjacent byte prefix, raw delimiters and quoted text before
// asking the executable lexer to decode escapes.
pub(super) fn byte_constant(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<Option<Node>, GrammarError> {
    use crate::formal::{
        dialects::rust::byte_value,
        languages::language_syntax,
        lexer::{TokenType, tokenize},
    };
    let prefix = token(tokens, *pos);
    if !matches!(prefix, "b" | "c" | "br" | "cr") {
        return Ok(None);
    }
    let mut i = *pos + 1;
    while prefix.ends_with('r') && token(tokens, i) == "#" {
        i += 1;
    }
    if !token(tokens, i).starts_with(['"', '\'']) {
        return Ok(None);
    }
    let hashes = i - *pos - 1;
    let parts = tokens
        .get(*pos..i + 1 + hashes)
        .ok_or_else(|| invalid("missing raw delimiter"))?;
    if parts.windows(2).any(|p| p[0].end != p[1].start) {
        return Err(invalid("separated byte literal"));
    }
    let code = parts.iter().map(|part| part.word).collect::<String>();
    let parsed = tokenize(&code, &language_syntax("rattle")?)?;
    if !matches!(parsed[0].kind, TokenType::Bytes | TokenType::CString) {
        return Err(invalid("invalid byte literal"));
    }
    *pos += parts.len();
    Ok(Some(byte_value(&parsed[0])))
}

// Preserve decimal spellings, including signed exponents, without
// treating tuple field projections elsewhere in the file as decimals.
pub(super) fn read_float(tokens: &[Token<'_>], pos: &mut usize) -> Option<String> {
    static FLOAT: std::sync::LazyLock<regex::Regex> = std::sync::LazyLock::new(|| {
        regex::Regex::new(r"^[0-9][0-9_]*(?:\.[0-9][0-9_]*(?:[eE][+-]?[0-9][0-9_]*)?(?:f32|f64)?|[eE][+-]?[0-9][0-9_]*(?:f32|f64)?|f32|f64)$").unwrap()
    });
    if !token(tokens, *pos).starts_with(|c: char| c.is_ascii_digit()) {
        return None;
    }
    let start = *pos;
    let mut text = String::new();
    let mut value = None;
    for (i, part) in tokens.iter().enumerate().skip(start).take(5) {
        if i > start && tokens[i - 1].end != part.start {
            break;
        }
        text.push_str(part.word);
        if FLOAT.is_match(&text)
            || (text
                .strip_suffix('.')
                .is_some_and(|whole| whole.bytes().all(|b| b.is_ascii_digit() || b == b'_'))
                && !token(tokens, i + 1)
                    .starts_with(|c: char| c.is_ascii_alphabetic() || matches!(c, '.' | '_')))
        {
            *pos = i + 1;
            value = Some(text.clone());
        }
    }
    value
}

fn type_list(
    tokens: &[Token<'_>],
    pos: &mut usize,
    mut read: impl FnMut(&mut usize) -> Result<Node, GrammarError>,
) -> Result<Vec<Node>, GrammarError> {
    let mut items = Vec::new();
    if token(tokens, *pos) != "<" {
        return Ok(items);
    }
    *pos += 1;
    loop {
        items.push(read(pos)?);
        let delimiter = token(tokens, *pos);
        *pos += 1;
        match delimiter {
            ">" => return Ok(items),
            "," if token(tokens, *pos) == ">" => {
                *pos += 1;
                return Ok(items);
            }
            "," => (),
            _ => return Err(invalid("expected comma or closing angle bracket")),
        }
    }
}

// Keep pinning distinct from mutability for types, receivers and borrows.
pub(super) fn borrow_mode(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<&'static str, GrammarError> {
    *pos += 1; // &
    if token(tokens, *pos) == "raw" {
        match token(tokens, *pos + 1) {
            "mut" => {
                *pos += 2;
                return Ok("&raw mut");
            }
            "const" => {
                *pos += 2;
                return Ok("&raw const");
            }
            _ => {}
        }
    }
    read_mode(tokens, pos)
}

fn read_mode(tokens: &[Token<'_>], pos: &mut usize) -> Result<&'static str, GrammarError> {
    match token(tokens, *pos) {
        "pin" => {
            *pos += 2;
            match token(tokens, *pos - 1) {
                "mut" => Ok("&pin mut"),
                "const" => Ok("&pin const"),
                _ => Err(invalid("expected pin mut or pin const")),
            }
        }
        "mut" => {
            *pos += 1;
            Ok("&mut")
        }
        _ => Ok("&"),
    }
}

pub(super) fn borrow_prefix(mode: &str) -> Result<&'static str, GrammarError> {
    match mode {
        "&" => Ok("&"),
        "&mut" => Ok("&mut "),
        "&pin mut" => Ok("&pin mut "),
        "&pin const" => Ok("&pin const "),
        "&raw const" => Ok("&raw const "),
        "&raw mut" => Ok("&raw mut "),
        _ => Err(invalid("unknown borrow mode")),
    }
}

fn lifetime(tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    let name = identifier(token(tokens, *pos + 1))?;
    *pos += 2;
    Ok(Node::new("RattleLifetime").with("name", name))
}

fn type_token_text(tokens: &[Token<'_>]) -> String {
    let mut text = String::new();
    for (i, token) in tokens.iter().enumerate() {
        if i > 0 && tokens[i - 1].end < token.start {
            text.push(' ');
        }
        text.push_str(token.word);
    }
    text
}

fn type_macro(name: &str, tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    *pos += 1;
    let start = *pos;
    let mut ends = Vec::new();
    loop {
        let word = token(tokens, *pos);
        match word {
            "(" => ends.push(")"),
            "[" => ends.push("]"),
            "" | "{" => return Err(invalid("invalid macro rule or token tree")),
            ")" | "]" if ends.pop() != Some(word) => {
                return Err(invalid("invalid macro rule or token tree"));
            }
            _ => (),
        }
        *pos += 1;
        if ends.is_empty() {
            break;
        }
    }
    super::macros::macro_invocation(&format!("{name}!{}", type_token_text(&tokens[start..*pos])))
}

fn tuple_type(tokens: &[Token<'_>], pos: &mut usize, depth: usize) -> Result<Node, GrammarError> {
    *pos += 1;
    let mut elements = Vec::new();
    while token(tokens, *pos) != ")" {
        let element = read_type(tokens, pos, depth + 1)?;
        if token(tokens, *pos) == ")" && elements.is_empty() {
            *pos += 1;
            return Ok(element);
        }
        elements.push(element);
        match token(tokens, *pos) {
            ")" => break,
            "," => *pos += 1,
            _ => return Err(invalid("expected comma in tuple type")),
        }
    }
    *pos += 1;
    Ok(Node::new("RattleTupleType").with("elements", elements))
}

fn callable_name(name: &str) -> bool {
    name == "fn" || matches!(name.rsplit("::").next(), Some("Fn" | "FnMut" | "FnOnce"))
}

fn callable_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    name: String,
    depth: usize,
) -> Result<Node, GrammarError> {
    super::expect(tokens, pos, "(")?;
    let mut args = Vec::new();
    while token(tokens, *pos) != ")" {
        args.push(read_type(tokens, pos, depth)?);
        if token(tokens, *pos) != ")" {
            super::expect(tokens, pos, ",")?;
        }
    }
    *pos += 1;
    let mut ty = Node::new("RattleCallableType")
        .with("name", name)
        .with("arguments", args);
    if token(tokens, *pos) == "-" {
        *pos += 1;
        super::expect(tokens, pos, ">")?;
        ty.set("result", read_type(tokens, pos, depth)?);
    }
    Ok(ty)
}

fn projected_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    *pos += 1;
    let receiver = read_type(tokens, pos, depth)?;
    let trait_type = if token(tokens, *pos) == "as" {
        *pos += 1;
        let ty = read_type(tokens, pos, depth)?;
        if !ty.is("RattleNamedType") {
            return Err(invalid("expected trait name"));
        }
        Some(ty)
    } else {
        None
    };
    for word in [">", ":", ":"] {
        super::expect(tokens, pos, word)?;
    }
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    let arguments = type_list(tokens, pos, |i| generic_argument(tokens, i, depth))?;
    let mut projection = Node::new("RattleProjectedType")
        .with("receiver", receiver)
        .with_opt("traitType", trait_type)
        .with("name", name);
    if !arguments.is_empty() {
        projection.set("arguments", arguments);
    }
    Ok(projection)
}

pub(super) fn integer_literal(word: &str) -> bool {
    let (digits, base) = if let Some(digits) = word.strip_prefix("0x") {
        (digits, 16)
    } else if let Some(digits) = word.strip_prefix("0b") {
        (digits, 2)
    } else if let Some(digits) = word.strip_prefix("0o") {
        (digits, 8)
    } else {
        (word, 10)
    };
    let suffix = digits.trim_start_matches(|c: char| c.is_digit(base) || c == '_');
    word.starts_with(|c: char| c.is_ascii_digit())
        && digits[..digits.len() - suffix.len()]
            .bytes()
            .any(|b| b != b'_')
        && (suffix.is_empty() || super::integer_type(suffix))
}

fn single_character(value: &str) -> Result<char, GrammarError> {
    value
        .chars()
        .next()
        .filter(|ch| ch.len_utf8() == value.len())
        .ok_or_else(|| invalid("invalid character literal"))
}

pub(super) fn character_text(value: &str) -> Result<String, GrammarError> {
    Ok(format!(
        "'\\u{{{:x}}}'",
        u32::from(single_character(value)?)
    ))
}

// The item scanner groups braces, whereas the expression reader supplies
// individual tokens. Consume just the block, leaving the closing angle.
fn const_block(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
    scope: Option<&HashSet<&str>>,
) -> Result<Node, GrammarError> {
    let inner;
    let mut start = 0;
    let (parts, index) = if let Some(code) = tokens[*pos].group {
        *pos += 1;
        inner = super::top_level(code, true)?;
        (inner.as_slice(), &mut start)
    } else {
        (tokens, pos)
    };
    // Detached generic arguments can mention enclosing level parameters.
    let names;
    let scope = if let Some(scope) = scope {
        scope
    } else {
        names = parts[*index..]
            .iter()
            .take_while(|t| t.word != "}")
            .filter(|t| identifier(t.word).is_ok())
            .map(|t| t.word)
            .collect();
        &names
    };
    super::associated::value_block(parts, index, scope, depth + 1)
}

fn generic_argument(
    tokens: &[Token<'_>],
    i: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    let word = token(tokens, *i);
    if word == "{" {
        return const_block(tokens, i, depth, None);
    }
    if word == "'" {
        return lifetime(tokens, i);
    }
    if matches!(word, "true" | "false") {
        *i += 1;
        return Ok(Node::new("Boolean").with("value", word == "true"));
    }
    if let Some(ch) = tokens.get(*i).and_then(|t| t.character) {
        *i += 1;
        return Ok(crate::meta::text(ch.to_string()).with("rustCharacter", true));
    }
    if let Some(raw) = word.strip_prefix('\'').and_then(|w| w.strip_suffix('\'')) {
        let ch = crate::formal::lexer::rust_character(raw)
            .ok_or_else(|| invalid("invalid character literal"))?;
        *i += 1;
        return Ok(crate::meta::text(ch.to_string()).with("rustCharacter", true));
    }
    let negative = word == "-";
    let digits = token(tokens, *i + usize::from(negative));
    if !integer_literal(digits) {
        return read_type(tokens, i, depth);
    }
    let suffix = tokens[*i + usize::from(negative)]
        .integer_suffix
        .unwrap_or_default();
    *i += 1 + usize::from(negative);
    let sign = if negative { "-" } else { "" };
    let value = format!("{sign}{digits}{suffix}");
    Ok(Node::new("RattleInteger").with("value", value))
}

pub(super) fn read_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    if depth >= 64 {
        return Err(invalid("type nesting limit"));
    }
    if token(tokens, *pos) == "<" {
        return projected_type(tokens, pos, depth + 1);
    }
    if token(tokens, *pos) == "*" {
        let mode = token(tokens, *pos + 1);
        if !matches!(mode, "const" | "mut") {
            return Err(invalid("expected pointer qualifier"));
        }
        *pos += 2;
        return Ok(Node::new("RattlePointerType")
            .with("mode", mode)
            .with("element", read_type(tokens, pos, depth + 1)?));
    }
    if token(tokens, *pos) == "&" {
        *pos += 1;
        let region = if token(tokens, *pos) == "'" {
            Some(lifetime(tokens, pos)?)
        } else {
            None
        };
        let mode = read_mode(tokens, pos)?;
        return Ok(Node::new("RattleReferenceType")
            .with_opt("lifetime", region)
            .with("mode", mode)
            .with("element", read_type(tokens, pos, depth + 1)?));
    }
    if token(tokens, *pos) == "(" {
        return tuple_type(tokens, pos, depth);
    }
    if token(tokens, *pos) == "!" {
        *pos += 1;
        return Ok(Node::new("RattleNeverType"));
    }
    if token(tokens, *pos) == "[" {
        *pos += 1;
        let element = read_type(tokens, pos, depth + 1)?;
        if token(tokens, *pos) == "]" {
            *pos += 1;
            return Ok(Node::new("RattleSliceType").with("element", element));
        }
        super::expect(tokens, pos, ";")?;
        let size = token(tokens, *pos);
        let mut array = Node::new("RattleArrayType").with("element", element);
        if let Some(value) = read_float(tokens, pos) {
            super::expect(tokens, pos, "as")?;
            super::expect(tokens, pos, "usize")?;
            array.set("size", value);
            array.set("sizeCast", true);
        } else if size == "{" {
            array.set(
                "sizeExpression",
                const_block(tokens, pos, depth, Some(&HashSet::new()))?,
            );
        } else {
            let start = *pos;
            let literal = integer_literal(size);
            let name = if literal {
                *pos += 1;
                size.to_string()
            } else {
                qualified_name(tokens, pos)?
            };
            let next = token(tokens, *pos);
            if !literal && next == "!" && token(tokens, *pos + 1) == "(" {
                array.set("sizeMacro", type_macro(&name, tokens, pos)?);
            } else if (!literal && next == "(")
                || matches!(
                    next,
                    "+" | "-" | "*" | "/" | "%" | "|" | "&" | "^" | "<" | ">"
                )
            {
                *pos = start;
                array.set(
                    "sizeExpression",
                    super::associated::method_value(tokens, pos, &HashSet::new(), depth + 1)?,
                );
            } else {
                array.set("size", name);
            }
            if next == "as" {
                *pos += 1;
                super::expect(tokens, pos, "usize")?;
                array.set("sizeCast", true);
            } else if !literal && token(tokens, *pos) == "." {
                array.set("sizeMethod", identifier(token(tokens, *pos + 1))?);
                *pos += 2;
                super::expect(tokens, pos, "(")?;
                super::expect(tokens, pos, ")")?;
            }
        }
        super::expect(tokens, pos, "]")?;
        return Ok(array);
    }
    let mode = token(tokens, *pos);
    if matches!(mode, "dyn" | "impl") {
        *pos += 1;
        return Ok(Node::new("RattleBoundedType")
            .with("mode", mode)
            .with("bounds", bound_list(tokens, pos, depth + 1)?));
    }
    let lifetimes = read_binder(tokens, pos)?;
    let unsafe_fn = token(tokens, *pos) == "unsafe";
    *pos += usize::from(unsafe_fn);
    let foreign = token(tokens, *pos) == "extern";
    *pos += usize::from(foreign);
    let abi = if foreign && token(tokens, *pos).starts_with('"') {
        let literal = &tokens[*pos];
        *pos += 1;
        Some(
            literal
                .group
                .unwrap_or_else(|| literal.word.trim_matches('"')),
        )
    } else {
        None
    };
    let name = qualified_name(tokens, pos)?;
    if (foreign || unsafe_fn || lifetimes.is_some()) && name != "fn" {
        return Err(invalid("expected function type"));
    }
    let arguments = type_list(tokens, pos, |i| {
        let mut argument = generic_argument(tokens, i, depth + 1)?;
        let separator = token(tokens, *i);
        if !argument.is("RattleNamedType") || !matches!(separator, ":" | "=") {
            return Ok(argument);
        }
        identifier(argument.str("name").unwrap_or_default())?;
        if argument.nodes("arguments").is_empty() {
            argument.fields.remove("arguments");
        }
        *i += 1;
        if separator == ":" {
            argument.kind = "RattleTypeConstraint".into();
            argument.set("bounds", bound_list(tokens, i, depth + 1)?);
        } else {
            argument.kind = "RattleTypeBinding".into();
            argument.set("value", read_type(tokens, i, depth + 1)?);
        }
        Ok(argument)
    })?;
    if callable_name(&name) && token(tokens, *pos) == "(" {
        let mut callable =
            callable_type(tokens, pos, name, depth + 1)?.with_opt("lifetimes", lifetimes);
        if unsafe_fn {
            callable.set("unsafe", true);
        }
        if foreign {
            callable.set("foreign", true);
            if let Some(abi) = abi {
                callable.set("abi", abi);
            }
        }
        if !arguments.is_empty() {
            callable.set("levels", arguments);
        }
        return Ok(callable);
    }
    if name == "fn" {
        return Err(invalid("expected function parameter list"));
    }
    if arguments.is_empty() && token(tokens, *pos) == "!" && token(tokens, *pos + 1) == "(" {
        return type_macro(&name, tokens, pos);
    }
    Ok(Node::new("RattleNamedType")
        .with("name", name)
        .with("arguments", arguments))
}

pub(super) fn qualified_name(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<String, GrammarError> {
    let mut name = String::new();
    if token(tokens, *pos) == ":" && token(tokens, *pos + 1) == ":" {
        name.push_str("::");
        *pos += 2;
    }
    name.push_str(identifier(token(tokens, *pos))?);
    *pos += 1;
    while token(tokens, *pos) == ":"
        && token(tokens, *pos + 1) == ":"
        && token(tokens, *pos + 2) != "<"
    {
        name.push_str("::");
        name.push_str(identifier(token(tokens, *pos + 2))?);
        *pos += 3;
    }
    Ok(name)
}

fn lifetime_text(node: &Node) -> Result<String, GrammarError> {
    if !node.is("RattleLifetime") {
        return Err(invalid("expected lifetime"));
    }
    Ok(format!(
        "'{}",
        identifier(node.str("name").unwrap_or_default())?
    ))
}

fn applied_name(node: &Node, name: &str) -> Result<String, GrammarError> {
    let args = node
        .nodes(if node.is("RattleCallableType") {
            "levels"
        } else {
            "arguments"
        })
        .into_iter()
        .map(type_text)
        .collect::<Result<Vec<_>, _>>()?;
    Ok(if args.is_empty() {
        name.to_owned()
    } else {
        format!("{name}<{}>", args.join(", "))
    })
}

pub(crate) fn type_text(node: &Node) -> Result<String, GrammarError> {
    match node.kind.as_str() {
        "Boolean" => node
            .flag("value")
            .map(|v| v.to_string())
            .ok_or_else(|| invalid("expected boolean const argument")),
        "RattleBlock" => {
            let mut text = String::new();
            super::associated::write_body(node, &mut text)?;
            Ok(text)
        }
        "RattleInteger" => node
            .str("value")
            .filter(|v| integer_literal(v.strip_prefix('-').unwrap_or(v)))
            .map(str::to_owned)
            .ok_or_else(|| invalid("expected integer const argument")),
        "Text" if node.flag("rustCharacter") == Some(true) => {
            character_text(node.str("value").unwrap_or_default())
        }
        "RattleLifetime" => lifetime_text(node),
        "RattleCallableType" => {
            let name = node
                .str("name")
                .filter(|s| callable_name(s))
                .ok_or_else(|| invalid("expected callable type"))?;
            let arguments = node
                .nodes("arguments")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?
                .join(", ");
            let qualifier = match (node.flag("unsafe"), name) {
                (Some(true), "fn") => "unsafe ",
                (Some(true), _) => return Err(invalid("expected callable type")),
                _ => "",
            };
            let name = applied_name(node, name)?;
            let mut output = format!("{}{qualifier}", write_binder(node)?);
            if node.flag("foreign") == Some(true) {
                output.push_str("extern ");
                if let Some(abi) = node.str("abi") {
                    if abi.is_empty()
                        || !abi
                            .bytes()
                            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
                    {
                        return Err(invalid("invalid function ABI"));
                    }
                    write!(output, "\"{abi}\" ").unwrap();
                }
            }
            write!(output, "{name}({arguments})").unwrap();
            if let Some(result) = node.node("result") {
                output.push_str(" -> ");
                output.push_str(&type_text(result)?);
            }
            Ok(output)
        }
        "RattleBoundedType" => {
            let mode = node.str("mode").unwrap_or_default();
            let bounds = bound_texts(node)?;
            if !matches!(mode, "dyn" | "impl") || bounds.is_empty() {
                return Err(invalid("expected type bounds"));
            }
            Ok(format!("{mode} {}", bounds.join(" + ")))
        }
        "RattleNeverType" => Ok("!".to_owned()),
        "RattleTupleType" => {
            let elements = node
                .nodes("elements")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?;
            let comma = if elements.len() == 1 { "," } else { "" };
            Ok(format!("({}{comma})", elements.join(", ")))
        }
        "RattlePointerType" | "RattleArrayType" | "RattleSliceType" | "RattleReferenceType" => {
            let ty = node
                .node("element")
                .ok_or_else(|| invalid("missing element type"))?;
            let mut element = type_text(ty)?;
            if (node.is("RattleReferenceType") || node.is("RattlePointerType"))
                && ty.is("RattleBoundedType")
                && ty.nodes("bounds").len() > 1
            {
                element = format!("({element})");
            }
            Ok(match node.kind.as_str() {
                "RattlePointerType" => {
                    let mode = node.str("mode").unwrap_or_default();
                    if !matches!(mode, "const" | "mut") {
                        return Err(invalid("expected pointer qualifier"));
                    }
                    format!("*{mode} {element}")
                }
                "RattleReferenceType" => {
                    let prefix = borrow_prefix(node.str("mode").unwrap_or_default())?;
                    if let Some(region) = node.node("lifetime") {
                        format!("&{} {}{element}", lifetime_text(region)?, &prefix[1..])
                    } else {
                        format!("{prefix}{element}")
                    }
                }
                "RattleSliceType" => format!("[{element}]"),
                _ => {
                    let size = node.str("size").unwrap_or_default();
                    if let Some(call) = node.node("sizeMacro") {
                        format!("[{element}; {}]", super::macros::macro_text(call)?)
                    } else if let Some(value) = node.node("sizeExpression") {
                        let mut text = String::new();
                        super::associated::write_body(value, &mut text)?;
                        format!("[{element}; {text}]")
                    } else if node.flag("sizeCast") == Some(true) {
                        format!("[{element}; {size} as usize]")
                    } else if let Some(method) = node.str("sizeMethod") {
                        format!("[{element}; {size}.{}()]", identifier(method)?)
                    } else {
                        format!("[{element}; {size}]")
                    }
                }
            })
        }
        "RattleTypeConstraint" => {
            let name = identifier(node.str("name").unwrap_or_default())?;
            let name = applied_name(node, name)?;
            Ok(format!("{name}{}", write_bounds(node)?))
        }
        "RattleProjectedType" => {
            let name = identifier(node.str("name").unwrap_or_default())?;
            let receiver = type_text(
                node.node("receiver")
                    .ok_or_else(|| invalid("missing projected type"))?,
            )?;
            let qualifier = match node.node("traitType") {
                Some(ty) => format!(" as {}", type_text(ty)?),
                None => String::new(),
            };
            let name = applied_name(node, name)?;
            Ok(format!("<{receiver}{qualifier}>::{name}"))
        }
        "RattleTypeBinding" => {
            let name = node
                .str("name")
                .ok_or_else(|| invalid("missing associated type"))?;
            let value = type_text(
                node.node("value")
                    .ok_or_else(|| invalid("missing associated type value"))?,
            )?;
            let name = applied_name(node, identifier(name)?)?;
            Ok(format!("{name} = {value}"))
        }
        "RattleInvocation" if node.flag("macro") == Some(true) => super::macros::macro_text(node),
        "RattleNamedType" => applied_name(node, node.str("name").unwrap_or_default()),
        _ => Err(invalid("unexpected field type")),
    }
}

pub(super) fn read_bounds(
    tokens: &[Token<'_>],
    i: &mut usize,
    parameter: &mut Node,
) -> Result<(), GrammarError> {
    if token(tokens, *i) == ":" {
        *i += 1;
        parameter.set("bounds", bound_list(tokens, i, 0)?);
    }
    Ok(())
}

fn is_trait(ty: &Node) -> bool {
    ty.is("RattleNamedType") || ty.is("RattleCallableType") && ty.str("name") != Some("fn")
}

fn capture_bound(tokens: &[Token<'_>], i: &mut usize) -> Result<Node, GrammarError> {
    *i += 1;
    let captures = if token(tokens, *i + 1) == ">" {
        *i += 2;
        Vec::new()
    } else {
        type_list(tokens, i, |pos| {
            if token(tokens, *pos) == "'" {
                return lifetime(tokens, pos);
            }
            let name = identifier(token(tokens, *pos))?;
            *pos += 1;
            Ok(Node::new("RattleTypeParameter").with("name", name))
        })?
    };
    Ok(Node::new("RattleCaptureBound").with("captures", captures))
}

fn read_binder(tokens: &[Token<'_>], i: &mut usize) -> Result<Option<Vec<Node>>, GrammarError> {
    let lifetimes = if token(tokens, *i) == "for" {
        *i += 1;
        let regions = type_list(tokens, i, |pos| {
            let start = *pos;
            *pos = super::attributes_end(tokens, start)?;
            let attrs = type_token_text(&tokens[start..*pos]);
            Ok(lifetime(tokens, pos)?.with_opt("attributes", (!attrs.is_empty()).then_some(attrs)))
        })?;
        if regions.is_empty() {
            return Err(invalid("expected lifetime parameters"));
        }
        Some(regions)
    } else {
        None
    };
    Ok(lifetimes)
}

fn write_binder(bound: &Node) -> Result<String, GrammarError> {
    let regions = bound
        .nodes("lifetimes")
        .into_iter()
        .map(|region| {
            let mut text = String::new();
            super::write_attributes(region, &mut text);
            text.push_str(&lifetime_text(region)?);
            Ok::<_, GrammarError>(text)
        })
        .collect::<Result<Vec<_>, _>>()?;
    let binder = if regions.is_empty() {
        String::new()
    } else {
        format!("for<{}> ", regions.join(", "))
    };
    Ok(binder)
}

fn bound_list(
    tokens: &[Token<'_>],
    i: &mut usize,
    depth: usize,
) -> Result<Vec<Node>, GrammarError> {
    let mut bounds = Vec::new();
    loop {
        if token(tokens, *i) == "'" {
            bounds.push(lifetime(tokens, i)?);
        } else if token(tokens, *i) == "use" && token(tokens, *i + 1) == "<" {
            bounds.push(capture_bound(tokens, i)?);
        } else {
            let mode = if token(tokens, *i) == "?" {
                *i += 1;
                "relaxed"
            } else {
                "required"
            };
            let lifetimes = read_binder(tokens, i)?;
            let grouped = token(tokens, *i) == "(";
            let ty = read_type(tokens, i, depth)?;
            if !is_trait(&ty) {
                return Err(invalid("expected trait name"));
            }
            bounds.push(
                Node::new("RattleTraitBound")
                    .with_opt("grouped", grouped.then_some(true))
                    .with("mode", mode)
                    .with_opt("lifetimes", lifetimes)
                    .with("traitType", ty),
            );
        }
        if token(tokens, *i) != "+" {
            break;
        }
        *i += 1;
    }
    Ok(bounds)
}

// Only the outer parameter list permits dropping the last comma.
// Inside a tuple type it can distinguish (T,) from (T).
pub(super) fn routine_parameters<'a>(
    source: &'a str,
    tokens: &[Token<'_>],
    start: usize,
) -> Result<(usize, &'a str), GrammarError> {
    if token(tokens, start) != "(" {
        return Err(invalid("expected parameters"));
    }
    let mut depth = 1;
    for (i, t) in tokens.iter().enumerate().skip(start + 1) {
        match t.word {
            "(" => depth += 1,
            ")" => {
                depth -= 1;
                if depth == 0 {
                    let end = if tokens[i - 1].word == "," {
                        tokens[i - 1].start
                    } else {
                        t.start
                    };
                    return Ok((i, &source[tokens[start].start..end]));
                }
            }
            _ => {}
        }
    }
    Err(invalid("unclosed parameters"))
}

pub(super) fn type_parameters(
    source: &str,
    tokens: &[Token<'_>],
    index: &mut usize,
) -> Result<Vec<Node>, GrammarError> {
    let mut seen = HashSet::new();
    type_list(tokens, index, |i| {
        let attrs = super::member_attributes(source, tokens, i)?;
        let constant = token(tokens, *i) == "const";
        let level = word_pair(tokens, *i, "level");
        *i += usize::from(constant || level);
        let region = !constant && token(tokens, *i) == "'";
        let mut parameter = if region {
            lifetime(tokens, i)?
        } else {
            let name = identifier(token(tokens, *i))?;
            *i += 1;
            Node::new(if level {
                "RattleLevelParameter"
            } else {
                "RattleTypeParameter"
            })
            .with("name", name)
        };
        parameter = super::with_attributes(parameter, attrs);
        if !seen.insert((region, token(tokens, *i - 1))) {
            return Err(invalid("duplicate type parameter"));
        }
        if level {
            return Ok(parameter);
        } else if constant {
            super::expect(tokens, i, ":")?;
            parameter.set("constType", read_type(tokens, i, 0)?);
            if token(tokens, *i) == "=" {
                *i += 1;
                parameter.set("defaultType", generic_argument(tokens, i, 0)?);
            }
            return Ok(parameter);
        }
        read_bounds(tokens, i, &mut parameter)?;
        if !region && token(tokens, *i) == "=" {
            *i += 1;
            parameter.set("defaultType", read_type(tokens, i, 0)?);
        }
        Ok(parameter)
    })
}

fn write_bound(bound: &Node) -> Result<String, GrammarError> {
    if bound.is("RattleCaptureBound") {
        let names = bound
            .nodes("captures")
            .into_iter()
            .map(|item| {
                if item.is("RattleLifetime") {
                    lifetime_text(item)
                } else {
                    Ok(identifier(item.str("name").unwrap_or_default())?.to_owned())
                }
            })
            .collect::<Result<Vec<_>, GrammarError>>()?;
        return Ok(format!("use<{}>", names.join(", ")));
    }
    if bound.is("RattleLifetime") {
        return lifetime_text(bound);
    }
    let ty = bound
        .node("traitType")
        .filter(|t| is_trait(t))
        .ok_or_else(|| invalid("expected trait bound"))?;
    let prefix = match (bound.kind.as_str(), bound.str("mode")) {
        ("RattleTraitBound", Some("relaxed")) => "?",
        ("RattleTraitBound", Some("required")) => "",
        _ => return Err(invalid("expected trait bound")),
    };
    let binder = write_binder(bound)?;
    let text = type_text(ty)?;
    Ok(if bound.flag("grouped") == Some(true) {
        format!("{prefix}{binder}({text})")
    } else {
        format!("{prefix}{binder}{text}")
    })
}

fn bound_texts(node: &Node) -> Result<Vec<String>, GrammarError> {
    node.nodes("bounds").into_iter().map(write_bound).collect()
}

pub(super) fn write_bounds(node: &Node) -> Result<String, GrammarError> {
    let bounds = bound_texts(node)?;
    Ok(if bounds.is_empty() {
        String::new()
    } else {
        format!(": {}", bounds.join(" + "))
    })
}

pub(super) fn word_pair(tokens: &[Token<'_>], pos: usize, word: &str) -> bool {
    token(tokens, pos) == word && identifier(token(tokens, pos + 1)).is_ok()
}

pub(super) fn read_where(
    tokens: &[Token<'_>],
    pos: &mut usize,
    node: &mut Node,
) -> Result<(), GrammarError> {
    member_where(tokens, pos, node, None)
}

pub(super) fn member_where(
    tokens: &[Token<'_>],
    pos: &mut usize,
    node: &mut Node,
    owner: Option<&Node>,
) -> Result<(), GrammarError> {
    if token(tokens, *pos) == "where" {
        *pos += 1;
    } else if !word_pair(tokens, *pos, "logic") {
        return Ok(());
    }
    let mut predicates = Vec::new();
    loop {
        if word_pair(tokens, *pos, "logic") {
            predicates.push(Node::new("RattleLogic").with("name", token(tokens, *pos + 1)));
            *pos += 2;
        } else if token(tokens, *pos + 1) == ">" && token(tokens, *pos + 2) == "=" {
            let name = identifier(token(tokens, *pos))?;
            *pos += 3;
            let levels = node
                .nodes("parameters")
                .into_iter()
                .chain(node.nodes("typeParameters"))
                .chain(
                    owner
                        .into_iter()
                        .flat_map(|outer| outer.nodes("parameters")),
                )
                .filter(|p| p.is("RattleLevelParameter"))
                .filter_map(|p| p.str("name"))
                .collect();
            let least = if token(tokens, *pos) == "{" {
                const_block(tokens, pos, 0, Some(&levels))?
            } else {
                super::associated::method_value(tokens, pos, &levels, 0)?
            };
            predicates.push(
                Node::new("RattleLevelBound")
                    .with("name", name)
                    .with("least", least),
            );
        } else {
            let lifetimes = read_binder(tokens, pos)?;
            let subject = if token(tokens, *pos) == "'" {
                lifetime(tokens, pos)?
            } else {
                read_type(tokens, pos, 0)?
            };
            super::expect(tokens, pos, ":")?;
            predicates.push(
                Node::new("RattlePredicate")
                    .with_opt("lifetimes", lifetimes)
                    .with("subject", subject)
                    .with("bounds", bound_list(tokens, pos, 0)?),
            );
        }
        if word_pair(tokens, *pos, "logic") {
            continue;
        }
        if token(tokens, *pos) != "," {
            break;
        }
        *pos += 1;
        if matches!(token(tokens, *pos), "{" | ";") || super::is_clause(tokens, *pos) {
            break;
        }
    }
    // Preserve an ambiguous clause name immediately before a braced body.
    if token(tokens, *pos) == "{" && super::is_clause(tokens, *pos - 1) {
        predicates.last_mut().unwrap().set("clauseBoundary", true);
    }
    node.set("predicates", predicates);
    Ok(())
}

pub(super) fn write_where(
    node: &Node,
    indent: &str,
    terminated: bool,
    output: &mut String,
) -> Result<(), GrammarError> {
    let predicates = node.nodes("predicates");
    if !predicates.is_empty() {
        if !predicates[0].is("RattleLogic") {
            write!(output, "\n{indent}where").unwrap();
        }
        for (index, predicate) in predicates.iter().enumerate() {
            write!(output, "\n{indent}    ").unwrap();
            if predicate.is("RattleLogic") {
                write!(
                    output,
                    "logic {}",
                    predicate.str("name").unwrap_or_default()
                )
                .unwrap();
            } else if predicate.is("RattleLevelBound") {
                write!(output, "{} >= ", predicate.str("name").unwrap_or_default()).unwrap();
                let least = predicate
                    .node("least")
                    .ok_or_else(|| invalid("missing lower bound"))?;
                super::associated::write_body(least, output)?;
            } else {
                if !predicate.is("RattlePredicate") || predicate.nodes("bounds").is_empty() {
                    return Err(invalid("expected where predicate"));
                }
                let subject = predicate
                    .node("subject")
                    .ok_or_else(|| invalid("missing where subject"))?;
                write!(
                    output,
                    "{}{}{}",
                    write_binder(predicate)?,
                    type_text(subject)?,
                    write_bounds(predicate)?
                )
                .unwrap();
            }
            if index + 1 < predicates.len()
                || (!terminated
                    && !predicate.is("RattleLogic")
                    && predicate.flag("clauseBoundary") != Some(true))
            {
                output.push(',');
            }
        }
    }
    Ok(())
}

pub(super) fn write_parameters(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    let key = if node.is("RattleMethod") || node.is("RattleRoutine") {
        "typeParameters"
    } else {
        "parameters"
    };
    let mut params = Vec::new();
    for param in node.nodes(key) {
        let name = if param.is("RattleLifetime") {
            lifetime_text(param)?
        } else {
            param.str("name").unwrap_or_default().to_owned()
        };
        let mut output = String::new();
        super::write_attributes(param, &mut output);
        if let Some(ty) = param.node("constType") {
            write!(output, "const {name}: {}", type_text(ty)?).unwrap();
        } else {
            if param.is("RattleLevelParameter") {
                output.push_str("level ");
            }
            write!(output, "{name}{}", write_bounds(param)?).unwrap();
        }
        if let Some(default) = param.node("defaultType") {
            write!(output, " = {}", type_text(default)?).unwrap();
        }
        params.push(output);
    }
    if !params.is_empty() {
        write!(output, "<{}>", params.join(", ")).unwrap();
    }
    Ok(())
}

// Interpret compound lexer symbols as type punctuation only between
// type delimiters in a turbofish or closure signature.
fn type_tokens<'a>(
    p: &'a crate::formal::parser::Parser,
    end: &str,
) -> Result<(Vec<Token<'a>>, usize), GrammarError> {
    use crate::formal::lexer::TokenType;
    let mut tokens = Vec::new();
    let mut width = 0;
    let mut depth = 0i32;
    while depth > 0
        || match end {
            ">" | "singleCastType" => tokens.is_empty(),
            "binding" => !matches!(p.value(width), "=" | ";"),
            "{" => p.kind(width) != TokenType::RattleClause && !p.is_at(end, width),
            "cast" => !matches!(
                p.peek(width).value.as_str(),
                ";" | "," | ")" | "]" | "}" | "{" | "as" | "==" | "!="
            ),
            _ => !p.is_at(end, width),
        }
    {
        let token = p.peek(width);
        width += 1;
        match token.kind {
            TokenType::Newline => continue,
            TokenType::Text if token.quote == Some('\'') => {
                // A decoded delimiter such as '>' must never change the nesting level.
                let character = single_character(&token.value)?;
                tokens.push(Token {
                    group: None,
                    word: "''",
                    integer_suffix: None,
                    character: Some(character),
                    start: 0,
                    end: 0,
                    leading: Vec::new(),
                });
                continue;
            }
            TokenType::Text
                if token.quote == Some('"')
                    && tokens.last().is_some_and(|t| t.word == "extern") =>
            {
                tokens.push(Token {
                    group: Some(token.value.as_str()),
                    word: "\"\"",
                    integer_suffix: None,
                    character: None,
                    start: 0,
                    end: 0,
                    leading: Vec::new(),
                });
                continue;
            }
            TokenType::Name | TokenType::Symbol | TokenType::Number => (),
            _ => return Err(invalid("expected type argument")),
        }
        let word = token.value.as_str();
        depth += match word {
            "<" | "(" | "[" => 1,
            ">" | ")" | "]" => -1,
            "<<" => 2,
            ">>" => -2,
            _ => 0,
        };
        let push = |word| Token {
            group: None,
            word,
            integer_suffix: token.rust_integer_suffix,
            character: None,
            start: 0,
            end: 0,
            leading: Vec::new(),
        };
        if word.starts_with('\'') || matches!(word, "::" | "<<" | ">>" | "&&" | "->") {
            tokens.push(push(&word[..1]));
            tokens.push(push(&word[1..]));
        } else {
            tokens.push(push(word));
        }
    }
    Ok((tokens, width))
}

fn read_projection(p: &mut crate::formal::parser::Parser) -> Result<Node, GrammarError> {
    let (mut tokens, width) = type_tokens(p, "::")?;
    for word in [":", ":", p.peek(width + 1).value.as_str()] {
        tokens.push(Token {
            group: None,
            word,
            integer_suffix: None,
            character: None,
            start: 0,
            end: 0,
            leading: Vec::new(),
        });
    }
    let mut pos = 0;
    let projection = read_type(&tokens, &mut pos, 0)?;
    if !projection.is("RattleProjectedType") || pos != tokens.len() {
        return Err(invalid("expected qualified value"));
    }
    p.position += width;
    p.expect("::")?;
    p.expect_name()?;
    Ok(projection)
}

pub(crate) fn projected_value(p: &mut crate::formal::parser::Parser) -> Result<Node, GrammarError> {
    let mut value = Node::new("RattleQualifiedValue");
    let mut members = Vec::new();
    if p.accept("::") {
        value.set("absolute", true);
        members.push(p.expect_name()?);
    } else {
        value.set("projection", read_projection(p)?);
    }
    while p.is("::") && !matches!(p.value(1), "<" | "<<") {
        p.position += 1;
        members.push(p.expect_name()?);
    }
    value.set("members", members);
    if p.accept("(") {
        value.set("arguments", p.element_list(")")?);
    }
    Ok(value)
}

pub(super) fn method_types(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<Option<Vec<Node>>, GrammarError> {
    if token(tokens, *pos) != ":"
        || token(tokens, *pos + 1) != ":"
        || token(tokens, *pos + 2) != "<"
    {
        return Ok(None);
    }
    *pos += 2;
    type_list(tokens, pos, |i| generic_argument(tokens, i, 0)).map(Some)
}

pub(crate) fn call_types(p: &mut crate::formal::parser::Parser) -> Result<Vec<Node>, GrammarError> {
    p.expect("::")?;
    let (tokens, width) = type_tokens(p, ">")?;
    if tokens.len() == 2 && tokens[0].word == "<" && tokens[1].word == ">" {
        p.position += width;
        return Ok(Vec::new());
    }
    let mut pos = 0;
    let types = type_list(&tokens, &mut pos, |i| generic_argument(&tokens, i, 0))?;
    if types.is_empty() || pos != tokens.len() {
        return Err(invalid("expected call type arguments"));
    }
    p.position += width;
    Ok(types)
}

pub(crate) fn labelled(p: &Parser) -> bool {
    p.kind(0) == crate::formal::lexer::TokenType::Name
        && p.value(0).starts_with("'")
        && p.is_at(":", 1)
}

pub(crate) fn qualified_block(p: &mut Parser) -> Option<Node> {
    let mut value = Node::new("RattleBlock");
    if labelled(p) {
        value.set("label", &p.value(0)[1..]);
        p.position += 2;
        value.set("loop", p.accept("loop"));
    } else if p.is("async") {
        let start = p.position;
        p.position += 1;
        p.skip_newlines();
        if p.accept("move") {
            value.set("move", true);
            p.skip_newlines();
        }
        if !p.is("{") && p.kind(0) != crate::formal::lexer::TokenType::RattleClause {
            p.position = start;
            return None;
        }
        value.set("async", true);
    } else if p.is_at("{", 1) && matches!(p.value(0), "unsafe" | "const" | "loop" | "do") {
        value.set(p.value(0), true);
        p.position += 1;
    } else if !p.is("{") {
        return None;
    }
    Some(value)
}

pub(crate) fn closure_write(word: &str) -> bool {
    matches!(
        word,
        "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>="
    )
}

pub(crate) fn closure_parameters(
    p: &mut crate::formal::parser::Parser,
) -> Result<Vec<Node>, GrammarError> {
    if p.accept("||") {
        return Ok(Vec::new());
    }
    p.expect("|")?;
    let (tokens, width) = type_tokens(p, "|")?;
    let parameters = closure_inputs(&tokens)?;
    p.position += width + 1;
    Ok(parameters)
}

pub(super) fn closure_pattern(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    if depth >= 64 {
        return Err(invalid("pattern nesting limit"));
    }
    let pattern = Node::new("RattlePattern");
    let word = token(tokens, *pos);
    *pos += 1;
    if depth != 0 && (word == ".." || (word == "." && token(tokens, *pos) == ".")) {
        *pos += usize::from(word == ".");
        return Ok(pattern.with("mode", "rest"));
    }
    if matches!(word, "&" | "mut" | "ref") {
        return Ok(pattern
            .with("mode", word)
            .with("patterns", vec![closure_pattern(tokens, pos, depth + 1)?]));
    }
    let (pattern, close) = match word {
        "(" => (pattern, ")"),
        "[" => (pattern, "]"),
        _ if matches!(token(tokens, *pos), "{" | "(") => {
            let close = if token(tokens, *pos) == "(" { ")" } else { "}" };
            *pos += 1;
            (pattern.with("name", identifier(word)?), close)
        }
        _ => return Ok(pattern.with("mode", "name").with("name", identifier(word)?)),
    };
    let mut patterns = Vec::new();
    let mut comma = false;
    while token(tokens, *pos) != close {
        patterns.push(closure_pattern(tokens, pos, depth + 1)?);
        comma = token(tokens, *pos) == ",";
        if !comma {
            break;
        }
        *pos += 1;
    }
    super::expect(tokens, pos, close)?;
    let mode = match close {
        "]" => "slice",
        "}" => "record",
        _ if pattern.str("name").is_some() => "variant",
        _ if patterns.len() == 1 && !comma => "group",
        _ => "tuple",
    };
    Ok(pattern.with("mode", mode).with("patterns", patterns))
}

pub(super) fn closure_inputs(tokens: &[Token<'_>]) -> Result<Vec<Node>, GrammarError> {
    let mut parameters = Vec::new();
    let mut pos = 0;
    while pos < tokens.len() {
        let mutable = token(tokens, pos) == "mut";
        pos += usize::from(mutable);
        let pattern = closure_pattern(tokens, &mut pos, 0)?;
        let mut parameter = Node::new("RattleClosureParameter").with("mutable", mutable);
        if pattern.str("mode") == Some("name") {
            parameter.set("name", pattern.str("name").unwrap_or_default());
        } else {
            parameter.set("pattern", pattern);
        }
        if token(tokens, pos) == ":" {
            pos += 1;
            parameter.set("annotation", read_type(tokens, &mut pos, 0)?);
        }
        parameters.push(parameter);
        if pos < tokens.len() {
            super::expect(tokens, &mut pos, ",")?;
        }
    }
    Ok(parameters)
}

pub(crate) fn closure_signature(expression: &Node) -> Result<String, GrammarError> {
    let mut params = Vec::new();
    for param in expression.nodes("parameters") {
        let mut text = String::new();
        if param.flag("mutable") == Some(true) {
            text.push_str("mut ");
        }
        if let Some(pattern) = param.node("pattern") {
            text.push_str(&pattern_text(pattern)?);
        } else {
            text.push_str(param.str("name").unwrap_or_default());
        }
        if let Some(annotation) = param.node("annotation") {
            text.push_str(": ");
            text.push_str(&type_text(annotation)?);
        }
        params.push(text);
    }
    let prefix = if expression.flag("move") == Some(true) {
        "move "
    } else {
        ""
    };
    let mut text = format!("{prefix}|{}|", params.join(", "));
    if let Some(result) = expression.node("result") {
        text.push_str(" -> ");
        text.push_str(&type_text(result)?);
    }
    Ok(text)
}

pub(crate) fn type_annotation(
    p: &mut crate::formal::parser::Parser,
    end: &str,
) -> Result<Node, GrammarError> {
    let (tokens, width) = type_tokens(p, end)?;
    let mut pos = 0;
    let result = read_type(&tokens, &mut pos, 0)?;
    if pos != tokens.len() {
        return Err(invalid("expected a single type annotation"));
    }
    p.position += width;
    Ok(result)
}

// Crate attributes and cfg! have the same nested meta-item arguments.
// Keep them independent of the translator host's active features.
pub(super) fn attribute_value(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<String, GrammarError> {
    if depth >= 64 {
        return Err(invalid("attribute nesting limit"));
    }
    let first = token(tokens, *pos);
    if first.starts_with('"') && first.len() > 1 {
        *pos += 1;
        return Ok(first.to_owned());
    }
    let name = qualified_name(tokens, pos)?;
    match token(tokens, *pos) {
        "=" => {
            let value = token(tokens, *pos + 1);
            if !value.starts_with('"') || value.len() < 2 {
                return Err(invalid("expected attribute string"));
            }
            *pos += 2;
            Ok(format!("{name} = {value}"))
        }
        "(" => {
            *pos += 1;
            let mut args = Vec::new();
            while token(tokens, *pos) != ")" {
                args.push(attribute_value(tokens, pos, depth + 1)?);
                if token(tokens, *pos) != "," {
                    break;
                }
                *pos += 1;
            }
            super::expect(tokens, pos, ")")?;
            Ok(format!("{name}({})", args.join(", ")))
        }
        _ => Ok(name),
    }
}

pub(super) fn crate_attribute(tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    *pos += 2;
    super::expect(tokens, pos, "[")?;
    let name = qualified_name(tokens, pos)?;
    let mut arguments = Vec::new();
    let mut attr = Node::new("RattleCrateAttribute").with("name", name);
    if token(tokens, *pos) == "=" {
        *pos += 1;
        if !token(tokens, *pos).starts_with('"') {
            return Err(invalid("expected attribute string"));
        }
        attr.set("value", attribute_value(tokens, pos, 0)?);
    } else if token(tokens, *pos) == "(" {
        *pos += 1;
        if token(tokens, *pos) == ")" {
            attr.set("emptyList", true);
        }
        while token(tokens, *pos) != ")" {
            arguments.push(attribute_value(tokens, pos, 0)?);
            if token(tokens, *pos) != "," {
                break;
            }
            *pos += 1;
        }
        super::expect(tokens, pos, ")")?;
    }
    super::expect(tokens, pos, "]")?;
    Ok(attr.with("arguments", arguments))
}
