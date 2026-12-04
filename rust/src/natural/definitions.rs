//! Executable link definitions, following meta-ontology's grammar categories.
//! The JavaScript twin is js/src/natural/definitions.js.
use std::collections::{HashMap, HashSet};

use super::catalog::Ordered;
use super::tokens::{Kind, Token, tokenize};
use crate::meta::links::{Link, label_of, values_of};

#[derive(Clone, Debug)]
enum Expression {
    Literal(String),
    Capture(String),
    Reference(String, HashMap<String, String>),
    Sequence(Vec<Expression>),
    Choice(Vec<Expression>),
}

#[derive(Clone, Debug, Default)]
pub(crate) struct Bindings {
    rules: HashMap<String, Expression>,
    names: HashMap<String, String>,
}

pub(crate) struct Compiled {
    pub bindings: Bindings,
    pub roots: HashMap<String, String>,
    pub projections: Ordered<Vec<String>>,
}

fn failure(message: impl std::fmt::Display) -> String {
    format!("Natural definition: {message}")
}

fn valid_name(name: &str) -> bool {
    name.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
}

fn expression(
    link: &Link,
    names: &HashMap<String, String>,
    count: &mut usize,
    depth: usize,
) -> Result<Expression, String> {
    *count += 1;
    if *count > 8192 || depth > 128 {
        return Err(failure("expression size or depth limit exceeded"));
    }
    let kind = label_of(link);
    let values = values_of(link);
    if matches!(kind, "sequence" | "choice") {
        if values.is_empty() || values.len() > 256 {
            return Err(failure(format!("{kind} needs 1..256 links")));
        }
        let children = values
            .iter()
            .map(|value| expression(value, names, count, depth + 1))
            .collect::<Result<_, _>>()?;
        return Ok(if kind == "sequence" {
            Expression::Sequence(children)
        } else {
            Expression::Choice(children)
        });
    }
    let value = values.first().map_or("", label_of);
    if !matches!(kind, "literal" | "capture" | "reference")
        || values.is_empty()
        || (kind != "reference" && values.len() != 1)
        || !values_of(&values[0]).is_empty()
        || (kind != "literal" && value.is_empty())
    {
        return Err(failure(format!("invalid {kind} link")));
    }
    if kind != "literal" && !valid_name(value) {
        return Err(failure(format!("invalid {kind} name {value}")));
    }
    match kind {
        "literal" => {
            if value
                .split('{')
                .skip(1)
                .filter_map(|tail| tail.split_once('}'))
                .any(|(name, _)| valid_name(name))
            {
                return Err(failure(
                    "opaque capture syntax in literal; use a capture link",
                ));
            }
            Ok(Expression::Literal(value.into()))
        }
        "capture" => Ok(Expression::Capture(value.into())),
        _ => {
            let target = names
                .get(value)
                .ok_or_else(|| failure(format!("undefined reference {value}")))?;
            let mut aliases = HashMap::new();
            for binding in &values[1..] {
                let key = label_of(binding);
                let children = values_of(binding);
                let alias = children.first().map_or("", label_of);
                if !valid_name(key)
                    || !valid_name(alias)
                    || children.len() != 1
                    || !values_of(&children[0]).is_empty()
                    || aliases.insert(key.into(), alias.into()).is_some()
                {
                    return Err(failure(format!("invalid capture binding on {value}")));
                }
            }
            Ok(Expression::Reference(target.clone(), aliases))
        }
    }
}

fn renamed(text: &str, aliases: &HashMap<String, String>) -> String {
    let mut result = String::new();
    let mut rest = text;
    while let Some((head, tail)) = rest.split_once('{') {
        let Some((name, suffix)) = tail.split_once('}') else {
            break;
        };
        result.push_str(head);
        result.push('{');
        result.push_str(aliases.get(name).map_or(name, String::as_str));
        result.push('}');
        rest = suffix;
    }
    result.push_str(rest);
    result
}

