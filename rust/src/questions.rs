//! Translate questions about a model, runtime or system API. Lookup paths
//! consist of two to eight identifiers. No generated function runs during translation.
use crate::meta::{GrammarError, Node, block, name};
use std::sync::LazyLock;
mod catalog;
mod source;

static CONTEXT: LazyLock<catalog::Catalog> =
    LazyLock::new(|| catalog::compile(source::QUESTION_SOURCE).expect("validated question graph"));

impl crate::translator::Options {
    /// Require a binding from the question graph, or choose "auto" or "model".
    pub fn with_question_api(mut self, api: &str) -> Result<Self, GrammarError> {
        self.question_api = Some(
            CONTEXT
                .bindings
                .iter()
                .map(|binding| binding.api.as_str())
                .chain(CONTEXT.services.keys().map(String::as_str))
                .chain(["auto", "model"])
                .find(|id| *id == api)
                .ok_or_else(|| GrammarError::new("Unknown questionApi"))?,
        );
        Ok(self)
    }
}

fn language(id: &str) -> &str {
    CONTEXT
        .aliases
        .get(id)
        .map_or_else(|| id.split('@').next().unwrap_or(id), String::as_str)
}

fn profile(id: &str) -> &str {
    id.strip_prefix("minimal-")
        .unwrap_or(id)
        .split('-')
        .next()
        .unwrap_or(id)
}

const MAX_DEPTH: usize = 8;

fn valid(path: &str) -> bool {
    (2..=MAX_DEPTH).contains(&path.split('.').count())
        && path.split('.').all(|part| {
            part.len() <= 64
                && part.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
                && part.bytes().all(|c| c.is_ascii_alphanumeric())
                && !matches!(part, "constructor" | "prototype")
        })
}

fn english_path(source: &str) -> Option<String> {
    for (path, title) in &CONTEXT.names {
        if title.eq_ignore_ascii_case(source) {
            return Some(path.clone());
        }
    }
    let text = source.to_ascii_lowercase();
    if let Some(path) = CONTEXT.readings.get(&text) {
        return Some(path.clone());
    }
    if text.starts_with("what is ")
        && let Some(path) = source[8..].strip_suffix('?')
        && valid(path)
    {
        return Some(path.to_owned());
    }
    let phrase = text.strip_prefix("what is ")?.strip_suffix('?')?;
    if phrase.contains('.') {
        return None;
    }
    let mut parts: Vec<_> = phrase
        .split(" of ")
        .map(|word| word.strip_prefix("the ").unwrap_or(word))
        .collect();
    if matches!(
        parts[0],
        "type" | "source" | "documentation" | "kind" | "details" | "length" | "size"
    ) {
        return None;
    }
    parts.reverse();
    let path = parts.join(".");
    valid(&path).then_some(path)
}

fn description(path: &str, binding: &str) -> String {
    let question = CONTEXT
        .names
        .get(path)
        .cloned()
        .unwrap_or_else(|| CONTEXT.phrases["question"].render(path));
    let details = if let Some(native) = CONTEXT
        .bindings
        .iter()
        .find(|item| item.path == path && item.code.contains_key(binding))
    {
        native.description.clone()
    } else if let Some(service) = CONTEXT.services.get(binding) {
        service.description.clone()
    } else if CONTEXT.queries.contains_key(binding) {
        CONTEXT.phrases["query"].expand(path, &[("binding", binding)])
    } else {
        CONTEXT.phrases["model"].render(path)
    };
    CONTEXT.phrases["summary"].expand(path, &[("title", &question), ("details", &details)])
}

fn answer_bindings(path: &str) -> impl Iterator<Item = &'static str> + '_ {
    let native = CONTEXT
        .bindings
        .iter()
        .filter(move |item| item.path == path)
        .flat_map(|item| item.code.keys());
    CONTEXT
        .services
        .keys()
        .chain(CONTEXT.queries.keys())
        .chain(native)
        .map(String::as_str)
        .chain(["model"])
}

