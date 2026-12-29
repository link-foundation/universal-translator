//! Retain AnTT propositions as proof obligations, separate from runtime code.
mod associated;
mod macros;

use crate::meta::{GrammarError, Node};
use regex::Regex;
use std::collections::{HashMap, HashSet};
use std::fmt::Write;
use std::sync::LazyLock;

const CLAUSES: &[&str] = &[
    "requires",
    "ensures",
    "total_if",
    "always",
    "panics_only_if",
    "canceled",
    "spec",
    "ghost",
];

pub(crate) fn present(source: &str, language: &str) -> bool {
    static CONTRACT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"<\s*\[\s*[A-Za-z_]\w*\s*\]\s*>\s*::|\bfn\s+[A-Za-z_]\w*\s*<|!\s*[(\[{]|\bfor\s+["']|#\s*!?\s*\[|\b(?:pub\s+(?:fn|use)|macro_rules|mod|struct|trait|impl|prove|ghost|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b"#).unwrap()
    });
    language == "rattle" && CONTRACT.is_match(source)
}

fn invalid(reason: &str) -> GrammarError {
    GrammarError::new(format!("Rattle contract: {reason}"))
}

struct Token<'a> {
    word: &'a str,
    start: usize,
    end: usize,
    leading: Vec<(usize, &'a str)>,
}

static TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r#""(?:\\[\s\S]|[^"\\])*"|'(?:\\.|[^'\\])'|//[^\n]*|/\*[\s\S]*?\*/|[A-Za-z_]\w*|[0-9]+|\S"#,
    )
    .unwrap()
});

// Treat each balanced group as one token, preserving the original AnTT text.
fn top_level(source: &str, body: bool) -> Result<Vec<Token<'_>>, GrammarError> {
    let mut tokens: Vec<Token<'_>> = Vec::new();
    let mut leading = Vec::new();
    let mut depth = 0;
    for m in TOKEN.find_iter(source) {
        let word = m.as_str();
        if word.starts_with("//") || word.starts_with("/*") {
            if depth == 0 && !body {
                leading.push((m.start(), word));
            }
            continue;
        }
        if depth == 0 {
            // Keep block boundaries in the body, grouping only proof terms.
            let claim = word == "{"
                && matches!(
                    tokens.as_slice(),
                    [.., Token { word: "prove", .. }, Token { word: "!", .. }]
                );
            tokens.push(Token {
                word,
                start: m.start(),
                end: m.end(),
                leading: std::mem::take(&mut leading),
            });
            if body && !claim {
                continue;
            }
        }
        if word == "{" {
            depth += 1;
        }
        if word == "}" {
            if depth == 0 {
                return Err(invalid("unexpected closing brace"));
            }
            depth -= 1;
            if depth == 0 {
                tokens.last_mut().unwrap().end = m.end();
            }
        }
    }
    if depth > 0 {
        return Err(invalid("unclosed brace"));
    }
    Ok(tokens)
}

fn proposition<'a>(source: &'a str, token: Option<&Token<'_>>) -> Result<&'a str, GrammarError> {
    let token = token
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected a braced AnTT proposition"))?;
    let term = source[token.start + 1..token.end - 1].trim();
    if term.is_empty() {
        return Err(invalid("empty AnTT proposition"));
    }
    Ok(term)
}

fn is_clause(tokens: &[Token<'_>], index: usize) -> bool {
    let keyword = token(tokens, index);
    let name = token(tokens, index + 1);
    CLAUSES.contains(&keyword)
        || (keyword == "for"
            && name.len() >= 2
            && name.starts_with(['"', '\''])
            && name.as_bytes().first() == name.as_bytes().last())
}

fn conditions(
    source: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<Vec<Node>, GrammarError> {
    let word = |i| token(tokens, i);
    let mut index = *pos;
    let mut conditions = Vec::new();
    while is_clause(tokens, index) {
        let keyword = word(index);
        index += 1;
        let starred = word(index) == "*";
        if starred {
            if !matches!(keyword, "requires" | "ensures") {
                return Err(invalid("unexpected starred clause"));
            }
            index += 1;
        }
        let binder = if word(index) == "{" {
            ""
        } else {
            let name = word(index);
            if keyword != "for" {
                identifier(name)?;
            }
            index += 1;
            name
        };
        if keyword == "ghost" {
            if binder.is_empty() || word(index) != ":" {
                return Err(invalid("expected ghost parameter name and colon"));
            }
            index += 1;
        }
        conditions.push(
            Node::new("RattleClause")
                .with("keyword", keyword)
                .with("starred", starred)
                .with("binder", binder)
                .with("term", proposition(source, tokens.get(index))?),
        );
        index += 1;
    }
    *pos = index;
    Ok(conditions)
}

pub(super) fn cast_type(name: &str) -> Option<&'static str> {
    match name {
        "f32" | "f64" => Some("real"),
        _ if integer_type(name) => Some("integer"),
        _ => None,
    }
}

// The scalar writer uses i64 and f64. Restore only the numeric
// parameter and result positions, then compare the entire signature.
fn integer_type(name: &str) -> bool {
    name.strip_prefix(['u', 'i'])
        .is_some_and(|size| matches!(size, "8" | "16" | "32" | "64" | "128" | "size"))
}

fn numeric_slots<'a, 'b>(header: &'b [Token<'a>]) -> impl Iterator<Item = &'b Token<'a>> {
    header.iter().enumerate().filter_map(|(index, slot)| {
        let typed = matches!(
            &header[..index],
            [.., Token { word: ":", .. }] | [.., Token { word: "-", .. }, Token { word: ">", .. }]
        );
        (typed && cast_type(slot.word).is_some()).then_some(slot)
    })
}

