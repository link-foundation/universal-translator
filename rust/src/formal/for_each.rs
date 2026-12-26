//! The for-each loop of the meta language is lowered and raised in
//! meta/for_each.rs; this rule decides which languages keep it.

use super::languages::language_syntax;
use crate::meta::Node;
use crate::meta::Settings;
use crate::meta::for_each::{is_plain, lower_for_each};

pub use crate::meta::for_each::raise_for_each;

/// Languages without a for-each loop write a counting loop over an index, and
/// so do loops that change their own variable or array.
pub fn expand_for_each(program: Node, settings: &Settings) -> Node {
    if settings.to == "bash" && crate::meta::real_reductions::plan(&program).is_some() {
        return program;
    }
    // Managed C string buffers use indexed loops, not ObjPak blocks.
    let boxed = |item: &Node| {
        item.is("Declaration")
            && item.node("value").is_some_and(|v| {
                v.str("operation") == Some("map-keys")
                    || v.is("ReadFileLines")
                    || v.is("TextCharacters")
                    || (settings.to == "fortran" && v.is("ProcessArguments"))
            })
    };
    let mut keys = std::collections::HashSet::new();
    if matches!(settings.to.as_str(), "objc" | "fortran") {
        crate::meta::walk(&program, |item| {
            if boxed(item)
                && let Some(name) = item.str("name")
            {
                keys.insert(name.to_owned());
            }
        });
    }
    let native = settings.to == "sql"
        || language_syntax(&settings.target)
            .ok()
            .is_some_and(|syntax| syntax.for_each.is_some());
    let expanded = lower_for_each(program, &|each| {
        (native
            || settings.to == "rocq"
                && each
                    .node("array")
                    .is_some_and(|array| array.is("ReadFileLines") || array.is("ProcessArguments"))
            || settings.to == "objc"
                && each.node("array").is_some_and(|a| {
                    a.str("operation") != Some("map-keys")
                        && !a.is("ReadFileLines")
                        && !a.is("TextCharacters")
                        && !a.str("name").is_some_and(|id| keys.contains(id))
                })
                && matches!(
                    each.node("array").and_then(|a| a.str("type")),
                    Some("set<text>" | "array<text>")
                ))
            && is_plain(each)
    });
    if settings.to != "fortran" || keys.is_empty() {
        return expanded;
    }
    crate::meta::rewrite(expanded, |item| {
        if boxed(&item) {
            return item.with("type", "array<ut-key>");
        }
        if item.is("Index")
            && item
                .node("array")
                .and_then(|a| a.str("name"))
                .is_some_and(|id| keys.contains(id))
        {
            return Node::new("Call")
                .with("callee", "ut_map_key_text")
                .with("arguments", vec![item])
                .with("type", "text");
        }
        item
    })
}
