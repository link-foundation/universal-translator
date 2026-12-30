//! Kova uses a wildcard for an unread counter. Preserve the source spelling
//! for round trips, and allocate a fresh variable for handwritten wildcards.
use super::{Node, Parser};
use crate::formal::lexer::TokenType;
use crate::meta::{names::neutral_name, walk};
use std::collections::HashSet;

const PREFIX: &str = "Universal Translator unused counter: ";

fn unused(body: &Node, identifier: &str) -> bool {
    let mut found = false;
    walk(body, |part| {
        found |= part.str("name") == Some(identifier) || part.str("callee") == Some(identifier);
    });
    !found
}

pub(super) fn counter_note(statement: &Node) -> Option<String> {
    let variable = statement.str("variable")?;
    unused(statement.node("body")?, variable).then(|| format!("// {PREFIX}{variable}"))
}

fn source_name(item: &Node, body: &Node) -> Option<String> {
    if !item.is("Comment") {
        return None;
    }
    let identifier = item.str("text")?.strip_prefix(PREFIX)?;
    (identifier.starts_with(|c: char| c.is_alphabetic() || c == '_')
        && identifier.chars().all(|c| c.is_alphanumeric() || c == '_')
        && !neutral_name(identifier).is_empty()
        && unused(body, identifier))
    .then(|| identifier.to_owned())
}

#[derive(Default)]
struct Counters {
    names: Option<HashSet<String>>,
    next: usize,
}

fn fresh_name(p: &mut Parser) -> String {
    if p.state::<Counters>().names.is_none() {
        p.state::<Counters>().names = Some(
            p.tokens
                .iter()
                .filter(|t| t.kind == TokenType::Name)
                .map(|t| neutral_name(&t.value))
                .collect(),
        );
    }
    let state = p.state::<Counters>();
    let used = state.names.as_ref().expect("collected source names");
    loop {
        let candidate = format!("kova_unused{}", state.next);
        state.next += 1;
        if !used.contains(&neutral_name(&candidate)) {
            return candidate;
        }
    }
}

pub(super) fn name_counters(p: &mut Parser, items: Vec<Node>) -> Vec<Node> {
    let mut result = Vec::with_capacity(items.len());
    for mut item in items {
        if item.is("CountingLoop") && item.str("variable") == Some("_") {
            let original = result
                .last()
                .and_then(|last| source_name(last, item.node("body")?));
            if original.is_some() {
                result.pop();
            }
            item = item.with("variable", original.unwrap_or_else(|| fresh_name(p)));
        }
        result.push(item);
    }
    result
}
