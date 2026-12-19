//! Keep integer results folded from text wide through their callers. Only
//! direct bindings used for comparisons or printing qualify. In particular,
//! never silently change the type of an index or a runtime argument.

use crate::meta::{Node, rewrite, walk};
use std::collections::HashSet;

fn width(id: &str) -> Option<&'static str> {
    match id {
        "c" | "objc" | "cpp" => Some("long long"),
        "java" | "csharp" => Some("long"),
        "kotlin" => Some("Long"),
        "r" => Some("numeric"),
        _ => None,
    }
}

pub(super) fn type_name(id: &str, item: &Node) -> Option<&'static str> {
    width(id).filter(|_| item.flag("wideAccumulator") == Some(true))
}

pub(super) fn declaration(id: &str, item: &Node, initial: &str) -> Option<String> {
    let kind = type_name(id, item)?;
    let name = item.str("name")?;
    if id == "r" {
        // A numeric seed keeps products out of R's 32-bit integer arithmetic.
        let value = initial.strip_suffix('L').unwrap_or(initial);
        return Some(format!("{name} <- {value}"));
    }
    if id == "kotlin" {
        let binding = if item.flag("mutable") == Some(true) {
            "var"
        } else {
            "val"
        };
        return Some(format!("{binding} {name}: Long = {initial}"));
    }
    Some(format!("{kind} {name} = {initial};"))
}

fn multiplied(value: &Node, name: &str) -> bool {
    let product = if value.str("operator") == Some("multiply") {
        Some(value)
    } else {
        value.node("left")
    };
    product.is_some_and(|p| {
        p.str("operator") == Some("multiply")
            && ["left", "right"]
                .iter()
                .any(|key| p.node(key).is_some_and(|v| v.is_name(name)))
    })
}

fn accumulator(item: &Node) -> Option<&str> {
    if item.str("returnType") != Some("integer")
        || !item
            .nodes("parameters")
            .iter()
            .any(|p| p.str("type") == Some("text"))
    {
        return None;
    }
    let body = item.node("body")?;
    let last = *body.nodes("statements").last()?;
    let returned = last.node("value")?;
    if !last.is("Return") || !returned.is("Name") {
        return None;
    }
    let name = returned.str("name")?;
    let (mut seeds, mut updates, mut reads, mut valid) = (0, 0, 0, true);
    walk(body, |n| {
        if n.is("Return") && !n.node("value").is_some_and(|v| v.is_name(name)) {
            valid = false;
        }
        if n.str("name") != Some(name) {
            return;
        }
        match n.kind.as_str() {
            "Name" => reads += 1,
            "Declaration"
                if n.str("type") == Some("integer")
                    && n.node("value").is_some_and(|v| v.is("Number")) =>
            {
                seeds += 1
            }
            "Assignment" if n.node("value").is_some_and(|v| multiplied(v, name)) => updates += 1,
            _ => valid = false,
        }
    });
    (valid && seeds == 1 && updates > 0 && reads == updates + 1).then_some(name)
}

fn callers(program: &Node, callee: &str) -> Option<HashSet<String>> {
    let main = program.node("main")?;
    let names: HashSet<_> = main
        .nodes("statements")
        .into_iter()
        .filter(|n| {
            n.is("Declaration")
                && n.node("value").and_then(|v| v.str("callee")) == Some(callee)
                && n.flag("mutable") != Some(true)
        })
        .filter_map(|n| n.str("name").map(str::to_owned))
        .collect();
    if names.is_empty() {
        return None;
    }
    let (mut calls, mut uses, mut permitted, mut declarations) = (0, 0, 0, 0);
    walk(program, |n| {
        if n.str("callee") == Some(callee) {
            calls += 1;
        }
    });
    let binding = |v: &Node| v.str("name").is_some_and(|id| names.contains(id));
    let result = |v: &Node| v.is("Name") && binding(v);
    walk(main, |n| {
        if n.is("Declaration") && binding(n) {
            declarations += 1;
        }
        if result(n) {
            uses += 1;
        }
        if n.is("Print") && n.node("value").is_some_and(result) {
            permitted += 1;
        }
        if n.is("Binary") && n.str("operator").is_some_and(super::lowering::is_relation) {
            for key in ["left", "right"] {
                if n.node(key).is_some_and(result) {
                    permitted += 1;
                }
            }
        }
    });
    (calls == names.len() && declarations == calls && uses == permitted).then_some(names)
}

fn mark(body: &Node, names: &HashSet<String>) -> Node {
    rewrite(body.clone(), |mut n| {
        if (n.is("Declaration") || n.is("Name"))
            && n.str("name").is_some_and(|id| names.contains(id))
        {
            n.set("wideAccumulator", true);
        }
        n
    })
}

pub(super) fn widen(program: &Node, id: &str) -> Option<Node> {
    width(id)?;
    let mut results = HashSet::new();
    let mut replacements = Vec::new();
    for (i, item) in program.nodes("functions").iter().enumerate() {
        if let Some(local) = accumulator(item)
            && let Some(bindings) = callers(program, item.str("name")?)
        {
            results.extend(bindings);
            replacements.push((
                i,
                mark(item.node("body")?, &HashSet::from([local.to_owned()])),
            ));
        }
    }
    if results.is_empty() {
        return None;
    }
    let mut functions = program.node_list("functions");
    for (i, body) in replacements {
        functions[i].set("body", body);
        functions[i].set("wideAccumulator", true);
    }
    Some(
        program
            .clone()
            .with("functions", functions)
            .with("main", mark(program.node("main")?, &results)),
    )
}
