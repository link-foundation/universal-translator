//! Retain AnTT propositions as proof obligations, separate from runtime code.
use crate::meta::{GrammarError, Node};
use regex::Regex;
use std::collections::HashMap;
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
        Regex::new(r"#\s*\[|\b(?:pub\s+fn|ghost|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b").unwrap()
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
}

// Treat each balanced group as one token, preserving the original AnTT text.
fn top_level(source: &str) -> Result<Vec<Token<'_>>, GrammarError> {
    static TOKEN: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(
            r#""(?:\\[\s\S]|[^"\\])*"|'(?:\\.|[^'\\])'|//[^\n]*|/\*[\s\S]*?\*/|[A-Za-z_]\w*|\S"#,
        )
        .unwrap()
    });
    let mut tokens = Vec::new();
    let mut depth = 0;
    for m in TOKEN.find_iter(source) {
        let word = m.as_str();
        if word.starts_with("//") || word.starts_with("/*") {
            continue;
        }
        if depth == 0 {
            tokens.push(Token {
                word,
                start: m.start(),
                end: m.end(),
            });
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

fn routine(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<(Node, usize, usize), GrammarError> {
    static BINDER: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"^[A-Za-z_]\w*$").unwrap());
    let word = |index| tokens.get(index).map_or("", |t: &Token<'_>| t.word);
    let name = word(pos + 1);
    let mut index = pos + 2;
    while index < tokens.len() && word(index) != ")" {
        index += 1;
    }
    index += 1;
    while index < tokens.len() && word(index) != "{" && !CLAUSES.contains(&word(index)) {
        index += 1;
    }
    let header_end = tokens
        .get(index)
        .ok_or_else(|| invalid("missing function body"))?
        .start;
    let mut conditions = Vec::new();
    while CLAUSES.contains(&word(index)) {
        let keyword = word(index);
        index += 1;
        let binder = if word(index) == "{" {
            ""
        } else {
            if !BINDER.is_match(word(index)) {
                return Err(invalid("invalid AnTT binder"));
            }
            index += 1;
            word(index - 1)
        };
        conditions.push(
            Node::new("RattleClause")
                .with("keyword", keyword)
                .with("binder", binder)
                .with("term", proposition(source, tokens.get(index))?),
        );
        index += 1;
    }
    if word(index) != "{" {
        return Err(invalid(&format!("expected body for {name}")));
    }
    let signature = source[tokens[pos].start..header_end]
        .split_whitespace()
        .collect::<String>();
    let declaration = Node::new("RattleRoutine")
        .with("name", name)
        .with("attributes", source[start..tokens[pos].start].trim())
        .with("signature", signature)
        .with("conditions", conditions);
    Ok((declaration, header_end, index))
}

pub(crate) fn read(source: &str, language: &str) -> Result<Option<(String, Node)>, GrammarError> {
    if !present(source, language) {
        return Ok(None);
    }
    let tokens = top_level(source)?;
    let word = |index| tokens.get(index).map_or("", |t: &Token<'_>| t.word);
    let mut ghosts = Vec::new();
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
    while pos < tokens.len() {
        let start = tokens[pos].start;
        if word(pos) == "ghost" && word(pos + 1) == "{" {
            ghosts.push(
                Node::new("RattleImport").with("term", proposition(source, tokens.get(pos + 1))?),
            );
            if word(pos + 2) != ";" {
                return Err(invalid("expected semicolon after ghost import"));
            }
            erase(start, tokens[pos + 2].end);
            pos += 3;
            continue;
        }
        let first = pos;
        while word(pos) == "#" && word(pos + 1) == "[" && word(pos + 3) == "]" {
            pos += 4;
        }
        if word(pos) == "pub" {
            pos += 1;
        }
        if word(pos) != "fn" {
            if first != pos {
                return Err(invalid("expected function"));
            }
            pos += 1;
            continue;
        }
        let (declaration, header_end, index) = routine(source, &tokens, pos, start)?;
        if first != pos || !declaration.nodes("conditions").is_empty() {
            erase(start, tokens[pos].start);
            erase(header_end, tokens[index].start);
        }
        routines.push(declaration);
        pos = index + 1;
    }
    if !ghosts.is_empty() || cursor > 0 {
        code.push_str(&source[cursor..]);
        return Ok(Some((
            code,
            Node::new("RattleContracts")
                .with("ghosts", ghosts)
                .with("routines", routines),
        )));
    }
    Ok(None)
}

pub(crate) fn require(meta: &Node, target: &str) -> Result<(), GrammarError> {
    if meta.node("rattle").is_some() && target != "rattle" {
        return Err(invalid(&format!(
            "cannot preserve AnTT obligations in {target}"
        )));
    }
    Ok(())
}

pub(crate) fn write(text: String, meta: &Node) -> Result<String, GrammarError> {
    static EMPTY_MAIN: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"\n+fn main\(\) \{\s*\}\s*$").unwrap());
    let Some(contracts) = meta.node("rattle") else {
        return Ok(text);
    };
    let mut remaining: HashMap<_, _> = contracts
        .nodes("routines")
        .into_iter()
        .filter_map(|n| Some((n.str("name")?, n)))
        .collect();
    let main = remaining.contains_key("main");
    let mut output = String::new();
    for import in contracts.nodes("ghosts") {
        writeln!(
            output,
            "ghost {{ {} }};",
            import.str("term").unwrap_or_default()
        )
        .unwrap();
    }
    let tokens = top_level(&text)?;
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
        let (generated, _, index) = routine(&text, &tokens, pos, token.start)?;
        if generated.str("signature") != node.str("signature") {
            return Err(invalid("signature changed during emission"));
        }
        output.push_str(&text[cursor..token.start]);
        if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
            write!(output, "{attrs} ").unwrap();
        }
        cursor = tokens[index].start;
        output.push_str(text[token.start..cursor].trim_end());
        let conditions = node.nodes("conditions");
        for clause in &conditions {
            write!(
                output,
                "\n    {}",
                clause.str("keyword").unwrap_or_default()
            )
            .unwrap();
            if let Some(name) = clause.str("binder").filter(|s| !s.is_empty()) {
                write!(output, " {name}").unwrap();
            }
            write!(output, " {{ {} }}", clause.str("term").unwrap_or_default()).unwrap();
        }
        output.push(if conditions.is_empty() { ' ' } else { '\n' });
    }
    if !remaining.is_empty() {
        return Err(invalid("routine renamed or removed during emission"));
    }
    output.push_str(&text[cursor..]);
    if !main && let Some(suffix) = EMPTY_MAIN.find(&output) {
        output.truncate(suffix.start());
        output.push('\n');
    }
    Ok(output)
}
