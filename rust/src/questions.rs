//! Translate questions about a model, runtime or system API. Lookup paths
//! consist of two identifiers. No generated function runs during translation.
use crate::meta::{GrammarError, Node, block, name};
use regex::Regex;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::sync::LazyLock;

type Strings = BTreeMap<String, String>;

#[derive(Deserialize)]
struct Templates {
    model: Strings,
    queries: Strings,
}

#[derive(Deserialize)]
struct Context {
    names: Strings,
    natural: Strings,
    bindings: Vec<Binding>,
    services: BTreeMap<String, Service>,
}

#[derive(Deserialize)]
struct Binding {
    path: String,
    api: String,
    description: String,
    code: Strings,
}

#[derive(Deserialize)]
struct Service {
    description: String,
    code: Strings,
}

static TEMPLATES: LazyLock<Templates> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../data/translation/questions.json"))
        .expect("lookup templates")
});
static CONTEXT: LazyLock<Context> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../data/translation/question-context.json"))
        .expect("question context")
});

fn language(id: &str) -> &str {
    match id {
        "json" => "jsonpath",
        "yaml" => "yq",
        "xml" => "xpath",
        "lino" => "links",
        _ => id.split('@').next().unwrap_or(id),
    }
}

fn profile(id: &str) -> &str {
    id.strip_prefix("minimal-")
        .unwrap_or(id)
        .split('-')
        .next()
        .unwrap_or(id)
}

fn valid(path: &str) -> bool {
    let Some((model, field)) = path.split_once('.') else {
        return false;
    };
    [model, field].iter().all(|part| {
        part.len() <= 64
            && part.as_bytes().first().is_some_and(u8::is_ascii_alphabetic)
            && part.bytes().all(|c| c.is_ascii_alphanumeric())
            && !matches!(*part, "constructor" | "prototype")
    })
}

fn fill(template: &str, path: &str) -> String {
    let (model, field) = path.split_once('.').expect("validated lookup");
    template.replace("@m", model).replace("@f", field)
}

fn parse_template(template: &str, source: &str) -> Option<String> {
    static SLOT: LazyLock<Regex> = LazyLock::new(|| Regex::new("@[mf]").unwrap());
    let mut rest = source;
    let mut offset = 0;
    let mut model = "";
    let mut field = "";
    for slot in SLOT.find_iter(template) {
        rest = rest.strip_prefix(&template[offset..slot.start()])?;
        let length = rest.bytes().take_while(u8::is_ascii_alphanumeric).count();
        let value = &rest[..length];
        if slot.as_str() == "@m" {
            model = value;
        } else {
            field = value;
        }
        rest = &rest[length..];
        offset = slot.end();
    }
    let path = format!("{model}.{field}");
    (valid(&path) && fill(template, &path) == source).then_some(path)
}

fn english_path(source: &str) -> Option<String> {
    static HARDWARE: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^(?:which|what) (cpu|gpu|processor|graphics card)(?: model)? (?:does (?:your|my|this|the) (?:machine|computer) have|(?:your|my|this|the) (?:machine|computer) has|do (?:i|you) have|is installed)\?$").unwrap()
    });
    static OF: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r"^what is (?:the )?([a-z0-9]+) of (?:the )?([a-z0-9]+)\?$").unwrap()
    });
    for (path, title) in &CONTEXT.names {
        if title.eq_ignore_ascii_case(source) {
            return Some(path.clone());
        }
    }
    let text = source.to_ascii_lowercase();
    if let Some(parts) = HARDWARE.captures(&text) {
        return Some(
            if matches!(&parts[1], "cpu" | "processor") {
                "machine.cpu"
            } else {
                "machine.gpu"
            }
            .to_owned(),
        );
    }
    if text.starts_with("what is ")
        && let Some(path) = source[8..].strip_suffix('?')
        && valid(path)
    {
        return Some(path.to_owned());
    }
    let parts = OF.captures(&text)?;
    if matches!(
        &parts[1],
        "type" | "source" | "documentation" | "kind" | "details" | "length" | "size"
    ) {
        return None;
    }
    let path = format!("{}.{}", &parts[2], &parts[1]);
    valid(&path).then_some(path)
}

