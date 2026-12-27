//! Introspection questions keep their aspect and subject across readers.
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

use super::emitter::Emitter;
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, Settings, Value, name, walk};

fn binding(term: &str, form: &str, language: Option<&str>) -> &'static str {
    library_spellings(term, form, language)
        .first()
        .copied()
        .unwrap_or_default()
}

pub(crate) static DOCUMENTATION_PROPERTY: LazyLock<&str> =
    LazyLock::new(|| binding("library-question-documentation", "property", None));
static PYTHON_TYPE: LazyLock<&str> =
    LazyLock::new(|| binding("library-question-type", "call", Some("python")));
static PYTHON_SOURCE: LazyLock<&str> =
    LazyLock::new(|| binding("library-question-source", "call", Some("python")));
static JAVASCRIPT_TYPE: LazyLock<&str> =
    LazyLock::new(|| binding("library-question-type", "call", Some("javascript")));
static JAVASCRIPT_SOURCE: LazyLock<&str> =
    LazyLock::new(|| binding("library-question-source", "call", Some("javascript")));

fn bindings(tree: &Node, initial: impl IntoIterator<Item = String>) -> HashSet<String> {
    let mut names: HashSet<_> = initial.into_iter().collect();
    walk(tree, |current| {
        let key = match current.kind.as_str() {
            "Declaration" | "Assignment" | "Catch" => "name",
            "ForEach" | "CountingLoop" => "variable",
            _ => return,
        };
        if let Some(value) = current.str(key) {
            names.insert(value.to_owned());
        }
    });
    names
}

fn imported_bindings(imports: &[String]) -> HashMap<String, String> {
    let mut bindings = HashMap::new();
    for line in imports {
        let (module, members) = if let Some(rest) = line.strip_prefix("from ") {
            let Some((module, members)) = rest.split_once(" import ") else {
                continue;
            };
            (Some(module), members)
        } else if let Some(members) = line.strip_prefix("import ") {
            (None, members)
        } else {
            continue;
        };
        for member in members.split(',') {
            let (original, alias) = member
                .trim()
                .split_once(" as ")
                .map_or((member.trim(), None), |(original, alias)| {
                    (original, Some(alias))
                });
            let local = alias.unwrap_or_else(|| original.split('.').next().unwrap_or(original));
            let qualified = module.map_or_else(
                || original.to_owned(),
                |module| format!("{module}.{original}"),
            );
            bindings.insert(local.to_owned(), qualified);
        }
    }
    bindings
}

fn question(aspect: &str, subject: Node) -> Node {
    Node::new("Question")
        .with("aspect", aspect)
        .with("subject", subject)
}

fn documentation_question(current: &Node) -> Option<Node> {
    let property = *DOCUMENTATION_PROPERTY;
    if current.is("Name") {
        let spelling = current.str("name")?;
        let subject = spelling.strip_suffix(&format!(".{property}"))?;
        return Some(question("documentation", name(subject)).with("sourceMember", spelling));
    }
    if current.is("Method") && current.str("name") == Some(property) {
        let subject = current.node("receiver")?;
        let spelling = format!("{}.{property}", subject.str("name").unwrap_or_default());
        return Some(question("documentation", subject.clone()).with("sourceMember", spelling));
    }
    None
}

fn python_question(current: Node, shadowed: &HashSet<String>, readers: &HashSet<String>) -> Node {
    if !current.is("Call") {
        return current;
    }
    let args = current.nodes("arguments");
    let callee = current.str("callee").unwrap_or_default();
    if args.len() == 1 {
        if callee == *PYTHON_TYPE && !shadowed.contains(callee) {
            return question("type", args[0].clone()).with("sourceMember", callee);
        }
        if readers.contains(callee) {
            return question("source", args[0].clone()).with("sourceMember", callee);
        }
    }
    if callee == ".run_line_magic"
        && !shadowed.contains("get_ipython")
        && args.len() == 3
        && args[0].is("Call")
        && args[0].str("callee") == Some("get_ipython")
        && args[0].nodes("arguments").is_empty()
        && args[1].is("Text")
        && args[1].str("value") == Some("pinfo2")
        && args[2].is("Text")
        && args[2].str("value").is_some_and(valid_subject)
    {
        return question("details", name(args[2].str("value").unwrap()));
    }
    current
}

fn valid_subject(value: &str) -> bool {
    value.split('.').all(|part| {
        !part.is_empty()
            && part.chars().enumerate().all(|(at, c)| {
                c == '_'
                    || if at == 0 {
                        c.is_alphabetic()
                    } else {
                        c.is_alphanumeric()
                    }
            })
    })
}

fn javascript_question(current: Node, shadowed: &HashSet<String>) -> Node {
    if current.is("Call")
        && current.str("callee") == Some(*JAVASCRIPT_SOURCE)
        && current.nodes("arguments").len() == 1
        && !shadowed.contains("Function")
    {
        return question("source", current.nodes("arguments")[0].clone())
            .with("sourceMember", *JAVASCRIPT_SOURCE);
    }
    if current.is("Method")
        && current.str("name") == Some("constructor")
        && !shadowed.contains("Object")
        && let Some(receiver) = current.node("receiver")
        && receiver.is("Call")
        && receiver.str("callee") == Some(*JAVASCRIPT_TYPE)
        && receiver.nodes("arguments").len() == 1
    {
        return question("type", receiver.nodes("arguments")[0].clone())
            .with("sourceMember", *JAVASCRIPT_TYPE);
    }
    current
}

