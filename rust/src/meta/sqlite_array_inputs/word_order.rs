//! Use one order-preserving dictionary across closed calls. Every read
//! indexes the original row first, so row boundaries remain observable.
use super::super::{sqlite_vector::ARRAY_ARITY, sqlite_word_inputs::try_rewrite, text};
use super::{Helpers, Node, at, declare, name, number, printed_call, specialize, walk};
use std::collections::BTreeSet;

const DICTIONARY: &str = "utwordorder";

fn lookup(v: &Node) -> Option<&Node> {
    if v.is("Index") && v.node("array")?.str("name")? == DICTIONARY {
        return v.node("index");
    }
    None
}

fn comparison(v: &Node) -> Option<Node> {
    if !v.is("Binary")
        || !matches!(
            v.str("operator")?,
            "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual"
        )
        || !v.node("left")?.is("TextCompare")
        || !v.node("right")?.is("Number")
        || v.node("right")?.number("value")? != 0.0
    {
        return None;
    }
    let args = v.node("left")?.nodes("arguments");
    let [a, b] = args.as_slice() else { return None };
    Some(
        v.clone()
            .with("left", lookup(a)?.clone())
            .with("right", lookup(b)?.clone()),
    )
}

fn function(f: &Node) -> Option<Node> {
    let mut params = f.node_list("parameters");
    let mut arrays = BTreeSet::new();
    for p in &mut params {
        if p.str("name")? == DICTIONARY {
            return None;
        }
        if p.str("type")? == "array<text>" {
            arrays.insert(p.str("name")?.to_owned());
            p.set("type", "array");
        }
    }
    let mut valid = true;
    let mut selected = BTreeSet::new();
    let mut locals = BTreeSet::new();
    let input = |v: &Node| {
        v.is("Index")
            && v.node("array")
                .and_then(|a| a.str("name"))
                .is_some_and(|s| arrays.contains(s))
    };
    // No whole-array references may escape with the new representation.
    let mut references = 0i64;
    walk(f.node("body")?, |v| {
        if v.is("Name") && v.str("name").is_some_and(|id| arrays.contains(id)) {
            references += 1;
        }
        if (v.is("Index") || v.is("Length"))
            && v.node("array").is_some_and(|a| {
                a.is("Name") && a.str("name").is_some_and(|id| arrays.contains(id))
            })
        {
            references -= 1;
        }
        valid &= !v.is("Call")
            && v.str("name") != Some(DICTIONARY)
            && v.str("variable") != Some(DICTIONARY);
        if let Some(id) = v.str("name") {
            if (v.is("Assignment") || v.is("IndexAssignment")) && arrays.contains(id) {
                valid = false;
            }
            if v.is("Assignment") && v.node("value").is_some_and(input) {
                selected.insert(id.to_owned());
            }
            if v.is("Declaration")
                && v.flag("mutable") == Some(true)
                && v.str("type") == Some("text")
                && v.node("value")
                    .is_some_and(|n| n.is("Text") && n.str("value") == Some(""))
            {
                locals.insert(id.to_owned());
            }
        }
    });
    if !valid || references != 0 || !selected.is_subset(&locals) {
        return None;
    }
    let predicate = f.str("returnType")? == "boolean";
    let body = try_rewrite(f.node("body")?.clone(), |v| {
        if input(&v) {
            return Some(at(DICTIONARY, v.with("type", "integer")));
        }
        if let Some(id) = v.str("name").filter(|id| selected.contains(*id)) {
            if v.is("Name") {
                return Some(at(DICTIONARY, name(id)));
            }
            if v.is("Declaration") {
                return Some(v.with("type", "integer").with("value", number(0.0)));
            }
            if v.is("Assignment") {
                if v.str("operator")? != "=" {
                    return None;
                }
                let index = lookup(v.node("value")?)?.clone();
                return Some(v.with("value", index));
            }
        }
        if predicate && v.is("Return") {
            let value = v.node("value")?;
            if !value.is("Boolean") {
                return None;
            }
            let n = if value.flag("value")? { 1.0 } else { 0.0 };
            return Some(v.with("value", number(n)));
        }
        Some(comparison(&v).unwrap_or(v))
    })?;
    let result = if predicate {
        "integer"
    } else {
        f.str("returnType")?
    };
    Some(
        f.clone()
            .with("body", body)
            .with("parameters", params)
            .with("returnType", result),
    )
}

pub(super) fn ranked(program: &Node, main: &Node, helpers: &Helpers<'_>) -> Option<Vec<Node>> {
    let functions = program.nodes("functions");
    let mut ordered = false;
    for f in &functions {
        let params = f.nodes("parameters");
        if !params.iter().any(|p| p.str("type") == Some("array<text>"))
            || params
                .iter()
                .any(|p| !matches!(p.str("type"), Some("array<text>" | "array")))
        {
            return None;
        }
        walk(f, |v| {
            ordered |= v.is("Binary")
                && v.node("left").is_some_and(|n| n.is("TextCompare"))
                && matches!(
                    v.str("operator"),
                    Some("less" | "lessOrEqual" | "greater" | "greaterOrEqual")
                );
        });
    }
    if !ordered {
        return None;
    }
    // UTF-8 byte order agrees with Unicode scalar order for valid strings.
    let mut words = BTreeSet::from([""]);
    let mut rows = Vec::new();
    for item in main.nodes("statements") {
        if item.is("Blank") || item.is("Comment") {
            continue;
        }
        let call = printed_call(item)?;
        let f = helpers.get(call.str("callee")?)?;
        if !call.is("Call")
            || item.is("If") != (f.str("returnType")? == "boolean")
            || call.nodes("arguments").len() != f.nodes("parameters").len()
        {
            return None;
        }
        for (arg, param) in call
            .nodes("arguments")
            .into_iter()
            .zip(f.nodes("parameters"))
        {
            if !arg.is("ArrayLiteral") || arg.str("type")? != param.str("type")? {
                return None;
            }
            if arg.str("type")? == "array" {
                continue;
            }
            for entry in arg.nodes("elements") {
                if !entry.is("Text") {
                    return None;
                }
                words.insert(entry.str("value")?);
                if words.len() > ARRAY_ARITY {
                    return None;
                }
            }
        }
        rows.push(call);
    }
    let words = words.into_iter().collect::<Vec<_>>();
    let mut lowered = Vec::new();
    let mut projected = false;
    for f in functions {
        let result = function(f)?;
        walk(&result, |v| projected |= lookup(v).is_some());
        lowered.push(result);
    }
    if projected && lowered.len() > 1 {
        return None;
    }
    let mut statements = Vec::new();
    for call in rows {
        let mut args = call.node_list("arguments");
        for arg in &mut args {
            if arg.str("type")? == "array" {
                continue;
            }
            let mut elements = Vec::new();
            for item in arg.nodes("elements") {
                let rank = words.binary_search(&item.str("value")?).ok()?;
                elements.push(number(rank as f64).with("type", "integer"));
            }
            arg.set("type", "array");
            arg.set("elements", elements);
        }
        statements.push(
            Node::new("Print")
                .with("newline", true)
                .with("value", call.clone().with("arguments", args)),
        );
    }
    let lowered = program
        .clone()
        .with("main", main.clone().with("statements", statements))
        .with("functions", lowered);
    let mut result = specialize(&lowered)?;
    if projected {
        let elements = words.into_iter().map(text).collect::<Vec<_>>();
        result.insert(
            0,
            declare(
                DICTIONARY,
                "array<text>",
                Node::new("ArrayLiteral").with("elements", elements),
            ),
        );
    }
    Some(result)
}
