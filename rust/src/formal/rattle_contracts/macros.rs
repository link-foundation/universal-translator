//! Macro arms retain token spacing. Their dialect is chosen by the caller.
use super::{GrammarError, Node, Token, identifier, invalid, qualified_name, token};
use crate::formal::lexer::{Token as Lexeme, TokenType};
use regex::Regex;
use std::fmt::Write;
use std::sync::LazyLock;

static TOKEN: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r#""(?:\\[\s\S]|[^"\\])*"|'(?:\\(?:x[0-9a-fA-F]{2}|u\{[0-9a-fA-F_]+\}|.)|[^'\\])'|//[^\n]*|/\*|(?:r#)?[A-Za-z_]\w*|[0-9][0-9A-Za-z_]*|\S"#,
    )
    .unwrap()
});

static ANTT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#""(?:\\[^\n]|[^"\\\n])*"|«[^»\n]*»|b'(?:\\.|[^'\\])'|\{-|--|\S"#).unwrap()
});

pub(super) struct SourceToken<'a> {
    pub(super) start: usize,
    pub(super) end: usize,
    pub(super) word: &'a str,
    pub(super) unclosed: bool,
}

// All four comment delimiters have two ASCII bytes. Only slice the
// source at a delimiter boundary, even when comments contain UTF-8.
fn block_end(text: &[u8], mut pos: usize, open: &[u8], close: &[u8]) -> Option<usize> {
    let mut depth = 1;
    while let Some(pair) = text.get(pos..pos + 2) {
        if pair == open {
            depth += 1;
            pos += 2;
        } else if pair == close {
            depth -= 1;
            pos += 2;
            if depth == 0 {
                return Some(pos);
            }
        } else {
            pos += 1;
        }
    }
    None
}

// Track the braced proposition separately. In AnTT a double dash
// starts a comment only at a word boundary.
pub(super) fn source_tokens(source: &str, proof: bool) -> impl Iterator<Item = SourceToken<'_>> {
    let mut depth = usize::from(proof);
    let mut pending = false;
    let mut after_term = false;
    let mut offset = 0;
    std::iter::from_fn(move || {
        let pattern = if depth > 0 { &ANTT } else { &TOKEN };
        let m = pattern.find_at(source, offset)?;
        let word = m.as_str();
        let start = m.start();
        offset = m.end();
        let mut unclosed = false;
        if matches!(word, "/*" | "{-") {
            let close = if word == "/*" { b"*/" } else { b"-}" };
            let end = block_end(source.as_bytes(), offset, word.as_bytes(), close);
            unclosed = end.is_none();
            offset = end.unwrap_or(source.len());
        } else if word == "--"
            && source[..start]
                .chars()
                .next_back()
                .is_none_or(|ch| " \n(){}.;,@\"«»⦃⦄".contains(ch))
        {
            offset += source[offset..].find('\n').unwrap_or(source.len() - offset);
        } else if depth > 0 {
            match word {
                "{" => depth += 1,
                "}" => {
                    depth -= 1;
                    after_term = depth == 0;
                }
                _ => {}
            }
        } else if !word.starts_with("//") {
            if word == "{" {
                depth = usize::from(pending);
                pending = false;
            } else if word == "=" {
                // Associated ghosts have direct values or typed defaults.
                pending |= after_term;
            } else if super::CLAUSES.contains(&word)
                || word == "prove"
                || (word == "for" && source[offset..].trim_start().starts_with('"'))
            {
                pending = true;
            } else if !matches!(word, "!" | "*" | ":")
                && !word.starts_with('"')
                && !word
                    .chars()
                    .all(|ch| ch.is_ascii_alphanumeric() || ch == '_')
            {
                pending = false;
            }
            after_term = false;
        }
        Some(SourceToken {
            start,
            end: offset,
            word: &source[start..offset],
            unclosed,
        })
    })
}

pub(super) fn comment_file(source: &str) -> bool {
    source.trim_start().starts_with('/')
        && source_tokens(source, false)
            .all(|m| m.word.starts_with("//") || m.word.starts_with("/*"))
}

pub(super) fn empty_proof(text: &str) -> bool {
    source_tokens(text, true).all(|m| m.word.starts_with("{-") || m.word.starts_with("--"))
}

