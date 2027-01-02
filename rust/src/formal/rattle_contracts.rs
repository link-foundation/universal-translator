//! Retain AnTT propositions as proof obligations, separate from runtime code.
mod associated;
mod macros;
pub(crate) use macros::{positioned, standalone_macros};
mod places;
pub(super) use macros::{
    closure_clause, macro_invocation, macro_text, macro_values, outer_attributes, read_local,
    write_local,
};
mod patterns;
pub(super) use patterns::{pattern_text, read_pattern};
mod types;
use types::{
    borrow_mode, borrow_prefix, qualified_name, read_type, read_where, type_parameters,
    write_parameters, write_where,
};
pub(super) use types::{
    call_types, closure_parameters, closure_signature, closure_write, labelled, projected_value,
    qualified_block, type_annotation, type_text,
};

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

static TUPLE_FIELD: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"\.\s*[0-9]").unwrap());
static TYPED_NUMBER: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"\b[0-9][0-9xobA-Fa-f_]*(?:[iu](?:8|16|32|64|128|size)|f(?:32|64))\b").unwrap()
});

pub(crate) fn present(source: &str, language: &str) -> bool {
    static CONTRACT: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"(?:^|\n)\s*/[/*][!/*]|[=(\[,{};]\s*\{|(?:->|:)\s*\(|::\s*<|>\s*::|\b[A-Z]\w*\s*\{|\bfn\s+[A-Za-z_]\w*\s*(?:<|\(\s*(?:[\[(]|&|(?:ref|pin)\s+\w|\w+\s*(?:[(@]|::)))|\bfn\s+[^{};]+;|!\s*[(\[{]|\br#[A-Za-z_]|&\s*(?:pin|raw)\s+(?:mut|const)\b|\bmatch\b|\bloop\s*\{|(?:[=(\[,]|\breturn)\s*if\b|'\w+\s*:\s*(?:(?:loop|while|for)\b|\{)|\blet\s+_\s*[:=]|\b(?:for|let)\b\s*(?:&\s*)?(?:[\[(]|\w+\s*(?:[({@]|::))|\]\s*\[|\b[bc](?:r#*)?["']|[(,]\s*mut\s+\w|\bin\s*\.\.|\.\.\s*\{|\bfor\s+["']|#\s*!?\s*\[|\b(?:use|pub|final|safe|asm|async|unsafe|macro_rules|extern|mod|struct|union\s+\w+|enum|type|static|const|trait|impl|where|prove|ghost|logic\s+\w+|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b"#).unwrap()
    });
    language == "rattle"
        && (source.trim_start_matches('\u{feff}').starts_with("#!") || source.contains(['|', '?']) || source.contains("Result") || CONTRACT.is_match(source)
            || TUPLE_FIELD.is_match(source)
            || TYPED_NUMBER.is_match(source)
            || macros::comment_file(source))
        // The query reader owns collect::<Vec<_>>() in standalone projections.
        && crate::meta::scalar_selections::read(source, language, None).is_none()
}

pub(super) fn annotation(name: &str) -> Option<String> {
    let tokens = top_level(name, false).ok()?;
    let mut pos = 0;
    let ty = read_type(&tokens, &mut pos, 0).ok()?;
    if pos != tokens.len() {
        return None;
    }
    type_text(&ty).ok()
}

pub(super) fn tuple_index(field: &str) -> bool {
    !field.is_empty()
        && (field == "0" || !field.starts_with('0'))
        && field.bytes().all(|c| c.is_ascii_digit())
}

fn invalid(reason: &str) -> GrammarError {
    GrammarError::new(format!("Rattle contract: {reason}"))
}

struct Token<'a> {
    group: Option<&'a str>,
    word: &'a str,
    integer_suffix: Option<&'static str>,
    character: Option<char>,
    start: usize,
    end: usize,
    leading: Vec<(usize, &'a str)>,
}

