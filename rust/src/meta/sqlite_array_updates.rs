//! Inline closed helper calls that update and return a single array alias.
use super::{Node, block, rewrite, sqlite_array_inputs::integer, walk};
use std::collections::BTreeSet;

// Visit statements in source order so each invocation gets its own local slots.
fn expand_updates(
    body: &Node,
    alias: &str,
    inline: &mut impl FnMut(&Node) -> Option<Vec<Node>>,
) -> Option<Node> {
    let mut result = Vec::new();
    for mut item in body.node_list("statements") {
        if item.is("Assignment") && item.str("name") == Some(alias) {
            if item.str("operator")? != "=" {
                return None;
            }
            result.extend(inline(item.node("value")?)?);
            continue;
        }
        for field in ["then", "otherwise", "body"] {
            if let Some(branch) = item.node(field).filter(|v| v.is("Block")) {
                let updated = expand_updates(branch, alias, inline)?;
                item.set(field, updated);
            }
        }
        result.push(item);
    }
    Some(block(result))
}

fn array_name(node: &Node, id: &str) -> bool {
    node.is("Name") && node.str("name") == Some(id) && node.str("type") == Some("array")
}

fn update_reserved(id: &str) -> bool {
    id.starts_with("utinline") || id.starts_with("utarray")
}

fn update_caller(function: &Node, key: &str) -> Option<(Node, usize)> {
    let mut statements = function.node("body")?.node_list("statements");
    let first = statements.first()?;
    let alias = first.str("name")?.to_owned();
    if !first.is("Declaration")
        || first.str("type")? != "array"
        || !first.flag("mutable")?
        || !array_name(first.node("value")?, key)
        || function.nodes("parameters").iter().any(|p| {
            p.str("name") == Some(alias.as_str())
                || (p.str("type") == Some("array") && p.str("name") != Some(key))
        })
    {
        return None;
    }
    statements.remove(0);
    let caller = block(statements);
    let mut valid = !update_reserved(&alias)
        && !function
            .nodes("parameters")
            .iter()
            .any(|p| p.str("name").is_some_and(update_reserved));
    let mut calls = 0;
    let body = rewrite(caller, |v| {
        let id = v.str("name").or_else(|| v.str("variable"));
        valid &= id != Some(key)
            && !id.is_some_and(update_reserved)
            && !v.is("ForEach")
            && !(v.is("Declaration") && v.str("type") == Some("array"));
        if id == Some(alias.as_str()) {
            valid &= match v.kind.as_str() {
                "Name" | "IndexAssignment" => true,
                "Assignment" => v.node("value").is_some_and(|n| n.is("Call")),
                _ => false,
            };
        }
        if v.is("Call") {
            calls += 1;
        }
        if v.str("name") == Some(alias.as_str()) {
            return v.with("name", key);
        }
        v
    });
    (valid && calls > 0).then_some((body, calls))
}

fn update_body(helper: &Node, calls: usize) -> Option<Node> {
    let mut valid = true;
    let params = helper.nodes("parameters");
    let (array, scalars) = params.split_first()?;
    let target = array.str("name")?;
    let mut bindings = BTreeSet::from([target.to_owned()]);
    for p in scalars {
        if p.str("type")? != "integer" || !bindings.insert(p.str("name")?.to_owned()) {
            return None;
        }
    }
    if bindings.iter().any(|id| update_reserved(id)) {
        return None;
    }
    let mut items = helper.node("body")?.node_list("statements");
    let last = items.pop().filter(|v| v.is("Return"))?;
    if array.str("type")? != "array" || !array_name(last.node("value")?, target) {
        return None;
    }
    let body = block(items);
    let mut locals = BTreeSet::new();
    let mut size = 0;
    walk(&body, |v| {
        size += 1;
        let id = v
            .str("name")
            .or_else(|| v.str("variable"))
            .unwrap_or_default();
        valid &= match v.kind.as_str() {
            "Call" | "Return" | "Print" | "LoopControl" | "ForEach" => false,
            "IndexAssignment" => id == target,
            "Declaration" | "CountingLoop" => {
                (!v.is("Declaration") || v.str("type") == Some("integer"))
                    && !bindings.contains(id)
                    && !update_reserved(id)
                    && locals.insert(id.to_owned())
            }
            "Assignment" => !bindings.contains(id),
            _ => true,
        };
    });
    walk(&body, |v| {
        if let Some(id) = v.str("name") {
            valid &= bindings.contains(id) || locals.contains(id);
        }
    });
    if !valid || calls * (size - 1) > 256 {
        return None;
    }
    Some(body)
}

// A fresh input can be updated in place when it has exactly one visible
// binding and the helper always returns that same array. Literal scalar
// arguments cannot change while the inlined code runs.
pub(super) fn inline_array_updates(function: &Node, key: &str, helper: &Node) -> Option<Node> {
    let (caller, calls) = update_caller(function, key)?;
    let body = update_body(helper, calls)?;
    let params = helper.nodes("parameters");
    let (array, scalars) = params.split_first()?;
    let target = array.str("name")?;
    let mut sequence = 0;
    let expanded = expand_updates(&caller, key, &mut |call| {
        let args = call.nodes("arguments");
        if !call.is("Call")
            || call.str("callee")? != helper.str("name")?
            || call.str("type")? != "array"
            || args.len() != params.len()
            || !array_name(args[0], key)
            || !args[1..].iter().all(|n| integer(n))
        {
            return None;
        }
        let prefix = format!("utinline{sequence}x");
        sequence += 1;
        let update = rewrite(body.clone(), |v| {
            for field in ["name", "variable"] {
                if let Some(id) = v.str(field) {
                    if id == target {
                        return v.with(field, key);
                    }
                    if v.is("Name")
                        && let Some(i) = scalars.iter().position(|p| p.str("name") == Some(id))
                    {
                        return args[i + 1].clone();
                    }
                    let local = format!("{prefix}{id}");
                    return v.with(field, local);
                }
            }
            v
        });
        Some(update.node_list("statements"))
    })?;
    (sequence == calls).then_some(expanded)
}
