//! Lower Python text repetition to the existing portable function and loop nodes.
use super::versions::split_version;
use crate::meta::{Node, Settings, block, number, rewrite, text, walk};
use std::collections::{HashMap, HashSet};

fn typed_name(name: &str, kind: &str) -> Node {
    Node::new("Name").with("name", name).with("type", kind)
}

fn returned(value: Node) -> Node {
    Node::new("Return").with("value", value)
}

fn fresh(used: &mut HashSet<String>, base: &str) -> String {
    let mut name = base.to_owned();
    let mut suffix = 2;
    while !used.insert(name.clone()) {
        name = format!("{base}{suffix}");
        suffix += 1;
    }
    name
}

fn definition(name: &str, reversed: bool, count_type: &str, used: &mut HashSet<String>) -> Node {
    let word = fresh(used, "repeat-value");
    let count = fresh(used, "repeat-count");
    let value = typed_name(&word, "text");
    let times = typed_name(&count, count_type);
    let statements = if count_type == "boolean" {
        vec![
            Node::new("If")
                .with("condition", times)
                .with("then", block(vec![returned(value)])),
            returned(text("").with("type", "text")),
        ]
    } else {
        let result = fresh(used, "repeat-result");
        let index = fresh(used, "repeat-index");
        let built = typed_name(&result, "text");
        vec![
            Node::new("Declaration")
                .with("name", result.as_str())
                .with("type", "text")
                .with("value", text("").with("type", "text"))
                .with("mutable", true),
            Node::new("CountingLoop")
                .with("variable", index)
                .with("start", number(0.0).with("type", "integer"))
                .with("end", times)
                .with(
                    "body",
                    block(vec![
                        Node::new("Assignment")
                            .with("name", result)
                            .with("operator", "=")
                            .with(
                                "value",
                                Node::new("Interpolation")
                                    .with("parts", vec![built.clone(), value])
                                    .with("type", "text"),
                            ),
                    ]),
                ),
            returned(built),
        ]
    };
    let mut parameters = vec![
        Node::new("Parameter")
            .with("name", word)
            .with("type", "text"),
        Node::new("Parameter")
            .with("name", count)
            .with("type", count_type),
    ];
    if reversed {
        parameters.reverse();
    }
    Node::new("Function")
        .with("name", name)
        .with("parameters", parameters)
        .with("returnType", "text")
        .with("blankAfter", true)
        .with("body", block(statements))
        .with("comments", Vec::<String>::new())
}

pub(crate) fn lower(program: Node, settings: &Settings) -> Node {
    if split_version(&settings.from).0 != "python" {
        return program;
    }
    let mut used = HashSet::new();
    walk(&program, |item| {
        for key in ["name", "variable", "callee"] {
            used.extend(item.str(key).map(str::to_owned));
        }
        for parameter in item.nodes("parameters") {
            used.extend(parameter.str("name").map(str::to_owned));
        }
        used.extend(item.texts("parameters"));
    });
    let mut helpers = HashMap::new();
    let mut definitions = Vec::new();
    let mut lowered = rewrite(program, |item| {
        if !item.is("Binary") || item.str("operator") != Some("multiply") {
            return item;
        }
        let (Some(left), Some(right)) = (item.node("left"), item.node("right")) else {
            return item;
        };
        let reversed = right.str("type") == Some("text");
        let (word, count) = if reversed {
            (right, left)
        } else {
            (left, right)
        };
        let Some(count_type @ ("integer" | "boolean")) = count.str("type") else {
            return item;
        };
        if word.str("type") != Some("text") {
            return item;
        }
        let key = (reversed, count_type.to_owned());
        let name = helpers.entry(key).or_insert_with(|| {
            let order = if reversed { "-reversed" } else { "" };
            let boolean = if count_type == "boolean" {
                "-boolean"
            } else {
                ""
            };
            let name = fresh(&mut used, &format!("ut-repeat-text{order}{boolean}"));
            definitions.push(definition(&name, reversed, count_type, &mut used));
            name
        });
        Node::new("Call")
            .with("callee", name.as_str())
            .with("arguments", vec![left.clone(), right.clone()])
            .with("type", "text")
    });
    if !definitions.is_empty() {
        definitions.extend(lowered.node_list("functions"));
        lowered.set("functions", definitions);
    }
    lowered
}