fn spellings(
    expr: &Expression,
    rules: &HashMap<String, Expression>,
    seen: &mut HashSet<String>,
    steps: &mut usize,
) -> Result<Vec<String>, String> {
    *steps += 1;
    if *steps > 200_000 {
        return Err(failure("canonical resolution step limit exceeded"));
    }
    if seen.len() > 128 {
        return Err(failure("reference depth limit exceeded"));
    }
    match expr {
        Expression::Literal(value) => {
            if value.encode_utf16().count() > 4096 {
                return Err(failure("canonical phrase is too long"));
            }
            Ok(vec![value.clone()])
        }
        Expression::Capture(value) => Ok(vec![format!("{{{value}}}")]),
        Expression::Reference(value, aliases) => {
            if !seen.insert(value.clone()) {
                return Ok(Vec::new());
            }
            let result = spellings(&rules[value], rules, seen, steps)?
                .iter()
                .map(|text| renamed(text, aliases))
                .collect();
            seen.remove(value);
            Ok(result)
        }
        Expression::Choice(children) => {
            let mut result = Vec::new();
            for child in children {
                for text in spellings(child, rules, seen, steps)? {
                    if !result.contains(&text) {
                        result.push(text);
                    }
                    if result.len() > 64 {
                        return Err(failure("too many canonical alternatives"));
                    }
                }
            }
            Ok(result)
        }
        Expression::Sequence(children) => {
            let mut result = vec![String::new()];
            for child in children {
                let next = spellings(child, rules, seen, steps)?;
                if result.len() * next.len() > 64 {
                    return Err(failure("too many canonical alternatives"));
                }
                let mut combined = Vec::new();
                for prefix in &result {
                    for suffix in &next {
                        let text = format!("{prefix}{suffix}");
                        if text.encode_utf16().count() > 4096 {
                            return Err(failure("canonical phrase is too long"));
                        }
                        combined.push(text);
                    }
                }
                result = combined;
            }
            Ok(result)
        }
    }
}

pub(crate) fn compile(fields: &[Link], inherited: &Bindings) -> Result<Compiled, String> {
    let mut bindings = inherited.clone();
    let mut local = Vec::new();
    let mut roots: HashMap<String, String> = HashMap::new();
    let namespace = bindings.rules.len();
    let mut seen = HashSet::new();
    for field in fields {
        let section = label_of(field);
        if !matches!(section, "terms" | "productions") {
            return Err(failure(format!("unknown section {section}")));
        }
        for entry in values_of(field) {
            let key = label_of(entry);
            if !valid_name(key)
                || !seen.insert(key.to_owned())
                || local.len() >= 256
                || (section == "productions" && !super::schema::has_production(key))
            {
                return Err(failure(format!("invalid or repeated rule {key}")));
            }
            let [value] = values_of(entry) else {
                return Err(failure(format!("{key} needs one expression")));
            };
            let qualified = format!("{namespace}/{key}");
            bindings.names.insert(key.into(), qualified.clone());
            local.push((key.to_owned(), value));
            if section == "productions" {
                roots.insert(key.into(), qualified);
            }
        }
    }
    let mut count = 0;
    for (key, link) in &local {
        bindings.rules.insert(
            bindings.names[key].clone(),
            expression(link, &bindings.names, &mut count, 0)?,
        );
    }
    let roles = capture_roles(&bindings.rules)?;
    let mut projections = Ordered::default();
    let mut steps = 0;
    for (key, _) in local {
        let root = &bindings.names[&key];
        let variants = spellings(
            &Expression::Reference(root.clone(), HashMap::new()),
            &bindings.rules,
            &mut HashSet::new(),
            &mut steps,
        )?;
        if variants.is_empty() || variants.len() > 64 {
            return Err(failure(format!("unproductive or excessive rule {key}")));
        }
        projections.insert(&key, variants);
    }
    for key in roots.keys() {
        super::schema::validate_production(key, projections.get(key).expect("local projection"))?;
        let text = roles[&roots[key]]
            .iter()
            .map(|role| format!("{{{role}}}"))
            .collect::<String>();
        super::schema::validate_production(key, &[text])?;
    }
    Ok(Compiled {
        bindings,
        roots,
        projections,
    })
}