fn checked_header(text: &str, tokens: &[Token<'_>], node: &Node) -> Result<String, GrammarError> {
    let mut cursor = tokens[1].end;
    let mut header = text[tokens[0].start..cursor].to_owned();
    write_parameters(node, &mut header)?;
    let mut integers = node.texts("integerTypes").into_iter();
    let mut reals = node.texts("realTypes").into_iter();
    for slot in numeric_slots(tokens) {
        let ty = if integer_type(slot.word) {
            integers.next()
        } else {
            reals.next()
        };
        let Some(ty) = ty else { continue };
        if matches!(slot.word, "i64" | "f64") && cast_type(&ty) == cast_type(slot.word) {
            header.push_str(&text[cursor..slot.start]);
            header.push_str(&ty);
            cursor = slot.end;
        }
    }
    header.push_str(&text[cursor..tokens.last().unwrap().end]);
    let signature = header.split_whitespace().collect::<String>();
    if node.str("signature") != Some(signature.as_str()) {
        return Err(invalid("signature changed during emission"));
    }
    Ok(header)
}

fn routine(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<(Node, usize, usize, usize), GrammarError> {
    let word = |index| tokens.get(index).map_or("", |t: &Token<'_>| t.word);
    let name = identifier(word(pos + 1))?;
    let mut index = pos + 2;
    let generics = type_parameters(tokens, &mut index)?;
    let params_end = tokens[index - 1].end;
    let params_start = index;
    while index < tokens.len() && word(index) != ")" {
        index += 1;
    }
    index += 1;
    while index < tokens.len() && word(index) != "{" && !is_clause(tokens, index) {
        index += 1;
    }
    let header_end = tokens
        .get(index)
        .ok_or_else(|| invalid("missing function body"))?
        .start;
    let (widths, reals): (Vec<_>, Vec<_>) = numeric_slots(&tokens[params_start..index])
        .map(|t| t.word.to_owned())
        .partition(|word| integer_type(word));
    let conditions = conditions(source, tokens, &mut index)?;
    if word(index) != "{" {
        return Err(invalid(&format!("expected body for {name}")));
    }
    let mut declaration = Node::new("RattleRoutine")
        .with("name", name)
        .with("attributes", source[start..tokens[pos].start].trim())
        .with("integerTypes", widths)
        .with("conditions", conditions);
    if !generics.is_empty() {
        declaration.set("typeParameters", generics);
    }
    let mut signature = format!("fn{name}");
    write_parameters(&declaration, &mut signature)?;
    signature.push_str(&source[params_end..header_end]);
    declaration.set(
        "signature",
        signature.split_whitespace().collect::<String>(),
    );
    if !reals.is_empty() {
        declaration.set("realTypes", reals);
    }
    Ok((declaration, params_end, header_end, index))
}

// A contracted return type can determine the width of an unannotated
// counter. Keep let bindings in order, including shadowed names.
fn local_slots<'a, 'b>(
    tokens: &'b [Token<'a>],
) -> impl Iterator<Item = (&'b Token<'a>, &'b Token<'a>, &'a str, bool)> {
    let word = move |i| tokens.get(i).map_or("", |t: &Token<'_>| t.word);
    tokens.iter().enumerate().filter_map(move |(i, token)| {
        if token.word != "let" {
            return None;
        }
        let index = i + if word(i + 1) == "mut" { 2 } else { 1 };
        let name = tokens.get(index)?;
        let ty = tokens.get(index + 2)?;
        let width = match word(index + 1) {
            "=" => "infer",
            ":" if integer_type(ty.word) && word(index + 3) == "=" => ty.word,
            _ => "other",
        };
        Some((name, ty, width, index == i + 2))
    })
}

fn write_locals(code: &str, node: &Node) -> Result<String, GrammarError> {
    let tokens = top_level(code, true)?;
    let mut slots = local_slots(&tokens);
    let mut result = String::new();
    let mut cursor = 0;
    for local in node.nodes("locals") {
        let (name, ty, width, mutable) = slots
            .next()
            .ok_or_else(|| invalid("local binding count changed during emission"))?;
        if Some(name.word) != local.str("name") {
            return Err(invalid("local binding renamed during emission"));
        }
        if local.flag("mutable") == Some(true) && !mutable {
            result.push_str(&code[cursor..name.start]);
            result.push_str("mut ");
            cursor = name.start;
        }
        let original = local.str("width").unwrap_or_default();
        if width == "i64" && original != "other" {
            result.push_str(&code[cursor..name.end]);
            if original != "infer" {
                if !integer_type(original) {
                    return Err(invalid("invalid local integer width"));
                }
                write!(result, ": {original}").unwrap();
            }
            cursor = ty.end;
        }
    }
    if slots.next().is_some() {
        return Err(invalid("local binding count changed during emission"));
    }
    result.push_str(&code[cursor..]);
    Ok(result)
}

fn boundary(word: &str) -> bool {
    matches!(word, "{" | "}" | ";")
}

// Store the executable boundaries since the previous claim. Nested proofs
// stay within the branch where their hypotheses are available.
fn read_proofs(
    source: &str,
    body: &Token<'_>,
    declaration: &mut Node,
    mut erase: impl FnMut(usize, usize),
) -> Result<(), GrammarError> {
    let code = &source[body.start..body.end];
    if !code.contains("prove") && !code.contains("let") {
        return Ok(());
    }
    let tokens = top_level(code, true)?;
    let locals: Vec<_> = local_slots(&tokens)
        .map(|(name, _, width, mutable)| {
            Node::new("RattleBinding")
                .with("name", name.word)
                .with("width", width)
                .with_opt("mutable", mutable.then_some(true))
        })
        .collect();
    if !locals.is_empty() {
        declaration.set("locals", locals);
    }
    let word = |i| tokens.get(i).map_or("", |t: &Token<'_>| t.word);
    let mut proofs = Vec::new();
    let mut after = String::new();
    let mut i = 0;
    while i < tokens.len() {
        if boundary(word(i)) {
            after.push_str(word(i));
        } else if word(i) == "prove" && word(i + 1) == "!" {
            if i == 0 || !boundary(word(i - 1)) || word(i + 3) != ";" {
                return Err(invalid("expected standalone prove! { ... };"));
            }
            let term = proposition(code, tokens.get(i + 2))?;
            proofs.push(
                Node::new("RattleProof")
                    .with("after", std::mem::take(&mut after))
                    .with("term", term),
            );
            erase(body.start + tokens[i].start, body.start + tokens[i + 3].end);
            i += 3;
        }
        i += 1;
    }
    if !proofs.is_empty() {
        declaration.set("proofs", proofs);
    }
    Ok(())
}

fn write_proofs(code: &str, node: &Node, output: &mut String) -> Result<(), GrammarError> {
    let mut marks = top_level(code, true)?
        .into_iter()
        .filter(|t| boundary(t.word));
    let mut cursor = 0;
    let mut end = 0;
    let mut depth = 0usize;
    for proof in node.nodes("proofs") {
        for expected in proof.str("after").unwrap_or_default().chars() {
            let mark = marks
                .next()
                .filter(|m| m.word.starts_with(expected))
                .ok_or_else(|| invalid("proof position changed during emission"))?;
            match expected {
                '{' => depth += 1,
                '}' => depth = depth.saturating_sub(1),
                _ => {}
            }
            end = mark.end;
        }
        if depth == 0 {
            return Err(invalid("proof outside function body"));
        }
        output.push_str(&code[cursor..end]);
        write!(
            output,
            "\n{}prove! {{ {} }};",
            "    ".repeat(depth),
            proof.str("term").unwrap_or_default()
        )
        .unwrap();
        cursor = end;
    }
    output.push_str(&code[cursor..]);
    Ok(())
}

pub(super) fn identifier(word: &str) -> Result<&str, GrammarError> {
    static IDENT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^[A-Za-z_][A-Za-z_0-9]*$").unwrap());
    if !IDENT.is_match(word) {
        return Err(invalid("expected identifier"));
    }
    Ok(word)
}

fn token<'a>(tokens: &[Token<'a>], i: usize) -> &'a str {
    tokens.get(i).map_or("", |t| t.word)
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
fn borrow_mode(tokens: &[Token<'_>], pos: &mut usize) -> Result<&'static str, GrammarError> {
    *pos += 1; // &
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

fn borrow_prefix(mode: &str) -> Result<&'static str, GrammarError> {
    match mode {
        "&" => Ok("&"),
        "&mut" => Ok("&mut "),
        "&pin mut" => Ok("&pin mut "),
        "&pin const" => Ok("&pin const "),
        _ => Err(invalid("unknown borrow mode")),
    }
}

fn read_type(tokens: &[Token<'_>], pos: &mut usize, depth: usize) -> Result<Node, GrammarError> {
    if depth >= 64 {
        return Err(invalid("type nesting limit"));
    }
    if token(tokens, *pos) == "&" {
        let mode = borrow_mode(tokens, pos)?;
        return Ok(Node::new("RattleReferenceType")
            .with("mode", mode)
            .with("element", read_type(tokens, pos, depth + 1)?));
    }
    if token(tokens, *pos) == "[" {
        *pos += 1;
        let element = read_type(tokens, pos, depth + 1)?;
        if token(tokens, *pos) == "]" {
            *pos += 1;
            return Ok(Node::new("RattleSliceType").with("element", element));
        }
        let size = token(tokens, *pos + 1);
        if token(tokens, *pos) != ";"
            || size.is_empty()
            || !size.bytes().all(|b| b.is_ascii_digit())
            || token(tokens, *pos + 2) != "]"
        {
            return Err(invalid("expected fixed array length"));
        }
        *pos += 3;
        return Ok(Node::new("RattleArrayType")
            .with("element", element)
            .with("size", size));
    }
    let name = qualified_name(tokens, pos)?;
    let arguments = type_list(tokens, pos, |i| {
        if token(tokens, *i + 1) != "=" {
            return read_type(tokens, i, depth + 1);
        }
        let name = identifier(token(tokens, *i))?;
        *i += 2;
        Ok(Node::new("RattleTypeBinding")
            .with("name", name)
            .with("value", read_type(tokens, i, depth + 1)?))
    })?;
    Ok(Node::new("RattleNamedType")
        .with("name", name)
        .with("arguments", arguments))
}

fn qualified_name(tokens: &[Token<'_>], pos: &mut usize) -> Result<String, GrammarError> {
    let mut name = identifier(token(tokens, *pos))?.to_owned();
    *pos += 1;
    while token(tokens, *pos) == ":" {
        if token(tokens, *pos + 1) != ":" {
            return Err(invalid("expected qualified type"));
        }
        name.push_str("::");
        name.push_str(identifier(token(tokens, *pos + 2))?);
        *pos += 3;
    }
    Ok(name)
}

fn type_text(node: &Node) -> Result<String, GrammarError> {
    match node.kind.as_str() {
        "RattleArrayType" | "RattleSliceType" | "RattleReferenceType" => {
            let element = type_text(
                node.node("element")
                    .ok_or_else(|| invalid("missing element type"))?,
            )?;
            Ok(match node.kind.as_str() {
                "RattleReferenceType" => format!(
                    "{}{element}",
                    borrow_prefix(node.str("mode").unwrap_or_default())?
                ),
                "RattleSliceType" => format!("[{element}]"),
                _ => format!("[{element}; {}]", node.str("size").unwrap_or_default()),
            })
        }
        "RattleTypeBinding" => {
            let name = node
                .str("name")
                .ok_or_else(|| invalid("missing associated type"))?;
            let value = type_text(
                node.node("value")
                    .ok_or_else(|| invalid("missing associated type value"))?,
            )?;
            Ok(format!("{name} = {value}"))
        }
        "RattleNamedType" => {
            let args = node
                .nodes("arguments")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?;
            let name = node.str("name").unwrap_or_default();
            Ok(if args.is_empty() {
                name.to_owned()
            } else {
                format!("{name}<{}>", args.join(", "))
            })
        }
        _ => Err(invalid("unexpected field type")),
    }
}

fn type_parameters(tokens: &[Token<'_>], index: &mut usize) -> Result<Vec<Node>, GrammarError> {
    let mut seen = HashSet::new();
    type_list(tokens, index, |i| {
        let name = identifier(token(tokens, *i))?;
        if !seen.insert(name) {
            return Err(invalid("duplicate type parameter"));
        }
        *i += 1;
        let mut parameter = Node::new("RattleTypeParameter").with("name", name);
        if token(tokens, *i) == ":" {
            let mut bounds = Vec::new();
            loop {
                *i += 1;
                let mode = if token(tokens, *i) == "?" {
                    *i += 1;
                    "relaxed"
                } else {
                    "required"
                };
                let ty = read_type(tokens, i, 0)?;
                if !ty.is("RattleNamedType") {
                    return Err(invalid("expected trait name"));
                }
                bounds.push(
                    Node::new("RattleTraitBound")
                        .with("mode", mode)
                        .with("traitType", ty),
                );
                if token(tokens, *i) != "+" {
                    break;
                }
            }
            parameter.set("bounds", bounds);
        }
        Ok(parameter)
    })
}

fn runtime_field(
    tokens: &[Token<'_>],
    pos: &mut usize,
    name: &str,
    keyword: &str,
) -> Result<Node, GrammarError> {
    let node = Node::new("RattleField")
        .with("name", name)
        .with("visibility", if keyword == "pub" { "pub" } else { "" });
    let ty = read_type(tokens, pos, 0)?;
    Ok(
        if ty.is("RattleNamedType") && ty.nodes("arguments").is_empty() {
            node.with("spelling", ty.str("name").unwrap_or_default())
        } else {
            node.with("fieldType", ty)
        },
    )
}

fn tuple_fields(tokens: &[Token<'_>], pos: &mut usize) -> Result<Vec<Node>, GrammarError> {
    *pos += 1;
    let mut fields = Vec::new();
    while token(tokens, *pos) != ")" {
        let keyword = token(tokens, *pos);
        if keyword == "pub" {
            *pos += 1;
        }
        fields.push(runtime_field(
            tokens,
            pos,
            &fields.len().to_string(),
            keyword,
        )?);
        if token(tokens, *pos) != ")" {
            expect(tokens, pos, ",")?;
        }
    }
    *pos += 1;
    Ok(fields)
}

// Keep ghost fields attached to their type, separate from runtime storage.
fn structure(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<Option<(Node, usize)>, GrammarError> {
    let mut index = pos + 2;
    let parameters = type_parameters(tokens, &mut index)?;
    let Some(body) = tokens
        .get(index)
        .filter(|t| matches!(t.word, "{" | "(" | ";"))
    else {
        return Ok(None);
    };
    let mut node = Node::new("RattleStruct")
        .with("parameters", parameters)
        .with("name", identifier(tokens[pos + 1].word)?)
        .with("attributes", source[start..tokens[pos].start].trim());
    let fields = match body.word {
        ";" => {
            node.set("shape", "unit");
            Vec::new()
        }
        "(" => {
            node.set("shape", "tuple");
            let fields = tuple_fields(tokens, &mut index)?;
            if token(tokens, index) != ";" {
                return Err(invalid("expected semicolon after tuple struct"));
            }
            fields
        }
        _ => named_fields(&source[body.start + 1..body.end - 1])?,
    };
    Ok(Some((node.with("fields", fields), index)))
}

fn named_fields(code: &str) -> Result<Vec<Node>, GrammarError> {
    let members = top_level(code, false)?;
    let word = |i| members.get(i).map_or("", |t: &Token<'_>| t.word);
    let mut names = HashSet::new();
    let mut fields = Vec::new();
    let mut i = 0;
    while i < members.len() {
        let keyword = word(i);
        if matches!(keyword, "pub" | "ghost") {
            i += 1;
        }
        let field = identifier(word(i))?;
        if !names.insert(field) || word(i + 1) != ":" {
            return Err(invalid("duplicate or malformed struct field"));
        }
        i += 2;
        let node = if keyword == "ghost" {
            let term = proposition(code, members.get(i))?;
            i += 1;
            Node::new("RattleGhostField")
                .with("name", field)
                .with("term", term)
        } else {
            runtime_field(&members, &mut i, field, keyword)?
        };
        fields.push(node);
        if i < members.len() && word(i) != "," {
            return Err(invalid("expected comma between fields"));
        }
        i += 1;
    }
    Ok(fields)
}

fn write_bound(bound: &Node) -> Result<String, GrammarError> {
    let ty = bound
        .node("traitType")
        .filter(|t| t.is("RattleNamedType"))
        .ok_or_else(|| invalid("expected trait bound"))?;
    let prefix = match (bound.kind.as_str(), bound.str("mode")) {
        ("RattleTraitBound", Some("relaxed")) => "?",
        ("RattleTraitBound", Some("required")) => "",
        _ => return Err(invalid("expected trait bound")),
    };
    Ok(format!("{prefix}{}", type_text(ty)?))
}

fn write_parameters(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    let key = if node.is("RattleMethod") || node.is("RattleRoutine") {
        "typeParameters"
    } else {
        "parameters"
    };
    let mut params = Vec::new();
    for param in node.nodes(key) {
        let name = param.str("name").unwrap_or_default();
        let bounds = param
            .nodes("bounds")
            .into_iter()
            .map(write_bound)
            .collect::<Result<Vec<_>, _>>()?;
        params.push(if bounds.is_empty() {
            name.to_owned()
        } else {
            format!("{name}: {}", bounds.join(" + "))
        });
    }
    if !params.is_empty() {
        write!(output, "<{}>", params.join(", ")).unwrap();
    }
    Ok(())
}

fn write_field(field: &Node, name: Option<&str>, output: &mut String) -> Result<(), GrammarError> {
    if field.str("visibility") == Some("pub") {
        output.push_str("pub ");
    }
    if let Some(key) = name {
        write!(output, "{key}: ").unwrap();
    }
    if let Some(ty) = field.node("fieldType") {
        output.push_str(&type_text(ty)?);
    } else {
        output.push_str(field.str("spelling").unwrap_or_default());
    }
    Ok(())
}

fn write_structure(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    write!(output, "struct {}", node.str("name").unwrap_or_default()).unwrap();
    write_parameters(node, output)?;
    let fields = node.nodes("fields");
    match node.str("shape") {
        Some("unit") if fields.is_empty() => {
            output.push_str(";\n");
            return Ok(());
        }
        Some("tuple") => {
            output.push('(');
            for (i, field) in fields.into_iter().enumerate() {
                if !field.is("RattleField") || field.str("name") != Some(i.to_string().as_str()) {
                    return Err(invalid("unexpected positional field"));
                }
                if i > 0 {
                    output.push_str(", ");
                }
                write_field(field, None, output)?;
            }
            output.push_str(");\n");
            return Ok(());
        }
        Some(_) => return Err(invalid("unexpected struct shape")),
        None => {}
    }
    output.push_str(" {\n");
    for field in fields {
        let name = field.str("name").unwrap_or_default();
        match field.kind.as_str() {
            "RattleGhostField" => writeln!(
                output,
                "    ghost {name}: {{ {} }},",
                field.str("term").unwrap_or_default()
            )
            .unwrap(),
            "RattleField" => {
                output.push_str("    ");
                write_field(field, Some(name), output)?;
                output.push_str(",\n");
            }
            _ => return Err(invalid("unexpected struct field")),
        }
    }
    output.push_str("}\n");
    Ok(())
}

fn after_attributes(tokens: &[Token<'_>], mut pos: usize) -> Result<usize, GrammarError> {
    let word = |i| token(tokens, i);
    while word(pos) == "#" && word(pos + 1) == "[" {
        pos += 2;
        while pos < tokens.len() && word(pos) != "]" {
            pos += 1;
        }
        if pos == tokens.len() {
            return Err(invalid("unclosed attribute"));
        }
        pos += 1;
    }
    if word(pos) == "pub" {
        pos += 1;
    }
    Ok(pos)
}

fn expect(tokens: &[Token<'_>], pos: &mut usize, word: &str) -> Result<(), GrammarError> {
    if token(tokens, *pos) != word {
        return Err(invalid(&format!("expected {word}")));
    }
    *pos += 1;
    Ok(())
}

// Inner attributes set defaults across items, including unannotated routines.
fn crate_attribute(tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    *pos += 2;
    expect(tokens, pos, "[")?;
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    let mut arguments = Vec::new();
    if token(tokens, *pos) == "(" {
        *pos += 1;
        loop {
            let value = token(tokens, *pos);
            if !value.starts_with('"') || value.len() == 1 {
                identifier(value)?;
            }
            arguments.push(value.to_owned());
            *pos += 1;
            if token(tokens, *pos) != "," {
                break;
            }
            *pos += 1;
        }
        expect(tokens, pos, ")")?;
    }
    expect(tokens, pos, "]")?;
    Ok(Node::new("RattleCrateAttribute")
        .with("name", name)
        .with("arguments", arguments))
}

// Keep the exact doc-comment markers with items removed from executable input.
fn attach_leading(node: &mut Node, token: &Token<'_>) -> usize {
    let Some(&(start, _)) = token.leading.first() else {
        return token.start;
    };
    let comments = token
        .leading
        .iter()
        .map(|&(_, word)| {
            if word.starts_with("/*") {
                Node::new("Comment")
                    .with("text", &word[2..word.len() - 2])
                    .with("block", true)
            } else {
                Node::new("Comment").with("text", &word[2..])
            }
        })
        .collect::<Vec<_>>();
    node.set("leadingComments", comments);
    start
}

fn write_leading(node: &Node, output: &mut String) {
    for comment in node.nodes("leadingComments") {
        let text = comment.str("text").unwrap_or_default();
        if comment.flag("block") == Some(true) {
            writeln!(output, "/*{text}*/").unwrap();
        } else {
            writeln!(output, "//{text}").unwrap();
        }
    }
}

fn has_native_calls(source: &str, definitions: &[(usize, usize)]) -> Result<bool, GrammarError> {
    if !source.contains('!') && !source.contains('<') {
        return Ok(false);
    }
    let mut tokens = top_level(source, true)?;
    tokens.retain(|t| {
        !definitions
            .iter()
            .any(|&(start, end)| t.start >= start && t.start < end)
    });
    Ok((0..tokens.len()).any(|i| macros::native(&tokens, i))
        || tokens.windows(7).any(|part| {
            part[0].word == "<"
                && part[1].word == "["
                && part[3].word == "]"
                && part[4].word == ">"
                && part[5].word == ":"
                && part[6].word == ":"
        }))
}

fn read_item(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
    depth: usize,
) -> Result<Option<(Node, usize)>, GrammarError> {
    match token(tokens, pos) {
        "struct" => structure(source, tokens, pos, start),
        "trait" | "impl" => associated::read(source, tokens, pos, start).map(Some),
        "mod" if token(tokens, pos + 2) == "{" => {
            let body = &tokens[pos + 2];
            let code = &source[body.start + 1..body.end - 1];
            let module = read_module(code, depth)?
                .with("name", identifier(token(tokens, pos + 1))?)
                .with("attributes", source[start..tokens[pos].start].trim());
            Ok(Some((module, pos + 2)))
        }
        _ => macros::read(source, tokens, pos, start),
    }
}

fn read_module(code: &str, depth: usize) -> Result<Node, GrammarError> {
    if depth >= 32 {
        return Err(invalid("module nesting limit"));
    }
    let tokens = top_level(code, false)?;
    let mut pos = 0;
    let mut attrs = Vec::new();
    while token(&tokens, pos) == "#" && token(&tokens, pos + 1) == "!" {
        let first = &tokens[pos];
        let mut attr = crate_attribute(&tokens, &mut pos)?;
        attach_leading(&mut attr, first);
        attrs.push(attr);
    }
    let mut members = Vec::new();
    while pos < tokens.len() {
        let first = &tokens[pos];
        let i = after_attributes(&tokens, pos)?;
        let mut member =
            if let Some((item, end)) = read_item(code, &tokens, i, first.start, depth + 1)? {
                pos = end + 1;
                item
            } else {
                associated::method(code, &tokens, &mut pos, false)?
            };
        if member.str("receiver").is_some_and(|s| !s.is_empty()) {
            return Err(invalid("receiver outside impl or trait"));
        }
        attach_leading(&mut member, first);
        members.push(member);
    }
    Ok(Node::new("RattleModule")
        .with("crateAttributes", attrs)
        .with("members", members))
}

pub(crate) fn read(
    source: &str,
    syntax: &super::languages::Syntax,
) -> Result<Option<(String, Node)>, GrammarError> {
    if !present(source, syntax.id) {
        return Ok(None);
    }
    // The runtime reader needs the complete verified helper including its
    // cfg attributes. Keep those out of the contract declarations.
    let helpers = super::runtime_operations::prepare_source(source, syntax, &[]);
    let mut tokens = top_level(source, false)?;
    tokens.retain(|t| {
        !helpers
            .definitions
            .iter()
            .any(|&(start, end)| t.start >= start && t.start < end)
    });
    let word = |index| tokens.get(index).map_or("", |t: &Token<'_>| t.word);
    let mut ghosts = Vec::new();
    let mut structures = Vec::new();
    let mut routines = Vec::new();
    let mut code = String::new();
    let mut cursor = 0;
    let mut erase = |start: usize, end: usize| {
        code.push_str(&source[cursor..start]);
        code.extend(
            source[start..end]
                .chars()
                .map(|c| if c == '\n' { c } else { ' ' }),
        );
        cursor = end;
    };
    let mut pos = 0;
    let mut contracts = Node::new("RattleContracts");
    // The import writer handles external modules. Inline modules retain
    // their leading comments on the individual structure instead.
    let head = usize::from(word(0) == "pub");
    if let Some(first) = tokens.first()
        && !first.leading.is_empty()
        && (word(head) == "use" || (word(head) == "mod" && word(head + 2) == ";"))
    {
        erase(attach_leading(&mut contracts, first), first.start);
    }
    let mut crate_attributes = Vec::new();
    while word(pos) == "#" && word(pos + 1) == "!" {
        let first = &tokens[pos];
        let mut attr = crate_attribute(&tokens, &mut pos)?;
        erase(attach_leading(&mut attr, first), tokens[pos - 1].end);
        crate_attributes.push(attr);
    }
    while pos < tokens.len() {
        let start = tokens[pos].start;
        if word(pos) == "#" && word(pos + 1) == "!" {
            return Err(invalid("crate attributes must precede items"));
        }
        if word(pos) == "ghost" && word(pos + 1) == "{" {
            let mut ghost =
                Node::new("RattleImport").with("term", proposition(source, tokens.get(pos + 1))?);
            if word(pos + 2) != ";" {
                return Err(invalid("expected semicolon after ghost import"));
            }
            erase(
                attach_leading(&mut ghost, &tokens[pos]),
                tokens[pos + 2].end,
            );
            ghosts.push(ghost);
            pos += 3;
            continue;
        }
        let first = pos;
        pos = after_attributes(&tokens, pos)?;
        let item = read_item(source, &tokens, pos, start, 0)?;
        if let Some((mut node, index)) = item {
            erase(attach_leading(&mut node, &tokens[first]), tokens[index].end);
            structures.push(node);
            pos = index + 1;
            continue;
        }
        if word(pos) != "fn" {
            if first != pos && !matches!(word(pos), "struct" | "use" | "mod") {
                return Err(invalid("expected function"));
            }
            pos += 1;
            continue;
        }
        let (mut declaration, params_end, header_end, index) =
            routine(source, &tokens, pos, start)?;
        if first != pos {
            erase(start, tokens[pos].start);
        }
        if !declaration.nodes("typeParameters").is_empty() {
            erase(tokens[pos + 2].start, params_end);
        }
        if !declaration.nodes("conditions").is_empty() {
            erase(header_end, tokens[index].start);
        }
        read_proofs(source, &tokens[index], &mut declaration, &mut erase)?;
        routines.push(declaration);
        pos = index + 1;
    }
    // Module-only libraries have no main, even in the absence of clauses.
    let module_root = !routines.iter().any(|f| f.str("name") == Some("main"))
        && tokens.windows(2).any(|pair| {
            (pair[0].word == "mod" && pair[1].word != "common_library")
                || (pair[0].word == "pub" && pair[1].word == "use")
        });
    if !ghosts.is_empty()
        || cursor > 0
        || module_root
        || has_native_calls(source, &helpers.definitions)?
    {
        code.push_str(&source[cursor..]);
        return Ok(Some((
            code,
            contracts
                .with("crateAttributes", crate_attributes)
                .with("ghosts", ghosts)
                .with("structures", structures)
                .with("routines", routines),
        )));
    }
    Ok(None)
}

pub(crate) fn require(meta: &Node, target: &str) -> Result<(), GrammarError> {
    if meta.node("rattle").is_some() && target != "rattle" {
        return Err(invalid(&format!(
            "cannot preserve AnTT obligations or native Rattle syntax in {target}"
        )));
    }
    Ok(())
}

fn write_conditions(conditions: &[&Node], indent: &str, output: &mut String) {
    for clause in conditions {
        write!(
            output,
            "\n{indent}{}",
            clause.str("keyword").unwrap_or_default()
        )
        .unwrap();
        if clause.flag("starred") == Some(true) {
            output.push('*');
        }
        if let Some(name) = clause.str("binder").filter(|s| !s.is_empty()) {
            write!(output, " {name}").unwrap();
        }
        if clause.str("keyword") == Some("ghost") {
            output.push(':');
        }
        write!(output, " {{ {} }}", clause.str("term").unwrap_or_default()).unwrap();
    }
}

fn remove_empty_main(output: &mut String) {
    static EMPTY_MAIN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(?:^|\n+)fn main\(\) \{\s*\}\s*$").unwrap());
    if let Some(suffix) = EMPTY_MAIN.find(output) {
        output.truncate(suffix.start());
        if !output.is_empty() {
            output.push('\n');
        }
    }
}

fn write_attrs(contracts: &Node, output: &mut String) {
    for attr in contracts.nodes("crateAttributes") {
        write_leading(attr, output);
        write!(output, "#![{}", attr.str("name").unwrap_or_default()).unwrap();
        let args = attr.texts("arguments");
        if !args.is_empty() {
            write!(output, "({})", args.join(", ")).unwrap();
        }
        output.push_str("]\n");
    }
}

fn write_item(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    write_leading(node, output);
    match node.kind.as_str() {
        "RattleStruct" => write_structure(node, output),
        "RattleMacro" | "RattleMacroItem" => macros::write(node, output),
        "RattleMethod" => associated::write_member(node, false, output),
        "RattleModule" => {
            if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
                write!(output, "{attrs} ").unwrap();
            }
            writeln!(output, "mod {} {{", node.str("name").unwrap_or_default()).unwrap();
            write_attrs(node, output);
            for member in node.nodes("members") {
                write_item(member, output)?;
            }
            output.push_str("}\n");
            Ok(())
        }
        _ => associated::write(node, output),
    }
}

pub(crate) fn write(text: String, meta: &Node, native: bool) -> Result<String, GrammarError> {
    let mut output = String::new();
    if let Some(contracts) = meta.node("rattle") {
        write_leading(contracts, &mut output);
        write_attrs(contracts, &mut output);
    }
    if native {
        for item in meta.texts("imports") {
            let declaration = item.strip_prefix("pub ").unwrap_or(&item);
            if declaration.starts_with("use ") || declaration.starts_with("mod ") {
                writeln!(output, "{item};").unwrap();
            }
        }
    }
    let Some(contracts) = meta.node("rattle") else {
        output.push_str(&text);
        if native && meta.flag("rattleLibrary") == Some(true) {
            remove_empty_main(&mut output);
        }
        return Ok(output);
    };
    let mut remaining: HashMap<_, _> = contracts
        .nodes("routines")
        .into_iter()
        .filter_map(|n| Some((n.str("name")?, n)))
        .collect();
    let main = remaining.contains_key("main");
    for import in contracts.nodes("ghosts") {
        write_leading(import, &mut output);
        writeln!(
            output,
            "ghost {{ {} }};",
            import.str("term").unwrap_or_default()
        )
        .unwrap();
    }
    for node in contracts.nodes("structures") {
        write_item(node, &mut output)?;
    }
    let tokens = top_level(&text, false)?;
    let mut cursor = 0;
    for (pos, token) in tokens.iter().enumerate() {
        if token.word != "fn" {
            continue;
        }
        let Some(node) = tokens
            .get(pos + 1)
            .and_then(|name| remaining.remove(name.word))
        else {
            continue;
        };
        let (_, _, _, index) = routine(&text, &tokens, pos, token.start)?;
        let header = checked_header(&text, &tokens[pos..index], node)?;
        output.push_str(&text[cursor..token.start]);
        if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
            write!(output, "{attrs} ").unwrap();
        }
        cursor = tokens[index].start;
        output.push_str(&header);
        let conditions = node.nodes("conditions");
        write_conditions(&conditions, "    ", &mut output);
        output.push(if conditions.is_empty() { ' ' } else { '\n' });
        if !node.nodes("locals").is_empty() {
            let code = write_locals(&text[cursor..tokens[index].end], node)?;
            write_proofs(&code, node, &mut output)?;
            cursor = tokens[index].end;
        } else if !node.nodes("proofs").is_empty() {
            write_proofs(&text[cursor..tokens[index].end], node, &mut output)?;
            cursor = tokens[index].end;
        }
    }
    if !remaining.is_empty() {
        return Err(invalid("routine renamed or removed during emission"));
    }
    output.push_str(&text[cursor..]);
    if !main {
        remove_empty_main(&mut output);
    }
    Ok(output)
}
