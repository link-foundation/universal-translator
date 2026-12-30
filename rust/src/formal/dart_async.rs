//! Preserve the synchronous operation order across Dart's async services.
use super::{
    languages::Syntax,
    lexer::{TokenType, tokenize},
};
use crate::meta::GrammarError;
use regex::Regex;
use std::{
    collections::{HashMap, HashSet},
    sync::LazyLock,
};

const SERVICES: [&str; 7] = [
    "threadJoin",
    "tcpListen",
    "tcpConnect",
    "tcpAccept",
    "tcpSend",
    "tcpReceive",
    "tcpClose",
];
type Edit = (usize, usize, String);

fn edits(chars: &[char], mut changes: Vec<Edit>) -> Option<String> {
    changes.sort_by_key(|c| c.0);
    let mut start = 0;
    let mut result = String::new();
    for (from, to, text) in changes {
        result.extend(chars.get(start..from)?);
        result.push_str(&text);
        start = to;
    }
    result.extend(chars.get(start..)?);
    Some(result)
}

fn affected<'a>(calls: &[(&'a str, usize, &'a str)]) -> HashSet<&'a str> {
    let mut callers = HashMap::<&str, Vec<&str>>::new();
    for &(name, _, caller) in calls {
        callers.entry(name).or_default().push(caller);
    }
    let mut queue = SERVICES.to_vec();
    let mut names = HashSet::new();
    while let Some(name) = queue.pop() {
        if names.insert(name)
            && let Some(next) = callers.get(name)
        {
            queue.extend(next);
        }
    }
    names
}

pub(super) fn write(source: String, syntax: &Syntax) -> Result<String, GrammarError> {
    if syntax.id != "dart"
        || !source.contains("common_library.dart")
        || !SERVICES.iter().any(|id| source.contains(&format!("{id}(")))
    {
        return Ok(source);
    }
    static SIGNATURE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"^(\S+) (\w+)\(.*\) \{$").unwrap());
    let chars = source.chars().collect::<Vec<_>>();
    let mut position = 0;
    let lines = source
        .split('\n')
        .map(|line| {
            let start = position;
            position += line.chars().count() + 1;
            (start, line)
        })
        .collect::<Vec<_>>();
    let tokens = tokenize(&source, syntax)?;
    let mut headings = vec![];
    let mut calls = vec![];
    let mut caller = "";
    for pair in tokens.windows(2) {
        let token = &pair[0];
        if token.kind != TokenType::Name || pair[1].value != "(" {
            continue;
        }
        let (start, line) = lines[token.line - 1];
        let name = token.value.as_str();
        if let Some(captures) = SIGNATURE.captures(line)
            && &captures[2] == name
        {
            caller = name;
            headings.push((
                name,
                start,
                start + line.chars().count(),
                captures[1].to_owned(),
            ));
        } else if let Some((at, _)) = token.span {
            calls.push((name, at, caller));
        }
    }
    let names = affected(&calls);
    let mut changes = vec![];
    for (name, start, end, ty) in headings {
        if names.contains(name) {
            changes.push((start, start + ty.chars().count(), format!("Future<{ty}>")));
            changes.push((end - 1, end - 1, "async ".into()));
        }
    }
    for (name, start, _) in calls {
        if names.contains(name) {
            changes.push((start, start, "await ".into()));
        }
    }
    Ok(edits(&chars, changes).unwrap_or(source))
}

// Invert the protocol only if regenerating the awaits reproduces the source.
pub(super) fn read(source: &str, syntax: &Syntax) -> Result<Option<String>, GrammarError> {
    if syntax.id != "dart"
        || !source.contains("common_library.dart")
        || !source.contains(" async {")
    {
        return Ok(None);
    }
    let mut changes = vec![];
    let chars = source.chars().collect::<Vec<_>>();
    for token in tokenize(source, syntax)? {
        if token.kind != TokenType::Name {
            continue;
        }
        let Some((start, end)) = token.span else {
            continue;
        };
        if token.value == "Future" && chars.get(end) == Some(&'<') {
            if let Some(index) = chars[end..].windows(2).position(|pair| pair == ['>', ' ']) {
                let close = end + index;
                changes.push((start, close + 1, chars[end + 1..close].iter().collect()));
            }
        } else if matches!(token.value.as_str(), "async" | "await") {
            changes.push((start, end + 1, String::new()));
        }
    }
    let Some(plain) = edits(&chars, changes) else {
        return Ok(None);
    };
    Ok((write(plain.clone(), syntax)? == source).then_some(plain))
}