fn capture_roles(
    rules: &HashMap<String, Expression>,
) -> Result<HashMap<String, HashSet<String>>, String> {
    if rules.len() > 4096 {
        return Err(failure("too many inherited definitions"));
    }
    fn collect(expr: &Expression, known: &HashMap<String, HashSet<String>>) -> HashSet<String> {
        match expr {
            Expression::Capture(value) => HashSet::from([value.clone()]),
            Expression::Reference(value, aliases) => known[value]
                .iter()
                .map(|key| aliases.get(key).unwrap_or(key).clone())
                .collect(),
            Expression::Sequence(children) | Expression::Choice(children) => children
                .iter()
                .flat_map(|child| collect(child, known))
                .collect(),
            _ => HashSet::new(),
        }
    }
    fn validate(expr: &Expression, known: &HashMap<String, HashSet<String>>) -> Result<(), String> {
        match expr {
            Expression::Reference(value, aliases) => {
                for role in aliases.keys() {
                    if !known[value].contains(role) {
                        return Err(failure(format!("undefined capture binding {role}")));
                    }
                }
            }
            Expression::Sequence(children) | Expression::Choice(children) => {
                for child in children {
                    validate(child, known)?;
                }
            }
            _ => {}
        }
        Ok(())
    }
    let mut known: HashMap<String, HashSet<String>> = rules
        .keys()
        .map(|key| (key.clone(), HashSet::new()))
        .collect();
    for _ in 0..256 {
        let mut changed = false;
        for (key, expr) in rules {
            let roles = collect(expr, &known);
            let set = known.get_mut(key).expect("rule roles");
            for role in roles {
                if set.insert(role) {
                    changed = true;
                }
            }
            if set.len() > 256 {
                return Err(failure("too many capture roles"));
            }
        }
        if !changed {
            for expr in rules.values() {
                validate(expr, &known)?;
            }
            return Ok(known);
        }
    }
    Err(failure("capture resolution limit exceeded"))
}

fn recursive_expression(
    expr: &Expression,
    rules: &HashMap<String, Expression>,
    path: &mut HashSet<String>,
    steps: &mut usize,
) -> Result<bool, String> {
    *steps += 1;
    if *steps > 200_000 || path.len() > 128 {
        return Err(failure("reference resolution limit exceeded"));
    }
    Ok(match expr {
        Expression::Reference(value, _) => {
            if !path.insert(value.clone()) {
                return Ok(true);
            }
            let result = recursive_expression(&rules[value], rules, path, steps)?;
            path.remove(value);
            result
        }
        Expression::Choice(children) | Expression::Sequence(children) => {
            let mut result = false;
            for child in children {
                if recursive_expression(child, rules, path, steps)? {
                    result = true;
                    break;
                }
            }
            result
        }
        _ => false,
    })
}

#[derive(Clone, Debug)]
enum TokenExpression {
    Literal(Vec<Token>),
    Capture(String),
    Reference(String, HashMap<String, String>),
    Sequence(Vec<TokenExpression>),
    Choice(Vec<TokenExpression>),
}

#[derive(Clone, Debug)]
pub(crate) struct Grammar {
    root: String,
    rules: HashMap<String, TokenExpression>,
}

fn token_expression(
    expr: &Expression,
    language: &super::catalog::Language,
) -> Result<TokenExpression, String> {
    Ok(match expr {
        Expression::Literal(value) => {
            TokenExpression::Literal(tokenize(value, &language.spelling(), false)?)
        }
        Expression::Capture(value) => TokenExpression::Capture(value.clone()),
        Expression::Reference(value, aliases) => {
            TokenExpression::Reference(value.clone(), aliases.clone())
        }
        Expression::Choice(children) => TokenExpression::Choice(
            children
                .iter()
                .map(|child| token_expression(child, language))
                .collect::<Result<_, _>>()?,
        ),
        Expression::Sequence(children) => TokenExpression::Sequence(
            children
                .iter()
                .map(|child| token_expression(child, language))
                .collect::<Result<_, _>>()?,
        ),
    })
}

