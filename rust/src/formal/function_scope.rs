//! Preserve the evaluation point of a local initialized inside a branch.
//! Use JS function scope for implicit locals read after their block closes.
use crate::meta::{Node, Settings, rewrite, walk};
use std::collections::HashSet;

fn mark(body: Node) -> Node {
    let mut closed = HashSet::new();
    let mut shared = HashSet::new();
    // walk visits statements before the enclosing block. A new declaration
    // in a sibling loop starts a fresh temporary until that loop ends.
    walk(&body, |item| {
        if item.is("Block") {
            for statement in item.nodes("statements") {
                if statement.is("Declaration")
                    && let Some(id) = statement.str("name")
                {
                    closed.insert(id.to_owned());
                }
            }
        } else if let Some(id) = item.str("name") {
            if item.is("Declaration") {
                closed.remove(id);
            } else if (item.is("Name") || item.is("Assignment")) && closed.contains(id) {
                shared.insert(id.to_owned());
            }
        }
    });
    if shared.is_empty() {
        return body;
    }
    rewrite(body, |mut item| {
        if item.is("Declaration") && item.str("name").is_some_and(|id| shared.contains(id)) {
            item.set("functionScoped", true);
        }
        item
    })
}

pub(super) fn adapt(mut program: Node, settings: &Settings) -> Node {
    if !matches!(settings.to.as_str(), "javascript" | "typescript") {
        return program;
    }
    let flat = matches!(
        settings.from.as_str(),
        "python" | "ruby" | "php" | "julia" | "r" | "pascal" | "fortran" | "bash" | "matlab"
    ) || super::languages::language_syntax(&settings.from).is_ok_and(|s| s.machine);
    if !flat {
        return program;
    }
    let mut functions = program.node_list("functions");
    for item in &mut functions {
        if let Some(body) = item.node("body").cloned() {
            item.set("body", mark(body));
        }
    }
    program.set("functions", functions);
    if let Some(main) = program.node("main").cloned() {
        program.set("main", mark(main));
    }
    program
}
