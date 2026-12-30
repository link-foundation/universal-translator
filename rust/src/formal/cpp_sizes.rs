//! Portable C++ byte counts and unevaluated size comparisons.
use std::collections::HashMap;

use crate::meta::{Node, number, rewrite, walk};
use crate::source_origins::inherit;

// The portable integer type alone cannot distinguish int from long.
fn returns_int(function: &Node) -> Option<usize> {
    let origin = function.origin.as_ref()?;
    let &(start, end) = origin.spans.first()?;
    let header = origin.source.get(start..end)?.split('(').next()?;
    (function.str("returnType") == Some("integer")
        && header.split_whitespace().eq(["int", function.str("name")?]))
    .then(|| function.nodes("parameters").len())
}

type Calls = HashMap<String, Option<usize>>;

fn int_calls(program: &Node) -> Calls {
    let mut calls = Calls::new();
    for function in program.nodes("functions") {
        if let Some(name) = function.str("name") {
            calls
                .entry(name.to_owned())
                .and_modify(|entry| *entry = None)
                .or_insert_with(|| returns_int(function));
        }
    }
    walk(program, |item| {
        if item.is("Declaration")
            && let Some(name) = item.str("name")
        {
            calls.remove(name);
        }
        for param in item
            .nodes("parameters")
            .into_iter()
            .chain(item.nodes("mainParameters"))
        {
            if let Some(name) = param.str("name") {
                calls.remove(name);
            }
        }
    });
    calls
}

fn int_size(item: &Node, calls: &Calls) -> bool {
    item.is("SizeOf")
        && item.node("operand").is_some_and(|operand| {
            operand.is_name("int")
                || (operand.is("Call")
                    && operand
                        .str("callee")
                        .and_then(|id| calls.get(id))
                        .copied()
                        .flatten()
                        == Some(operand.nodes("arguments").len()))
        })
}

// Default streams display booleans as 0 or 1. Identical types require
// neither an ABI width nor evaluation of the operands.
fn printed(item: &Node, calls: &Calls) -> Node {
    if item.is("Interpolation") {
        let parts: Vec<_> = item
            .nodes("parts")
            .into_iter()
            .map(|part| printed(part, calls))
            .collect();
        return item.clone().with("parts", parts);
    }
    if item.is("Binary")
        && matches!(item.str("operator"), Some("equal" | "notEqual"))
        && item.node("left").is_some_and(|n| int_size(n, calls))
        && item.node("right").is_some_and(|n| int_size(n, calls))
    {
        let value = if item.str("operator") == Some("equal") {
            1.0
        } else {
            0.0
        };
        return inherit(number(value).with("type", "integer"), item);
    }
    item.clone()
}

fn size_type(item: &Node, imported: bool) -> bool {
    item.str("type") == Some("source:std :: string :: size_type")
        || (imported && item.str("type") == Some("source:string :: size_type"))
}

// An arbitrary unsigned initializer could depend on wraparound.
fn byte_count(item: &Node, imported: bool) -> bool {
    if item.is("Binary")
        && item.str("operator") == Some("multiply")
        && let (Some(left), Some(right)) = (item.node("left"), item.node("right"))
    {
        return (left.is_number(1.0) && byte_count(right, imported))
            || (right.is_number(1.0) && byte_count(left, imported));
    }
    item.is("TextUtf8Length") || (item.is("Name") && size_type(item, imported))
}

pub(crate) fn lower(program: Node, to: &str) -> Node {
    let imports = program.texts("imports");
    let strings = imports.iter().any(|line| line == "#include <string>");
    let streams = imports.iter().any(|line| line == "#include <iostream>");
    if to == "cpp" || (!strings && !streams) {
        return program;
    }
    let imported = imports
        .iter()
        .any(|line| matches!(line.as_str(), "using std::string" | "using namespace std"));
    let mut relevant = false;
    walk(&program, |item| {
        relevant |= item.is("SizeOf") || size_type(item, imported);
    });
    if !relevant {
        return program;
    }
    let calls = int_calls(&program);
    let mut safe = strings;
    let mut counts = false;
    let lowered = rewrite(program, |mut item| {
        if strings
            && item.is("SizeOf")
            && let Some(operand) = item.node("operand").filter(|x| x.is("Name"))
            && let Some(name) = operand.str("name")
            && (name == "std::string::value_type" || (imported && name == "string::value_type"))
        {
            return number(1.0).with("type", "integer");
        }
        if streams
            && item.is("Print")
            && let Some(value) = item.node("value")
        {
            let value = printed(value, &calls);
            item.set("value", value);
        }
        if item.is("Declaration") && size_type(&item, imported) {
            counts = true;
            safe &= item.flag("mutable") != Some(true)
                && item.node("value").is_some_and(|v| byte_count(v, imported));
        }
        item
    });
    if safe && counts {
        return rewrite(lowered, |item| {
            if size_type(&item, imported) {
                item.with("type", "integer")
            } else {
                item
            }
        });
    }
    lowered
}
