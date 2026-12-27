use std::collections::{HashMap, HashSet};

use super::emitter::Emitter;
use super::lexer::{TokenType, decode_escapes_for};
use super::parser::{Parsed, Parser};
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

fn file_argument(call: &Node) -> Option<&Node> {
    call.nodes("arguments")
        .into_iter()
        .find(|argument| argument.is("NamedArgument") && argument.str("name") == Some("file"))?
        .node("value")
}

pub(super) fn redirects_native_print(call: &Node, language: Option<&str>) -> bool {
    if language == Some("r") && call.str("callee") == Some("cat") {
        return file_argument(call).is_some();
    }
    language == Some("python")
        && call.str("callee") == Some("print")
        && file_argument(call).is_some_and(|file| !file.is_name("None"))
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

pub(super) fn read_perl_standard_error(parser: &mut Parser) -> Option<Parsed> {
    let prefix = ["CORE", "::", "print", "STDERR"];
    if !prefix
        .iter()
        .enumerate()
        .all(|(at, token)| parser.is_at(token, at))
    {
        return None;
    }
    parser.position += prefix.len();
    Some(read_perl_error_value(parser))
}

fn read_perl_error_value(parser: &mut Parser) -> Parsed {
    let line = parser.current().line;
    let output = if parser.kind(0) == TokenType::Text && parser.current().quote == Some('"') {
        let token = parser.next()?;
        perl_ascii_literal(&token.value).then(|| decode_escapes_for(&token.value, "perl"))
    } else {
        perl_packed_text(&parser.expression()?)
    };
    let output = output
        .ok_or_else(|| GrammarError::syntax("Perl standard error requires literal UTF-8", line))?;
    parser.end_statement()?;
    Ok(standard_error_output(output, false))
}

fn perl_ascii_literal(raw: &str) -> bool {
    let mut bytes = raw.bytes();
    while let Some(byte) = bytes.next() {
        match byte {
            b'\\' if matches!(bytes.next(), Some(b'n' | b'r' | b't' | b'"' | b'\\')) => {}
            b'"' | b'\\' | b'$' | b'@' => return false,
            b' '..=b'~' => {}
            _ => return false,
        }
    }
    true
}

fn perl_packed_text(call: &Node) -> Option<String> {
    let args = call_arguments(call, "CORE::pack")?;
    let [format, bytes] = args.as_slice() else {
        return None;
    };
    if literal_text(format)? != "H*" {
        return None;
    }
    let hex = literal_text(bytes)?.as_bytes();
    let (pairs, remainder) = hex.as_chunks::<2>();
    if !remainder.is_empty() || !hex.iter().all(u8::is_ascii_hexdigit) {
        return None;
    }
    let bytes = pairs.iter().map(|pair| {
        let hex = std::str::from_utf8(pair).ok()?;
        u8::from_str_radix(hex, 16).ok()
    });
    String::from_utf8(bytes.collect::<Option<Vec<_>>>()?).ok()
}

fn call_arguments<'a>(call: &'a Node, callee: &str) -> Option<Vec<&'a Node>> {
    (call.is("Call") && call.str("callee") == Some(callee)).then(|| call.nodes("arguments"))
}

fn r_standard_error(call: &Node, declared: &HashSet<String>) -> Option<String> {
    let callee = call.str("callee")?;
    if !call.is("Call")
        || !(callee == "base::cat" || (callee == "cat" && !declared.contains("cat")))
    {
        return None;
    }
    let args = call.nodes("arguments");
    let [value, options @ ..] = args.as_slice() else {
        return None;
    };
    let value = literal_text(value)?;
    let named = |name| {
        options
            .iter()
            .find(|arg| arg.is("NamedArgument") && arg.str("name") == Some(name))?
            .node("value")
    };
    let stream = named("file")?;
    let stderr = |callee| call_arguments(stream, callee).is_some_and(|args| args.is_empty());
    let is_stderr = stderr("base::stderr") || (!declared.contains("stderr") && stderr("stderr"));
    let keeps_text = options.len() == 1
        || (options.len() == 2 && named("sep").and_then(literal_text) == Some(""));
    (!value.contains('\0') && is_stderr && keeps_text).then(|| value.to_owned())
}

fn swift_one_standard_error(call: &Node, declared: &HashSet<String>) -> Option<String> {
    let args = call_arguments(call, "Darwin.fputs")?;
    let [value, stream] = args.as_slice() else {
        return None;
    };
    let value = literal_text(value)?;
    (!declared.contains("Darwin") && stream.is_name("Darwin.stderr") && !value.contains('\0'))
        .then(|| value.to_owned())
}

