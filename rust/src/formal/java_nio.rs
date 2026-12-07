use std::collections::{HashMap, HashSet};

use super::versions::split_version;
use crate::meta::{Node, name, rewrite, walk};
use crate::source_origins::inherit;

const FILES: &str = "import java.nio.file.Files";
const PATH: &str = "import java.nio.file.Path";
const PATHS: &str = "import java.nio.file.Paths";
const IMPORTS: [&str; 4] = ["import java.io.IOException", FILES, PATH, PATHS];

pub(super) fn portable_path(path: &str) -> bool {
    !path.is_empty() && !path.contains(['\\', '\0']) && !path.contains("//") && !path.ends_with('/')
}

fn arguments_of<'a>(value: &'a Node, callee: &str, count: usize) -> Option<Vec<&'a Node>> {
    if !value.is("Call") || value.str("callee") != Some(callee) {
        return None;
    }
    let arguments = value.nodes("arguments");
    (arguments.len() == count).then_some(arguments)
}

fn alias(value: &Node, bindings: &HashMap<String, &str>, kind: &str) -> Option<Node> {
    let binding = value.str("name")?;
    (value.is("Name") && bindings.get(binding) == Some(&kind))
        .then(|| inherit(name(binding).with("type", kind), value))
}

fn path_value(value: &Node, bindings: &HashMap<String, &str>) -> Option<Node> {
    if let Some(arguments) = arguments_of(value, "Paths.get", 1) {
        let literal = arguments[0];
        return (literal.is("Text") && literal.str("value").is_some_and(portable_path))
            .then(|| literal.clone());
    }
    alias(value, bindings, "text")
}

fn byte_value(value: &Node, bindings: &HashMap<String, &str>) -> Option<Node> {
    if let Some(arguments) = arguments_of(value, "Files.readAllBytes", 1) {
        let path = path_value(arguments[0], bindings)?;
        return Some(inherit(
            Node::new("ReadFileBytes").with("arguments", vec![path]),
            value,
        ));
    }
    alias(value, bindings, "array")
}

fn write_arguments(value: &Node, bindings: &HashMap<String, &str>) -> Option<Vec<Node>> {
    let arguments = arguments_of(value, "Files.write", 2)?;
    Some(vec![
        path_value(arguments[0], bindings)?,
        byte_value(arguments[1], bindings)?,
    ])
}

fn write_statement(arguments: Vec<Node>, source: &Node) -> Node {
    inherit(
        Node::new("Evaluate").with(
            "expression",
            Node::new("WriteFileBytes").with("arguments", arguments),
        ),
        source,
    )
}

// Keep handles and signed byte arrays local to validated NIO statements. The
// normal source rules still handle methods with other statements.
fn lower_body(body: &Node, path_imported: bool) -> Option<Node> {
    let mut bindings = HashMap::new();
    let mut statements = Vec::new();
    let mut uses_nio = false;
    for statement in body.nodes("statements") {
        match statement.kind.as_str() {
            "Blank" | "Comment" => statements.push(statement.clone()),
            "Evaluate" => {
                let arguments = write_arguments(statement.node("expression")?, &bindings)?;
                statements.push(write_statement(arguments, statement));
                uses_nio = true;
            }
            "Declaration" => {
                let binding = statement.str("name")?;
                if bindings.contains_key(binding) {
                    return None;
                }
                let value = statement.node("value")?;
                let (kind, lowered) = match statement.str("type") {
                    Some("source:byte [ ]") => ("array", byte_value(value, &bindings)?),
                    Some("source:Path") if path_imported => {
                        let path = if let Some(arguments) = write_arguments(value, &bindings) {
                            let path = arguments[0].clone();
                            statements.push(write_statement(arguments, statement));
                            path
                        } else {
                            path_value(value, &bindings)?
                        };
                        ("text", path)
                    }
                    _ => return None,
                };
                statements.push(statement.clone().with("type", kind).with("value", lowered));
                bindings.insert(binding.to_owned(), kind);
                uses_nio |= value.is("Call");
            }
            _ => return None,
        }
    }
    uses_nio.then(|| body.clone().with("statements", statements))
}

fn shadows_nio(item: &Node) -> bool {
    matches!(item.str("name"), Some("Files" | "Path" | "Paths"))
}

pub(super) fn lower(program: Node, from: &str) -> Node {
    let (language, version) = split_version(from);
    if language != "java" || version == Some("1.4") {
        return program;
    }
    let imported: HashSet<_> = program
        .nodes("items")
        .iter()
        .filter(|item| item.is("Import"))
        .filter_map(|item| item.str("text"))
        .collect();
    if !imported.contains(FILES)
        || !imported.contains(PATHS)
        || imported.iter().any(|item| !IMPORTS.contains(item))
    {
        return program;
    }
    let path_imported = imported.contains(PATH);
    let mut shadowed = false;
    walk(&program, |item| match item.kind.as_str() {
        "Class" | "Declaration" | "Parameter" => shadowed |= shadows_nio(item),
        "Function" => shadowed |= item.nodes("parameters").into_iter().any(shadows_nio),
        _ => {}
    });
    if shadowed {
        return program;
    }
    rewrite(program, |mut item| {
        if item.is("Function")
            && let Some(lowered) = item
                .node("body")
                .and_then(|body| lower_body(body, path_imported))
        {
            item.set("body", lowered);
        }
        item
    })
}