fn localized_description(
    sentence: &catalog::Rule,
    natural: &str,
    path: &str,
    binding: &str,
) -> String {
    let summary = sentence.render(path);
    let key = if let Some(native) = CONTEXT
        .bindings
        .iter()
        .find(|item| item.path == path && item.code.contains_key(binding))
    {
        if let Some(template) = CONTEXT.phrases.get(&format!("{natural}.native")) {
            let text = template.expand(path, &[("binding", &native.sources[binding])]);
            return format!("{summary} {text}");
        }
        native.details.as_str()
    } else if CONTEXT.queries.contains_key(binding) {
        "query"
    } else {
        binding
    };
    if let Some(details) = CONTEXT.phrases.get(&format!("{natural}.{key}")) {
        let text = details.expand(path, &[("binding", binding)]);
        format!("{summary} {text}")
    } else {
        summary
    }
}

fn read_localized(sentence: &catalog::Rule, natural: &str, source: &str) -> Option<Node> {
    for path in CONTEXT.names.keys() {
        if CONTEXT
            .phrases
            .get(&format!("{natural}.{path}"))
            .is_some_and(|title| title.render("") == source)
        {
            return Some(program(path, "auto"));
        }
    }
    if let Some(path) = CONTEXT
        .phrases
        .get(&format!("{natural}.question"))
        .and_then(|question| question.recognize(source))
        .or_else(|| sentence.recognize(source))
    {
        return Some(program(&path, "auto"));
    }
    let path = sentence.recognize_prefix(source)?;
    let binding = answer_bindings(&path)
        .find(|candidate| localized_description(sentence, natural, &path, candidate) == source)?;
    Some(program(&path, binding))
}

fn read_english(source: &str) -> Option<Node> {
    let Some(title) = source.strip_prefix(CONTEXT.phrases["prefix"].render("").as_str()) else {
        return Some(program(&english_path(source)?, "auto"));
    };
    let path = english_path(title.split_once('”')?.0)?;
    let binding =
        answer_bindings(&path).find(|candidate| description(&path, candidate) == source)?;
    Some(program(&path, binding))
}

fn program(path: &str, binding: &str) -> Node {
    let expression = Node::new("Question")
        .with("aspect", "lookup")
        .with("subject", name(path))
        .with("sourceMember", binding);
    Node::new("Program")
        .with("comments", Vec::<String>::new())
        .with("imports", Vec::<String>::new())
        .with("functions", Vec::<Node>::new())
        .with("mainComments", Vec::<String>::new())
        .with(
            "main",
            block(vec![Node::new("Evaluate").with("expression", expression)]),
        )
}

pub(crate) fn dialect(id: &str) -> bool {
    id != "sql" && CONTEXT.queries.contains_key(language(id))
}

pub(crate) fn read_source(
    text: &str,
    from: &str,
    trace: Option<&crate::meta::Trace>,
) -> Option<Node> {
    let lookup = read(text, from)?;
    let Some(report) = trace else {
        return Some(lookup);
    };
    report(
        "parsed",
        &crate::source_syntax::source_tree(text, from, &lookup),
    );
    let stage = if crate::natural::is_natural_language(from) {
        "read"
    } else {
        "understood"
    };
    report(stage, &lookup);
    report("typed", &lookup);
    Some(lookup)
}

fn read(text: &str, from: &str) -> Option<Node> {
    if text.len() > 4096 {
        return None;
    }
    let source = text.trim();
    let id = language(from);
    let natural = profile(id);
    if let Some(sentence) = CONTEXT.natural.get(natural) {
        if natural == "english" {
            return read_english(source);
        }
        return read_localized(sentence, natural, source);
    }
    for native in &CONTEXT.bindings {
        if native
            .code
            .get(id)
            .is_some_and(|code| code.render(&native.path) == source)
        {
            return Some(program(&native.path, id));
        }
    }
    for (api, service) in &CONTEXT.services {
        if let Some(path) = service.code.get(id).and_then(|code| code.recognize(source)) {
            return Some(program(&path, api));
        }
    }
    let query = CONTEXT.queries.get(id);
    let expression = query.or_else(|| CONTEXT.model.get(id))?;
    let path = expression
        .recognize(source)
        .or_else(|| CONTEXT.nested_queries.get(id)?.recognize(source))?;
    if let Some(rule) = query_rule(id, &path)
        && rule.render(&path) != source
    {
        return None;
    }
    Some(program(&path, if query.is_some() { id } else { "model" }))
}