pub(crate) fn recursive_grammars(
    bindings: &Bindings,
    roots: &HashMap<String, String>,
    language: &super::catalog::Language,
) -> Result<Vec<(String, Grammar)>, String> {
    let mut result = Vec::new();
    for (key, root) in roots {
        let reference = Expression::Reference(root.clone(), HashMap::new());
        if !recursive_expression(&reference, &bindings.rules, &mut HashSet::new(), &mut 0)? {
            continue;
        }
        let canonical = spellings(&reference, &bindings.rules, &mut HashSet::new(), &mut 0)?;
        if canonical.first() != language.templates.get(key).and_then(|texts| texts.first()) {
            continue;
        }
        let rules = bindings
            .rules
            .iter()
            .map(|(id, expr)| Ok((id.clone(), token_expression(expr, language)?)))
            .collect::<Result<_, String>>()?;
        if !language.variants(key).is_empty() {
            result.push((
                key.clone(),
                Grammar {
                    root: root.clone(),
                    rules,
                },
            ));
        }
    }
    Ok(result)
}

type MemoKey = (String, usize, usize);
type Productions = Vec<Vec<Token>>;

struct Matcher<'a> {
    grammar: &'a Grammar,
    tokens: &'a [Token],
    memo: HashMap<MemoKey, Productions>,
    active: HashSet<MemoKey>,
    completed: HashSet<MemoKey>,
    steps: usize,
    stored_tokens: usize,
    depth: usize,
    changed: bool,
}

