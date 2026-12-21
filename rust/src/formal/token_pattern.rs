//! Token templates share repeated bindings and preserve source boundaries.
use super::lexer::{Token, TokenType};
use std::collections::HashMap;

fn literal(word: &str) -> (TokenType, &str) {
    match word {
        "@nl" => (TokenType::Newline, "\n"),
        _ if word.bytes().all(|c| c.is_ascii_digit()) => (TokenType::Number, word),
        _ if word.as_bytes()[0].is_ascii_alphabetic() => (TokenType::Name, word),
        _ => (TokenType::Symbol, word),
    }
}

pub(super) type Bindings<'a> = HashMap<&'static str, &'a Token>;

pub(super) fn capture<'a>(tokens: &'a [Token], pattern: &[&'static str]) -> Option<Bindings<'a>> {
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

pub(super) fn emit(out: &mut Vec<Token>, pattern: &str, bindings: &Bindings<'_>, source: &[Token]) {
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

pub(super) fn boundary(token: &Token) -> bool {
    matches!(
        token.kind,
        TokenType::Newline | TokenType::Indent | TokenType::Dedent
    ) || (token.kind == TokenType::Symbol && matches!(token.value.as_str(), ";" | "{" | "}"))
}