fn query_rule(id: &str, path: &str) -> Option<&'static catalog::Rule> {
    if path.split('.').count() > 2
        && let Some(rule) = CONTEXT.nested_queries.get(id)
    {
        return Some(rule);
    }
    CONTEXT.queries.get(id)
}

pub(crate) fn lookup(meta: &Node) -> Option<(&str, &str)> {
    if [
        "functions",
        "definitions",
        "imports",
        "comments",
        "mainComments",
    ]
    .iter()
    .any(|key| {
        meta.get(key)
            .and_then(crate::meta::Value::as_list)
            .is_some_and(|items| !items.is_empty())
    }) {
        return None;
    }
    let statements = meta.node("main")?.nodes("statements");
    let [statement] = statements.as_slice() else {
        return None;
    };
    let expression = statement.node("expression")?;
    let subject = expression.node("subject")?;
    if !statement.is("Evaluate")
        || !expression.is("Question")
        || expression.str("aspect") != Some("lookup")
        || !subject.is("Name")
    {
        return None;
    }
    let path = subject.str("name")?;
    valid(path).then_some((path, expression.str("sourceMember").unwrap_or("auto")))
}

// A question can be explained before a code destination has been chosen.
// Retain a matching concrete implementation, then follow catalog order.
fn explanation_binding<'a>(
    path: &str,
    binding: &'a str,
    api: Option<&'a str>,
) -> Result<&'a str, GrammarError> {
    let Some(api) = api.filter(|api| *api != "auto") else {
        return Ok(binding);
    };
    let mut first = None;
    for item in CONTEXT
        .bindings
        .iter()
        .filter(|item| item.path == path && item.api == api)
    {
        if item.code.contains_key(binding) {
            return Ok(binding);
        }
        first = first.or_else(|| item.code.keys().next().map(String::as_str));
    }
    if let Some(target) = first {
        return Ok(target);
    }
    if api == "model" || CONTEXT.services.contains_key(api) {
        return Ok(api);
    }
    Err(GrammarError::new(format!("No {api} binding for {path}")))
}

pub(crate) fn write(
    (path, binding): (&str, &str),
    to: &str,
    api: Option<&str>,
) -> Result<String, GrammarError> {
    let id = language(to);
    let natural = profile(id);
    if let Some(sentence) = CONTEXT.natural.get(natural) {
        let binding = explanation_binding(path, binding, api)?;
        let text = if natural == "english" {
            description(path, binding)
        } else {
            localized_description(sentence, natural, path, binding)
        };
        return Ok(format!("{text}\n"));
    }
    if let Some(query) = query_rule(id, path) {
        if let Some(api) = api.filter(|api| !matches!(*api, "auto" | "model")) {
            return Err(GrammarError::new(format!(
                "No {api} binding for {path} in {to}"
            )));
        }
        return Ok(format!("{}\n", query.render(path)));
    }
    let api = api.unwrap_or(if CONTEXT.queries.contains_key(binding) {
        "model"
    } else if binding == "model" || CONTEXT.services.contains_key(binding) {
        binding
    } else {
        "auto"
    });
    let text = if let Some(code) = CONTEXT
        .bindings
        .iter()
        .filter(|item| item.path == path && (api == "auto" || item.api == api))
        .find_map(|item| item.code.get(id))
    {
        code.render(path)
    } else {
        let expression = if matches!(api, "model" | "auto") {
            CONTEXT.model.get(id)
        } else {
            CONTEXT
                .services
                .get(api)
                .and_then(|service| service.code.get(id))
        };
        expression
            .ok_or_else(|| GrammarError::new(format!("No {api} binding for {path} in {to}")))?
            .render(path)
    };
    Ok(format!("{text}\n"))
}

/// Translate a lookup question or a generated function. In addition to
/// registered languages the target may be a query dialect such as JSONPath.
/// Use an explicit API to require that binding instead of a model fallback.
pub fn translate(
    source: &str,
    from: &str,
    to: &str,
    api: Option<&str>,
) -> Result<String, GrammarError> {
    let meta = read(source, from).ok_or_else(|| GrammarError::new("Unknown lookup"))?;
    write(
        lookup(&meta).ok_or_else(|| GrammarError::new("Invalid lookup path"))?,
        to,
        api,
    )
}
