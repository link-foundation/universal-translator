//! Substitute explicit state only for isolated vector closures whose
//! invocations occupy entire binding statements. Preserve original tokens
//! for the lossless concrete record.
use super::lexer::{InterpolationStyle, Token, TokenType};
use crate::meta::GrammarError;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

#[derive(serde::Deserialize)]
struct Rule {
    factory: String,
    initial: String,
    bind: String,
    create: String,
    read: Option<String>,
    apply: String,
}

static RULES: LazyLock<HashMap<String, Vec<Rule>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/stateful-closures.json"))
        .expect("stateful closure syntax")
});

fn literal(word: &str) -> (TokenType, &str) {
    match word {
        "@nl" => (TokenType::Newline, "\n"),
        "0" => (TokenType::Number, word),
        _ if word.as_bytes()[0].is_ascii_alphabetic() => (TokenType::Name, word),
        _ => (TokenType::Symbol, word),
    }
}

type Bindings<'a> = HashMap<&'static str, &'a Token>;

fn capture<'a>(tokens: &'a [Token], pattern: &[&'static str]) -> Option<Bindings<'a>> {
    let mut bindings = Bindings::new();
    for (&word, token) in pattern.iter().zip(tokens.get(..pattern.len())?) {
        match word {
            "@in" | "@inner" if token.kind == TokenType::Indent => {
                bindings.insert(word, token);
            }
            "@out" | "@back" if token.kind == TokenType::Dedent => {
                bindings.insert(word, token);
            }
            _ if word.starts_with('$') => {
                if token.kind != TokenType::Name
                    && !(word == "$arg" && token.kind == TokenType::Number)
                {
                    return None;
                }
                let expected = bindings.entry(word).or_insert(token);
                if expected.kind != token.kind || expected.value != token.value {
                    return None;
                }
            }
            _ if literal(word) != (token.kind, token.value.as_str()) => return None,
            _ => {}
        }
    }
    Some(bindings)
}

fn emit(out: &mut Vec<Token>, pattern: &str, bindings: &Bindings<'_>, source: &[Token]) {
    let offset = out.len();
    let first = &source[0];
    for word in pattern.split_whitespace() {
        let (kind, value) = bindings
            .get(word)
            .map_or_else(|| literal(word), |t| (t.kind, t.value.as_str()));
        out.push(Token {
            kind,
            value: value.to_owned(),
            raw_span: None,
            span: None,
            ..first.clone()
        });
    }
    out[offset].raw_span = first.raw_span;
    out.last_mut().unwrap().raw_span = source.last().unwrap().raw_span;
}

fn invalid(token: &Token) -> GrammarError {
    GrammarError::syntax("Unsupported stateful closure binding or escape", token.line)
}

struct Entry<'a> {
    step: &'a Token,
    factory: bool,
    count: usize,
}
type Tracked<'a> = HashMap<&'a str, Entry<'a>>;

fn register<'a>(
    tracked: &mut Tracked<'a>,
    token: &'a Token,
    step: &'a Token,
    factory: bool,
) -> Result<(), GrammarError> {
    if tracked
        .insert(
            &token.value,
            Entry {
                step,
                factory,
                count: 1,
            },
        )
        .is_some()
    {
        return Err(invalid(token));
    }
    Ok(())
}

fn validate(
    tokens: &[Token],
    tracked: &mut Tracked<'_>,
    helpers: &HashSet<&str>,
) -> Result<(), GrammarError> {
    for (pos, token) in tokens.iter().enumerate() {
        if token.kind == TokenType::Text
            && token.style != InterpolationStyle::Plain
            && tracked.keys().any(|&name| token.value.contains(name))
        {
            return Err(invalid(token));
        }
        if token.kind != TokenType::Name {
            continue;
        }
        if let Some(entry) = tracked.get_mut(token.value.as_str()) {
            entry.count = entry.count.checked_sub(1).ok_or_else(|| invalid(token))?;
        }
        if helpers.contains(token.value.as_str())
            && tokens.get(pos + 1).is_none_or(|t| t.value != "(")
        {
            return Err(invalid(token));
        }
    }
    Ok(())
}

fn boundary(token: &Token) -> bool {
    matches!(
        token.kind,
        TokenType::Newline | TokenType::Indent | TokenType::Dedent
    ) || (token.kind == TokenType::Symbol && matches!(token.value.as_str(), ";" | "{" | "}"))
}

pub(super) fn thread_state(tokens: Vec<Token>, language: &str) -> Result<Vec<Token>, GrammarError> {
    RULES
        .get(language)
        .into_iter()
        .flatten()
        .try_fold(tokens, apply_rule)
}

fn apply_rule(tokens: Vec<Token>, rule: &'static Rule) -> Result<Vec<Token>, GrammarError> {
    let words = |pattern: &'static str| pattern.split_whitespace().collect::<Vec<_>>();
    let factory = words(&rule.factory);
    if !tokens
        .iter()
        .any(|t| t.kind == TokenType::Name && t.value == factory[0])
    {
        return Ok(tokens);
    }
    let bind = words(&rule.bind);
    let read = rule.read.as_deref().map(words);
    let mut tracked = Tracked::new();
    let mut helpers = HashSet::new();
    let mut out = Vec::new();
    let mut previous = 0;
    for (pos, token) in tokens.iter().enumerate() {
        if pos < previous
            || token.kind != TokenType::Name
            || (pos > 0 && !boundary(&tokens[pos - 1]))
        {
            continue;
        }
        let (bindings, length, replacement) =
            if let Some(bindings) = capture(&tokens[pos..], &factory) {
                let mut names = HashSet::new();
                if bindings
                    .iter()
                    .any(|(key, t)| key.starts_with('$') && !names.insert(&t.value))
                {
                    return Err(invalid(token));
                }
                register(&mut tracked, bindings["$factory"], bindings["$step"], true)?;
                helpers.insert(bindings["$step"].value.as_str());
                helpers.insert(bindings["$seed"].value.as_str());
                (bindings, factory.len(), &rule.initial)
            } else {
                if tracked.is_empty() {
                    continue;
                }
                let (mut bindings, length, is_read) =
                    if let Some(fields) = capture(&tokens[pos..], &bind) {
                        (fields, bind.len(), false)
                    } else if let Some(pattern) = &read
                        && let Some(fields) = capture(&tokens[pos..], pattern)
                    {
                        (fields, pattern.len(), true)
                    } else {
                        continue;
                    };
                let Some(entry) = tracked.get_mut(bindings["$callee"].value.as_str()) else {
                    continue;
                };
                if read.is_some() && entry.factory == is_read {
                    return Err(invalid(token));
                }
                entry.count += 1;
                let step = entry.step;
                if entry.factory {
                    register(&mut tracked, bindings["$stream"], step, false)?;
                    (bindings, length, &rule.create)
                } else {
                    bindings.insert("$step", step);
                    (bindings, length, &rule.apply)
                }
            };
        out.extend_from_slice(&tokens[previous..pos]);
        previous = pos + length;
        emit(&mut out, replacement, &bindings, &tokens[pos..previous]);
    }
    if previous == 0 {
        return Ok(tokens);
    }
    validate(&tokens, &mut tracked, &helpers)?;
    out.extend_from_slice(&tokens[previous..]);
    Ok(out)
}