// The parser handles the built-in calls as expressions. User macros match
// token trees instead. Keep joint punctuation and the spelling of literals.
fn expression_macro(name: &str) -> bool {
    matches!(
        name,
        "assert!"
            | "assert_eq!"
            | "assert_ne!"
            | "debug_assert!"
            | "debug_assert_eq!"
            | "debug_assert_ne!"
            | "cfg!"
            | "format!"
            | "format_args!"
            | "panic!"
            | "todo!"
            | "unreachable!"
            | "unimplemented!"
            | "vec!"
            | "matches!"
            | "print!"
            | "println!"
            | "eprint!"
            | "eprintln!"
            | "write!"
            | "writeln!"
    )
}

pub(crate) fn outer_attributes(
    p: &mut crate::formal::parser::Parser,
) -> Result<Option<String>, GrammarError> {
    let mut items = Vec::new();
    while p.kind(0) == TokenType::Attribute {
        items.push(p.next_value()?);
        p.skip_newlines();
    }
    Ok((!items.is_empty()).then(|| items.join(" ")))
}

fn macro_start(result: &mut Vec<Lexeme>, call: &Lexeme) -> Result<usize, GrammarError> {
    let mut start = call.raw_span.ok_or_else(malformed)?.0;
    while result
        .last()
        .is_some_and(|t| t.kind == TokenType::Symbol && t.value == "::")
    {
        start = result
            .pop()
            .and_then(|t| t.raw_span)
            .ok_or_else(malformed)?
            .0;
        if !result.last().is_some_and(|t| {
            t.kind == TokenType::Name && !matches!(t.value.as_str(), "return" | "break" | "as")
        }) {
            break;
        }
        start = result
            .pop()
            .and_then(|t| t.raw_span)
            .ok_or_else(malformed)?
            .0;
    }
    Ok(start)
}

pub(crate) fn macro_values(tokens: Vec<Lexeme>, source: &str) -> Result<Vec<Lexeme>, GrammarError> {
    let mut result: Vec<Lexeme> = Vec::new();
    let mut it = tokens.into_iter().peekable();
    let chars = std::cell::OnceCell::new();
    while let Some(mut call) = it.next() {
        let attribute = call.kind == TokenType::Symbol
            && call.value == "#"
            && it
                .peek()
                .is_some_and(|t| t.kind == TokenType::Symbol && t.value == "[");
        if attribute
            || call.kind == TokenType::Name
                && call.value.ends_with('!')
                && (!expression_macro(&call.value)
                    || result.last().is_some_and(|prev| prev.value == "::"))
                && it.peek().is_some_and(|t| {
                    t.kind == TokenType::Symbol && matches!(t.value.as_str(), "(" | "[" | "{")
                })
        {
            let start = if attribute {
                call.raw_span.ok_or_else(malformed)?.0
            } else {
                macro_start(&mut result, &call)?
            };
            let mut ends = Vec::new();
            let end = loop {
                let item = it.next().ok_or_else(malformed)?;
                if item.kind != TokenType::Symbol {
                    continue;
                }
                match item.value.as_str() {
                    "(" => ends.push(")"),
                    "[" => ends.push("]"),
                    "{" => ends.push("}"),
                    close @ (")" | "]" | "}") if ends.pop() != Some(close) => {
                        return Err(malformed());
                    }
                    _ => {}
                }
                if ends.is_empty() {
                    break item.raw_span.ok_or_else(malformed)?.1;
                }
            };
            let source = chars.get_or_init(|| source.chars().collect::<Vec<_>>());
            call.value = source[start..end].iter().collect();
            call.kind = if attribute {
                TokenType::Attribute
            } else {
                TokenType::MacroTree
            };
            call.raw_span = Some((start, end));
            call.span = None;
        }
        result.push(call);
    }
    local_items(result, source, chars)
}