fn description(path: &str, binding: &str) -> String {
    let question = CONTEXT
        .names
        .get(path)
        .cloned()
        .unwrap_or_else(|| format!("What is {path}?"));
    let details = if let Some(native) = CONTEXT
        .bindings
        .iter()
        .find(|item| item.path == path && item.code.contains_key(binding))
    {
        native.description.clone()
    } else if let Some(service) = CONTEXT.services.get(binding) {
        service.description.clone()
    } else if TEMPLATES.queries.contains_key(binding) {
        format!("It selects {path} from the supplied data source using {binding}.")
    } else {
        format!(
            "It reads {path} from the supplied model or lookup API and returns the selected value."
        )
    };
    format!("A function which answers the question “{question}” {details}")
}

fn read_english(source: &str) -> Option<Node> {
    let Some(title) = source.strip_prefix("A function which answers the question “") else {
        return Some(program(&english_path(source)?, "auto"));
    };
    let path = english_path(title.split_once('”')?.0)?;
    let native = CONTEXT
        .bindings
        .iter()
        .filter(|item| item.path == path)
        .flat_map(|item| item.code.keys());
    let binding = CONTEXT
        .services
        .keys()
        .chain(TEMPLATES.queries.keys())
        .chain(native)
        .map(String::as_str)
        .chain(["model"])
        .find(|candidate| description(&path, candidate) == source)?;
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
    id != "sql" && TEMPLATES.queries.contains_key(language(id))
}

pub(crate) fn read_source(text: &str, from: &str, report: impl Fn(&str, &Node)) -> Option<Node> {
    let lookup = read(text, from)?;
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
        let path = parse_template(sentence, source)?;
        return Some(program(&path, "auto"));
    }
    for native in &CONTEXT.bindings {
        if native.code.get(id).is_some_and(|code| code == source) {
            return Some(program(&native.path, id));
        }
    }
    for (api, service) in &CONTEXT.services {
        if let Some(path) = service
            .code
            .get(id)
            .and_then(|code| parse_template(code, source))
        {
            return Some(program(&path, api));
        }
    }
    let query = TEMPLATES.queries.get(id);
    let template = query.or_else(|| TEMPLATES.model.get(id))?;
    let path = parse_template(template, source)?;
    Some(program(&path, if query.is_some() { id } else { "model" }))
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

pub(crate) fn write(
    (path, binding): (&str, &str),
    to: &str,
    api: Option<&str>,
) -> Result<String, GrammarError> {
    let id = language(to);
    let natural = profile(id);
    let api = api.unwrap_or(if TEMPLATES.queries.contains_key(binding) {
        "model"
    } else if matches!(binding, "web" | "program" | "model") {
        binding
    } else {
        "auto"
    });
    let text = if natural == "english" {
        description(path, binding)
    } else if let Some(sentence) = CONTEXT.natural.get(natural) {
        fill(sentence, path)
    } else if let Some(query) = TEMPLATES.queries.get(id) {
        fill(query, path)
    } else if let Some(code) = CONTEXT
        .bindings
        .iter()
        .filter(|item| item.path == path && (api == "auto" || item.api == api))
        .find_map(|item| item.code.get(id))
    {
        code.clone()
    } else {
        let template = if matches!(api, "model" | "auto") {
            TEMPLATES.model.get(id)
        } else {
            CONTEXT
                .services
                .get(api)
                .and_then(|service| service.code.get(id))
        };
        fill(
            template
                .ok_or_else(|| GrammarError::new(format!("No {api} binding for {path} in {to}")))?,
            path,
        )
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
