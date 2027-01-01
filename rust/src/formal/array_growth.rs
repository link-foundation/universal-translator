use std::collections::{HashMap, HashSet};

use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::{GrammarError, Node, Settings, Value, name, walk};

fn method(target: &str) -> Option<&'static str> {
    let language = split_version(target).0;
    crate::meta::ontology::library_spellings(
        "library-array-append",
        if matches!(
            language,
            "go" | "r" | "elixir" | "php" | "perl" | "lua" | "julia"
        ) {
            "call"
        } else {
            "method"
        },
        Some(language),
    )
    .first()
    .copied()
}

pub(crate) fn supports(target: &str) -> bool {
    target == "rocq" || method(target).is_some()
}

fn empty_rust_vec(value: &Node) -> bool {
    value.is("Call")
        && value.str("callee") == Some("Vec::new")
        && value.nodes("arguments").is_empty()
}

pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let language = split_version(&settings.from).0;
    if matches!(language, "lean" | "pascal" | "zig") {
        return super::c_array_growth::local_growth(program, language, true);
    }
    if super::c_array_growth::uses_fixed_append_storage(language) {
        let local = super::c_array_growth::local_growth(program, language, true);
        return if matches!(language, "java" | "kotlin") {
            super::c_array_growth::raise_checked(local, language == "kotlin")
        } else if matches!(language, "vb" | "fortran" | "matlab" | "gml") {
            super::c_array_growth::raise_inferred(local)
        } else {
            super::c_array_growth::bounded_growth(local, true)
        };
    }
    let Some(method) = method(language) else {
        return program;
    };
    if language == "lua" && super::names::declared_names(&program).contains("table")
        || language == "julia" && super::names::declared_names(&program).contains(method)
    {
        return program;
    }
    if matches!(
        language,
        "go" | "r" | "elixir" | "php" | "perl" | "lua" | "julia"
    ) && program
        .nodes("functions")
        .iter()
        .any(|f| f.str("name") == Some(method))
    {
        return program;
    }
    let mut non_arrays = HashSet::new();
    let program = if language == "dart" {
        // Preserve preallocated output from older writers. Dart sets and
        // stream sinks also expose add, so require a list or an alias.
        let raised = super::c_array_growth::raise_inferred(program);
        walk(&raised, |item| {
            if item.is("Name")
                && let Some(id) = item.str("name")
            {
                non_arrays.insert(id.to_owned());
            }
            if item.is("Call")
                && let Some((id, member)) = item.str("callee").and_then(|c| c.rsplit_once('.'))
                && member == method
            {
                non_arrays.insert(id.to_owned());
            }
        });
        raised
    } else {
        program
    };
    Reader {
        language,
        method,
        producers: array_functions(&program, language),
    }
    .node(program, &mut non_arrays)
}

fn array_type(kind: &str) -> bool {
    kind == "array" || kind.starts_with("array<")
}

fn array_receiver(value: Option<&Node>, kind: Option<&str>, rust: bool) -> bool {
    if value.is_some_and(|v| {
        matches!(
            v.kind.as_str(),
            "ReadFileBytes" | "ReadFileLines" | "ListDirectory"
        )
    }) {
        return true;
    }
    if value.is_some_and(|v| v.flag("growable") == Some(false)) {
        return false;
    }
    if rust {
        return value
            .is_some_and(|value| value.flag("growable") == Some(true) || empty_rust_vec(value));
    }
    value.is_some_and(|value| matches!(value.kind.as_str(), "ArrayLiteral" | "NewArray"))
        || kind.is_some_and(array_type)
}

fn rebinds_array<'a>(current: &'a Node, method: &str) -> Option<(&'a str, &'a Node)> {
    if current.is("Assignment")
        && current.str("operator") == Some("=")
        && let Some(receiver) = current.str("name")
        && let Some(call) = current.node("value")
        && call.is("Call")
        && call.str("callee") == Some(method)
    {
        let (array, value) = match (method, call.nodes("arguments").as_slice()) {
            ("List.insert_at", [array, index, value])
                if index.is_number(-1.0) && index.str("type") != Some("real") =>
            {
                (*array, *value)
            }
            ("List.insert_at", _) => return None,
            (_, [array, value]) => (*array, *value),
            _ => return None,
        };
        return array.is_name(receiver).then_some((receiver, value));
    }
    None
}