// Treat each balanced group as one token, preserving the original AnTT text.
fn top_level(source: &str, body: bool) -> Result<Vec<Token<'_>>, GrammarError> {
    let mut tokens: Vec<Token<'_>> = Vec::new();
    let mut leading = Vec::new();
    let mut depth = 0;
    for m in macros::source_tokens(source, false) {
        if m.unclosed {
            return Err(invalid("unclosed block comment"));
        }
        let word = m.word;
        if word.starts_with("//") || word.starts_with("/*") {
            if depth == 0 {
                leading.push((m.start, word));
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
                group: None,
                word,
                integer_suffix: None,
                character: None,
                start: m.start,
                end: m.end,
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
                let block = tokens.last_mut().unwrap();
                block.end = m.end;
                block.group = Some(&source[block.start..block.end]);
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
    let term = &source[token.start + 1..token.end - 1];
    if macros::comment_file(term) || macros::empty_proof(term) {
        return Err(invalid("empty AnTT proposition"));
    }
    Ok(if term.contains('\n') {
        term
    } else {
        term.trim()
    })
}

// Multi-line AnTT blocks use layout, including the first line's indent.
pub(super) fn braced_term(term: &str) -> String {
    if term.contains('\n') {
        format!("{{{term}}}")
    } else {
        format!("{{ {term} }}")
    }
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

pub(super) fn proof_statement(p: &mut crate::formal::parser::Parser) -> Result<Node, GrammarError> {
    let code = p.next_value()?;
    let tokens = top_level(&code, false)?;
    let term = proposition(&code, tokens.get(2))?;
    p.skip_newlines();
    p.expect(";")?;
    Ok(Node::new("RattleProof")
        .with("after", "")
        .with("term", term))
}

pub(super) fn closure_conditions(
    p: &mut crate::formal::parser::Parser,
) -> Result<Vec<Node>, GrammarError> {
    let mut clauses = Vec::new();
    while p.kind(0) == crate::formal::lexer::TokenType::RattleClause {
        let code = p.next_value()?;
        let tokens = top_level(&code, false)?;
        clauses.extend(conditions(&code, &tokens, &mut 0)?);
        p.skip_newlines();
    }
    Ok(clauses)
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
        let start = index;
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
        let mut clause = Node::new("RattleClause")
            .with("keyword", keyword)
            .with("starred", starred)
            .with("binder", binder)
            .with("term", proposition(source, tokens.get(index))?);
        attach_leading(&mut clause, &tokens[start]);
        conditions.push(clause);
        index += 1;
    }
    *pos = index;
    Ok(conditions)
}

pub(super) fn cast_kind(target: &str, next: &str, native_method: bool) -> Option<&'static str> {
    match target {
        "[" => Some("RattleArrayCast"),
        "fn" | "unsafe" | "for" => Some("RattleFunctionCast"),
        "*" | "&" => Some("RattlePointerCast"),
        _ if next == "<" && cast_type(target).is_none() => Some("RattlePointerCast"),
        _ if target == "char"
            || (native_method && target.starts_with(|c: char| c.is_ascii_uppercase())) =>
        {
            Some("RattleNamedCast")
        }
        _ => None,
    }
}

pub(super) fn entry_result(path: &str) -> bool {
    let name = path.strip_prefix("std::").unwrap_or(path);
    ["io::Result<", "result::Result<", "Result<"]
        .iter()
        .any(|prefix| {
            name.strip_prefix(*prefix)
                .is_some_and(|rest| rest.len() > 1 && rest.ends_with('>'))
        })
}

fn check_entry_alias(contracts: &Node, path: &str) -> Result<(), GrammarError> {
    let targets: HashMap<_, _> = contracts
        .nodes("structures")
        .into_iter()
        .filter(|item| item.is("RattleTypeAlias") && item.nodes("parameters").is_empty())
        .filter_map(|item| Some((item.str("name")?, item.node("value")?)))
        .collect();
    let mut name = path.replace(' ', "");
    // Cycles can even shadow a built-in entry type such as ExitCode.
    for _ in 0..targets.len() {
        let Some(target) = targets.get(name.as_str()) else {
            break;
        };
        name = type_text(target)?.replace(' ', "");
    }
    if targets.contains_key(name.as_str()) {
        return Err(invalid("Rattle main must return u8, ExitCode or Result"));
    }
    if matches!(
        name.as_str(),
        "u8" | "!" | "ExitCode" | "std::process::ExitCode"
    ) || entry_result(&name)
    {
        Ok(())
    } else {
        Err(invalid("Rattle main must return u8, ExitCode or Result"))
    }
}

// The syntax descriptions are constants shared by every translation.
// Keep alias names in the current unit, including when a parse decorator
// supplies the tree. Native method bodies have their own type scope.
pub(crate) fn check_aliases(
    program: &Node,
    aliases: &HashSet<&str>,
    contracts: &Node,
) -> Result<(), GrammarError> {
    let mut result = Ok(());
    crate::meta::walk(program, |node| {
        if node.is("Function")
            && node.str("name") == Some("main")
            && let Some(path) = node
                .str("returnType")
                .and_then(|ty| ty.strip_prefix("source:"))
            && let Err(error) = check_entry_alias(contracts, path)
        {
            result = Err(error);
        }
        if node.is("RattleNamedCast")
            && let Some(name) = node.node("annotation").and_then(|ty| ty.str("name"))
            && name != "char"
            && !aliases.contains(name)
        {
            result = Err(invalid("Unsupported Rattle conversion"));
        }
    });
    result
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
    let original = node.str("signature").unwrap_or_default();
    if original != signature && signature_key(original) != signature_key(&signature) {
        if std::env::var("UT_RATTLE_TRACE").as_deref() == Ok("1") {
            eprintln!(
                "Rattle signature {:?} emitted {header}",
                node.str("signature")
            );
        }
        return Err(invalid("signature changed during emission"));
    }
    Ok(header)
}

// Ignore separators in decimal extents and optional commas in tuples
// with several elements. A one-element tuple must retain its comma.
fn signature_key(signature: &str) -> String {
    let mut key = String::new();
    let mut commas = Vec::new();
    for part in macros::source_tokens(signature, false) {
        let word = part.word;
        match word {
            // A single fn(T,) parameter permits a trailing comma. A tuple (T,) requires it.
            "(" if key.ends_with("fn") => commas.push(1),
            "(" | "[" | "<" => commas.push(0),
            "," => {
                if let Some(count) = commas.last_mut() {
                    *count += 1;
                }
            }
            ")" if commas.pop().unwrap_or(0) > 1 && key.ends_with(',') => {
                key.pop();
            }
            "]" | ">" if !key.ends_with('-') => {
                commas.pop();
            }
            _ => (),
        }
        if key.ends_with(';')
            && word.as_bytes()[0].is_ascii_digit()
            && word.bytes().all(|b| b.is_ascii_digit() || b == b'_')
        {
            key.push_str(&word.replace('_', ""));
        } else {
            key.push_str(word);
        }
    }
    key
}

// A call from outside its body can identify a library helper named main.
fn library_main(tokens: &[Token<'_>], close: usize, body: usize) -> Result<bool, GrammarError> {
    if token(tokens, close + 1) != "-"
        || matches!(
            token(tokens, close + 3),
            "u8" | "ExitCode" | "Result" | "std"
        )
    {
        return Ok(false);
    }
    for (i, item) in tokens.iter().enumerate() {
        if i != body
            && let Some(group) = item.group
            && top_level(group, true)?.windows(3).any(|w| {
                w[1].word == "main" && w[2].word == "(" && !matches!(w[0].word, "fn" | "." | ":")
            })
        {
            return Ok(true);
        }
    }
    Ok(false)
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
    let generics = type_parameters(source, tokens, &mut index)?;
    let params_end = tokens[index - 1].end;
    let params_start = index;
    let (close, inputs) = types::routine_parameters(source, tokens, params_start)?;
    index = close + 1;
    let mut brackets = 0;
    while index < tokens.len()
        && (brackets != 0 || word(index) != ";")
        && !matches!(word(index), "{" | "where")
        && !types::word_pair(tokens, index, "logic")
        && !is_clause(tokens, index)
    {
        match word(index) {
            "[" => brackets += 1,
            "]" => brackets -= 1,
            _ => (),
        }
        index += 1;
    }
    let boundary = tokens
        .get(index)
        .ok_or_else(|| invalid("missing function body"))?;
    let header_end = if is_clause(tokens, index) {
        boundary.leading.first().map_or(boundary.start, |x| x.0)
    } else {
        boundary.start
    };
    let (widths, reals): (Vec<_>, Vec<_>) = numeric_slots(&tokens[params_start..index])
        .map(|t| t.word.to_owned())
        .partition(|word| integer_type(word));
    let mut declaration = Node::new("RattleRoutine");
    if !generics.is_empty() {
        declaration.set("typeParameters", generics);
    }
    read_where(tokens, &mut index, &mut declaration)?;
    let conditions = conditions(source, tokens, &mut index)?;
    let helper = name == "main"
        && ((source[start..tokens[pos].start].trim() == "pub" && inputs.trim() != "(")
            || library_main(tokens, close, index)?);
    if word(index) == ";" || helper {
        let mut reader = pos;
        let mut item = associated::method(source, tokens, &mut reader, false, tokens, None)?;
        if item.str("receiver").is_some_and(|s| !s.is_empty()) || reader != index + 1 {
            return Err(invalid("invalid function declaration"));
        }
        item.set("attributes", source[start..tokens[pos].start].trim());
        return Ok((item, params_end, header_end, reader - 1));
    }
    if word(index) != "{" {
        return Err(invalid(&format!("expected body for {name}")));
    }
    declaration = declaration
        .with("name", name)
        .with("attributes", source[start..tokens[pos].start].trim())
        .with("integerTypes", widths)
        .with("conditions", conditions);
    let mut signature = format!("fn{name}");
    write_parameters(&declaration, &mut signature)?;
    signature.push_str(inputs);
    signature.push_str(&source[tokens[close].start..header_end]);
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
) -> impl Iterator<Item = (&'b Token<'a>, usize, &'a str, bool)> {
    let word = move |i| tokens.get(i).map_or("", |t: &Token<'_>| t.word);
    tokens.iter().enumerate().filter_map(move |(i, token)| {
        if token.word != "let" || word(i + 1) == "(" {
            return None;
        }
        let index = i + if word(i + 1) == "mut" { 2 } else { 1 };
        let name = tokens.get(index)?;
        let ty = tokens.get(index + 2)?;
        if word(index + 1) == ":" && ty.word == ":" {
            return None;
        }
        let width = match word(index + 1) {
            "=" => "infer",
            ":" if integer_type(ty.word) && word(index + 3) == "=" => ty.word,
            _ => "other",
        };
        Some((name, index + 2, width, index == i + 2))
    })
}

// A macro owns its token tree. Its arguments cannot introduce a local
// or a proof at the call site. Keep the outer delimiters for positioning.
fn executable_tokens(code: &str) -> Result<Vec<Token<'_>>, GrammarError> {
    let mut tokens = top_level(code, true)?;
    let starts: HashSet<_> = tokens
        .iter()
        .enumerate()
        .filter(|(i, item)| item.word != "prove" && macros::native(&tokens, *i))
        .map(|(i, _)| tokens[i + 2].start)
        .collect();
    let mut depth = 0;
    tokens.retain(|item| {
        if depth == 0 {
            if starts.contains(&item.start) {
                depth = 1;
            }
            return true;
        }
        match item.word {
            "{" | "(" | "[" if item.group.is_none() => depth += 1,
            "}" | ")" | "]" => depth -= 1,
            _ => (),
        }
        depth == 0
    });
    Ok(tokens)
}

fn write_locals(code: &str, node: &Node) -> Result<String, GrammarError> {
    let tokens = executable_tokens(code)?;
    if std::env::var("UT_RATTLE_TRACE").as_deref() == Ok("1") {
        let locals = node
            .nodes("locals")
            .into_iter()
            .filter_map(|item| item.str("name"))
            .collect::<Vec<_>>();
        let emitted = local_slots(&tokens)
            .map(|(name, ..)| name.word)
            .collect::<Vec<_>>();
        eprintln!("Rattle locals {locals:?} emitted {emitted:?}");
    }
    let mut slots = local_slots(&tokens);
    let mut result = String::new();
    let mut cursor = 0;
    for local in node.nodes("locals") {
        let (name, type_index, width, mutable) = slots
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
        // Scalar emission can widen even an inferred Vec<u8> to Vec<i64>.
        // Restore the source binding's annotation (including its absence).
        let annotation = if let Some(ty) = local.node("fieldType") {
            Some(type_text(ty)?)
        } else {
            match local.str("width").unwrap_or_default() {
                "other" => continue,
                "infer" => None,
                original if integer_type(original) => Some(original.to_owned()),
                _ => return Err(invalid("invalid local integer width")),
            }
        };
        let end = if width == "infer" {
            name.end
        } else if token(&tokens, type_index - 1) == ":" {
            let mut pos = type_index;
            read_type(&tokens, &mut pos, 0)?;
            tokens[pos - 1].end
        } else {
            continue;
        };
        result.push_str(&code[cursor..name.end]);
        if let Some(ty) = annotation {
            write!(result, ": {ty}").unwrap();
        }
        cursor = end;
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
    let tokens = executable_tokens(code)?;
    let locals: Vec<_> = local_slots(&tokens)
        .map(|(name, mut pos, width, mutable)| {
            let mut binding = Node::new("RattleBinding")
                .with("name", name.word)
                .with("width", width)
                .with_opt("mutable", mutable.then_some(true));
            if token(&tokens, pos - 1) == ":" && width == "other" {
                binding.set("fieldType", read_type(&tokens, &mut pos, 0)?);
                if !matches!(token(&tokens, pos), "=" | ";") {
                    return Err(invalid("expected = or ;"));
                }
            }
            Ok(binding)
        })
        .collect::<Result<Vec<_>, GrammarError>>()?;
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

// Erasure preserves line numbers. Do not emit those blank lines again
// after restoring a multiline proof.
fn proof_tail(code: &str) -> &str {
    let skipped = code.len() - code.trim_start_matches('\n').len();
    &code[skipped.saturating_sub(1)..]
}

fn write_proofs(code: &str, node: &Node, output: &mut String) -> Result<(), GrammarError> {
    let mut marks = executable_tokens(code)?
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
        output.push_str(proof_tail(&code[cursor..end]));
        write!(
            output,
            "\n{}prove! {};",
            "    ".repeat(depth),
            braced_term(proof.str("term").unwrap_or_default())
        )
        .unwrap();
        cursor = end;
    }
    output.push_str(proof_tail(&code[cursor..]));
    Ok(())
}

pub(super) fn identifier(word: &str) -> Result<&str, GrammarError> {
    static IDENT: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^(?:r#)?[A-Za-z_][A-Za-z_0-9]*$").unwrap());
    if !IDENT.is_match(word) {
        return Err(invalid("expected identifier"));
    }
    Ok(word)
}

fn token<'a>(tokens: &[Token<'a>], i: usize) -> &'a str {
    tokens.get(i).map_or("", |t| t.word)
}

fn visibility(tokens: &[Token<'_>], pos: &mut usize) -> Result<String, GrammarError> {
    if token(tokens, *pos) != "pub" {
        return Ok(String::new());
    }
    *pos += 1;
    let scope = token(tokens, *pos + 1);
    // A public tuple field may itself have a tuple type.
    if token(tokens, *pos) != "("
        || !(scope == "in"
            || matches!(scope, "crate" | "self" | "super") && token(tokens, *pos + 2) == ")")
    {
        return Ok("pub".into());
    }
    *pos += 2;
    let mut path = scope.to_owned();
    if scope == "in" {
        path.push(' ');
        path.push_str(identifier(token(tokens, *pos))?);
        *pos += 1;
        while token(tokens, *pos) == ":" {
            *pos += 1;
            expect(tokens, pos, ":")?;
            path.push_str("::");
            path.push_str(identifier(token(tokens, *pos))?);
            *pos += 1;
        }
    }
    expect(tokens, pos, ")")?;
    Ok(format!("pub({path})"))
}

fn field_pin(tokens: &[Token<'_>], pos: &mut usize) -> bool {
    let pin = types::word_pair(tokens, *pos, "pin");
    *pos += usize::from(pin);
    pin
}

fn runtime_field(
    tokens: &[Token<'_>],
    pos: &mut usize,
    name: &str,
    visibility: &str,
) -> Result<Node, GrammarError> {
    let node = Node::new("RattleField")
        .with("name", name)
        .with("visibility", visibility);
    let ty = read_type(tokens, pos, 0)?;
    Ok(
        if ty.is("RattleNamedType") && ty.nodes("arguments").is_empty() {
            node.with("spelling", ty.str("name").unwrap_or_default())
        } else {
            node.with("fieldType", ty)
        },
    )
}

fn tuple_fields(
    code: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<Vec<Node>, GrammarError> {
    *pos += 1;
    let mut fields = Vec::new();
    while token(tokens, *pos) != ")" {
        let first = tokens
            .get(*pos)
            .ok_or_else(|| invalid("missing tuple field"))?;
        let attrs = member_attributes(code, tokens, pos)?;
        let access = visibility(tokens, pos)?;
        let pinned = field_pin(tokens, pos);
        let field = runtime_field(tokens, pos, &fields.len().to_string(), &access)?
            .with_opt("pinned", pinned.then_some(true));
        let mut field = with_attributes(field, attrs);
        attach_leading(&mut field, first);
        fields.push(field);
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
    let parameters = type_parameters(source, tokens, &mut index)?;
    let kind = match token(tokens, pos) {
        "enum" => "RattleEnum",
        "union" => "RattleUnion",
        "type" => "RattleTypeAlias",
        _ => "RattleStruct",
    };
    let mut node = Node::new(kind)
        .with("parameters", parameters)
        .with("name", identifier(token(tokens, pos + 1))?)
        .with("attributes", source[start..tokens[pos].start].trim());
    read_where(tokens, &mut index, &mut node)?;
    if node.is("RattleTypeAlias") {
        expect(tokens, &mut index, "=")?;
        node.set("value", read_type(tokens, &mut index, 0)?);
        expect(tokens, &mut index, ";")?;
        return Ok(Some((node, index - 1)));
    }
    if node.is("RattleEnum") {
        expect(tokens, &mut index, "{")?;
        let body = &tokens[index - 1];
        let entries = variants(&source[body.start + 1..body.end - 1])?;
        return Ok(Some((node.with("variants", entries), index - 1)));
    }
    if node.is("RattleUnion") {
        if token(tokens, index) != "{" {
            return Err(invalid("expected named union fields"));
        }
        let body = &tokens[index];
        let fields = named_fields(&source[body.start + 1..body.end - 1])?;
        if fields.is_empty() {
            return Err(invalid("expected named union fields"));
        }
        return Ok(Some((node.with("fields", fields), index)));
    }
    let Some(body) = tokens
        .get(index)
        .filter(|t| matches!(t.word, "{" | "(" | ";"))
    else {
        return Ok(None);
    };
    let fields = match body.word {
        ";" => {
            node.set("shape", "unit");
            Vec::new()
        }
        "(" => {
            node.set("shape", "tuple");
            if !node.nodes("predicates").is_empty() {
                return Err(invalid("expected tuple fields before where"));
            }
            let fields = tuple_fields(source, tokens, &mut index)?;
            read_where(tokens, &mut index, &mut node)?;
            if token(tokens, index) != ";" {
                return Err(invalid("expected semicolon after tuple struct"));
            }
            fields
        }
        _ => named_fields(&source[body.start + 1..body.end - 1])?,
    };
    Ok(Some((node.with("fields", fields), index)))
}

fn variants(code: &str) -> Result<Vec<Node>, GrammarError> {
    let tokens = top_level(code, false)?;
    let mut names = HashSet::new();
    let mut values = Vec::new();
    let mut pos = 0;
    while let Some(first) = tokens.get(pos) {
        let attrs = member_attributes(code, &tokens, &mut pos)?;
        let name = identifier(token(&tokens, pos))?;
        if !names.insert(name) {
            return Err(invalid("duplicate variant"));
        }
        let mut item = Node::new("RattleVariant").with("name", name);
        item = with_attributes(item, attrs);
        attach_leading(&mut item, first);
        pos += 1;
        let (shape, fields) = match token(&tokens, pos) {
            "(" => ("tuple", tuple_fields(code, &tokens, &mut pos)?),
            "{" => {
                let body = &tokens[pos];
                pos += 1;
                ("record", named_fields(&code[body.start + 1..body.end - 1])?)
            }
            _ => ("unit", Vec::new()),
        };
        if token(&tokens, pos) == "=" {
            pos += 1;
            item.set(
                "discriminant",
                associated::constant_value(code, &tokens, &mut pos, false)?,
            );
        }
        if pos < tokens.len() {
            expect(&tokens, &mut pos, ",")?;
        }
        values.push(item.with("shape", shape).with("fields", fields));
    }
    Ok(values)
}

fn named_fields(code: &str) -> Result<Vec<Node>, GrammarError> {
    let members = top_level(code, false)?;
    let word = |i| members.get(i).map_or("", |t: &Token<'_>| t.word);
    let mut names = HashSet::new();
    let mut fields = Vec::new();
    let mut i = 0;
    while i < members.len() {
        let first = &members[i];
        let attrs = member_attributes(code, &members, &mut i)?;
        let access = visibility(&members, &mut i)?;
        let pinned = field_pin(&members, &mut i);
        let ghost = !pinned && types::word_pair(&members, i, "ghost");
        if ghost {
            i += 1;
        }
        let field = identifier(word(i))?;
        if !names.insert(field) || word(i + 1) != ":" {
            return Err(invalid("duplicate or malformed struct field"));
        }
        i += 2;
        let node = if ghost {
            let term = proposition(code, members.get(i))?;
            i += 1;
            Node::new("RattleGhostField")
                .with_opt(
                    "visibility",
                    (!access.is_empty()).then_some(access.as_str()),
                )
                .with("name", field)
                .with("term", term)
        } else {
            runtime_field(&members, &mut i, field, &access)?
                .with_opt("pinned", pinned.then_some(true))
        };
        let mut field = with_attributes(node, attrs);
        attach_leading(&mut field, first);
        fields.push(field);
        if i < members.len() && word(i) != "," {
            return Err(invalid("expected comma between fields"));
        }
        i += 1;
    }
    Ok(fields)
}

fn write_field_prefix(field: &Node, output: &mut String) {
    write_attributes(field, output);
    if let Some(access) = field.str("visibility").filter(|s| !s.is_empty()) {
        write!(output, "{access} ").unwrap();
    }
}

fn write_field(field: &Node, name: Option<&str>, output: &mut String) -> Result<(), GrammarError> {
    write_field_prefix(field, output);
    if field.flag("pinned") == Some(true) {
        output.push_str("pin ");
    }
    if field.is("RattleGhostField") {
        let key = name.ok_or_else(|| invalid("expected named ghost field"))?;
        let term = braced_term(field.str("term").unwrap_or_default());
        write!(output, "ghost {key}: {term}").unwrap();
        return Ok(());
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

// Keep tuple and variant layouts compact unless a field has documentation.
fn write_field_list(
    fields: &[&Node],
    record: bool,
    variant: bool,
    output: &mut String,
) -> Result<(), GrammarError> {
    let multiline = fields
        .iter()
        .any(|field| !field.nodes("leadingComments").is_empty());
    let indent = if variant { "        " } else { "    " };
    output.push_str(if record { " {" } else { "(" });
    if multiline {
        output.push('\n');
    } else if record {
        output.push(' ');
    }
    for (i, &field) in fields.iter().enumerate() {
        if !(field.is("RattleField") || (record && field.is("RattleGhostField")))
            || (variant && field.str("visibility").is_some_and(|s| !s.is_empty()))
            || (!record && field.str("name") != Some(i.to_string().as_str()))
        {
            return Err(invalid(if variant {
                "unexpected variant field"
            } else {
                "unexpected positional field"
            }));
        }
        if multiline {
            write_indented_comments(field, output, indent);
            output.push_str(indent);
        } else if i > 0 {
            output.push_str(", ");
        }
        write_field(field, if record { field.str("name") } else { None }, output)?;
        if multiline {
            output.push_str(",\n");
        }
    }
    if multiline && variant {
        output.push_str("    ");
    } else if !multiline && record {
        output.push(' ');
    }
    output.push(if record { '}' } else { ')' });
    Ok(())
}

fn write_variant(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    if !node.is("RattleVariant") {
        return Err(invalid("expected enum variant"));
    }
    write_indented_comments(node, output, "    ");
    output.push_str("    ");
    write_attributes(node, output);
    output.push_str(node.str("name").unwrap_or_default());
    let fields = node.nodes("fields");
    match node.str("shape") {
        Some("unit") if fields.is_empty() => {}
        Some("record") => write_field_list(&fields, true, true, output)?,
        Some("tuple") => write_field_list(&fields, false, true, output)?,
        _ => return Err(invalid("unexpected enum variant shape")),
    }
    if let Some(value) = node.node("discriminant") {
        output.push_str(" = ");
        associated::write_constant(value, 1, output)?;
    }
    output.push_str(",\n");
    Ok(())
}

fn write_structure(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    let keyword = match node.kind.as_str() {
        "RattleTypeAlias" => "type",
        "RattleEnum" => "enum",
        "RattleUnion" => "union",
        _ => "struct",
    };
    write!(output, "{keyword} {}", node.str("name").unwrap_or_default()).unwrap();
    write_parameters(node, output)?;
    if node.is("RattleTypeAlias") {
        write_where(node, "", true, output)?;
        let value = node
            .node("value")
            .ok_or_else(|| invalid("missing alias type"))?;
        writeln!(output, " = {};", type_text(value)?).unwrap();
        return Ok(());
    }
    if node.is("RattleEnum") {
        write_where(node, "", false, output)?;
        output.push_str(if node.nodes("predicates").is_empty() {
            " {\n"
        } else {
            "\n{\n"
        });
        for variant in node.nodes("variants") {
            write_variant(variant, output)?;
        }
        output.push_str("}\n");
        return Ok(());
    }
    let fields = node.nodes("fields");
    if node.is("RattleUnion") && (fields.is_empty() || node.str("shape").is_some()) {
        return Err(invalid("expected named union fields"));
    }
    match node.str("shape") {
        Some("unit") if fields.is_empty() => {
            write_where(node, "", true, output)?;
            output.push_str(";\n");
            return Ok(());
        }
        Some("tuple") => {
            write_field_list(&fields, false, false, output)?;
            write_where(node, "", true, output)?;
            output.push_str(";\n");
            return Ok(());
        }
        Some(_) => return Err(invalid("unexpected struct shape")),
        None => {}
    }
    write_where(node, "", false, output)?;
    output.push_str(if node.nodes("predicates").is_empty() {
        " {\n"
    } else {
        "\n{\n"
    });
    for field in fields {
        write_indented_comments(field, output, "    ");
        let name = field.str("name").unwrap_or_default();
        if !matches!(field.kind.as_str(), "RattleField" | "RattleGhostField") {
            return Err(invalid("unexpected struct field"));
        }
        output.push_str("    ");
        write_field(field, Some(name), output)?;
        output.push_str(",\n");
    }
    output.push_str("}\n");
    Ok(())
}

fn with_attributes(mut node: Node, attrs: Option<&str>) -> Node {
    if let Some(text) = attrs {
        node.set("attributes", text);
    }
    node
}

fn write_attributes(node: &Node, output: &mut String) {
    if let Some(text) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{text} ").unwrap();
    }
}

fn attributes_end(tokens: &[Token<'_>], mut pos: usize) -> Result<usize, GrammarError> {
    while token(tokens, pos) == "#" && token(tokens, pos + 1) == "[" {
        pos += 2;
        let mut depth = 1;
        while depth > 0 {
            match token(tokens, pos) {
                "" => return Err(invalid("unclosed attribute")),
                "[" => depth += 1,
                "]" => depth -= 1,
                _ => {}
            }
            pos += 1;
        }
    }
    Ok(pos)
}

fn member_attributes<'a>(
    source: &'a str,
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<Option<&'a str>, GrammarError> {
    let start = *pos;
    *pos = attributes_end(tokens, start)?;
    Ok((*pos > start).then(|| &source[tokens[start].start..tokens[*pos - 1].end]))
}

fn after_attributes(tokens: &[Token<'_>], mut pos: usize) -> Result<usize, GrammarError> {
    let word = |i| token(tokens, i);
    pos = attributes_end(tokens, pos)?;
    visibility(tokens, &mut pos)?;
    pos += usize::from(word(pos) == "final");
    if word(pos) == "const" && matches!(word(pos + 1), "async" | "unsafe" | "extern" | "fn") {
        pos += 1;
    }
    pos += usize::from(word(pos) == "async");
    pos += usize::from(word(pos) == "unsafe");
    if word(pos) == "extern" {
        let function = pos + 1 + usize::from(word(pos + 1).starts_with('"'));
        if word(function) == "fn" {
            return Ok(function);
        }
    }
    pos += usize::from(matches!(
        (word(pos), word(pos + 1)),
        ("safe", "fn" | "static") | ("asm", "fn")
    ));
    if pos >= tokens.len() {
        return Err(invalid("expected item after attributes or qualifiers"));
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
// Keep the exact doc-comment markers with items removed from executable input.
fn item_docs(contracts: &mut Node, item: &mut Node, token: &Token<'_>, first: bool) -> usize {
    let leading = &token.leading;
    let split = if first {
        leading
            .iter()
            .rposition(|(_, s)| s.starts_with("//!") || s.starts_with("/*!"))
            .map_or(0, |i| i + 1)
    } else {
        0
    };
    attach_comments(contracts, &leading[..split], token.start);
    attach_comments(item, &leading[split..], token.start);
    leading.first().map_or(token.start, |x| x.0)
}

fn attach_leading(node: &mut Node, token: &Token<'_>) -> usize {
    attach_comments(node, &token.leading, token.start)
}

fn attach_comments(node: &mut Node, leading: &[(usize, &str)], fallback: usize) -> usize {
    let Some(&(start, _)) = leading.first() else {
        return fallback;
    };
    node.set("leadingComments", comment_nodes(leading));
    start
}

// Comments after the final item have no following token to carry them.
fn closing_comments(source: &str, tokens: &[Token<'_>], node: &mut Node) -> Option<usize> {
    let start = tokens.last().map_or(0, |last| last.end);
    let tail: Vec<_> = macros::source_tokens(&source[start..], false)
        .map(|m| (m.start, m.word))
        .collect();
    if tail.is_empty() {
        return None;
    }
    node.set("closingComments", comment_nodes(&tail));
    Some(start)
}

fn comment_nodes(leading: &[(usize, &str)]) -> Vec<Node> {
    leading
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
        .collect()
}

fn write_elements(body: &Node, output: &mut String) -> Result<(), GrammarError> {
    if body.flag("growable") == Some(true) {
        output.push_str("vec!");
    }
    let tuple = body.is("RattleTuple");
    output.push(if tuple { '(' } else { '[' });
    let elements = body.nodes("elements");
    for (i, &item) in elements.iter().enumerate() {
        if i > 0 {
            output.push_str(", ");
        }
        if !item.nodes("leadingComments").is_empty() {
            write_leading(item, output);
            output.push_str("    ");
        }
        associated::write_body(item, output)?;
    }
    if tuple && elements.len() == 1 {
        output.push(',');
    }
    let closing = body.nodes("closingComments");
    if !closing.is_empty() {
        if !elements.is_empty() {
            output.push_str(", ");
        }
        write_comments(closing, output, "");
    }
    output.push(if tuple { ')' } else { ']' });
    Ok(())
}

fn write_leading(node: &Node, output: &mut String) {
    write_indented_comments(node, output, "");
}

fn write_indented_comments(node: &Node, output: &mut String, indent: &str) {
    write_comments(node.nodes("leadingComments"), output, indent);
}

fn write_comments(comments: Vec<&Node>, output: &mut String, indent: &str) {
    for comment in comments {
        output.push_str(indent);
        let text = comment.str("text").unwrap_or_default();
        if comment.flag("block") == Some(true) {
            writeln!(output, "/*{text}*/").unwrap();
        } else {
            writeln!(output, "//{text}").unwrap();
        }
    }
}

fn native_sequence(source: &str, tokens: &[Token<'_>]) -> bool {
    tokens.iter().any(|t| match t.word {
        "b" => source[t.end..].starts_with(['"', '\'']),
        "c" => source[t.end..].starts_with('"'),
        "br" | "cr" => source[t.end..].starts_with(['"', '#']),
        _ => false,
    }) || tokens.windows(2).any(|p| {
        (matches!(p[0].word, "(" | ",") && p[1].word == "mut")
            || (p[0].word == "break" && !matches!(p[1].word, ";" | "}" | ","))
            || (p[0].word == "let" && p[1].word == "_")
            || (p[0].word == "do" && p[1].word == "{")
            || (matches!(p[0].word, "async" | "unsafe" | "const") && p[1].word == "fn")
            || (matches!(p[0].word, "]" | "#") && p[1].word == "[")
            || (matches!(p[0].word, "{" | ";" | "}") && p[1].word == "{")
            || (matches!(p[0].word, "[" | ",") && !p[1].leading.is_empty())
    }) || tokens.windows(3).any(|p| {
        matches!(
            (p[0].word, p[1].word, p[2].word),
            ("in", ".", ".") | (".", ".", "{")
        )
    }) || tokens.windows(4).any(|p| {
        (p[0].word == "fn" && p[2].word == "(" && matches!(p[3].word, "[" | "(" | "&" | "ref"))
            || (p[1].word == "{"
                && p[0]
                    .word
                    .as_bytes()
                    .first()
                    .is_some_and(u8::is_ascii_uppercase)
                && matches!(p[3].word, ":" | "," | "." | "}"))
    })
}

// Keep only explicit module-level imports. Group members and renamed
// imports bind the last identifier, never the path prefix or a wildcard.
fn imported_names<'a>(tokens: &[Token<'a>]) -> Result<HashSet<&'a str>, GrammarError> {
    let mut names = HashSet::new();
    let mut importing = false;
    let mut collect = |items: &[Token<'a>]| {
        for pair in items.windows(2) {
            let name = pair[0].word;
            if matches!(pair[1].word, "," | "}" | ";")
                && !matches!(name, "_" | "self")
                && name.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
                && !name.starts_with("r#")
            {
                names.insert(name);
            }
        }
    };
    for (i, t) in tokens.iter().enumerate() {
        match t.word {
            "use" => importing = true,
            ";" if importing => {
                collect(&tokens[i - 1..=i]);
                importing = false;
            }
            "{" if importing => {
                if let Some(group) = t.group {
                    collect(&top_level(group, true)?);
                }
            }
            _ => {}
        }
    }
    Ok(names)
}

fn casts_imported_name(tokens: &[Token<'_>], imports: &HashSet<&str>) -> bool {
    let mut importing = false;
    !imports.is_empty()
        && tokens.windows(2).any(|p| {
            match p[0].word {
                "use" => importing = true,
                ";" => importing = false,
                "as" if !importing => return imports.contains(p[1].word),
                _ => {}
            }
            false
        })
}

fn has_native_calls(
    source: &str,
    definitions: &[(usize, usize)],
    imports: &HashSet<&str>,
) -> Result<bool, GrammarError> {
    let mut tokens = top_level(source, true)?;
    tokens.retain(|t| {
        !definitions
            .iter()
            .any(|&(start, end)| t.start >= start && t.start < end)
    });
    Ok(tokens
        .iter()
        .any(|t| t.word.starts_with(|c: char| c.is_ascii_digit()) && TYPED_NUMBER.is_match(t.word))
        || casts_imported_name(&tokens, imports)
        || tokens.iter().any(|t| matches!(t.word, "match" | "?"))
        || tokens
            .windows(2)
            .any(|p| p[0].word == "Result" && p[1].word == "<")
        || tokens.windows(4).any(|parts| {
            parts[0].word == "'"
                && parts[2].word == ":"
                && matches!(parts[3].word, "loop" | "for" | "while" | "{")
        })
        || tokens.windows(5).any(|p| {
            let start = if p[1].word == "&" { 2 } else { 1 };
            matches!(p[0].word, "for" | "let")
                && (matches!(p[start].word, "(" | "[")
                    || (p[start].word == "pin" && p[start + 1].word == "mut")
                    || matches!(p[start + 1].word, "(" | "{" | "@")
                    || (p[start + 1].word == ":" && p[start + 2].word == ":"))
        })
        || tokens.windows(6).any(|p| {
            p[0].word == "fn"
                && p[2].word == "("
                && p[3].word != ")"
                && ((p[3].word == "pin" && p[4].word != ":")
                    || matches!(p[4].word, "(" | "{" | "@")
                    || (p[4].word == ":" && p[5].word == ":"))
        })
        || native_sequence(source, &tokens)
        || tokens.windows(3).any(|p| {
            p[0].word == "&"
                && matches!(p[1].word, "pin" | "raw")
                && matches!(p[2].word, "mut" | "const")
        })
        || tokens.windows(2).any(|p| {
            matches!(p[1].word, "if" | "loop")
                && matches!(p[0].word, "=" | "(" | "[" | "," | "return")
        })
        || tokens.windows(2).any(|p| {
            p[1].word == "{"
                && matches!(
                    p[0].word,
                    "unsafe" | "const" | "async" | "move" | "=" | "(" | "[" | ","
                )
        })
        || tokens
            .windows(2)
            .any(|p| p[1].word == "else" && p[0].word != "}")
        // Preserve nullary move blocks without capturing portable returned functions.
        || tokens.windows(4).any(|p| {
            (p[0].word, p[1].word, p[2].word, p[3].word) == ("move", "|", "|", "{")
        })
        || tokens.windows(2).any(|p| {
            p[1].word == "|"
                && matches!(
                    p[0].word,
                    "return" | "(" | "[" | "{" | "," | ";" | "=" | "&" | ">"
                )
        })
        || tokens.windows(3).any(|part| {
            part[1].word == "."
                && part[2].word.starts_with(|c: char| c.is_ascii_digit())
                && part[0]
                    .word
                    .starts_with(|c: char| c.is_ascii_alphabetic() || matches!(c, '_' | ')' | ']'))
        })
        || tokens.windows(4).any(|p| {
            p[2].word == "("
                && p[3].word != ")"
                && (p[1].word == ":" || (p[0].word == "-" && p[1].word == ">"))
        })
        || (0..tokens.len()).any(|i| macros::native(&tokens, i))
        || tokens
            .windows(3)
            .any(|part| part[0].word == ":" && part[1].word == ":" && part[2].word == "<")
        || tokens
            .windows(3)
            .any(|part| part[0].word == ">" && part[1].word == ":" && part[2].word == ":"))
}

fn read_item(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
    depth: usize,
    documented: bool,
) -> Result<Option<(Node, usize)>, GrammarError> {
    let restricted = pos > 0
        && token(tokens, pos - 1) == ")"
        && tokens.get(pos).is_some_and(|t| t.start > start);
    match token(tokens, pos) {
        "ghost" if depth > 0 && tokens[pos].start == start && token(tokens, pos + 1) == "{" => {
            let term = proposition(source, tokens.get(pos + 1))?;
            let mut end = pos + 2;
            expect(tokens, &mut end, ";")?;
            Ok(Some((
                Node::new("RattleImport").with("term", term),
                end - 1,
            )))
        }
        "extern" if token(tokens, pos + 1) == "crate" => {
            macros::extern_crate(source, tokens, pos, start).map(Some)
        }
        "extern" => associated::foreign(source, tokens, pos, start).map(Some),
        "use" if restricted || documented => {
            let mut cursor = pos;
            let mut item = module_import(source, tokens, &mut cursor)?;
            let prefix = source[start..tokens[pos].start].trim();
            let text = item
                .str("text")
                .ok_or_else(|| invalid("expected a module import"))?;
            item.set("text", format!("{prefix} {text}").trim_start().to_owned());
            Ok(Some((item, cursor - 1)))
        }
        "struct" | "union" | "enum" | "type" => structure(source, tokens, pos, start),
        "const" | "static" => {
            let mut cursor = pos;
            let item = associated::read_storage(source, tokens, &mut cursor, start, false)?;
            Ok(Some((item, cursor - 1)))
        }
        "trait" | "impl" => associated::read(source, tokens, pos, start).map(Some),
        "mod"
            if token(tokens, pos + 2) == ";"
                && (depth > 0 || documented || restricted || source[start..].starts_with('#')) =>
        {
            let module = Node::new("RattleModule")
                .with("external", true)
                .with("name", identifier(token(tokens, pos + 1))?)
                .with("attributes", source[start..tokens[pos].start].trim());
            Ok(Some((module, pos + 2)))
        }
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

fn module_import(code: &str, tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    let start = tokens[*pos].start;
    while *pos < tokens.len() && token(tokens, *pos) != ";" {
        *pos += 1;
    }
    expect(tokens, pos, ";")?;
    let syntax = super::languages::language_syntax("rattle")?;
    let tree = super::parser::parse_program(&code[start..tokens[*pos - 1].end], &syntax)?;
    let mut items = tree.node_list("items");
    if items.len() != 1 || !items[0].is("Import") {
        return Err(invalid("expected a module import"));
    }
    Ok(items.remove(0))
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
        let mut attr = types::crate_attribute(&tokens, &mut pos)?;
        attach_leading(&mut attr, first);
        attrs.push(attr);
    }
    let mut members = Vec::new();
    while pos < tokens.len() {
        let first = &tokens[pos];
        let i = after_attributes(&tokens, pos)?;
        let mut member = if let Some((item, end)) =
            read_item(code, &tokens, i, first.start, depth + 1, false)?
        {
            pos = end + 1;
            item
        } else if token(&tokens, i) == "use" {
            module_import(code, &tokens, &mut pos)?
        } else {
            associated::method(code, &tokens, &mut pos, false, &tokens, None)?
        };
        if member.str("receiver").is_some_and(|s| !s.is_empty()) {
            return Err(invalid("receiver outside impl or trait"));
        }
        attach_leading(&mut member, first);
        members.push(member);
    }
    let mut module = Node::new("RattleModule")
        .with("crateAttributes", attrs)
        .with("members", members);
    closing_comments(code, &tokens, &mut module);
    Ok(module)
}

pub(crate) struct NativeUnit<'a> {
    pub code: String,
    pub contracts: Node,
    pub imports: HashSet<&'a str>,
}

fn split_preamble(source: &str) -> (&str, &str) {
    let initial = source.strip_prefix('\u{feff}').unwrap_or(source);
    if !initial.starts_with("#!") || initial.starts_with("#![") {
        return ("", source);
    }
    let mut lines = source.split_inclusive('\n');
    let header = lines.next().unwrap_or_default().len();
    let trivia = lines
        .take_while(|line| line.trim().is_empty() || line.trim_start().starts_with("//"))
        .map(str::len)
        .sum::<usize>();
    source.split_at(header + trivia)
}

pub(crate) fn read<'a>(
    source: &'a str,
    syntax: &super::languages::Syntax,
) -> Result<Option<NativeUnit<'a>>, GrammarError> {
    if !present(source, syntax.id) {
        return Ok(None);
    }
    let (preamble, source) = split_preamble(source);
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
    let mut crate_attributes = Vec::new();
    while word(pos) == "#" && word(pos + 1) == "!" {
        let first = &tokens[pos];
        let mut attr = types::crate_attribute(&tokens, &mut pos)?;
        erase(attach_leading(&mut attr, first), tokens[pos - 1].end);
        crate_attributes.push(attr);
    }
    let mut prelude = true;
    let scoped = tokens.iter().enumerate().skip(pos).any(|(i, t)| {
        match t.word {
            "macro_rules" | "macro_use" | "extern" => return true,
            "#" | "(" | "{" | "struct" | "union" | "fn" | "type" | "const" | "static" => {
                prelude = false
            }
            _ => {}
        }
        if i > pos && !t.leading.is_empty() {
            prelude = false;
        }
        !prelude && (t.word == "use" || (t.word == "mod" && word(i + 1) != "common_library"))
    });
    // The import writer handles external modules. Inline modules retain
    // their leading comments on the individual structure instead.
    let head = usize::from(word(0) == "pub");
    if !scoped
        && let Some(first) = tokens.first()
        && !first.leading.is_empty()
        && (word(head) == "use" || (word(head) == "mod" && word(head + 2) == ";"))
    {
        erase(attach_leading(&mut contracts, first), first.start);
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
        let item = read_item(
            source,
            &tokens,
            pos,
            start,
            0,
            scoped || first != 0 && !tokens[first].leading.is_empty(),
        )?;
        if let Some((mut node, index)) = item {
            let docs = item_docs(&mut contracts, &mut node, &tokens[first], first == 0);
            erase(docs, tokens[index].end);
            if !routines.is_empty() {
                node.set("afterRoutines", routines.len() as f64);
            }
            structures.push(node);
            pos = index + 1;
            continue;
        }
        if word(pos) != "fn" {
            if first != pos && !matches!(word(pos), "struct" | "union" | "use" | "mod") {
                return Err(invalid("expected function"));
            }
            pos += 1;
            continue;
        }
        let (mut declaration, params_end, header_end, index) =
            routine(source, &tokens, pos, start)?;
        if declaration.kind == "RattleMethod" {
            let docs = item_docs(&mut contracts, &mut declaration, &tokens[first], first == 0);
            erase(docs, tokens[index].end);
            if !routines.is_empty() {
                declaration.set("afterRoutines", routines.len() as f64);
            }
            structures.push(declaration);
            pos = index + 1;
            continue;
        }
        let leading = &tokens[first].leading;
        let inner = |&(_, word): &(usize, &str)| word.starts_with("//!") || word.starts_with("/*!");
        if leading
            .iter()
            .any(|entry| inner(entry) || entry.1.starts_with("///") || entry.1.starts_with("/**"))
        {
            erase(
                item_docs(&mut contracts, &mut declaration, &tokens[first], first == 0),
                start,
            );
        }
        if first != pos {
            erase(start, tokens[pos].start);
        }
        if !declaration.nodes("typeParameters").is_empty() {
            erase(tokens[pos + 2].start, params_end);
        }
        if !declaration.nodes("conditions").is_empty()
            || !declaration.nodes("predicates").is_empty()
        {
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
    let imports = imported_names(&tokens)?;
    if !preamble.is_empty()
        || (tokens.is_empty() && helpers.definitions.is_empty())
        || !ghosts.is_empty()
        || cursor > 0
        || module_root
        || has_native_calls(source, &helpers.definitions, &imports)?
    {
        if helpers.definitions.is_empty()
            && let Some(start) = closing_comments(source, &tokens, &mut contracts)
        {
            code.push_str(&source[cursor..start]);
            cursor = source.len();
        }
        code.push_str(&source[cursor..]);
        return Ok(Some(NativeUnit {
            code,
            imports,
            contracts: contracts
                .with_opt("preamble", (!preamble.is_empty()).then_some(preamble))
                .with("crateAttributes", crate_attributes)
                .with("ghosts", ghosts)
                .with("structures", structures)
                .with("routines", routines),
        }));
    }
    Ok(None)
}

pub(crate) fn require(meta: &Node, target: &str) -> Result<(), GrammarError> {
    let diverges = meta.node("main").and_then(|main| main.str("returnType")) == Some("source:!");
    if (meta.node("rattle").is_some() || diverges) && target != "rattle" {
        return Err(invalid(&format!(
            "cannot preserve AnTT obligations or native Rattle syntax in {target}"
        )));
    }
    Ok(())
}

pub(super) fn write_conditions(conditions: &[&Node], separator: &str, output: &mut String) {
    for clause in conditions {
        if let Some(indent) = separator.strip_prefix('\n') {
            output.push('\n');
            write_indented_comments(clause, output, indent);
            output.push_str(indent);
        } else {
            output.push_str(separator);
        }
        output.push_str(clause.str("keyword").unwrap_or_default());
        if clause.flag("starred") == Some(true) {
            output.push('*');
        }
        if let Some(name) = clause.str("binder").filter(|s| !s.is_empty()) {
            write!(output, " {name}").unwrap();
        }
        if clause.str("keyword") == Some("ghost") {
            output.push(':');
        }
        write!(
            output,
            " {}",
            braced_term(clause.str("term").unwrap_or_default())
        )
        .unwrap();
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
        if let Some(value) = attr.str("value") {
            write!(output, " = {value}").unwrap();
        } else if !args.is_empty() || attr.flag("emptyList") == Some(true) {
            write!(output, "({})", args.join(", ")).unwrap();
        }
        output.push_str("]\n");
    }
}

fn write_item(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    write_leading(node, output);
    match node.kind.as_str() {
        "RattleStruct" | "RattleUnion" | "RattleEnum" | "RattleTypeAlias" => {
            write_structure(node, output)
        }
        "RattleMacro" | "RattleMacroItem" => macros::write(node, output),
        "RattleStorage" => associated::write_storage(node, false, output),
        "RattleMethod" | "RattleImport" => associated::write_member(node, false, output),
        "Import" => {
            writeln!(
                output,
                "{};",
                node.str("text")
                    .ok_or_else(|| invalid("expected a module import"))?
            )
            .unwrap();
            Ok(())
        }
        "RattleModule" => {
            if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
                write!(output, "{attrs} ").unwrap();
            }
            if node.flag("external") == Some(true) {
                writeln!(output, "mod {};", node.str("name").unwrap_or_default()).unwrap();
                return Ok(());
            }
            writeln!(output, "mod {} {{", node.str("name").unwrap_or_default()).unwrap();
            write_attrs(node, output);
            for member in node.nodes("members") {
                write_item(member, output)?;
            }
            write_comments(node.nodes("closingComments"), output, "");
            output.push_str("}\n");
            Ok(())
        }
        _ => associated::write(node, output),
    }
}

pub(crate) fn write(text: String, meta: &Node, native: bool) -> Result<String, GrammarError> {
    let mut output = String::new();
    if let Some(contracts) = meta.node("rattle") {
        let header = contracts.str("preamble").unwrap_or_default();
        if !split_preamble(header).1.is_empty() {
            return Err(invalid("invalid preamble"));
        }
        output.push_str(header);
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
    // Pair mutually exclusive cfg definitions with their own contracts.
    let mut remaining = HashMap::new();
    let routines = contracts.nodes("routines");
    let count = routines.len();
    for (index, routine) in routines.into_iter().enumerate().rev() {
        if let Some(name) = routine.str("name") {
            remaining
                .entry(name)
                .or_insert_with(Vec::new)
                .push((index, routine));
        }
    }
    let main = remaining.contains_key("main");
    for import in contracts.nodes("ghosts") {
        write_leading(import, &mut output);
        writeln!(
            output,
            "ghost {};",
            braced_term(import.str("term").unwrap_or_default())
        )
        .unwrap();
    }
    let structures = contracts.nodes("structures");
    let ordered = structures.iter().any(|n| n.get("afterRoutines").is_some())
        || remaining
            .get("main")
            .is_some_and(|items| items.iter().any(|(i, _)| i + 1 < count));
    let mut rendered = if ordered {
        vec![String::new(); count]
    } else {
        vec![]
    };
    if !ordered {
        for node in structures {
            write_item(node, &mut output)?;
        }
    }
    let tokens = top_level(&text, false)?;
    let mut cursor = 0;
    for (pos, token) in tokens.iter().enumerate() {
        if token.word != "fn" {
            continue;
        }
        let Some(name) = tokens.get(pos + 1).map(|t| t.word) else {
            continue;
        };
        let initial = output.len();
        let Some((slot, node)) = remaining.get_mut(name).and_then(Vec::pop) else {
            continue;
        };
        let (_, _, _, index) = routine(&text, &tokens, pos, token.start)?;
        let header = checked_header(&text, &tokens[pos..index], node)?;
        output.push_str(&text[cursor..token.start]);
        write_leading(node, &mut output);
        if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
            write!(output, "{attrs} ").unwrap();
        }
        cursor = tokens[index].start;
        output.push_str(&header);
        write_where(node, "", false, &mut output)?;
        let conditions = node.nodes("conditions");
        write_conditions(&conditions, "\n    ", &mut output);
        output.push(
            if conditions.is_empty() && node.nodes("predicates").is_empty() {
                ' '
            } else {
                '\n'
            },
        );
        if !node.nodes("locals").is_empty() {
            let code = write_locals(&text[cursor..tokens[index].end], node)?;
            write_proofs(&code, node, &mut output)?;
            cursor = tokens[index].end;
        } else if !node.nodes("proofs").is_empty() {
            write_proofs(&text[cursor..tokens[index].end], node, &mut output)?;
            cursor = tokens[index].end;
        }
        if ordered {
            output.push_str(&text[cursor..tokens[index].end]);
            cursor = tokens[index].end;
            rendered[slot] = format!("{}\n", output.split_off(initial).trim());
        }
    }
    if ordered {
        macros::interleave(contracts, &rendered, &mut output)?;
    }
    if remaining.values().any(|entries| !entries.is_empty()) {
        return Err(invalid("routine renamed or removed during emission"));
    }
    output.push_str(&text[cursor..]);
    if !main {
        remove_empty_main(&mut output);
    }
    write_comments(contracts.nodes("closingComments"), &mut output, "");
    Ok(output)
}
