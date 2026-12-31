//! The for-each loop of the meta language is lowered and raised in
//! meta/for_each.rs; this rule decides which languages keep it.

use super::languages::language_syntax;
use crate::meta::Settings;
use crate::meta::for_each::{is_plain, lower_for_each, used_names};
use crate::meta::{Node, name, rewrite};

pub use crate::meta::for_each::raise_for_each;

// Keep the operation at the loop site so a failed listing still fails
// there, and both the length and element reads use the same snapshot.
fn bind_listings(program: Node, text_parameters: bool) -> Node {
    let mut used = crate::meta::names::declared_names(&program);
    used.extend(used_names(&program, &[]));
    let mut next = 1;
    rewrite(program, |item| {
        if text_parameters && item.is("ProcessArguments") {
            return item.with("callee", "process_arguments");
        }
        if !item.is("Block") {
            return item;
        }
        let mut statements = Vec::new();
        for mut each in item.node_list("statements") {
            if each.is("ForEach")
                && let Some(value) = each.node("array").filter(|a| a.is("ListDirectory"))
            {
                let id = loop {
                    let candidate = format!("ut-listing{next}");
                    next += 1;
                    if !used.contains(&candidate) {
                        break candidate;
                    }
                };
                statements.push(
                    Node::new("Declaration")
                        .with("name", id.clone())
                        .with("type", "array<text>")
                        .with("value", value.clone())
                        .with("mutable", false),
                );
                each.set("array", name(id).with("type", "array<text>"));
            }
            statements.push(each);
        }
        item.with("statements", statements)
    })
}

pub(crate) fn raise_formal_for_each(program: Node, settings: &Settings) -> Node {
    let raised = raise_for_each(program);
    if settings.from.split('@').next() != Some("objc") {
        return raised;
    }
    // Fold only adjacent, single-use snapshot bindings.
    rewrite(raised, |item| {
        if !item.is("Block") {
            return item;
        }
        let mut statements: Vec<Node> = Vec::new();
        let mut remaining = item.node_list("statements").into_iter();
        while let Some(mut each) = remaining.next() {
            if each.is("ForEach")
                && let Some(binding) = statements.last().filter(|b| b.is("Declaration"))
                && let Some(value) = binding.node("value").filter(|v| v.is("ListDirectory"))
                && let Some(id) = binding.str("name")
                && let Some(suffix) = id.strip_prefix("ut-listing")
                && !suffix.is_empty()
                && !suffix.starts_with('0')
                && suffix.bytes().all(|b| b.is_ascii_digit())
                && each.node("array").is_some_and(|a| a.is_name(id))
                && each
                    .node("body")
                    .is_some_and(|b| !used_names(b, &[]).contains(id))
                && !remaining
                    .as_slice()
                    .iter()
                    .any(|s| used_names(s, &[]).contains(id))
            {
                each.set("array", value.clone());
                statements.pop();
            }
            statements.push(each);
        }
        item.with("statements", statements)
    })
}

// Variable-width elements need their own allocatable strings. An empty
// constructor also needs an explicit type, shared with other call sites.
fn needs_boxed_text(item: &Node) -> bool {
    // A directly returned constructor bypasses local array declarations.
    if item.str("returnType") == Some("array<text>") {
        return true;
    }
    // Avoid a deferred-length character descriptor on local arrays.
    // Direct fixed-width literal arguments can keep the native form.
    if item.is("Declaration")
        && item.str("type") == Some("array<text>")
        && item
            .node("value")
            .is_some_and(|v| v.is("ArrayLiteral") || v.is("NewArray"))
    {
        return true;
    }
    if item.is("ArrayAppend")
        && item.node("array").and_then(|a| a.str("type")) == Some("array<text>")
    {
        return true;
    }
    if !item.is("ArrayLiteral") || item.str("type") != Some("array<text>") {
        return false;
    }
    let elements = item.nodes("elements");
    let Some(first) = elements.first().and_then(|s| s.str("value")) else {
        return true;
    };
    elements
        .iter()
        .any(|s| !s.is("Text") || s.str("value").map(str::len) != Some(first.len()))
}

fn box_text_value(mut item: Node) -> Node {
    if item.is("NewArray")
        && item.str("type") == Some("array<text>")
        && let (Some(length), Some(fill)) = (item.node("length"), item.node("fill"))
    {
        return Node::new("Call")
            .with("callee", "ut_fill_text")
            .with("arguments", vec![length.clone(), fill.clone()])
            .with("type", "array<text>");
    }
    if item.is("IndexAssignment")
        && item.str("type") == Some("text")
        && let Some(value) = item.node("value").cloned()
    {
        item.set(
            "value",
            Node::new("Call")
                .with("callee", "ut_make_key")
                .with("arguments", vec![value]),
        );
    }
    item
}

/// Languages without a for-each loop write a counting loop over an index, and
/// so do loops that change their own variable or array.
pub fn expand_for_each(program: Node, settings: &Settings) -> Node {
    if settings.to == "bash" && crate::meta::real_reductions::plan(&program).is_some() {
        return program;
    }
    // Objective-C passes text arrays to C functions as pointers with a count.
    // Use the C argument buffer throughout such programs, including aliases.
    let text_parameters = settings.to == "objc"
        && program.nodes("functions").iter().any(|f| {
            f.nodes("parameters")
                .iter()
                .any(|p| p.str("type") == Some("array<text>"))
        });
    let program = if settings.to == "objc" {
        bind_listings(program, text_parameters)
    } else {
        program
    };
    // Managed C string buffers use indexed loops, not ObjPak blocks.
    let boxed = |item: &Node| {
        item.is("Declaration")
            && item.node("value").is_some_and(|v| {
                v.str("operation") == Some("map-keys")
                    || v.is("ReadFileLines")
                    || v.is("TextCharacters")
                    || v.is("ListDirectory")
                    || (settings.to == "fortran" && v.is("ProcessArguments"))
            })
    };
    let mut keys = std::collections::HashSet::new();
    let mut box_text_arrays = false;
    if matches!(settings.to.as_str(), "objc" | "fortran") {
        crate::meta::walk(&program, |item| {
            box_text_arrays |= settings.to == "fortran" && needs_boxed_text(item);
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
                    !(text_parameters && a.str("type") == Some("array<text>"))
                        && a.str("operation") != Some("map-keys")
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
    if settings.to != "fortran" || (keys.is_empty() && !box_text_arrays) {
        return expanded;
    }
    crate::meta::rewrite(expanded, |item| {
        if boxed(&item)
            || (box_text_arrays
                && item.is("Declaration")
                && item.str("type") == Some("array<text>"))
        {
            return item.with("type", "array<ut-key>");
        }
        if box_text_arrays && item.is("Program") {
            return item.with("boxTextArrays", true);
        }
        if item.is("Index")
            && item.node("array").is_some_and(|a| {
                a.str("name").is_some_and(|id| keys.contains(id))
                    || (box_text_arrays && a.str("type") == Some("array<text>"))
            })
        {
            return Node::new("Call")
                .with("callee", "ut_map_key_text")
                .with("arguments", vec![item])
                .with("type", "text");
        }
        if box_text_arrays {
            box_text_value(item)
        } else {
            item
        }
    })
}
