//! Materialize numeric array returns where allocation needs a declaration.
//! Keep allocation inside the original control flow.
use super::languages::Convention;
use super::names::{for_each_name_part, spell_name};
use crate::meta::{Node, Settings, name, rewrite};
use crate::source_origins::inherit;
use std::collections::{HashMap, HashSet};

const PREFIX: &str = "utarrayresult";

fn needs_binding(profile: &str) -> bool {
    profile == "javascript@es5"
        || matches!(
            profile.split('@').next(),
            Some("ada" | "bash" | "pascal" | "vb" | "cpp" | "d" | "lua" | "c" | "objc")
        )
}

fn numeric_allocation(value: &Node) -> bool {
    value.is("NewArray") && value.node("fill").is_some_and(|fill| fill.is("Number"))
}

pub(super) fn lower_array_returns(program: Node, settings: &Settings) -> Node {
    if !needs_binding(&settings.target) {
        return program;
    }
    let mut used = HashSet::new();
    for_each_name_part(&program, |part| {
        used.insert(spell_name(part, Convention::Camel).to_lowercase());
    });
    let mut suffix = 0_usize;
    rewrite(program, |mut current| {
        if !current.is("Block") {
            return current;
        }
        let mut statements = Vec::new();
        for mut statement in current.node_list("statements") {
            if statement.is("Return")
                && let Some(value) = statement.node("value").filter(|v| numeric_allocation(v))
            {
                let id = loop {
                    suffix += 1;
                    let candidate = format!("{PREFIX}{suffix}");
                    if !used.contains(&candidate) {
                        break candidate;
                    }
                };
                let kind = value.str("type").unwrap_or("array");
                let local = Node::new("Declaration")
                    .with("name", id.as_str())
                    .with("value", value.clone())
                    .with("type", kind)
                    .with("mutable", false);
                statements.push(inherit(local, &statement));
                let reference = name(id).with("type", kind);
                statement.set("value", reference);
            }
            statements.push(statement);
        }
        current.set("statements", statements);
        current
    })
}

// Only fold a binding whose declaration and return are its sole uses.
pub(super) fn raise_array_returns(program: Node, settings: &Settings) -> Node {
    if !needs_binding(&settings.from) {
        return program;
    }
    let mut counts = HashMap::new();
    for_each_name_part(&program, |part| {
        let id = part.to_lowercase();
        if let Some(suffix) = id.strip_prefix(PREFIX)
            && !suffix.is_empty()
            && !suffix.starts_with('0')
            && suffix.bytes().all(|b| b.is_ascii_digit())
        {
            *counts.entry(id).or_insert(0) += 1;
        }
    });
    if counts.is_empty() {
        return program;
    }
    rewrite(program, |mut current| {
        if !current.is("Block") {
            return current;
        }
        let mut statements: Vec<Node> = Vec::new();
        for mut statement in current.node_list("statements") {
            if statement.is("Return")
                && let Some(reference) = statement.node("value").filter(|v| v.is("Name"))
                && let Some(id) = reference.str("name")
                && counts.get(&id.to_lowercase()) == Some(&2)
                && let Some(local) = statements.last().filter(|v| v.is("Declaration"))
                && local
                    .str("name")
                    .is_some_and(|n| n.eq_ignore_ascii_case(id))
                && let Some(value) = local.node("value").filter(|v| numeric_allocation(v))
            {
                statement.set("value", value.clone());
                statements.pop();
            }
            statements.push(statement);
        }
        current.set("statements", statements);
        current
    })
}