// The input collection is evaluated outside the new range binding.
fn scoped_questions(
    mut tree: Node,
    locals: &mut Vec<String>,
    visit: &impl Fn(Node, &[String]) -> Node,
) -> Node {
    fn child(
        value: Value,
        locals: &mut Vec<String>,
        visit: &impl Fn(Node, &[String]) -> Node,
    ) -> Value {
        match value {
            Value::Node(node) => Value::Node(scoped_questions(node, locals, visit)),
            Value::List(items) => {
                Value::List(items.into_iter().map(|v| child(v, locals, visit)).collect())
            }
            other => other,
        }
    }
    let depth = locals.len();
    let variable = tree
        .is("Query")
        .then(|| tree.str("variable").unwrap_or_default().to_owned());
    let parameters = tree.is("Lambda").then(|| tree.texts("parameters"));
    for (key, value) in std::mem::take(&mut tree.fields) {
        if matches!(key.as_str(), "projection" | "condition")
            && let Some(range) = &variable
        {
            locals.push(range.clone());
        } else if key == "body"
            && let Some(names) = &parameters
        {
            locals.extend_from_slice(names);
        }
        tree.fields.insert(key, child(value, locals, visit));
        locals.truncate(depth);
    }
    let origin = tree.origin.clone();
    let mut result = visit(tree, locals);
    if result.origin.is_none() {
        result.origin = origin;
    }
    result
}

pub(crate) fn recognize_questions(mut program: Node, settings: &Settings) -> Node {
    let language = settings.from.split('@').next().unwrap_or_default();
    let python = language == "python";
    if !python && !matches!(language, "javascript" | "typescript") {
        return program;
    }
    let functions = program.node_list("functions");
    let global = bindings(
        program.node("main").unwrap(),
        functions
            .iter()
            .filter_map(|item| item.str("name").map(str::to_owned)),
    );
    let imports = imported_bindings(&program.texts("imports"));
    let (module, member) = PYTHON_SOURCE.split_once('.').unwrap_or_default();
    let apply = |tree, shadowed: HashSet<String>| {
        let readers = imports
            .iter()
            .filter(|(local, _)| !shadowed.contains(*local))
            .filter_map(|(local, qualified)| match qualified.as_str() {
                qualified if qualified == module => Some(format!("{local}.{member}")),
                qualified if qualified == *PYTHON_SOURCE => Some(local.clone()),
                _ => None,
            })
            .collect();
        let builtin_shadowed = shadowed.iter().chain(imports.keys()).cloned().collect();
        scoped_questions(tree, &mut Vec::new(), &|current, locals| {
            let call = if current.is("Method") {
                current.node("receiver")
            } else {
                Some(&current)
            };
            if let Some(callee) = call.filter(|c| c.is("Call")).and_then(|c| c.str("callee")) {
                let root = if callee == ".run_line_magic" {
                    "get_ipython"
                } else {
                    callee.split('.').next().unwrap_or_default()
                };
                if locals.iter().any(|name| name == root) {
                    return current;
                }
            }
            if let Some(question) = documentation_question(&current) {
                question
            } else if python {
                python_question(current, &builtin_shadowed, &readers)
            } else {
                javascript_question(current, &shadowed)
            }
        })
    };
    let functions: Vec<Node> = functions
        .into_iter()
        .map(|mut item| {
            let body = item.node("body").unwrap();
            let shadowed = bindings(
                body,
                global.iter().cloned().chain(
                    item.nodes("parameters")
                        .iter()
                        .filter_map(|parameter| parameter.str("name").map(str::to_owned)),
                ),
            );
            item.set("body", apply(body.clone(), shadowed));
            item
        })
        .collect();
    program.set("functions", functions);
    program.set("main", apply(program.node("main").unwrap().clone(), global));
    program
}

pub(crate) fn write_question(
    emitter: &mut Emitter,
    expression: &Node,
) -> Result<String, GrammarError> {
    let aspect = expression.str("aspect").unwrap_or_default();
    let subject = expression
        .node("subject")
        .ok_or_else(|| GrammarError::new("A question requires a subject"))?;
    let value = emitter.expression(subject)?;
    match (emitter.id(), aspect) {
        ("python", "type") => Ok(format!("type({value})")),
        ("python" | "javascript" | "typescript", "documentation") => {
            Ok(format!("({value}).__doc__"))
        }
        ("python", "source") => {
            emitter.uses.insert("inspect");
            Ok(format!("inspect.getsource({value})"))
        }
        ("python", "details") if subject.is("Name") && valid_subject(&value) => Ok(format!(
            "get_ipython().run_line_magic(\"pinfo2\", {})",
            emitter.quote(&value)
        )),
        ("javascript" | "typescript", "type") => {
            Ok(format!("Object.getPrototypeOf({value}).constructor"))
        }
        ("javascript" | "typescript", "source") => {
            Ok(format!("Function.prototype.toString.call({value})"))
        }
        _ => Err(GrammarError::new(format!(
            "Cannot emit a {aspect} question in {}",
            emitter.id()
        ))),
    }
}
