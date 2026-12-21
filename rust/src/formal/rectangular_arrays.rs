//! Independent, zero-filled integer rows with in-bounds scalar accesses
//! have the same behavior as a row-major NewArray and Index. Keep the
//! original token stream for the concrete syntax record.
use super::lexer::{InterpolationStyle, Token, TokenType};
use crate::meta::GrammarError;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

#[derive(serde::Deserialize)]
struct Rule {
    declaration: String,
    flat: String,
    access: String,
    index: String,
}

static RULES: LazyLock<HashMap<String, Rule>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/rectangular-arrays.json"
    ))
    .expect("rectangular array syntax")
});

fn literal(word: &str) -> (TokenType, &str) {
    match word {
        "|" => (TokenType::Newline, "\n"),
        "0" => (TokenType::Number, word),
        _ if word.as_bytes()[0].is_ascii_alphabetic() => (TokenType::Name, word),
        _ => (TokenType::Symbol, word),
    }
}

type Bindings<'a> = HashMap<&'a str, &'a str>;
struct Shape<'a> {
    stride: String,
    dimensions: [&'a str; 2],
}

type Matrices<'a> = HashMap<&'a str, Shape<'a>>;

fn valid_indices(bindings: &Bindings<'_>, shape: &Shape<'_>, matrices: &Matrices<'_>) -> bool {
    [bindings["$i"], bindings["$j"]]
        .into_iter()
        .zip(shape.dimensions)
        .all(|(index, limit)| {
            if matrices.contains_key(index) {
                return false;
            }
            match (index.parse::<u64>(), limit.parse::<u64>()) {
                (Ok(i), Ok(n)) => i < n,
                _ => true,
            }
        })
}

fn capture<'a>(tokens: &'a [Token], pattern: &[&'a str]) -> Option<Bindings<'a>> {
    let mut bindings = Bindings::new();
    for (&word, token) in pattern.iter().zip(tokens.get(..pattern.len())?) {
        if word.starts_with('$') {
            let integer = token.kind == TokenType::Number
                && token.value.bytes().all(|ch| ch.is_ascii_digit());
            if token.kind != TokenType::Name && (!integer || matches!(word, "$matrix" | "$loop")) {
                return None;
            }
            if *bindings.entry(word).or_insert(&token.value) != token.value {
                return None;
            }
        } else if literal(word) != (token.kind, token.value.as_str()) {
            return None;
        }
    }
    Some(bindings)
}

fn emit(
    output: &mut Vec<Token>,
    template: &str,
    bindings: &Bindings<'_>,
    stride: &str,
    tokens: &[Token],
) {
    let start = output.len();
    let first = &tokens[0];
    for word in template.split_whitespace() {
        let (kind, value) = if word == "$stride" {
            (TokenType::Name, stride)
        } else if let Some(&v) = bindings.get(word) {
            let kind = if v.as_bytes()[0].is_ascii_digit() {
                TokenType::Number
            } else {
                TokenType::Name
            };
            (kind, v)
        } else {
            literal(word)
        };
        output.push(Token {
            kind,
            value: value.to_owned(),
            span: None,
            raw_span: None,
            ..first.clone()
        });
    }
    output[start].raw_span = first.raw_span;
    output.last_mut().unwrap().raw_span = tokens.last().unwrap().raw_span;
}

fn declare<'a>(
    matrices: &mut Matrices<'a>,
    bindings: &Bindings<'a>,
    used: &mut HashSet<String>,
    line: usize,
) -> Result<(), GrammarError> {
    let matrix = bindings["$matrix"];
    let counter = bindings.get("$loop").copied();
    if [bindings["$rows"], bindings["$cols"]]
        .iter()
        .any(|&v| matrices.contains_key(v) || v == matrix || Some(v) == counter)
        || matrices.contains_key(matrix)
        || counter.is_some_and(|v| v == matrix || matrices.contains_key(v))
    {
        return Err(GrammarError::syntax(
            "Conflicting rectangular array bindings",
            line,
        ));
    }
    let mut stride = "utstride".to_owned();
    let mut index = 1;
    while !used.insert(stride.clone()) {
        stride = format!("utstride{index}");
        index += 1;
    }
    matrices.insert(
        matrix,
        Shape {
            stride,
            dimensions: [bindings["$rows"], bindings["$cols"]],
        },
    );
    Ok(())
}

pub(super) fn flatten(tokens: &[Token], language: &str) -> Result<Vec<Token>, GrammarError> {
    let Some(rule) = RULES.get(language) else {
        return Ok(tokens.to_vec());
    };
    let declaration = rule.declaration.split_whitespace().collect::<Vec<_>>();
    let access = rule.access.split_whitespace().collect::<Vec<_>>();
    let mut matrices = Matrices::new();
    let mut used = None;
    let mut output = Vec::with_capacity(tokens.len());
    let mut pos = 0;
    while let Some(token) = tokens.get(pos) {
        if token.kind == TokenType::Text
            && token.style != InterpolationStyle::Plain
            && matrices.keys().any(|&matrix| token.value.contains(matrix))
        {
            return Err(GrammarError::syntax(
                "Unsupported rectangular array interpolation",
                token.line,
            ));
        }
        if token.kind == TokenType::Name {
            if let Some(shape) = matrices.get(token.value.as_str()) {
                let bindings = capture(&tokens[pos..], &access)
                    .filter(|b| valid_indices(b, shape, &matrices))
                    .filter(|_| {
                        tokens
                            .get(pos + access.len())
                            .is_none_or(|t| t.value != "[")
                    })
                    .ok_or_else(|| {
                        GrammarError::syntax(
                            "Expected two scalar indices for a rectangular array",
                            token.line,
                        )
                    })?;
                emit(
                    &mut output,
                    &rule.index,
                    &bindings,
                    &shape.stride,
                    &tokens[pos..pos + access.len()],
                );
                pos += access.len();
                continue;
            }
            if let Some(bindings) = capture(&tokens[pos..], &declaration) {
                if let Some(next) = tokens.get(pos + declaration.len())
                    && !matches!(
                        next.kind,
                        TokenType::Newline | TokenType::Comment | TokenType::End
                    )
                    && !matches!(next.value.as_str(), ";" | "}")
                {
                    return Err(GrammarError::syntax(
                        "Expected a standalone rectangular array constructor",
                        next.line,
                    ));
                }
                let names =
                    used.get_or_insert_with(|| tokens.iter().map(|t| t.value.clone()).collect());
                declare(&mut matrices, &bindings, names, token.line)?;
                emit(
                    &mut output,
                    &rule.flat,
                    &bindings,
                    &matrices[bindings["$matrix"]].stride,
                    &tokens[pos..pos + declaration.len()],
                );
                pos += declaration.len();
                continue;
            }
        }
        output.push(token.clone());
        pos += 1;
    }
    Ok(output)
}
