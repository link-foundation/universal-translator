//! Flatten closed object parameters into ordinary parameters. Only
//! integer literals may change position, so argument evaluation is stable.
use super::lexer::{InterpolationStyle, Token, TokenType};
use super::token_pattern::{Bindings, boundary, capture, emit};
use crate::meta::GrammarError;
use std::collections::HashMap;
use std::sync::LazyLock;

type Rule = HashMap<String, String>;
type Patterns = HashMap<&'static str, Vec<&'static str>>;
static RULES: LazyLock<HashMap<String, Rule>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/named-parameters.json"))
        .expect("named parameter syntax")
});

fn invalid(token: &Token) -> GrammarError {
    GrammarError::syntax("Unsupported named parameter binding or escape", token.line)
}

fn symbol(token: Option<&Token>, value: &str) -> bool {
    token.is_some_and(|t| t.kind == TokenType::Symbol && t.value == value)
}

fn integer(token: &Token) -> Option<&str> {
    (token.kind == TokenType::Number && token.value.bytes().all(|c| c.is_ascii_digit()))
        .then_some(token.value.as_str())
}

struct Spec<'a> {
    start: usize,
    end: usize,
    bindings: Bindings<'a>,
    fields: Vec<(&'a Token, Option<&'a str>)>,
    id: &'a str,
    ty: Option<&'a str>,
    object: Option<&'a str>,
}

impl Spec<'_> {
    fn has_field(&self, name: &str) -> bool {
        self.fields.iter().any(|(t, _)| t.value == name)
    }
}

fn signature<'a>(
    tokens: &'a [Token],
    start: usize,
    patterns: &Patterns,
    language: &str,
) -> Option<Spec<'a>> {
    let mut bindings = capture(&tokens[start..], &patterns["start"])?;
    let mut end = start + patterns["start"].len();
    let mut fields: Vec<(&Token, Option<&str>)> = Vec::new();
    loop {
        let field = capture(&tokens[end..], &patterns["field"])?["$field"];
        if fields.iter().any(|(t, _)| t.value == field.value) {
            return None;
        }
        end += patterns["field"].len();
        let mut fallback = (language == "go").then_some("0");
        if language == "javascript" && symbol(tokens.get(end), "=") {
            fallback = Some(integer(tokens.get(end + 1)?)?);
            end += 2;
        }
        fields.push((field, fallback));
        if !symbol(tokens.get(end), patterns["separator"][0]) {
            break;
        }
        end += 1;
    }
    let last = capture(&tokens[end..], &patterns["end"])?;
    let ty = bindings.get("$type").map(|t| t.value.as_str());
    if ty != last.get("$type").map(|t| t.value.as_str()) {
        return None;
    }
    bindings.extend(last);
    let id = bindings["$fn"].value.as_str();
    let object = bindings.get("$object").map(|t| t.value.as_str());
    Some(Spec {
        start,
        end: end + patterns["end"].len(),
        bindings,
        fields,
        id,
        ty,
        object,
    })
}

#[derive(Default)]
struct Definitions<'a> {
    by_position: HashMap<usize, Spec<'a>>,
    by_name: HashMap<&'a str, usize>,
}

fn declarations<'a>(
    tokens: &'a [Token],
    patterns: &Patterns,
    language: &str,
) -> Result<Definitions<'a>, GrammarError> {
    let mut definitions = Definitions::default();
    for (pos, token) in tokens.iter().enumerate() {
        if token.value != patterns["start"][0] || (pos > 0 && !boundary(&tokens[pos - 1])) {
            continue;
        }
        let Some(spec) = signature(tokens, pos, patterns, language) else {
            continue;
        };
        for key in [Some(spec.id), spec.ty].into_iter().flatten() {
            if spec.has_field(key)
                || spec.object == Some(key)
                || definitions.by_name.insert(key, pos).is_some()
            {
                return Err(invalid(token));
            }
        }
        definitions.by_position.insert(pos, spec);
    }
    Ok(definitions)
}

fn header(out: &mut Vec<Token>, tokens: &[Token], rule: &Rule, spec: &Spec<'_>) {
    emit(
        out,
        &rule["head"],
        &spec.bindings,
        &tokens[spec.start..spec.end],
    );
    out.last_mut().unwrap().raw_span = spec.bindings["$fn"].raw_span;
    for (i, &(field, _)) in spec.fields.iter().enumerate() {
        let comma = if i == 0 { "" } else { ", " };
        emit(
            out,
            &format!("{comma}{}", rule["parameter"]),
            &Bindings::from([("$field", field)]),
            std::slice::from_ref(field),
        );
    }
    emit(
        out,
        &rule["body"],
        &spec.bindings,
        &tokens[spec.end - 2..spec.end],
    );
}

