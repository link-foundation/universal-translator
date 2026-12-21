//! A homogeneous list of nullary closures stores only their distinct
//! environments. Invoke the helper at each indexed call, never at insertion.
use super::lexer::{InterpolationStyle, Token, TokenType};
use super::token_pattern::{Bindings, boundary, capture, emit};
use crate::meta::GrammarError;
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

type Rule = HashMap<String, [String; 2]>;
type Patterns = HashMap<&'static str, Vec<&'static str>>;
type Lists<'a> = HashMap<&'a str, Bindings<'a>>;

static RULES: LazyLock<HashMap<String, Rule>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/closure-lists.json"))
        .expect("closure list syntax")
});

fn invalid(token: &Token) -> GrammarError {
    GrammarError::syntax("Unsupported closure list binding or escape", token.line)
}

fn collect<'a>(tokens: &'a [Token], patterns: &Patterns) -> Result<Lists<'a>, GrammarError> {
    let mut factories = HashMap::new();
    let mut lists = Lists::new();
    for (pos, token) in tokens.iter().enumerate() {
        if token.kind != TokenType::Name || (pos > 0 && !boundary(&tokens[pos - 1])) {
            continue;
        }
        if let Some(fields) = capture(&tokens[pos..], &patterns["factory"]) {
            factories.insert(fields["$factory"].value.as_str(), fields);
        }
        if let Some(insert) = capture(&tokens[pos..], &patterns["append"])
            && let Some(factory) = factories.get(insert["$factory"].value.as_str())
        {
            let name = insert["$list"].value.as_str();
            if let Some(current) = lists.insert(name, factory.clone())
                && current["$factory"].value != insert["$factory"].value
            {
                return Err(invalid(token));
            }
        }
    }
    Ok(lists)
}

// Reject aliases, shadowing and escapes, including uses before declaration.
fn validate(
    tokens: &[Token],
    mut counts: HashMap<&str, usize>,
    steps: &HashSet<&str>,
) -> Result<(), GrammarError> {
    for (pos, token) in tokens.iter().enumerate() {
        if token.kind == TokenType::Text
            && token.style != InterpolationStyle::Plain
            && counts.keys().any(|&name| token.value.contains(name))
        {
            return Err(invalid(token));
        }
        if token.kind != TokenType::Name {
            continue;
        }
        if steps.contains(token.value.as_str())
            && tokens.get(pos + 1).is_none_or(|t| t.value != "(")
        {
            return Err(invalid(token));
        }
        if let Some(remaining) = counts.get_mut(token.value.as_str()) {
            *remaining = remaining.checked_sub(1).ok_or_else(|| invalid(token))?;
        }
    }
    Ok(())
}

#[derive(Default)]
struct Uses<'a> {
    counts: HashMap<&'a str, usize>,
    declared: HashSet<&'a str>,
    steps: HashSet<&'a str>,
}

impl<'a> Uses<'a> {
    fn new(lists: &Lists<'a>) -> Result<Self, GrammarError> {
        let mut uses = Self::default();
        for (&name, fields) in lists {
            let factory = fields["$factory"].value.as_str();
            let step = fields["$step"].value.as_str();
            if HashSet::from([name, factory, step, fields["$param"].value.as_str()]).len() != 4 {
                return Err(invalid(fields["$factory"]));
            }
            uses.counts.insert(name, 0);
            uses.counts.insert(factory, 0);
            uses.steps.insert(step);
        }
        Ok(uses)
    }

    fn accepts(
        &mut self,
        key: &str,
        bindings: &mut Bindings<'a>,
        lists: &Lists<'a>,
        token: &Token,
    ) -> Result<bool, GrammarError> {
        let name = bindings[if key == "factory" {
            "$factory"
        } else {
            "$list"
        }]
        .value
        .as_str();
        if key == "factory" && !self.counts.contains_key(name)
            || key != "factory" && !lists.contains_key(name)
        {
            return Ok(false);
        }
        if matches!(key, "factory" | "empty") {
            if !self.declared.insert(name) {
                return Err(invalid(token));
            }
        } else {
            let factory = lists[name]["$factory"];
            if !self.declared.contains(name)
                || !self.declared.contains(factory.value.as_str())
                || self.counts.contains_key(bindings["$arg"].value.as_str())
                || bindings
                    .get("$factory")
                    .is_some_and(|t| t.value != factory.value)
            {
                return Err(invalid(token));
            }
            bindings.insert("$factory", factory);
        }
        Ok(true)
    }
}

pub(super) fn lower(tokens: Vec<Token>, language: &str) -> Result<Vec<Token>, GrammarError> {
    let Some(rule) = RULES.get(language) else {
        return Ok(tokens);
    };
    let start = rule["factory"][0].split_whitespace().next().unwrap();
    if !tokens.iter().any(|t| t.value == start) {
        return Ok(tokens);
    }
    let patterns = rule
        .iter()
        .map(|(key, [pattern, _])| (key.as_str(), pattern.split_whitespace().collect()))
        .collect::<Patterns>();
    let lists = collect(&tokens, &patterns)?;
    if lists.is_empty() {
        return Ok(tokens);
    }
    let mut uses = Uses::new(&lists)?;
    let mut out = Vec::new();
    let mut previous = 0;
    for (pos, token) in tokens.iter().enumerate() {
        if pos < previous || token.kind != TokenType::Name {
            continue;
        }
        for key in ["factory", "empty", "append", "call"] {
            if key != "call" && pos > 0 && !boundary(&tokens[pos - 1]) {
                continue;
            }
            let pattern = &patterns[key];
            let Some(mut bindings) = capture(&tokens[pos..], pattern) else {
                continue;
            };
            if !uses.accepts(key, &mut bindings, &lists, token)? {
                continue;
            }
            for &word in pattern {
                if matches!(word, "$list" | "$factory") {
                    *uses.counts.get_mut(bindings[word].value.as_str()).unwrap() += 1;
                }
            }
            out.extend_from_slice(&tokens[previous..pos]);
            previous = pos + pattern.len();
            emit(&mut out, &rule[key][1], &bindings, &tokens[pos..previous]);
            break;
        }
    }
    validate(&tokens, uses.counts, &uses.steps)?;
    out.extend_from_slice(&tokens[previous..]);
    Ok(out)
}
