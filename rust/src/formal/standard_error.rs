use std::collections::HashSet;

use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::ontology::library_spellings;
use crate::meta::{GrammarError, Node, Settings, rewrite, text, walk};

const LINE_TERM: &str = "library-print-error-line";
const FRAGMENT_TERM: &str = "library-print-error";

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
    statement: &Node,
    line: &[&str],
    fragment: &[&str],
    declared: &HashSet<String>,
) -> Option<Node> {
    let call = statement.node("expression")?;
    let callee = call.str("callee")?;
    let root = callee.split('.').next()?;
    let ends_line = line.contains(&callee);
    if !call.is("Call") || declared.contains(root) || (!ends_line && !fragment.contains(&callee)) {
        return None;
    }
    let mut output = output_text(call, callee)?;
    let trailing_line = !ends_line && output.ends_with('\n');
    if trailing_line {
        output.pop();
    }
    Some(
        Node::new("PrintError")
            .with("value", text(output))
            .with("newline", ends_line || trailing_line),
    )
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
    rewrite(program, |statement| {
        if statement.is("Evaluate")
            && let Some(output) = literal_output(&statement, &line, &fragment, &declared)
        {
            return output;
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