fn swift_standard_error(call: &Node, declared: &HashSet<String>) -> Option<String> {
    if declared.contains("Foundation") {
        return None;
    }
    let args = call_arguments(call, "Foundation.FileHandle.standardError.write")?;
    let [data] = args.as_slice() else {
        return None;
    };
    let args = call_arguments(data, "Foundation.Data")?;
    let [value] = args.as_slice() else {
        return None;
    };
    if value.is("Method") && value.str("name") == Some("utf8") && value.get("arguments").is_none() {
        return literal_text(value.node("receiver")?).map(str::to_owned);
    }
    None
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
    let file = file_argument(call)?;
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
    let reader = if settings.from == "swift@1" {
        "swift@1"
    } else {
        base
    };
    let line = bindings(LINE_TERM, base);
    let fragment = bindings(FRAGMENT_TERM, base);
    if (!matches!(base, "r" | "swift") && line.is_empty() && fragment.is_empty())
        || !has_required_imports(&program, reader)
    {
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
            let redirected = match reader {
                "swift@1" => swift_one_standard_error(expression, &declared),
                "r" => r_standard_error(expression, &declared),
                "swift" => swift_standard_error(expression, &declared),
                _ => None,
            }
            .map(|output| standard_error_output(output, false))
            .or_else(|| {
                (python_print && expression.is("Call"))
                    .then(|| python_redirected_output(expression))
                    .flatten()
            });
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
        "swift@1" => contains("import Darwin"),
        "swift" => contains("import Foundation"),
        _ => true,
    }
}

pub(super) fn write(emitter: &mut Emitter, statement: &Node) -> Result<String, GrammarError> {
    let id = if emitter.syntax.id == "crystal" {
        "crystal"
    } else {
        emitter.id()
    };
    let newline = statement.flag("newline") == Some(true);
    let value = statement.node("value").and_then(literal_text);
    if matches!(id, "perl" | "r" | "swift")
        && let Some(value) = value
    {
        let output = if newline {
            format!("{value}\n")
        } else {
            value.to_owned()
        };
        return write_native(emitter, id, output);
    }
    let line = newline
        .then(|| bindings(LINE_TERM, id).into_iter().next())
        .flatten();
    let adds_newline = newline && line.is_none();
    let binding = line.or_else(|| bindings(FRAGMENT_TERM, id).into_iter().next());
    let (Some(binding), Some(value)) = (binding, value) else {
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
    match id {
        "blood" => return Ok(format!("{callee}({literal})?")),
        "kova" => return Ok(format!("{callee}({literal}, io)")),
        _ => {}
    }
    let stream = stream.unwrap_or_default();
    let call = match form {
        Form::Call => format!("{callee}({literal})"),
        Form::Stream => format!("{callee} << {literal}"),
        Form::StreamFirst => format!("{callee}({stream}, {literal})"),
        Form::StreamLast => format!("{callee}({literal}, {stream})"),
    };
    Ok(format!("{call}{}", emitter.terminator()))
}

fn write_native(emitter: &mut Emitter, id: &str, output: String) -> Result<String, GrammarError> {
    match id {
        "perl" => {
            let hex: String = output.bytes().map(|byte| format!("{byte:02x}")).collect();
            Ok(format!("CORE::print STDERR CORE::pack(\"H*\", \"{hex}\");"))
        }
        "r" => {
            if output.contains('\0') {
                return Err(GrammarError::new(
                    "R standard error cannot represent NUL in a string",
                ));
            }
            let literal = emitter.expression(&text(output))?;
            Ok(format!(
                "base::cat({literal}, file = base::stderr(), sep = \"\")"
            ))
        }
        "swift" if emitter.syntax.version == Some("1") => {
            if output.contains('\0') {
                return Err(GrammarError::new(
                    "Swift 1 fputs cannot represent embedded NUL",
                ));
            }
            emitter.uses.insert("Darwin");
            let literal = emitter.expression(&text(output))?;
            Ok(format!("Darwin.fputs({literal}, Darwin.stderr)"))
        }
        "swift" => {
            emitter.uses.insert("Foundation");
            let literal = emitter.expression(&text(output))?;
            Ok(format!(
                "Foundation.FileHandle.standardError.write(Foundation.Data({literal}.utf8))"
            ))
        }
        _ => unreachable!("no native writer for {id}"),
    }
}