impl Matcher<'_> {
    fn tick(&mut self) -> Result<(), String> {
        self.steps += 1;
        if self.steps > 200_000 {
            return Err(failure("parse step limit exceeded"));
        }
        Ok(())
    }

    fn matches(&mut self, id: &str, from: usize, to: usize) -> Result<Productions, String> {
        self.tick()?;
        let key = (id.to_owned(), from, to);
        if !self.memo.contains_key(&key) {
            if self.memo.len() >= 10_000 {
                return Err(failure("parse memo limit exceeded"));
            }
            self.memo.insert(key.clone(), Vec::new());
        }
        if self.active.contains(&key) || self.completed.contains(&key) {
            return Ok(self.memo[&key].clone());
        }
        if self.active.len() >= 128 {
            return Err(failure("parse depth limit exceeded"));
        }
        self.active.insert(key.clone());
        let candidates = self.evaluate(&self.grammar.rules[id].clone(), from, to)?;
        self.active.remove(&key);
        self.completed.insert(key.clone());
        let known = self.memo.get_mut(&key).expect("memo entry");
        for flat in candidates {
            if !known.contains(&flat) {
                if known.len() >= 64 {
                    return Err(failure("parse alternative limit exceeded"));
                }
                known.push(flat);
                self.stored_tokens += known.last().expect("new derivation").len();
                if self.stored_tokens > 200_000 {
                    return Err(failure("parse storage limit exceeded"));
                }
                self.changed = true;
            }
        }
        Ok(known.clone())
    }

    fn sequence(
        &mut self,
        children: &[TokenExpression],
        from: usize,
        to: usize,
    ) -> Result<Productions, String> {
        self.depth += 1;
        if self.depth > 256 {
            return Err(failure("parse depth limit exceeded"));
        }
        let result = self.sequence_inner(children, from, to);
        self.depth -= 1;
        result
    }

    fn sequence_inner(
        &mut self,
        children: &[TokenExpression],
        from: usize,
        to: usize,
    ) -> Result<Productions, String> {
        self.tick()?;
        let Some((first, rest)) = children.split_first() else {
            return Ok(if from == to {
                vec![Vec::new()]
            } else {
                Vec::new()
            });
        };
        let mut result = Vec::new();
        for split in (from..=to).rev() {
            for head in self.evaluate(first, from, split)? {
                for tail in self.sequence(rest, split, to)? {
                    let mut flat = head.clone();
                    flat.extend(tail);
                    result.push(flat);
                    if result.len() > 64 {
                        return Err(failure("parse alternative limit exceeded"));
                    }
                }
            }
        }
        Ok(result)
    }

    fn evaluate(
        &mut self,
        expr: &TokenExpression,
        from: usize,
        to: usize,
    ) -> Result<Productions, String> {
        self.depth += 1;
        if self.depth > 256 {
            return Err(failure("parse depth limit exceeded"));
        }
        let result = self.evaluate_inner(expr, from, to);
        self.depth -= 1;
        result
    }

    fn evaluate_inner(
        &mut self,
        expr: &TokenExpression,
        from: usize,
        to: usize,
    ) -> Result<Productions, String> {
        self.tick()?;
        match expr {
            TokenExpression::Literal(tokens) => {
                let same = |(a, b): (&Token, &Token)| {
                    a.kind == b.kind
                        && match a.kind {
                            Kind::Word => a.folded == b.folded,
                            Kind::Text | Kind::Number => a.value == b.value,
                            _ => true,
                        }
                };
                Ok(
                    if to - from == tokens.len()
                        && tokens.iter().zip(&self.tokens[from..to]).all(same)
                    {
                        vec![tokens.clone()]
                    } else {
                        Vec::new()
                    },
                )
            }
            TokenExpression::Capture(value) => Ok(if from < to {
                vec![vec![Token::new(Kind::Slot, value)]]
            } else {
                Vec::new()
            }),
            TokenExpression::Reference(value, aliases) => Ok(self
                .matches(value, from, to)?
                .into_iter()
                .map(|mut flat| {
                    for token in &mut flat {
                        if token.kind == Kind::Slot
                            && let Some(alias) = aliases.get(&token.value)
                        {
                            token.value = alias.clone();
                        }
                    }
                    flat
                })
                .collect()),
            TokenExpression::Sequence(children) => self.sequence(children, from, to),
            TokenExpression::Choice(children) => {
                let mut result = Vec::new();
                for child in children {
                    result.extend(self.evaluate(child, from, to)?);
                }
                Ok(result)
            }
        }
    }
}

impl Grammar {
    pub(crate) fn literal_tokens(&self) -> Vec<Token> {
        fn visit(
            expr: &TokenExpression,
            grammar: &Grammar,
            seen: &mut HashSet<String>,
            tokens: &mut Vec<Token>,
        ) {
            match expr {
                TokenExpression::Literal(values) => tokens.extend(values.clone()),
                TokenExpression::Reference(target, _) => {
                    if seen.insert(target.clone()) {
                        visit(&grammar.rules[target], grammar, seen, tokens);
                    }
                }
                TokenExpression::Sequence(children) | TokenExpression::Choice(children) => {
                    for child in children {
                        visit(child, grammar, seen, tokens);
                    }
                }
                _ => {}
            }
        }
        let mut result = Vec::new();
        visit(
            &TokenExpression::Reference(self.root.clone(), HashMap::new()),
            self,
            &mut HashSet::new(),
            &mut result,
        );
        result
    }

    pub(crate) fn candidates(
        &self,
        tokens: &[Token],
        start: usize,
        end: usize,
    ) -> Result<Productions, String> {
        let mut matcher = Matcher {
            grammar: self,
            tokens,
            memo: HashMap::new(),
            active: HashSet::new(),
            completed: HashSet::new(),
            steps: 0,
            stored_tokens: 0,
            depth: 0,
            changed: false,
        };
        loop {
            matcher.changed = false;
            matcher.completed.clear();
            let result = matcher.matches(&self.root, start, end)?;
            if !matcher.changed {
                return Ok(result);
            }
        }
    }
}