// This pass precedes type inference. Track only a single top-level
// declaration for each local returned by a function and reject mixed results.
fn returns_array(function: &Node, body: &Node, language: &str) -> bool {
    if language == "go" {
        return function.str("returnType").is_some_and(array_type);
    }
    if !body
        .nodes("statements")
        .last()
        .is_some_and(|s| s.is("Return"))
    {
        return false;
    }
    let rust = language == "rust";
    let mut locals: HashSet<_> = body
        .nodes("statements")
        .into_iter()
        .filter(|s| s.is("Declaration") && array_receiver(s.node("value"), s.str("type"), rust))
        .filter_map(|s| s.str("name"))
        .collect();
    let mut written: HashSet<_> = function
        .nodes("parameters")
        .into_iter()
        .filter_map(|p| p.str("name").map(str::to_owned))
        .collect();
    let mut results = 0;
    let mut valid = true;
    let mut returned = HashSet::new();
    walk(body, |item| {
        if let Some(name) = item.str("name")
            && ((item.is("Assignment")
                && !(matches!(language, "r" | "elixir")
                    && method(language).is_some_and(|op| rebinds_array(item, op).is_some())))
                || item.is("Declaration") && !written.insert(name.to_owned()))
        {
            locals.remove(name);
        }
        if item.is("Return") {
            results += 1;
            let value = item.node("value");
            if let Some(name) = value.filter(|v| v.is("Name")).and_then(|v| v.str("name")) {
                returned.insert(name.to_owned());
            } else {
                valid &= array_receiver(value, None, rust);
            }
        }
    });
    valid && results > 0 && returned.iter().all(|name| locals.contains(name.as_str()))
}

fn array_functions(program: &Node, language: &str) -> HashMap<String, usize> {
    let mut functions = HashMap::new();
    let mut seen = HashSet::new();
    for function in program.nodes("functions") {
        let (Some(name), Some(body)) = (function.str("name"), function.node("body")) else {
            continue;
        };
        if !function.is("Function") || !body.is("Block") {
            continue;
        }
        if !seen.insert(name) {
            functions.remove(name);
        } else if returns_array(function, body, language) {
            functions.insert(name.to_owned(), function.nodes("parameters").len());
        }
    }
    if !functions.is_empty() {
        walk(program, |item| {
            if matches!(item.kind.as_str(), "Declaration" | "Assignment")
                && let Some(name) = item.str("name")
            {
                functions.remove(name);
            }
            if item.is("Function") {
                for parameter in item.nodes("parameters") {
                    if let Some(name) = parameter.str("name") {
                        functions.remove(name);
                    }
                }
            }
            if item.is("BlockLambda") {
                for name in item.texts("parameters") {
                    functions.remove(name.as_str());
                }
            }
        });
    }
    functions
}

struct Reader<'a> {
    language: &'a str,
    method: &'static str,
    producers: HashMap<String, usize>,
}

