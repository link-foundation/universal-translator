//! Lower Python text repetition to the existing portable function and loop nodes.
use super::versions::split_version;
use crate::meta::{Node, Settings, rewrite, text_repetition::definition, walk};
use std::collections::{HashMap, HashSet};

fn fresh(used: &mut HashSet<String>, base: &str) -> String {
    let mut name = base.to_owned();
    let mut suffix = 2;
    while !used.insert(name.clone()) {
        name = format!("{base}{suffix}");
        suffix += 1;
    }
    name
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
            definitions.push(definition(&name, reversed, count_type, |base| {
                fresh(&mut used, base)
            }));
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
