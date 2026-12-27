//! Lossless records for line-oriented readers and incomplete source.

use std::sync::LazyLock;

use regex::Regex;

use crate::meta::{Node, Value};
use crate::partial::{Part, PartStatus};
use crate::source_origins::{SourceOrigin, comment_origins};

static LEXEMES: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"[\p{L}\p{M}\p{N}_\x{200c}\x{200d}]+|[^\s\x{feff}]").expect("source lexemes")
});

fn leaf(kind: &str, token_type: &str, source: &str, start: usize, end: usize) -> Node {
    Node::new(kind)
        .with("type", token_type)
        .with("start", start as f64)
        .with("end", end as f64)
        .with("text", &source[start..end])
}

fn production(concept: &str, rule: &str, start: usize, end: usize) -> Node {
    Node::new("Production")
        .with("rule", rule)
        .with("concept", concept)
        .with("start", start as f64)
        .with("end", end as f64)
}

fn record(
    source: &str,
    concept: &str,
    origin: &SourceOrigin,
    starts: &[usize],
    result: &mut Vec<Node>,
) {
    if &*origin.source == source {
        let mut lines = origin.lines.clone();
        lines.sort_unstable();
        lines.dedup();
        let mut index = 0;
        while index < lines.len() {
            let first = lines[index];
            let mut last = first;
            while lines.get(index + 1) == Some(&(last + 1)) {
                index += 1;
                last = lines[index];
            }
            if let Some(start) = starts.get(first) {
                result.push(production(
                    concept,
                    "source-lines",
                    *start,
                    starts.get(last + 1).copied().unwrap_or(source.len()),
                ));
            }
            index += 1;
        }
    }
}

fn productions(source: &str, tree: &Node, starts: &[usize], result: &mut Vec<Node>) {
    if let Some(origin) = &tree.origin {
        record(source, &tree.kind, origin, starts, result);
    }
    // Header notes are grouped as strings, with their origins on the parent.
    for key in ["comments", "mainComments"] {
        for origin in comment_origins(tree, key).into_iter().flatten() {
            record(source, "Comment", &origin, starts, result);
        }
    }
    fn visit(source: &str, value: &Value, starts: &[usize], result: &mut Vec<Node>) {
        match value {
            Value::Node(node) => productions(source, node, starts, result),
            Value::List(items) => items
                .iter()
                .for_each(|item| visit(source, item, starts, result)),
            _ => {}
        }
    }
    tree.fields
        .values()
        .for_each(|value| visit(source, value, starts, result));
}

pub(crate) fn source_syntax(
    source: &str,
    language: &str,
    tree: Option<&Node>,
    parts: &[Part],
) -> Node {
    let starts: Vec<_> = std::iter::once(0)
        .chain(source.match_indices('\n').map(|(index, _)| index + 1))
        .collect();
    let mut views = Vec::new();
    if let Some(tree) = tree {
        productions(source, tree, &starts, &mut views);
    }
    // A parsed comment owns the line except indentation and its line
    // ending. Never infer a comment from punctuation in an ordinary token.
    let comments: std::collections::HashMap<_, _> = views
        .iter()
        .filter(|view| view.str("concept") == Some("Comment"))
        .filter_map(|view| {
            let start = view.number("start")? as usize;
            let end = view.number("end")? as usize;
            let text = &source[start..end];
            let line = text
                .strip_suffix("\r\n")
                .or_else(|| text.strip_suffix('\n'))
                .unwrap_or(text);
            let content = line.trim_start();
            (!content.is_empty() && !line.contains('\n'))
                .then_some((start + line.len() - content.len(), start + line.len()))
        })
        .collect();
    let mut children = Vec::new();
    let mut position = 0;
    for token in LEXEMES.find_iter(source) {
        if token.start() < position {
            continue;
        }
        if token.start() > position {
            children.push(leaf("Trivia", "layout", source, position, token.start()));
        }
        if let Some(&end) = comments.get(&token.start()) {
            children.push(leaf("Token", "comment", source, token.start(), end));
            position = end;
            continue;
        }
        let first = token.as_str().chars().next().expect("nonempty lexeme");
        let token_type = if first == '_' || crate::natural::tokens::is_letter(first) {
            "word"
        } else {
            "symbol"
        };
        children.push(leaf(
            "Token",
            token_type,
            source,
            token.start(),
            token.end(),
        ));
        position = token.end();
    }
    if position < source.len() {
        children.push(leaf("Trivia", "layout", source, position, source.len()));
    }
    let mut errors = Vec::new();
    for part in parts {
        let start = starts.get(part.start).copied().unwrap_or(source.len());
        let end = starts.get(part.end).copied().unwrap_or(source.len());
        if part.status == PartStatus::Read {
            views.push(production(
                part.kind.map_or("fragment", |kind| kind.as_str()),
                "fragment",
                start,
                end,
            ));
        } else {
            errors.push(
                Node::new("Error")
                    .with("start", start as f64)
                    .with("end", end as f64)
                    .with("message", part.message.as_deref().unwrap_or_default()),
            );
        }
    }
    crate::concrete_syntax::record(source, language, children, views).with("errors", errors)
}

pub(crate) fn source_tree(source: &str, language: &str, tree: &Node) -> Node {
    Node::new("SourceProgram")
        .with("language", language)
        .with("syntax", source_syntax(source, language, Some(tree), &[]))
}
