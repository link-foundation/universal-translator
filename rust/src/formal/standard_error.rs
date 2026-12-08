use std::collections::{HashMap, HashSet};

use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, Settings, rewrite, text, walk};

const LINE_TERM: &str = "library-print-error-line";
const FRAGMENT_TERM: &str = "library-print-error";

#[derive(Clone, Copy)]
enum Form {
    Call,
    StreamFirst,
    StreamLast,
    Stream,
}

struct Binding {
    form: Form,
    callee: &'static str,
    stream: Option<&'static str>,
}

fn bindings(term: &str, language: &str) -> Vec<Binding> {
    [
        ("call", Form::Call),
        ("stream-first", Form::StreamFirst),
        ("stream-last", Form::StreamLast),
        ("stream", Form::Stream),
    ]
    .into_iter()
    .flat_map(|(role, form)| {
        library_spellings(term, role, Some(language))
            .into_iter()
            .map(move |spelling| {
                let (callee, stream) = spelling
                    .split_once(' ')
                    .map_or((spelling, None), |(callee, stream)| (callee, Some(stream)));
                Binding {
                    form,
                    callee,
                    stream,
                }
            })
    })
    .collect()
}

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

pub(super) fn standard_error_output(output: String, ends_line: bool) -> Node {
    stream_output("PrintError", output, ends_line)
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

fn literal_text(value: &Node) -> Option<&str> {
    value.is("Text").then(|| value.str("value")).flatten()
}

fn c_string(text: &str) -> &str {
    text.split_once('\0').map_or(text, |(first, _)| first)
}

fn binding_output(
    expression: &Node,
    binding: &Binding,
    declared: &HashSet<String>,
) -> Option<String> {
    if std::iter::once(binding.callee)
        .chain(binding.stream)
        .any(|name| declared.contains(name.split('.').next().unwrap_or(name)))
    {
        return None;
    }
    if matches!(binding.form, Form::Stream) {
        return (expression.is("Binary")
            && expression.str("operator") == Some("stream")
            && expression.node("left")?.is_name(binding.callee))
        .then(|| {
            literal_text(expression.node("right")?)
                .map(c_string)
                .map(str::to_owned)
        })
        .flatten();
    }
    if !expression.is("Call") || expression.str("callee") != Some(binding.callee) {
        return None;
    }
    if matches!(binding.form, Form::Call) {
        return output_text(expression, binding.callee);
    }
    let arguments = expression.nodes("arguments");
    let [first, last] = arguments.as_slice() else {
        return None;
    };
    let (destination, value) = match binding.form {
        Form::StreamFirst => (*first, *last),
        _ => (*last, *first),
    };
    if !destination.is_name(binding.stream?) {
        return None;
    }
    let output = literal_text(value)?;
    Some(match binding.form {
        Form::StreamLast => c_string(output).to_owned(),
        _ => output.to_owned(),
    })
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
    let line = bindings(LINE_TERM, base);
    let fragment = bindings(FRAGMENT_TERM, base);
    if (line.is_empty() && fragment.is_empty()) || !has_required_imports(&program, base) {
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
            && let Some(expression) = statement.node("expression")
        {
            let redirected = (python_print && expression.is("Call"))
                .then(|| python_redirected_output(expression))
                .flatten();
            return redirected
                .or_else(|| {
                    line.iter()
                        .map(|binding| (binding, true))
                        .chain(fragment.iter().map(|binding| (binding, false)))
                        .find_map(|(binding, ends_line)| {
                            binding_output(expression, binding, &declared)
                                .map(|output| stream_output("PrintError", output, ends_line))
                        })
                })
                .unwrap_or(statement);
        }
        statement
    })
}

fn has_required_imports(program: &Node, language: &str) -> bool {
    let imports = program.texts("imports");
    let contains = |item: &str| imports.iter().any(|import| import == item);
    match language {
        "c" => contains("#include <stdio.h>"),
        "objc" => contains("#import <stdio.h>") || contains("#include <stdio.h>"),
        "cpp" => contains("#include <iostream>"),
        "go" => contains("import \"fmt\"") && contains("import \"os\""),
        _ => true,
    }
}

pub(super) fn write(emitter: &mut Emitter, statement: &Node) -> Result<String, GrammarError> {
    let id = emitter.id();
    let newline = statement.flag("newline") == Some(true);
    let line = newline
        .then(|| bindings(LINE_TERM, id).into_iter().next())
        .flatten();
    let adds_newline = newline && line.is_none();
    let binding = line.or_else(|| bindings(FRAGMENT_TERM, id).into_iter().next());
    let value = statement.node("value").filter(|value| value.is("Text"));
    let (Some(binding), Some(value)) = (binding, value.and_then(|value| value.str("value"))) else {
        return Err(GrammarError::new(format!(
            "Cannot emit standard error text in {id}"
        )));
    };
    let imports: &[&str] = match id {
        "c" | "objc" => &["stdio"],
        "cpp" => &["iostream"],
        "dart" => &["dart:io"],
        "go" => &["fmt", "os"],
        "python" => &["sys"],
        _ => &[],
    };
    emitter.uses.extend(imports.iter().copied());
    let mut output = value.to_owned();
    if adds_newline {
        output.push('\n');
    }
    let Binding {
        form,
        callee,
        stream,
    } = binding;
    if callee.ends_with('!') {
        output = output.replace('{', "{{").replace('}', "}}");
    }
    let literal = emitter.expression(&text(output))?;
    let stream = stream.unwrap_or_default();
    let call = match form {
        Form::Call => format!("{callee}({literal})"),
        Form::Stream => format!("{callee} << {literal}"),
        Form::StreamFirst => format!("{callee}({stream}, {literal})"),
        Form::StreamLast => format!("{callee}({literal}, {stream})"),
    };
    Ok(format!("{call}{}", emitter.terminator()))
}