fn local_start(prev: Option<&Lexeme>, item: &Lexeme, next: Option<&Lexeme>) -> bool {
    let keyword = match item.value.as_str() {
        "async" => next.is_some_and(|t| t.value == "fn"),
        "unsafe" => next.is_some_and(|t| matches!(t.value.as_str(), "extern" | "fn")),
        "extern" => next.is_some_and(|t| {
            t.kind == TokenType::Text || matches!(t.value.as_str(), "{" | "crate")
        }),
        _ => {
            matches!(
                item.value.as_str(),
                "macro_rules!"
                    | "fn"
                    | "impl"
                    | "mod"
                    | "use"
                    | "struct"
                    | "union"
                    | "enum"
                    | "trait"
                    | "type"
                    | "const"
                    | "static"
            ) && next.is_some_and(|t| {
                t.kind == TokenType::Name || (item.value == "impl" && t.value == "<")
            })
        }
    };
    item.kind == TokenType::Name
        && keyword
        && prev.is_some_and(|t| {
            matches!(
                t.kind,
                TokenType::Attribute
                    | TokenType::Newline
                    | TokenType::LocalItem
                    | TokenType::Comment
            ) || t.kind == TokenType::Symbol && matches!(t.value.as_str(), ";" | "{" | "}")
        })
}

fn local_end(
    tokens: &mut impl Iterator<Item = Lexeme>,
    storage: bool,
) -> Result<usize, GrammarError> {
    let mut ends = Vec::new();
    for item in tokens {
        if item.kind != TokenType::Symbol {
            continue;
        }
        match item.value.as_str() {
            "(" => ends.push(")"),
            "[" => ends.push("]"),
            "{" => ends.push("}"),
            c @ (")" | "]" | "}") if ends.pop() != Some(c) => return Err(malformed()),
            _ => {}
        }
        if ends.is_empty() && (item.value == ";" || (!storage && item.value == "}")) {
            return Ok(item.raw_span.ok_or_else(malformed)?.1);
        }
    }
    Err(invalid("unterminated local item"))
}

fn local_items(
    tokens: Vec<Lexeme>,
    source: &str,
    chars: std::cell::OnceCell<Vec<char>>,
) -> Result<Vec<Lexeme>, GrammarError> {
    let mut result = Vec::new();
    let mut it = tokens.into_iter().peekable();
    let mut depth = 0usize;
    while let Some(mut item) = it.next() {
        if depth > 0 && local_start(result.last(), &item, it.peek()) {
            let start = item.raw_span.ok_or_else(malformed)?.0;
            let storage = matches!(item.value.as_str(), "const" | "static" | "type" | "use")
                && it.peek().is_none_or(|t| t.value != "fn");
            let end = local_end(&mut it, storage)?;
            let source = chars.get_or_init(|| source.chars().collect());
            item.value = source[start..end].iter().collect();
            item.kind = TokenType::LocalItem;
            item.raw_span = Some((start, end));
            item.span = None;
        } else if item.kind == TokenType::Symbol {
            match item.value.as_str() {
                "{" => depth += 1,
                "}" => depth = depth.saturating_sub(1),
                _ => {}
            }
        }
        result.push(item);
    }
    Ok(result)
}

pub(crate) fn read_local(code: &str) -> Result<Node, GrammarError> {
    thread_local! {static DEPTH:std::cell::Cell<usize> = const {std::cell::Cell::new(0)};}
    let depth = DEPTH.get();
    if depth >= 16 {
        return Err(invalid("local item nesting limit"));
    }
    DEPTH.set(depth + 1);
    let module = super::read_module(code, 0);
    DEPTH.set(depth);
    let module = module?;
    let items = module.nodes("members");
    if items.len() != 1 {
        return Err(invalid("expected one local item"));
    }
    Ok(Node::new("RattleLocalItem").with("item", items[0].clone()))
}

pub(crate) fn write_local(item: &Node) -> Result<String, GrammarError> {
    let mut text = String::new();
    super::write_item(item, &mut text)?;
    Ok(text.trim_end().to_owned())
}

pub(crate) fn macro_invocation(text: &str) -> Result<Node, GrammarError> {
    let (name, args) = text.split_once('!').ok_or_else(malformed)?;
    Ok(Node::new("RattleInvocation")
        .with("macro", true)
        .with("name", name)
        .with("tokens", lex(args.trim_start())))
}

pub(crate) fn macro_text(expr: &Node) -> Result<String, GrammarError> {
    Ok(format!(
        "{}!{}",
        expr.str("name").ok_or_else(malformed)?,
        tree_text(expr, "tokens")?
    ))
}

fn malformed() -> GrammarError {
    invalid("invalid macro rule or token tree")
}

