use super::versions::split_version;
use crate::meta::runtime_operations::{is_random_bound, operation};
use crate::meta::{Node, Settings, rewrite_opt, walk};

const PYTHON_IMPORT: &str = "from random import randrange";

fn ecma_bound(current: &Node) -> Option<&Node> {
    if !current.is("Call") || current.str("callee") != Some("Math.floor") {
        return None;
    }
    let args = current.nodes("arguments");
    let [product] = args.as_slice() else {
        return None;
    };
    if !product.is("Binary") || product.str("operator") != Some("multiply") {
        return None;
    }
    let draw = product.node("left")?;
    let bound = product.node("right")?;
    (draw.is("Call")
        && draw.str("callee") == Some("Math.random")
        && draw.nodes("arguments").is_empty()
        && is_random_bound(bound))
    .then_some(bound)
}

fn python_bound(current: &Node) -> Option<&Node> {
    if !current.is("Call") || current.str("callee") != Some("randrange") {
        return None;
    }
    let args = current.nodes("arguments");
    let [bound] = args.as_slice() else {
        return None;
    };
    is_random_bound(bound).then_some(*bound)
}

fn includes_word(line: &str, word: &str) -> bool {
    line.split(|c: char| !c.is_alphanumeric() && c != '_')
        .any(|token| token == word)
}

fn python_owns_random_import(items: &[&Node]) -> bool {
    let mut found = false;
    let mut before_body = true;
    for item in items {
        match item.kind.as_str() {
            "Blank" | "Comment" => (),
            "Import" => {
                let source = item.str("text").unwrap_or_default();
                if source == PYTHON_IMPORT {
                    if found || !before_body {
                        return false;
                    }
                    found = true;
                } else if includes_word(source, "randrange") || source.contains('*') {
                    return false;
                }
            }
            _ => before_body = false,
        }
    }
    found && !before_body
}

fn ecma_pseudo_random_can_change(current: &Node) -> bool {
    let reference = current
        .str("name")
        .or_else(|| current.str("callee"))
        .unwrap_or_default();
    let root = reference.split('.').next().unwrap_or_default();
    (!current.is("Call") && root == "Math")
        || matches!(root, "globalThis" | "global" | "window")
        || current.str("callee") == Some("eval")
}

fn unused_python_random_reference(current: &Node) -> bool {
    let root_is_randrange = |field| {
        current
            .str(field)
            .and_then(|reference| reference.split('.').next())
            == Some("randrange")
    };
    (current.is("Call") && root_is_randrange("callee") && python_bound(current).is_none())
        || root_is_randrange("name")
}

// Keep native calls intact when the program can replace a builtin or the
// imported name survives as a value or a different randrange overload.
pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let (language, _) = split_version(&settings.from);
    if !program.is("SourceProgram") || !matches!(language, "javascript" | "typescript" | "python") {
        return program;
    }
    let python = language == "python";
    let items = program.nodes("items");
    let mut blocked = if python {
        !python_owns_random_import(&items)
    } else {
        items.iter().any(|item| {
            item.is("Import")
                && item
                    .str("text")
                    .is_some_and(|text| includes_word(text, "Math"))
        })
    };
    let (bound_of, unsafe_reference, binding) = if python {
        (
            python_bound as fn(&Node) -> Option<&Node>,
            unused_python_random_reference as fn(&Node) -> bool,
            "randrange",
        )
    } else {
        (
            ecma_bound as fn(&Node) -> Option<&Node>,
            ecma_pseudo_random_can_change as fn(&Node) -> bool,
            "Math",
        )
    };
    let mut found = false;
    for item in items {
        walk(item, |current| {
            found |= bound_of(current).is_some();
            blocked |= unsafe_reference(current)
                || current.str("variable") == Some(binding)
                || current
                    .texts("parameters")
                    .iter()
                    .any(|parameter| parameter == binding);
        });
    }
    if blocked || !found {
        return program;
    }
    let random_below = operation("RandomBelow").expect("registered operation");
    rewrite_opt(program, |current| {
        if python && current.is("Import") && current.str("text") == Some(PYTHON_IMPORT) {
            return None;
        }
        bound_of(&current)
            .and_then(|bound| random_below.expression(vec![bound.clone()]))
            .or(Some(current))
    })
    .expect("recognition preserves the source program")
}
