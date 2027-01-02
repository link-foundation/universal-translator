//! Inline closed helper calls that update and return a single array alias.
use super::{Node, block, rewrite, sqlite_array_inputs::integer, walk};
use std::collections::{BTreeMap, BTreeSet};

// Keep helper locals private, with both vector parameters borrowed read-only.
fn scoped(function: &Node, inputs: [&str; 2], prefix: &str) -> Option<Vec<Node>> {
    let params = function.nodes("parameters");
    if params.len() != inputs.len() {
        return None;
    }
    let mut bindings = BTreeMap::new();
    for (p, input) in params.iter().zip(inputs) {
        if p.str("type")? != "array"
            || bindings
                .insert(p.str("name")?.to_owned(), input.to_owned())
                .is_some()
        {
            return None;
        }
    }
    let body = function.node("body")?;
    let mut items = body.node_list("statements");
    let result = items.pop()?;
    if !result.is("Return") || result.node("value").is_none() {
        return None;
    }
    let mut valid = true;
    walk(&block(items), |v| {
        let id = v
            .str("name")
            .or_else(|| v.str("variable"))
            .unwrap_or_default();
        valid &= match v.kind.as_str() {
            "Declaration" | "CountingLoop" => {
                let slot = format!("{prefix}{}", bindings.len());
                bindings.insert(id.to_owned(), slot).is_none()
            }
            "Print" | "Return" | "ForEach" => false,
            "Assignment" | "IndexAssignment" => !params.iter().any(|p| p.str("name") == Some(id)),
            _ => true,
        };
    });
    let updated = rewrite(body.clone(), |v| {
        valid &= !v.is("Call");
        for field in ["name", "variable"] {
            if let Some(id) = v.str(field) {
                if let Some(slot) = bindings.get(id) {
                    return v.with(field, slot.clone());
                }
                valid = false;
            }
        }
        v
    });
    valid.then(|| updated.node_list("statements"))
}

// Fuse consume(a, build(a, b)) when build returns a fresh allocation.
// The ordinary flow planner still checks every index and work limit.
pub(super) fn compose_arrays(function: &Node, helpers: &BTreeMap<&str, &Node>) -> Option<Node> {
    let [a, b]: [&Node; 2] = function.nodes("parameters").try_into().ok()?;
    let keys = [a.str("name")?, b.str("name")?];
    let [ret]: [&Node; 1] = function.node("body")?.nodes("statements").try_into().ok()?;
    let call = ret.node("value")?;
    let [first, nested]: [&Node; 2] = call.nodes("arguments").try_into().ok()?;
    let [left, right]: [&Node; 2] = nested.nodes("arguments").try_into().ok()?;
    let consume = helpers.get(call.str("callee")?)?;
    let build = helpers.get(nested.str("callee")?)?;
    if !ret.is("Return")
        || function.str("returnType")? != "text"
        || consume.str("returnType")? != "text"
        || build.str("returnType")? != "array"
        || keys[0] == keys[1]
        || a.str("type")? != "array"
        || b.str("type")? != "array"
        || !call.is("Call")
        || !nested.is("Call")
        || !array_name(first, keys[0])
        || !array_name(left, keys[0])
        || !array_name(right, keys[1])
    {
        return None;
    }
    let mut items = scoped(build, keys, "utproducer")?;
    let result = items.pop()?;
    let init = items.first()?;
    let id = init.str("name")?;
    if !init.is("Declaration")
        || !init.node("value")?.is("NewArray")
        || !array_name(result.node("value")?, id)
    {
        return None;
    }
    let tail = scoped(consume, [keys[0], id], "utconsumer")?;
    items.extend(tail);
    Some(function.clone().with("body", block(items)))
}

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

// Expand eager declarations at their call sites. Copy the scalar argument
// once, keep each helper's locals private, and retain its fresh vector.
pub(super) fn vector_results(function: &Node, helpers: &BTreeMap<&str, &Node>) -> Option<Node> {
    let mut valid = true;
    walk(function, |v| {
        valid &= !v
            .str("name")
            .or_else(|| v.str("variable"))
            .is_some_and(|key| key.starts_with("utresultcall"));
    });
    let mut calls = 0;
    let mut used = BTreeSet::new();
    let body = inline_results(
        function.node("body")?.clone(),
        helpers,
        &mut calls,
        &mut used,
    )?;
    (valid && used.len() == helpers.len()).then(|| function.clone().with("body", body))
}

fn inline_results(
    body: Node,
    helpers: &BTreeMap<&str, &Node>,
    calls: &mut usize,
    used: &mut BTreeSet<String>,
) -> Option<Node> {
    let mut valid = true;
    let expanded = rewrite(body, |v| {
        if !valid || !v.is("Block") {
            return v;
        }
        let mut items = vec![];
        for item in v.node_list("statements") {
            if item.is("Declaration")
                && item.str("type") == Some("array")
                && let Some(call) = item.node("value").filter(|v| v.is("Call"))
            {
                let Some(result) = result_body(call, helpers, calls, used) else {
                    valid = false;
                    return v;
                };
                items.extend(result.0);
                items.push(item.with("value", result.1));
            } else {
                items.push(item);
            }
        }
        block(items)
    });
    valid.then_some(expanded)
}

fn result_body(
    call: &Node,
    helpers: &BTreeMap<&str, &Node>,
    calls: &mut usize,
    used: &mut BTreeSet<String>,
) -> Option<(Vec<Node>, Node)> {
    let key = call.str("callee")?;
    let helper = helpers.get(key)?;
    let [parameter]: [&Node; 1] = helper.nodes("parameters").try_into().ok()?;
    let [argument]: [&Node; 1] = call.nodes("arguments").try_into().ok()?;
    *calls += 1;
    if helper.str("returnType")? != "array"
        || parameter.str("type")? != "integer"
        || argument.str("type")? != "integer"
        || *calls > 8
    {
        return None;
    }
    used.insert(key.to_owned());
    let prefix = format!("utresultcall{calls}x");
    let mut valid = true;
    let body = rewrite(helper.node("body")?.clone(), |v| {
        valid &= !matches!(v.kind.as_str(), "LoopControl" | "Print" | "ForEach");
        for field in ["name", "variable"] {
            if let Some(id) = v.str(field) {
                let slot = format!("{prefix}{id}");
                return v.with(field, slot);
            }
        }
        v
    });
    let mut items = body.node_list("statements");
    let result = items.pop().filter(|s| s.is("Return"))?;
    let value = result.node("value").filter(|v| v.is("ArrayLiteral"))?;
    let body = block(items);
    walk(&body, |v| valid &= !v.is("Return"));
    if !valid {
        return None;
    }
    let slot = format!("{prefix}{}", parameter.str("name")?);
    let mut output = vec![super::sqlite_helper::declare(&slot, argument.clone())];
    output.extend(inline_results(body, helpers, calls, used)?.node_list("statements"));
    Some((output, value.clone()))
}