fn lex(source: &str) -> Vec<String> {
    let mut offset = 0;
    let mut words = Vec::new();
    for m in source_tokens(source, false) {
        if m.start > offset {
            words.push(source[offset..m.start].to_owned());
        }
        words.push(m.word.to_owned());
        offset = m.end;
    }
    words
}

fn word(tokens: &[String], pos: usize) -> &str {
    tokens.get(pos).map_or("", String::as_str)
}

fn skip(tokens: &[String], pos: &mut usize) {
    while let Some(s) = tokens.get(*pos) {
        if !s.starts_with("//") && !s.starts_with("/*") && !s.trim().is_empty() {
            break;
        }
        *pos += 1;
    }
}

// The stack also covers nested repetitions, with no parser recursion.
fn group<'a>(tokens: &'a [String], pos: &mut usize) -> Result<&'a [String], GrammarError> {
    let start = *pos;
    let mut ends = Vec::new();
    loop {
        match word(tokens, *pos) {
            "(" => ends.push(")"),
            "[" => ends.push("]"),
            "{" => ends.push("}"),
            close @ (")" | "]" | "}") => {
                if ends.pop() != Some(close) {
                    return Err(malformed());
                }
            }
            "" => return Err(malformed()),
            _ if ends.is_empty() => return Err(malformed()),
            _ => {}
        }
        *pos += 1;
        if ends.is_empty() {
            return Ok(&tokens[start..*pos]);
        }
    }
}

fn rules(source: &str) -> Result<Vec<Node>, GrammarError> {
    let tokens = lex(source);
    let mut pos = 0;
    let mut arms = Vec::new();
    while pos < tokens.len() {
        let start = pos;
        skip(&tokens, &mut pos);
        if pos == tokens.len() {
            break;
        }
        let leading: Vec<_> = tokens[start..pos]
            .iter()
            .enumerate()
            .filter(|(_, word)| word.starts_with('/'))
            .map(|(i, word)| (start + i, word.as_str()))
            .collect();
        let mut arm = Node::new("RattleMacroRule");
        super::attach_comments(&mut arm, &leading, pos);
        if word(&tokens, pos) == "derive" {
            pos += 1;
            skip(&tokens, &mut pos);
            if word(&tokens, pos) != "(" {
                return Err(malformed());
            }
            arm.set("derive", group(&tokens, &mut pos)?.to_vec());
            skip(&tokens, &mut pos);
        }
        let matcher = group(&tokens, &mut pos)?;
        skip(&tokens, &mut pos);
        if word(&tokens, pos) != "=" || word(&tokens, pos + 1) != ">" {
            return Err(malformed());
        }
        pos += 2;
        skip(&tokens, &mut pos);
        let expansion = group(&tokens, &mut pos)?;
        arms.push(
            arm.with("matcher", matcher.to_vec())
                .with("expansion", expansion.to_vec()),
        );
        skip(&tokens, &mut pos);
        if pos < tokens.len() && word(&tokens, pos) != ";" {
            return Err(malformed());
        }
        pos += 1;
    }
    if arms.is_empty() {
        return Err(malformed());
    }
    Ok(arms)
}