// Follow statement order and isolate lexical bindings. An undeclared
// receiver can belong to the surrounding program of a statement fragment.
impl Reader<'_> {
    fn value(&self, value: Value, non_arrays: &mut HashSet<String>) -> Value {
        match value {
            Value::Node(node) => Value::Node(self.node(node, non_arrays)),
            Value::List(items) => Value::List(
                items
                    .into_iter()
                    .map(|item| self.value(item, non_arrays))
                    .collect(),
            ),
            other => other,
        }
    }

    fn node(&self, mut current: Node, non_arrays: &mut HashSet<String>) -> Node {
        let binding = (current.is("Declaration")
            || self.language == "dart" && current.is("Assignment"))
        .then(|| {
            (
                current.str("name").unwrap_or_default().to_owned(),
                self.is_array(&current, non_arrays),
            )
        });
        let mut local;
        let scope = if matches!(current.kind.as_str(), "Block" | "Function" | "BlockLambda") {
            local = non_arrays.clone();
            &mut local
        } else {
            non_arrays
        };
        if current.is("Function") {
            for parameter in current.nodes("parameters") {
                if let Some(name) = parameter.str("name") {
                    if parameter
                        .str("type")
                        .map_or(self.language == "dart", |kind| !array_type(kind))
                    {
                        scope.insert(name.to_owned());
                    } else {
                        scope.remove(name);
                    }
                }
            }
        }
        if current.is("BlockLambda") {
            for parameter in current.texts("parameters") {
                if self.language == "dart" {
                    scope.insert(parameter.to_owned());
                } else {
                    scope.remove(parameter.as_str());
                }
            }
        }
        for (field, value) in std::mem::take(&mut current.fields) {
            current.fields.insert(field, self.value(value, scope));
        }
        if let Some((binding, is_array)) = binding {
            if is_array {
                scope.remove(&binding);
            } else {
                scope.insert(binding);
            }
        }
        self.append(current, scope)
    }

    fn is_array(&self, declaration: &Node, non_arrays: &HashSet<String>) -> bool {
        let value = declaration.node("value");
        if (self.language == "dart"
            || self.language == "rust" && declaration.flag("rustClone") == Some(true))
            && let Some(source) = value.filter(|v| v.is("Name")).and_then(|v| v.str("name"))
        {
            return !non_arrays.contains(source);
        }
        let returned = value.is_some_and(|v| {
            v.is("Call")
                && v.str("callee").and_then(|name| self.producers.get(name))
                    == Some(&v.nodes("arguments").len())
        });
        returned || array_receiver(value, declaration.str("type"), self.language == "rust")
    }

    fn append(&self, mut current: Node, non_arrays: &HashSet<String>) -> Node {
        if self.language == "rust" && empty_rust_vec(&current) {
            return crate::source_origins::inherit(
                Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()),
                &current,
            );
        }
        current.remove("growable");
        // append returns an updated sequence. A different destination is not
        // the in-place operation represented by ArrayAppend.
        if matches!(self.language, "go" | "r" | "elixir") {
            if let Some((receiver, value)) = rebinds_array(&current, self.method)
                && !non_arrays.contains(receiver)
                && !non_arrays.contains(self.method)
            {
                return crate::source_origins::inherit(
                    Node::new("ArrayAppend")
                        .with("array", name(receiver))
                        .with("value", value.clone())
                        .with("sourceMember", self.method),
                    &current,
                );
            }
            return current;
        }
        let call = match current.kind.as_str() {
            "Evaluate" => current.node("expression"),
            "Return" if current.flag("implicit") == Some(true) => current.node("value"),
            _ => None,
        };
        let Some(call) = call.filter(|call| call.is("Call")) else {
            return current;
        };
        // Lua's three-argument form inserts at a position.
        if matches!(self.language, "php" | "perl" | "lua" | "julia") {
            if current.is("Evaluate")
                && (self.language != "perl" || call.flag("perlArrayReference") == Some(true))
                && call.str("callee") == Some(self.method)
                && let [array, value] = call.nodes("arguments").as_slice()
                && array.is("Name")
                && let Some(receiver) = array.str("name")
                && !non_arrays.contains(receiver)
            {
                return crate::source_origins::inherit(
                    Node::new("ArrayAppend")
                        .with("array", (*array).clone())
                        .with("value", (*value).clone())
                        .with("sourceMember", self.method),
                    &current,
                );
            }
            return current;
        }
        let Some((receiver, member)) = call
            .str("callee")
            .and_then(|callee| callee.rsplit_once('.'))
        else {
            return current;
        };
        let arguments = call.nodes("arguments");
        if member != self.method
            || arguments.len() != 1
            || non_arrays.contains(receiver)
            || !plain_name(receiver)
        {
            return current;
        }
        crate::source_origins::inherit(
            Node::new("ArrayAppend")
                .with("array", name(receiver))
                .with("value", appended_value(self.language, arguments[0]))
                .with(
                    "sourceMember",
                    call.str("sourceMember")
                        .or_else(|| call.str("callee"))
                        .unwrap_or_default(),
                ),
            &current,
        )
    }
}

// Only recover a value copy in an ownership-taking array push.
fn appended_value(language: &str, value: &Node) -> Node {
    if matches!(language, "blood" | "kova")
        && value.is("Call")
        && value.nodes("arguments").is_empty()
        && let Some(receiver) = value
            .str("callee")
            .and_then(|callee| callee.strip_suffix(".clone"))
        && plain_name(receiver)
    {
        return crate::source_origins::inherit(name(receiver), value);
    }
    value.clone()
}

fn plain_name(receiver: &str) -> bool {
    let mut chars = receiver.chars();
    chars
        .next()
        .is_some_and(|first| first.is_alphabetic() || first == '_')
        && chars.all(|ch| ch.is_alphanumeric() || ch == '_')
}

pub(super) fn write(emitter: &mut Emitter, statement: &Node) -> Result<String, GrammarError> {
    let method =
        method(emitter.id()).ok_or_else(|| GrammarError::new("Missing array append writer"))?;
    let array = super::emitter::field(statement, "array")?;
    let receiver = emitter.expression(array)?;
    let item = super::emitter::field(statement, "value")?;
    let mut value = emitter.array_element_value(array, item)?;
    if matches!(emitter.id(), "blood" | "kova")
        && array.str("type") == Some("array<text>")
        && matches!(item.kind.as_str(), "Name" | "Index")
    {
        value.push_str(".clone()");
    }
    if emitter.id() == "r" {
        return Ok(format!("{receiver} <- {method}({receiver}, {value})"));
    }
    if emitter.id() == "elixir" {
        return Ok(format!("{receiver} = {method}({receiver}, -1, {value})"));
    }
    if emitter.id() == "go" {
        return Ok(format!("{receiver} = {method}({receiver}, {value})"));
    }
    if emitter.id() == "perl" {
        return Ok(format!(
            "{method}(@{{{receiver}}}, {value}){}",
            emitter.terminator()
        ));
    }
    if matches!(emitter.id(), "php" | "lua" | "julia") {
        return Ok(format!(
            "{method}({receiver}, {value}){}",
            emitter.terminator()
        ));
    }
    let access = if emitter.id() == "kova" { "->" } else { "." };
    Ok(format!(
        "{receiver}{access}{method}({value}){}",
        emitter.terminator()
    ))
}
