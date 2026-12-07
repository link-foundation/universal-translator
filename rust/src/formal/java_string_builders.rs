use std::collections::{HashMap, HashSet};

use super::versions::split_version;
use crate::meta::{Node, name, rewrite, text, walk};

fn is_builder_declaration(statement: &Node) -> bool {
    statement.is("Declaration")
        && statement.str("type") == Some("source:StringBuilder")
        && statement.node("value").is_some_and(|value| {
            value.is("Call")
                && value.str("callee") == Some("new StringBuilder")
                && value.nodes("arguments").is_empty()
        })
}

#[derive(Default)]
struct Source {
    shadowed: bool,
    has_candidate: bool,
    functions: HashMap<String, usize>,
    literal_arguments: HashMap<String, Vec<bool>>,
}

impl Source {
    fn scan_item(&mut self, root: &Node) {
        walk(root, |item| match item.kind.as_str() {
            "Import" if item.str("text") != Some("import java.lang.StringBuilder") => {
                self.shadowed = true;
            }
            "Class" if matches!(item.str("name"), Some("StringBuilder" | "String")) => {
                self.shadowed = true;
            }
            "Function" => {
                let name = item.str("name").unwrap_or_default();
                *self.functions.entry(name.to_owned()).or_default() += 1;
            }
            "Call" => {
                let name = item
                    .str("callee")
                    .unwrap_or_default()
                    .rsplit('.')
                    .next()
                    .unwrap_or_default();
                let args = item.nodes("arguments");
                self.literal_arguments
                    .entry(name.to_owned())
                    .and_modify(|literals| {
                        literals.truncate(args.len());
                        for (literal, arg) in literals.iter_mut().zip(&args) {
                            *literal &= arg.is("Text");
                        }
                    })
                    .or_insert_with(|| args.iter().map(|arg| arg.is("Text")).collect());
            }
            "Declaration" if is_builder_declaration(item) => self.has_candidate = true,
            _ => {}
        });
    }

    // A Java String can be null. In a closed source program an unchanged
    // parameter is known to be non-null when all its callers supply literals.
    fn literal_parameters(&self, method: &Node, body: &Node) -> HashSet<String> {
        let method_name = method.str("name").unwrap_or_default();
        let Some(arguments) = self.literal_arguments.get(method_name) else {
            return HashSet::new();
        };
        if self.functions.get(method_name) != Some(&1) {
            return HashSet::new();
        }
        let mut names: HashSet<_> = method
            .nodes("parameters")
            .iter()
            .zip(arguments)
            .filter(|(parameter, literal)| **literal && parameter.str("type") == Some("text"))
            .filter_map(|(parameter, _)| parameter.str("name").map(str::to_owned))
            .collect();
        walk(body, |item| {
            if !item.is("Name") && !item.is("Call") {
                for field in ["name", "variable"] {
                    if let Some(name) = item.str(field) {
                        names.remove(name);
                    }
                }
            }
        });
        names
    }
}

fn private_builder(
    statements: &[&Node],
    index: usize,
    name: &str,
    literals: &HashSet<String>,
) -> bool {
    let prefix = format!("{name}.");
    let append = format!("{prefix}append");
    let snapshot = format!("{prefix}toString");
    let method_reference = format!("{name}::");
    let is_snapshot = |item: &Node| {
        item.is("Call")
            && item.str("callee") == Some(&snapshot)
            && item.nodes("arguments").is_empty()
    };
    let mut valid = true;
    let mut appends = 0;
    let mut append_statements = 0;
    for (position, statement) in statements.iter().enumerate() {
        if position == index {
            continue;
        }
        walk(statement, |item| {
            if matches!(
                item.kind.as_str(),
                "Lambda" | "BlockLambda" | "Class" | "Function"
            ) || item.str("name").is_some_and(|binding| {
                binding == name
                    || binding.starts_with(&prefix)
                    || binding.starts_with(&method_reference)
            }) || item.str("variable") == Some(name)
            {
                valid = false;
            } else if item.is("Call")
                && let Some(callee) = item.str("callee").filter(|c| c.starts_with(&prefix))
            {
                let arguments = item.nodes("arguments");
                if position < index {
                    valid = false;
                } else if callee == append
                    && let [value] = arguments.as_slice()
                {
                    appends += 1;
                    valid &= value.is("Text")
                        || (value.is("Name")
                            && value.str("name").is_some_and(|n| literals.contains(n)))
                        || is_snapshot(value);
                } else {
                    valid &= is_snapshot(item);
                }
            } else if item.is("Evaluate")
                && item.node("expression").is_some_and(|expression| {
                    expression.is("Call") && expression.str("callee") == Some(&append)
                })
            {
                append_statements += 1;
            }
        });
    }
    valid && appends == append_statements
}

fn builder_member<'a>(call: &'a Node, member: &str, builders: &HashSet<String>) -> Option<&'a str> {
    let (receiver, method) = call.str("callee")?.split_once('.')?;
    (call.is("Call") && method == member && builders.contains(receiver)).then_some(receiver)
}

fn lower_method(method: Node, source: &Source) -> Node {
    let Some(body) = method.node("body") else {
        return method;
    };
    let statements = body.nodes("statements");
    if !statements
        .iter()
        .any(|statement| is_builder_declaration(statement))
    {
        return method;
    }
    let literals = source.literal_parameters(&method, body);
    let builders: HashSet<_> = statements
        .iter()
        .enumerate()
        .filter(|(_, statement)| is_builder_declaration(statement))
        .filter_map(|(index, statement)| {
            let name = statement.str("name")?;
            private_builder(&statements, index, name, &literals).then(|| name.to_owned())
        })
        .collect();
    if builders.is_empty() {
        return method;
    }
    rewrite(method, |mut item| {
        if is_builder_declaration(&item)
            && item.str("name").is_some_and(|name| builders.contains(name))
        {
            item.set("type", "text");
            item.set("value", text("").with("type", "text"));
        } else if let Some(receiver) = builder_member(&item, "toString", &builders) {
            return name(receiver).with("type", "text");
        } else if item.is("Evaluate")
            && let Some(expression) = item.node("expression")
            && let Some(receiver) = builder_member(expression, "append", &builders)
        {
            let mut parts = expression.node_list("arguments");
            parts.insert(0, name(receiver).with("type", "text"));
            return Node::new("Assignment")
                .with("name", receiver)
                .with("operator", "=")
                .with(
                    "value",
                    Node::new("Interpolation")
                        .with("parts", parts)
                        .with("type", "text"),
                );
        }
        item
    })
}

pub(super) fn lower(mut source: Node, from: &str) -> Node {
    if split_version(from).0 != "java" {
        return source;
    }
    let mut context = Source::default();
    for item in source.nodes("items") {
        context.scan_item(item);
    }
    if context.has_candidate && !context.shadowed {
        let items: Vec<_> = source
            .node_list("items")
            .into_iter()
            .map(|item| {
                rewrite(item, |item| {
                    if item.is("Function") {
                        return lower_method(item, &context);
                    }
                    item
                })
            })
            .collect();
        source.set("items", items);
    }
    source
}