// Erase a struct only when every use projects a field and no local can
// capture a projected name.
fn function_body(
    out: &mut Vec<Token>,
    tokens: &[Token],
    spec: &Spec<'_>,
    names: &HashMap<&str, usize>,
) -> Result<usize, GrammarError> {
    let mut depth = 1;
    let mut i = spec.end;
    while let Some(token) = tokens.get(i) {
        if symbol(Some(token), "{") {
            depth += 1;
        } else if symbol(Some(token), "}") {
            depth -= 1;
            if depth == 0 {
                out.push(token.clone());
                return Ok(i);
            }
        }
        if token.kind == TokenType::Name && Some(token.value.as_str()) == spec.object {
            let Some(field) = tokens.get(i + 2) else {
                return Err(invalid(token));
            };
            if !symbol(tokens.get(i + 1), ".")
                || field.kind != TokenType::Name
                || !spec.has_field(&field.value)
            {
                return Err(invalid(token));
            }
            let mut projected = field.clone();
            projected.raw_span = token.raw_span.zip(field.raw_span).map(|(a, b)| (a.0, b.1));
            out.push(projected);
            i += 2;
        } else {
            if (token.kind == TokenType::Name
                && (spec.has_field(&token.value) || names.contains_key(token.value.as_str())))
                || (token.kind == TokenType::Text && token.style != InterpolationStyle::Plain)
            {
                return Err(invalid(token));
            }
            out.push(token.clone());
        }
        i += 1;
    }
    Err(invalid(&tokens[spec.start]))
}

fn call(
    out: &mut Vec<Token>,
    tokens: &[Token],
    pos: usize,
    pattern: &[&'static str],
    spec: &Spec<'_>,
) -> Result<usize, GrammarError> {
    let error = || invalid(&tokens[pos]);
    let head = capture(&tokens[pos..], pattern).ok_or_else(error)?;
    if pos < spec.end
        || head["$fn"].value != spec.id
        || head.get("$type").map(|t| t.value.as_str()) != spec.ty
        || (pos > 0 && tokens[pos - 1].value == ".")
    {
        return Err(error());
    }
    let mut values = HashMap::new();
    let mut i = pos + pattern.len();
    while !symbol(tokens.get(i), "}") {
        let key = tokens.get(i).ok_or_else(error)?;
        let value = tokens.get(i + 2).and_then(integer).ok_or_else(error)?;
        if key.kind != TokenType::Name
            || !spec.has_field(&key.value)
            || !symbol(tokens.get(i + 1), ":")
            || values.insert(key.value.as_str(), value).is_some()
        {
            return Err(error());
        }
        i += 3;
        if !symbol(tokens.get(i), ",") {
            break;
        }
        i += 1;
    }
    if !symbol(tokens.get(i), "}") || !symbol(tokens.get(i + 1), ")") {
        return Err(error());
    }
    let mut args = Vec::new();
    for &(key, fallback) in &spec.fields {
        args.push(
            values
                .get(key.value.as_str())
                .copied()
                .or(fallback)
                .ok_or_else(error)?,
        );
    }
    emit(
        out,
        &format!("$fn ( {} )", args.join(" , ")),
        &head,
        &tokens[pos..i + 2],
    );
    Ok(i + 1)
}

pub(super) fn lower(tokens: Vec<Token>, language: &str) -> Result<Vec<Token>, GrammarError> {
    let Some(rule) = RULES.get(language) else {
        return Ok(tokens);
    };
    let marker = if language == "javascript" {
        "function"
    } else {
        "struct"
    };
    if !tokens.iter().any(|t| t.value == marker) {
        return Ok(tokens);
    }
    let patterns = rule
        .iter()
        .map(|(key, value)| (key.as_str(), value.split_whitespace().collect()))
        .collect::<Patterns>();
    let definitions = declarations(&tokens, &patterns, language)?;
    if definitions.by_position.is_empty() {
        return Ok(tokens);
    }
    let names = &definitions.by_name;
    let mut out = Vec::new();
    let mut i = 0;
    while let Some(token) = tokens.get(i) {
        if let Some(spec) = definitions.by_position.get(&i) {
            header(&mut out, &tokens, rule, spec);
            i = if spec.object.is_some() {
                function_body(&mut out, &tokens, spec, names)?
            } else {
                spec.end - 1
            };
        } else if token.kind == TokenType::Name
            && let Some(pos) = names.get(token.value.as_str())
        {
            i = call(
                &mut out,
                &tokens,
                i,
                &patterns["call"],
                &definitions.by_position[pos],
            )?;
        } else {
            if token.kind == TokenType::Text
                && token.style != InterpolationStyle::Plain
                && names.keys().any(|&key| token.value.contains(key))
            {
                return Err(invalid(token));
            }
            out.push(token.clone());
        }
        i += 1;
    }
    Ok(out)
}
