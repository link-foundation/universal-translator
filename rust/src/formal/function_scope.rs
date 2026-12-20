//! Preserve the evaluation point of a local initialized inside a branch.
//! Use JS function scope for implicit locals read after their block closes.
use super::names::neutral_name;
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

/// Resolve JS lexical counters before raising any while loops. A loop and
/// a separate declaration with the same spelling need distinct slots.
pub(super) struct CounterBindings {
    conflicts: HashSet<String>,
    reserved: HashSet<String>,
}

impl CounterBindings {
    pub(super) fn new(body: &Node, parameters: &HashSet<String>) -> Option<Self> {
        let mut conflicts = parameters.clone();
        let mut used = parameters.clone();
        let mut counters = HashSet::new();
        walk(body, |item| {
            if item.is("Declaration") {
                conflicts.extend(item.str("name").map(str::to_owned));
            }
            // Sibling loops may reuse their index. Only overlapping
            // counters need distinct names.
            if item.is("CountingLoop")
                && item.node("step").is_none()
                && let Some(id) = item.str("variable")
                && !counters.insert(id.to_owned())
                && let Some(body) = item.node("body")
            {
                walk(body, |inner| {
                    if inner.str("variable") == Some(id) {
                        conflicts.insert(id.to_owned());
                    }
                });
            }
            for key in ["name", "variable", "callee"] {
                if let Some(id) = item.str(key) {
                    used.insert(id.to_owned());
                }
            }
        });
        if conflicts.is_disjoint(&counters) {
            return None;
        }
        let reserved = used.iter().map(|name| neutral_name(name)).collect();
        Some(Self {
            conflicts,
            reserved,
        })
    }

    pub(super) fn separate(&mut self, item: &mut Node) {
        let Some(id) = item.str("variable") else {
            return;
        };
        if item.node("step").is_some() || !self.conflicts.contains(id) || !can_rename(item, id) {
            return;
        }
        let Some(body) = item.node("body") else {
            return;
        };
        let mut fresh = format!("{id}_counter");
        let mut suffix = 2;
        while !self.reserved.insert(neutral_name(&fresh)) {
            fresh = format!("{id}_counter{suffix}");
            suffix += 1;
        }
        let renamed = rewrite(body.clone(), |mut child| {
            if child.is_name(id) {
                child.set("name", fresh.clone());
            }
            child
        });
        item.set("variable", fresh);
        item.set("body", renamed);
    }
}

// Rename direct reads only. Don't substitute through shadows or captures.
fn can_rename(item: &Node, id: &str) -> bool {
    let mut safe = true;
    for key in ["start", "end"] {
        if let Some(bound) = item.node(key) {
            walk(bound, |child| {
                safe &= child.str("name") != Some(id);
            });
        }
    }
    let member = format!("{id}.");
    if let Some(body) = item.node("body") {
        walk(body, |child| {
            safe &= child.str("variable") != Some(id)
                && !(child.str("name") == Some(id) && !child.is("Name"))
                && !child.str("name").is_some_and(|s| s.starts_with(&member))
                && !child
                    .str("callee")
                    .is_some_and(|s| s == id || s.starts_with(&member))
                && !matches!(
                    child.kind.as_str(),
                    "Lambda" | "BlockLambda" | "Function" | "Closure"
                );
        });
    }
    safe
}
