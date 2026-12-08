use std::collections::{HashMap, HashSet};

use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, Settings, rewrite, text, walk};

const LINE_TERM: &str = "library-print-error-line";
const FRAGMENT_TERM: &str = "library-print-error";

fn python_file_argument(call: &Node) -> Option<&Node> {
    call.nodes("arguments")
        .into_iter()
        .find(|argument| argument.is("NamedArgument") && argument.str("name") == Some("file"))?
        .node("value")
}

pub(super) fn redirects_python_print(call: &Node, language: Option<&str>) -> bool {
    language == Some("python")
        && call.str("callee") == Some("print")
        && python_file_argument(call).is_some_and(|file| !file.is_name("None"))
}

fn stream_output(kind: &str, mut output: String, ends_line: bool) -> Node {
    let trailing_line = !ends_line && output.ends_with('\n');
    if trailing_line {
        output.pop();
    }
    Node::new(kind)
        .with("value", text(output))
        .with("newline", ends_line || trailing_line)
}

fn python_text_option<'a>(value: Option<&'a Node>, fallback: &'a str) -> Option<&'a str> {
    match value {
        None => Some(fallback),
        Some(value) if value.is_name("None") => Some(fallback),
        Some(value) if value.is("Text") => value.str("value"),
        _ => None,
    }
}

fn python_redirected_output(call: &Node) -> Option<Node> {
    if call.str("callee") != Some("print") {
        return None;
    }
    let file = python_file_argument(call)?;
    let kind = match file {
        file if file.is_name("sys.stdout") => "Print",
        file if file.is_name("sys.stderr") => "PrintError",
        _ => return None,
    };
    let mut values = Vec::new();
    let mut options = HashMap::new();
    for arg in call.nodes("arguments") {
        if arg.is("Text") {
            values.push(arg.str("value")?);
            continue;
        }
        let key = arg.str("name")?;
        if !arg.is("NamedArgument")
            || !matches!(key, "file" | "sep" | "end")
            || options.insert(key, arg.node("value")?).is_some()
        {
            return None;
        }
    }
    let separator = python_text_option(options.get("sep").copied(), " ")?;
    let end = python_text_option(options.get("end").copied(), "\n")?;
    let mut output = values.join(separator);
    output.push_str(end);
    Some(stream_output(kind, output, false))
}

fn output_text(call: &Node, callee: &str) -> Option<String> {
    let arguments = call.node_list("arguments");
    let (value, rest) = arguments.split_first()?;
    let value = value.is("Text").then(|| value.str("value")).flatten()?;
    if !callee.ends_with('!') {
        return rest.is_empty().then(|| value.to_owned());
    }
    let parts = super::rust_print::parts(value, rest, &[])?;
    let mut output = String::new();
    for part in parts {
        if !part.is("Text") {
            return None;
        }
        output.push_str(part.str("value")?);
    }
    Some(output)
}

fn literal_output(
    call: &Node,
    line: &[&str],
    fragment: &[&str],
    declared: &HashSet<String>,
) -> Option<Node> {
    let callee = call.str("callee")?;
    let root = callee.split('.').next()?;
    let ends_line = line.contains(&callee);
    if declared.contains(root) || (!ends_line && !fragment.contains(&callee)) {
        return None;
    }
    Some(stream_output(
        "PrintError",
        output_text(call, callee)?,
        ends_line,
    ))
}

fn python_print_uses_system_streams(
    program: &Node,
    from: &str,
    declared: &HashSet<String>,
) -> bool {
    let (language, version) = split_version(from);
    if language != "python" || declared.contains("print") || declared.contains("sys") {
        return false;
    }
    let imports = program.texts("imports");
    imports.iter().any(|import| import == "import sys")
        && (version != Some("2")
            || imports
                .iter()
                .any(|import| import == "from __future__ import print_function"))
}

pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let base = split_version(&settings.from).0;
    let line = library_spellings(LINE_TERM, "call", Some(base));
    let fragment = library_spellings(FRAGMENT_TERM, "call", Some(base));
    if line.is_empty() && fragment.is_empty() {
        return program;
    }
    let mut declared = HashSet::new();
    walk(&program, |node| {
        if matches!(
            node.kind.as_str(),
            "Function" | "Declaration" | "Assignment"
        ) && let Some(name) = node.str("name")
        {
            declared.insert(name.to_owned());
        }
        if node.is("Function") {
            for parameter in node.node_list("parameters") {
                if let Some(name) = parameter.str("name") {
                    declared.insert(name.to_owned());
                }
            }
        }
    });
    let python_print = python_print_uses_system_streams(&program, &settings.from, &declared);
    rewrite(program, |statement| {
        if statement.is("Evaluate")
            && let Some(call) = statement.node("expression").filter(|call| call.is("Call"))
        {
            let redirected = python_print
                .then(|| python_redirected_output(call))
                .flatten();
            return redirected
                .or_else(|| literal_output(call, &line, &fragment, &declared))
                .unwrap_or(statement);
        }
        statement
    })
}

pub(super) fn write(emitter: &mut Emitter, statement: &Node) -> Result<String, GrammarError> {
    let id = emitter.id();
    let newline = statement.flag("newline") == Some(true);
    let line = newline
        .then(|| {
            library_spellings(LINE_TERM, "call", Some(id))
                .first()
                .copied()
        })
        .flatten();
    let callee = line.or_else(|| {
        library_spellings(FRAGMENT_TERM, "call", Some(id))
            .first()
            .copied()
    });
    let value = statement.node("value").filter(|value| value.is("Text"));
    let (Some(callee), Some(value)) = (callee, value.and_then(|value| value.str("value"))) else {
        return Err(GrammarError::new(format!(
            "Cannot emit standard error text in {id}"
        )));
    };
    match id {
        "python" => {
            emitter.uses.insert("sys");
        }
        "dart" => {
            emitter.uses.insert("dart:io");
        }
        _ => {}
    }
    let mut output = value.to_owned();
    if newline && line.is_none() {
        output.push('\n');
    }
    if callee.ends_with('!') {
        output = output.replace('{', "{{").replace('}', "}}");
    }
    let literal = emitter.expression(&text(output))?;
    Ok(format!("{callee}({literal}){}", emitter.terminator()))
}