// Unqualified print, text and vector macros have portable scalar forms.
pub(super) fn native(tokens: &[Token<'_>], i: usize) -> bool {
    invocation(tokens, i, false)
}

fn portable(name: &str) -> bool {
    matches!(
        name,
        "print" | "println" | "eprint" | "eprintln" | "vec" | "format"
    )
}

fn reads_position(source: &str) -> bool {
    if !source.contains("line") && !source.contains("column") {
        return false;
    }
    let (mut name, mut bang) = (false, false);
    for part in source_tokens(super::split_preamble(source).1, false) {
        let word = part.word;
        if word.starts_with("//") || word.starts_with("/*") {
            continue;
        }
        if bang && matches!(word, "(" | "[" | "{") {
            return true;
        }
        bang = name && word == "!";
        name = matches!(word, "line" | "column" | "r#line" | "r#column");
    }
    false
}

// The expansion site can be nested in another macro. Preserve all coordinates
// only for an unchanged emission, respecting adaptation and output rules.
pub(crate) fn positioned(meta: &Node, source: &str, from: &str, to: &str, text: String) -> String {
    if from == to
        && crate::formal::versions::split_version(to).0 == "rattle"
        && reads_position(source)
        && let Ok(ordinary) =
            crate::formal::emitter::emit_program(meta, to).and_then(|s| super::write(s, meta, true))
        && ordinary == text
        && let Some(syntax) = meta.concrete()
        && let Ok(original) = crate::reconstruct_concrete(syntax)
    {
        return original;
    }
    text
}

// In fragment mode a bare print can be a statement. Keep any surrounding
// declarations and attributed or qualified items in their crate instead.
pub(crate) fn standalone_macros(meta: &Node) -> bool {
    let Some(unit) = meta.node("rattle") else {
        return false;
    };
    let items = unit.nodes("structures");
    meta.flag("rattleLibrary") == Some(true)
        && meta.texts("imports").is_empty()
        && unit.nodes("crateAttributes").is_empty()
        && unit.nodes("ghosts").is_empty()
        && unit.nodes("routines").is_empty()
        && !items.is_empty()
        && items.iter().all(|item| {
            item.is("RattleMacroItem")
                && item.str("attributes") == Some("")
                && item.str("name").is_some_and(portable)
        })
}

fn invocation(tokens: &[Token<'_>], i: usize, item: bool) -> bool {
    let name = token(tokens, i);
    token(tokens, i + 1) == "!"
        && matches!(token(tokens, i + 2), "(" | "[" | "{")
        && identifier(name).is_ok()
        && !matches!(
            name,
            "return" | "if" | "while" | "else" | "break" | "match" | "for" | "in"
        )
        && (item || (i > 0 && token(tokens, i - 1) == ":") || !portable(name))
}

pub(super) fn read(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<Option<(Node, usize)>, GrammarError> {
    let at = |i| token(tokens, i);
    if identifier(at(pos)).is_err() {
        return Ok(None);
    }
    let attrs = source[start..tokens[pos].start].trim();
    if at(pos) == "macro_rules" {
        if at(pos + 1) != "!" || at(pos + 3) != "{" {
            return Err(malformed());
        }
        let body = &tokens[pos + 3];
        let arms = rules(&source[body.start + 1..body.end - 1])?;
        return Ok(Some((
            Node::new("RattleMacro")
                .with("attributes", attrs)
                .with("name", identifier(at(pos + 2))?)
                .with("arms", arms),
            pos + 3,
        )));
    }
    let mut i = pos;
    let Ok(name) = qualified_name(tokens, &mut i) else {
        return Ok(None);
    };
    // Item macros cannot be rewritten as statements in main.
    if !invocation(tokens, i - 1, true) {
        return Ok(None);
    }
    let open = tokens[i + 1].start;
    i += 2;
    let start = at(i - 1);
    let close = if start == "(" { ")" } else { "]" };
    // Top-level braces have already been grouped by the contract reader.
    let mut depth = usize::from(start != "{");
    while depth != 0 {
        match at(i) {
            "" => return Err(malformed()),
            s if s == start => depth += 1,
            s if s == close => depth -= 1,
            _ => {}
        }
        i += 1;
    }
    let terminated = at(i) == ";";
    if !terminated && start != "{" {
        return Err(malformed());
    }
    let args = lex(&source[open..tokens[i - 1].end]);
    group(&args, &mut 0)?;
    Ok(Some((
        Node::new("RattleMacroItem")
            .with("attributes", attrs)
            .with("name", name)
            .with("tokens", args)
            .with("terminated", terminated),
        if terminated { i } else { i - 1 },
    )))
}

fn tree_text(node: &Node, key: &str) -> Result<String, GrammarError> {
    let text = node.texts(key).concat();
    let tokens = lex(&text);
    let mut pos = 0;
    group(&tokens, &mut pos)?;
    if pos != tokens.len() {
        return Err(malformed());
    }
    Ok(text)
}

pub(super) fn write(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    let name = node.str("name").unwrap_or_default();
    if node.is("RattleMacroItem") {
        let args = tree_text(node, "tokens")?;
        let suffix = if args.starts_with('{') && node.flag("terminated") == Some(false) {
            ""
        } else {
            ";"
        };
        writeln!(output, "{name}!{args}{suffix}").unwrap();
        return Ok(());
    }
    writeln!(output, "macro_rules! {name} {{").unwrap();
    for arm in node.nodes("arms") {
        super::write_indented_comments(arm, output, "    ");
        let derive = if arm.fields.contains_key("derive") {
            let args = tree_text(arm, "derive")?;
            if !args.starts_with('(') {
                return Err(malformed());
            }
            format!("derive{args} ")
        } else {
            String::new()
        };
        writeln!(
            output,
            "    {derive}{} => {};",
            tree_text(arm, "matcher")?,
            tree_text(arm, "expansion")?
        )
        .unwrap();
    }
    output.push_str("}\n");
    Ok(())
}

pub(super) fn extern_crate(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<(Node, usize), GrammarError> {
    let mut i = pos + 1;
    super::expect(tokens, &mut i, "crate")?;
    identifier(token(tokens, i))?;
    i += 1;
    if token(tokens, i) == "as" {
        identifier(token(tokens, i + 1))?;
        i += 2;
    }
    let end = i;
    super::expect(tokens, &mut i, ";")?;
    let text = source[start..tokens[end].start].trim_end();
    Ok((Node::new("Import").with("text", text), end))
}

// Restore textual macro scope, when the scalar writer places main last.
pub(super) fn interleave(
    contracts: &Node,
    rendered: &[String],
    output: &mut String,
) -> Result<(), GrammarError> {
    let mut index = 0;
    for item in contracts.nodes("structures") {
        let before = item.number("afterRoutines").unwrap_or_default();
        while (index as f64) < before {
            output.push_str(
                rendered
                    .get(index)
                    .ok_or_else(|| invalid("invalid macro scope"))?,
            );
            index += 1;
        }
        super::write_item(item, output)?;
    }
    for code in &rendered[index..] {
        output.push_str(code);
    }
    Ok(())
}

// AnTT terms have their own alphabet. Retain a balanced clause before
// the expression lexer reaches its contents, respecting quoted braces.
pub(crate) fn closure_clause(word: &str, tokens: &[Lexeme], rest: &[char]) -> Option<String> {
    // A standalone proof in a native method has an AnTT term, which
    // may contain operators that have no executable token.
    if word == "prove!" && rest[6..].iter().find(|c| !c.is_whitespace()) == Some(&'{') {
        let code: String = rest.iter().collect();
        let mut depth = 0usize;
        for token in source_tokens(&code, false) {
            match token.word {
                "{" => depth += 1,
                "}" if depth == 1 => return Some(code[..token.end].to_owned()),
                "}" => depth -= 1,
                _ => {}
            }
        }
        return None;
    }
    if !super::CLAUSES.contains(&word) && word != "for" {
        return None;
    }
    let mut header = tokens.iter().rev().filter(|t| t.kind != TokenType::Newline);
    let mut last = header.next()?;
    if last.value == "move" {
        last = header.next()?;
    }
    if last.value != "async" {
        let boundary = tokens.iter().rev().find(|t| {
            t.kind == TokenType::RattleClause
                || (t.kind == TokenType::Name && t.value == "fn")
                || (t.kind == TokenType::Symbol
                    && matches!(t.value.as_str(), "|" | "||" | "{" | "}" | ";" | "="))
        })?;
        if boundary.kind == TokenType::Symbol
            && matches!(boundary.value.as_str(), "{" | "}" | ";" | "=")
        {
            return None;
        }
    }
    let code: String = rest.iter().collect();
    if word == "for" && !code[3..].trim_start().starts_with('"') {
        return None;
    }
    let mut depth = 0;
    let mut end = None;
    for token in source_tokens(&code, false) {
        let part = token.word;
        if part.starts_with("//") || part.starts_with("/*") {
            continue;
        }
        // A product such as |x| requires * { x } has no following body.
        if let Some(limit) = end {
            return (part == "{" || part == "for" || super::CLAUSES.contains(&part))
                .then(|| code[..limit].to_owned());
        }
        if part == "{" {
            depth += 1;
        } else if depth == 0 {
            if !(matches!(part, "*" | ":")
                || part.starts_with('"')
                || part.chars().all(|c| c.is_ascii_alphanumeric() || c == '_'))
            {
                return None;
            }
        } else if part == "}" {
            depth -= 1;
            if depth == 0 {
                end = Some(token.end);
            }
        }
    }
    None
}
