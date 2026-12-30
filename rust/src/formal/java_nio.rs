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

fn has_shadowing_binding(program: &Node, names: &[&str]) -> bool {
    let matches_name =
        |item: &Node, field| item.str(field).is_some_and(|name| names.contains(&name));
    let mut shadowed = false;
    for item in program.nodes("items") {
        walk(item, |item| match item.kind.as_str() {
            "Class" | "Declaration" | "Parameter" | "ForEach" | "Catch" => {
                shadowed |= matches_name(item, "name") || matches_name(item, "variable");
            }
            "Function" => {
                shadowed |= item
                    .nodes("parameters")
                    .into_iter()
                    .any(|p| matches_name(p, "name"));
            }
            _ => {}
        });
    }
    shadowed
}

fn runtime_operation(call: &Node) -> Option<Node> {
    let (kind, arity) = match call.str("callee")? {
        "CommonLibrary.readCharacter" => ("ReadCharacter", 0),
        "CommonLibrary.readLine" => ("ReadLine", 0),
        "CommonLibrary.readFileLines" => ("ReadFileLines", 1),
        "CommonLibrary.readFile" => ("ReadFile", 1),
        "CommonLibrary.writeFile" => ("WriteFile", 2),
        "CommonLibrary.appendFile" => ("AppendFile", 2),
        "CommonLibrary.readFileBytes" | "CommonLibrary.readWideFileBytes" => ("ReadFileBytes", 1),
        "CommonLibrary.writeFileBytes" => ("WriteFileBytes", 2),
        "CommonLibrary.threadJoinWide" => ("ThreadJoin", 1),
        callee => {
            let name = callee.strip_prefix("CommonLibrary.")?;
            if name.starts_with("tcp") || name.starts_with("thread") {
                let (kind, spec) = crate::meta::io::OPERATIONS.get_key_value(&format!(
                    "{}{}",
                    name[..1].to_uppercase(),
                    &name[1..]
                ))?;
                (kind.as_str(), spec.parameters.len())
            } else {
                super::io::path_operation("java", name)?
            }
        }
    };
    let arguments = call.node_list("arguments");
    (arguments.len() == arity).then(|| Node::new(kind).with("arguments", arguments))
}

pub(super) fn lower(mut program: Node, from: &str) -> Node {
    let (language, version) = split_version(from);
    if language != "java" {
        return program;
    }
    let imported: HashSet<_> = program
        .nodes("items")
        .iter()
        .filter(|item| item.is("Import"))
        .filter_map(|item| item.str("text"))
        .collect();
    let resolve_nio = version != Some("1.4")
        && imported.contains(FILES)
        && imported.contains(PATHS)
        && imported.iter().all(|item| IMPORTS.contains(item))
        && !has_shadowing_binding(&program, &["Files", "Path", "Paths"]);
    // Generated Java uses the common library in the unnamed package.
    let resolve_runtime = imported.iter().all(|item| {
        !item.starts_with("package ") && !item.ends_with(".CommonLibrary") && !item.ends_with(".*")
    }) && !has_shadowing_binding(&program, &["CommonLibrary"]);
    if !resolve_nio && !resolve_runtime {
        return program;
    }
    let path_imported = imported.contains(PATH);
    if resolve_runtime {
        program = super::io::raise_argument_calls(program, language);
    }
    let items = program
        .node_list("items")
        .into_iter()
        .map(|item| {
            rewrite(item, |mut item| {
                if resolve_nio
                    && item.is("Function")
                    && let Some(lowered) = item
                        .node("body")
                        .and_then(|body| lower_body(body, path_imported))
                {
                    item.set("body", lowered);
                } else if resolve_runtime
                    && item.is("Call")
                    && let Some(operation) = runtime_operation(&item)
                {
                    return operation;
                }
                item
            })
        })
        .collect::<Vec<_>>();
    program.set("items", items);
    program
}
