//! Specialize one closed, non-recursive integer helper at eager
//! call sites. Copy parameters once and stop an active loop on return.
use super::sqlite_guarded_results::{column, guarded_results};
use super::{Node, binary, block, name, number, rewrite, walk};
use std::collections::{BTreeMap, BTreeSet};

pub(super) fn declare(key: &str, value: Node) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", "integer")
        .with("mutable", true)
        .with("value", value)
}
pub(super) fn set(key: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", key)
        .with("operator", "=")
        .with("value", value)
}
fn enabled(key: &str) -> Node {
    binary("equal", name(key), number(1.0))
}
fn when(test: Node, items: Vec<Node>) -> Node {
    Node::new("If")
        .with("condition", test)
        .with("then", block(items))
}
fn returning(value: &Node, inside: bool) -> Vec<Node> {
    let mut output = vec![set("utresult", value.clone()), set("utactive", number(0.0))];
    if inside {
        output.push(set("utrunning", number(0.0)));
    }
    output
}

pub(super) fn has_return(item: &Node) -> bool {
    let mut exits = false;
    walk(item, |part| exits |= part.is("Return"));
    exits
}

// A break only exits the innermost loop. Leave returns in deeper loops
// intact so flow validation rejects them.
fn counted_body(body: &Node) -> Option<Node> {
    let mut items = Vec::new();
    let statements = if body.is("If") {
        vec![body]
    } else {
        body.nodes("statements")
    };
    for item in statements {
        match item.kind.as_str() {
            "Return" => {
                items.extend(returning(item.node("value")?, false));
                items.push(Node::new("LoopControl").with("action", "break"));
            }
            "If" => {
                let mut arm = item.clone().with("then", counted_body(item.node("then")?)?);
                if let Some(other) = item.node("otherwise") {
                    arm.set("otherwise", counted_body(other)?);
                }
                items.push(arm);
            }
            _ => items.push(item.clone()),
        }
    }
    Some(block(items))
}

// Guard the entire suffix after a possible return so its declarations
// remain in scope. Only one loop can exit early.
fn specialize(items: &[&Node], inside: bool) -> Option<Vec<Node>> {
    let mut result = Vec::new();
    for (index, item) in items.iter().copied().enumerate() {
        match item.kind.as_str() {
            "CountingLoop" | "While" if !has_return(item) => {
                result.push(item.clone());
                continue;
            }
            "CountingLoop" if !inside => {
                result.push(item.clone().with("body", counted_body(item.node("body")?)?));
            }
            "Declaration" | "Assignment" | "Print" | "Blank" | "Comment" => {
                result.push(item.clone());
                continue;
            }
            "Return" if index + 1 == items.len() => {
                result.extend(returning(item.node("value")?, inside));
                continue;
            }
            "If" if item.node("otherwise").is_none() => {
                let then = item.node("then")?.nodes("statements");
                // Flow compilation checks guarded writes and rejects any
                // unhandled return nested inside the arm.
                if then.len() != 1 || !then[0].is("Return") {
                    result.push(item.clone());
                    continue;
                }
                result.push(when(
                    item.node("condition")?.clone(),
                    returning(then[0].node("value")?, inside),
                ));
            }
            "While" if !inside => {
                let mut body = vec![set("utrunning", number(1.0))];
                body.extend(specialize(&item.node("body")?.nodes("statements"), true)?);
                result.push(declare("utrunning", number(1.0)));
                result.push(
                    Node::new("While")
                        .with("condition", enabled("utrunning"))
                        .with(
                            "body",
                            block(vec![
                                set("utrunning", number(0.0)),
                                when(item.node("condition")?.clone(), body),
                            ]),
                        ),
                );
            }
            _ => return None,
        }
        let tail = &items[index + 1..];
        if !tail.is_empty() {
            result.push(when(enabled("utactive"), specialize(tail, inside)?));
        }
        break;
    }
    Some(result)
}

fn bindings(function: &Node, main: &Node, allow_call: bool) -> Option<Node> {
    let body = function.node("body")?;
    let mut declared = function
        .nodes("parameters")
        .iter()
        .map(|p| p.str("name").map(str::to_owned))
        .collect::<Option<BTreeSet<_>>>()?;
    let mut valid = true;
    let mut constants = BTreeSet::new();
    let mut count = 0;
    walk(body, |item| {
        if !allow_call && item.is("Call") {
            valid = false;
        }
        if item.is("Declaration") {
            let key = item.str("name").unwrap_or_default();
            declared.insert(key.to_owned());
            if item.flag("mutable") != Some(true) {
                constants.insert(key.to_owned());
            }
        } else if item.is("CountingLoop") {
            declared.insert(item.str("variable").unwrap_or_default().to_owned());
        }
        count += 1;
    });
    if count > 192 || !valid {
        return None;
    }
    walk(body, |item| {
        if matches!(item.kind.as_str(), "Name" | "Assignment")
            && !declared.contains(item.str("name").unwrap_or_default())
            || item.is("Assignment") && constants.contains(item.str("name").unwrap_or_default())
        {
            valid = false;
        }
    });
    let mut caller = BTreeSet::new();
    walk(main, |item| {
        for field in ["name", "variable"] {
            if let Some(key) = item.str(field) {
                caller.insert(key.to_owned());
            }
        }
    });
    if !valid
        || ["utresult", "utactive", "utrunning"]
            .iter()
            .any(|key| declared.contains(*key) || caller.contains(*key))
    {
        return None;
    }
    Some(isolate(function, &declared, &caller))
}

// Only the closed helper changes. Argument expressions in the caller must
// still resolve to their original bindings when parameters are copied.
fn isolate(function: &Node, declared: &BTreeSet<String>, caller: &BTreeSet<String>) -> Node {
    let mut aliases = BTreeMap::new();
    let mut next = 0;
    for key in declared.intersection(caller) {
        loop {
            let fresh = format!("utbinding{next}");
            next += 1;
            if !declared.contains(&fresh) && !caller.contains(&fresh) {
                aliases.insert(key.as_str(), fresh);
                break;
            }
        }
    }
    if aliases.is_empty() {
        return function.clone();
    }
    rewrite(function.clone(), |part| {
        if part.is("Function") {
            return part;
        }
        let field = if part.is("CountingLoop") {
            "variable"
        } else {
            "name"
        };
        if let Some(fresh) = part.str(field).and_then(|id| aliases.get(id)) {
            part.with(field, fresh.as_str())
        } else {
            part
        }
    })
}

fn expand(item: &Node, function: &Node, used: &mut bool, scoped: bool) -> Option<Vec<Node>> {
    if !matches!(
        item.kind.as_str(),
        "Declaration" | "Assignment" | "Print" | "If"
    ) {
        return Some(vec![item.clone()]);
    }
    let field = if item.is("If") { "condition" } else { "value" };
    let mut calls = Vec::new();
    let mut conditional = false;
    let value = rewrite(item.node(field)?.clone(), |part| {
        if !calls.is_empty()
            && matches!(part.str("operator"), Some("and" | "or"))
            && let Some(right) = part.node("right")
        {
            walk(right, |operand| conditional |= operand.is_name("utresult"));
        }
        if part.is("Call") {
            calls.push(part);
            name("utresult")
        } else {
            part
        }
    });
    if calls.is_empty() {
        return Some(vec![item.clone()]);
    }
    let [call] = calls.as_slice() else {
        return None;
    };
    let value = if function.str("returnType") == Some("boolean") {
        if !item.is("If") || !item.node(field)?.is("Call") {
            return None;
        }
        enabled("utresult")
    } else {
        value
    };
    // A direct assignment, like a declaration, evaluates its right side
    // before the write. Keep prints out of larger expressions.
    let direct = item.is("Declaration") || (item.is("Assignment") && item.str("operator")? == "=");
    if !direct || !item.node("value")?.is("Call") {
        let mut prints = false;
        walk(function.node("body")?, |part| prints |= part.is("Print"));
        if prints {
            return None;
        }
    }
    let params = function.nodes("parameters");
    let args = call.nodes("arguments");
    if conditional
        || (*used && !scoped)
        || call.str("callee")? != function.str("name")?
        || params.len() != args.len()
    {
        return None;
    }
    *used = true;
    let mut result = Vec::new();
    for (parameter, arg) in params.into_iter().zip(args) {
        result.push(declare(parameter.str("name")?, arg.clone()));
    }
    if !scoped {
        result.push(declare("utresult", number(0.0)));
    }
    result.push(declare("utactive", number(1.0)));
    result.extend(specialize(
        &function.node("body")?.nodes("statements"),
        false,
    )?);
    // Sibling scopes can reuse private columns. Only the result of
    // the guaranteed final return escapes the call.
    if scoped {
        result = vec![when(Node::new("Boolean").with("value", true), result)];
    }
    result.push(item.clone().with(field, value));
    Some(result)
}

// A guard can protect the helper from a zero divisor. Keep parameter
// evaluation and the helper body inside the same control-flow path.
fn visit(
    body: &Node,
    function: &Node,
    used: &mut bool,
    scoped: bool,
    depth: usize,
) -> Option<Node> {
    if depth > 16 {
        return None;
    }
    let mut items = Vec::new();
    for item in body.nodes("statements") {
        let current = match item.kind.as_str() {
            "While" | "CountingLoop" => {
                let inner = visit(item.node("body")?, function, used, scoped, depth + 1)?;
                items.push(item.clone().with("body", inner));
                continue;
            }
            "If" => {
                let inner = visit(item.node("then")?, function, used, scoped, depth + 1)?;
                item.clone().with("then", inner)
            }
            _ => item.clone(),
        };
        items.extend(expand(&current, function, used, scoped)?);
    }
    Some(block(items))
}

// The private accumulator is read exactly once on the left of every
// update. Other local references fail the parameter-only check below.
fn leaf_value(function: &Node, params: &BTreeSet<&str>) -> Option<Node> {
    let items = function.node("body")?.nodes("statements");
    let last = items.last().filter(|s| s.is("Return"))?.node("value")?;
    if items.len() == 1 {
        return Some(last.clone());
    }
    let local = items[0];
    let key = local.str("name")?;
    if items.len() > 32
        || !local.is("Declaration")
        || local.str("type")? != "integer"
        || local.flag("mutable") != Some(true)
        || params.contains(key)
        || !last.is_name(key)
    {
        return None;
    }
    let mut value = local.node("value")?.clone();
    for update in &items[1..items.len() - 1] {
        let term = update.node("value")?;
        if !update.is("Assignment")
            || update.str("name")? != key
            || update.str("operator")? != "="
            || !term.is("Binary")
            || !term.node("left")?.is_name(key)
        {
            return None;
        }
        value = term.clone().with("left", value);
    }
    Some(value)
}

// A leaf reads only its own scalar parameters. Every argument must be used
// so specializing a call cannot hide a failing expression.
fn leaf_expression(function: &Node) -> Option<Node> {
    let params = function.nodes("parameters");
    let names = params
        .iter()
        .map(|p| p.str("name"))
        .collect::<Option<BTreeSet<_>>>()?;
    if names.is_empty() || names.len() != params.len() {
        return None;
    }
    let value = leaf_value(function, &names)?;
    let mut size = 0;
    let mut valid = true;
    let mut used = BTreeSet::new();
    walk(&value, |part| {
        size += 1;
        if part.is("Name")
            && let Some(&key) = part.str("name").and_then(|id| names.get(id))
        {
            used.insert(key);
        } else if !matches!(part.kind.as_str(), "Binary" | "Unary" | "Number") {
            valid = false;
        }
    });
    (size <= 32 && valid && used.len() == names.len()).then_some(value)
}

fn scalar_leaf(function: &Node) -> Option<Node> {
    if function.nodes("parameters").len() != 1 {
        return None;
    }
    leaf_expression(function)
}

fn inert_argument(value: &Node) -> bool {
    matches!(value.kind.as_str(), "Name" | "Number" | "Call")
        || (value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
            && value.node("left").is_some_and(inert_argument)
            && value.node("right").is_some_and(inert_argument))
}

// Check every call before rewriting, including calls used as arguments.
// Rewriting visits children first. Count substituted nodes before copying
// the arguments to retain the original 32 nodes times 3 per operand limit.
// The ordinary flow planner still checks scope, arithmetic and termination.
fn direct_helpers(functions: &[&Node], main: &Node) -> Option<Vec<Node>> {
    let by_name = functions
        .iter()
        .map(|&f| Some((f.str("name")?, (f, leaf_expression(f)?))))
        .collect::<Option<BTreeMap<_, _>>>()?;
    if by_name.len() != functions.len() {
        return None;
    }
    let mut valid = true;
    let mut calls = 0;
    let mut used = BTreeSet::new();
    walk(main, |part| {
        if part.is("Call") {
            calls += 1;
            let args = part.nodes("arguments");
            if let Some((&key, (function, _))) =
                part.str("callee").and_then(|id| by_name.get_key_value(id))
                && function.nodes("parameters").len() == args.len()
                && args.iter().all(|arg| inert_argument(arg))
            {
                used.insert(key);
            } else {
                valid = false;
            }
        }
    });
    if !valid || calls > 64 || used.len() != functions.len() {
        return None;
    }
    let body = rewrite(main.clone(), |part| {
        if !valid || !part.is("Call") {
            return part;
        }
        let (function, expr) = &by_name[part.str("callee").unwrap_or_default()];
        let args = function
            .nodes("parameters")
            .into_iter()
            .map(|p| p.str("name").unwrap_or_default())
            .zip(part.nodes("arguments"))
            .collect::<BTreeMap<_, _>>();
        let mut size = 0;
        walk(expr, |term| {
            if term.is("Name") {
                walk(args[term.str("name").unwrap_or_default()], |_| size += 1);
            } else {
                size += 1;
            }
        });
        if size > 96 {
            valid = false;
            return part;
        }
        rewrite(expr.clone(), |term| {
            if term.is("Name") {
                args[term.str("name").unwrap_or_default()].clone()
            } else {
                term
            }
        })
    });
    valid.then(|| body.node_list("statements"))
}

// A grouped helper may call one closed leaf at an eager statement.
// Keep argument evaluation inside the original control-flow path.
fn batch_function(function: &Node, functions: &BTreeMap<&str, &Node>) -> Option<Node> {
    bindings(function, &block(vec![]), true)?;
    let body = function.node("body")?;
    let mut calls = Vec::new();
    walk(body, |term| {
        if term.is("Call") {
            calls.push(term.str("callee").unwrap_or_default().to_owned());
        }
    });
    if calls.is_empty() {
        return Some(function.clone());
    }
    let [callee] = calls.as_slice() else {
        return None;
    };
    if callee == function.str("name")? {
        return None;
    }
    let leaf = bindings(functions.get(callee.as_str())?, function, false)?;
    let mut used = false;
    let expanded = visit(body, &leaf, &mut used, false, 0)?;
    used.then(|| function.clone().with("body", expanded))
}

// Keep one loop per consecutive group. Even locals and counters with the
// same source spelling belong to distinct slots in the recursive query.
fn integer_batches(functions: &[&Node], main: &Node) -> Option<Vec<Node>> {
    let by_name = functions
        .iter()
        .map(|&f| Some((f.str("name")?, f)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    if by_name.len() != functions.len() {
        return None;
    }
    let mut seen = BTreeSet::new();
    let mut batches: Vec<(&str, Vec<Node>)> = Vec::new();
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        let key = item.node("value")?.str("callee")?;
        if batches.last().is_none_or(|(id, _)| *id != key) {
            if !by_name.contains_key(key) || !seen.insert(key) {
                return None;
            }
            batches.push((key, Vec::new()));
        }
        batches.last_mut()?.1.push(item.clone());
    }
    if seen.len() != functions.len() {
        return None;
    }
    let mut result = Vec::new();
    for (i, (key, calls)) in batches.into_iter().enumerate() {
        let function = batch_function(by_name[key], &by_name)?;
        let group = literal_calls(&function, &block(calls), None)?;
        result.extend(group.into_iter().map(|item| {
            rewrite(item, |part| {
                let field = if part.is("CountingLoop") {
                    "variable"
                } else {
                    "name"
                };
                if let Some(id) = part.str(field) {
                    let fresh = format!("utbatch{i}x{id}");
                    part.with(field, fresh)
                } else {
                    part
                }
            })
        }));
    }
    Some(result)
}

fn compose(functions: &[&Node], main: &Node) -> Option<Node> {
    let mut by_name = functions
        .iter()
        .map(|&f| Some((f.str("name")?, f)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    let mut roots = BTreeSet::new();
    walk(main, |part| {
        if part.is("Call") {
            roots.insert(part.str("callee").unwrap_or_default().to_owned());
        }
    });
    if roots.len() != 1 || by_name.len() != functions.len() {
        return None;
    }
    let root = by_name.remove(roots.first()?.as_str())?;
    let leaves = by_name
        .iter()
        .map(|(&id, &f)| Some((id, scalar_leaf(f)?)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    let mut valid = true;
    let body = rewrite(root.node("body")?.clone(), |part| {
        if !part.is("Call") {
            return part;
        }
        let callee = part.str("callee").unwrap_or_default();
        let args = part.nodes("arguments");
        if let (Some(expr), [arg]) = (leaves.get(callee), args.as_slice())
            && arg.is("Name")
        {
            by_name.remove(callee);
            return rewrite(expr.clone(), |term| {
                if term.is("Name") {
                    (*arg).clone()
                } else {
                    term
                }
            });
        }
        valid = false;
        part
    });
    (valid && by_name.is_empty()).then(|| root.clone().with("body", body))
}

pub(super) fn integer_function(function: &Node, single: bool) -> Option<()> {
    if !function.is("Function")
        || (function.str("returnType")? != "integer"
            && !(single && matches!(function.str("returnType")?, "boolean" | "text")))
        || function.fields.keys().any(|key| {
            !matches!(
                key.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
        || function
            .nodes("parameters")
            .iter()
            .any(|p| p.str("type") != Some("integer"))
        || !function
            .node("body")?
            .nodes("statements")
            .last()
            .is_some_and(|last| last.is("Return") && last.node("value").is_some())
    {
        return None;
    }
    Some(())
}

fn inert_operand(term: &Node) -> bool {
    matches!(term.kind.as_str(), "Name" | "Number")
        || (term.is("Index")
            && term.node("array").is_some_and(|a| a.is("Name"))
            && term.node("index").is_some_and(inert_operand))
        || (term.is("Binary")
            && matches!(term.str("operator"), Some("add" | "subtract" | "multiply"))
            && term.node("left").is_some_and(inert_operand)
            && term.node("right").is_some_and(inert_operand))
}

// The flow planner evaluates both guard operands. Separate a guarded
// lookup so the bounds check runs before the subscript.
fn guarded_lookup(part: &Node) -> Option<Node> {
    if !part.is("If") || part.node("otherwise").is_some() {
        return None;
    }
    let test = part.node("condition")?;
    if !test.is("Binary") || test.str("operator")? != "and" {
        return None;
    }
    let right = test.node("right")?;
    let mut indexed = false;
    walk(right, |v| indexed |= v.is("Index"));
    if !indexed {
        return None;
    }
    Some(when(
        test.node("left")?.clone(),
        vec![part.clone().with("condition", right.clone())],
    ))
}

// SQLite truncates integer division. Subtract the divisor-signed remainder
// before dividing, leaving the flow validator to check every intermediate.
pub(super) fn floor_term(term: &Node) -> Option<Node> {
    let left = term.node("left")?;
    let right = term.node("right")?;
    if term.str("type")? != "integer" || !inert_operand(left) || !inert_operand(right) {
        return None;
    }
    let rem = term.clone().with("operator", "remainder");
    let sum = term
        .clone()
        .with("operator", "add")
        .with("left", rem.clone());
    let diff = term
        .clone()
        .with("operator", "subtract")
        .with("right", rem.with("left", sum));
    Some(term.clone().with("operator", "divide").with("left", diff))
}

fn text_body(function: &Node) -> Option<Vec<Node>> {
    let mut collision = false;
    let mut valid = true;
    let mut returns = 0;
    let body = rewrite(function.clone(), |part| {
        if part.is("Return") {
            returns += 1;
        }
        let key = part
            .str("name")
            .or_else(|| part.str("variable"))
            .unwrap_or_default();
        collision |= key == RETURNED;
        // Indexed integer recurrences need the array planner's prefix proof.
        if (function.str("returnType") == Some("integer") && part.is("Index"))
            || matches!(part.kind.as_str(), "LoopControl" | "Call" | "Print")
            || matches!(key, "utcall" | "utarraynonempty")
            || key
                .strip_prefix("utarg")
                .is_some_and(|s| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()))
        {
            valid = false;
        }
        if let Some(guard) = guarded_lookup(&part) {
            return guard;
        }
        if part.is("Binary") && part.str("operator") == Some("floorDivide") {
            if let Some(result) = floor_term(&part) {
                return result;
            }
            valid = false;
        }
        part
    });
    if !valid {
        return None;
    }
    let mut items =
        super::sqlite_array_inputs::track_text(body.node("body")?.clone())?.node_list("statements");
    let print = |value: &Node| {
        Node::new("Print")
            .with("newline", true)
            .with("value", value.clone())
    };
    let ret = items.pop()?;
    items.push(print(ret.node("value")?));
    // Keep the suffix in the else arm so an early return skips later lookups.
    for i in (0..items.len() - 1).rev() {
        let item = &items[i];
        if !item.is("If") || item.node("otherwise").is_some() {
            continue;
        }
        let arm = item.node("then")?.nodes("statements");
        if let [result] = arm.as_slice()
            && result.is("Return")
        {
            let branch = when(
                item.node("condition")?.clone(),
                vec![print(result.node("value")?)],
            );
            let tail = items.split_off(i + 1);
            items[i] = branch.with("otherwise", block(tail));
            returns -= 1;
        }
    }
    if returns == 1 {
        return Some(items);
    }
    if collision {
        return None;
    }
    lower_text_exits(items)
}

pub(super) fn lower_text_exits(items: Vec<Node>) -> Option<Vec<Node>> {
    let mut result = vec![declare(RETURNED, number(0.0))];
    let mut exits = 0;
    result.extend(loop_exits(items, false, &mut exits, RETURNED, None)?);
    Some(result)
}

pub(super) const RETURNED: &str = "utreturned";

// A local loop catches the outermost break before it reaches the caller.
pub(super) fn integer_exits(items: Vec<Node>, key: &str) -> Option<Vec<Node>> {
    let flag = format!("{key}done");
    let mut body = vec![declare(&flag, number(0.0))];
    body.extend(loop_exits(items, true, &mut 0, &flag, Some(key))?);
    body.push(Node::new("LoopControl").with("action", "break"));
    Some(vec![
        Node::new("While")
            .with("condition", Node::new("Boolean").with("value", true))
            .with("body", block(body)),
    ])
}

// Emit a result once and propagate the exit across each enclosing loop.
// At the call loop, continue advances its counter and resets the flag.
fn loop_exits(
    items: Vec<Node>,
    nested: bool,
    exits: &mut usize,
    flag: &str,
    target: Option<&str>,
) -> Option<Vec<Node>> {
    let jump =
        || Node::new("LoopControl").with("action", if nested { "break" } else { "continue" });
    let mut result = vec![];
    for mut item in items {
        match item.kind.as_str() {
            "Return" => {
                let value = item.node("value")?.clone();
                let emit = match target {
                    Some(key) => set(key, value),
                    None => Node::new("Print")
                        .with("newline", true)
                        .with("value", value),
                };
                result.extend([emit, set(flag, number(1.0)), jump()]);
                *exits += 1;
            }
            "If" => {
                let yes = loop_exits(
                    item.node("then")?.node_list("statements"),
                    nested,
                    exits,
                    flag,
                    target,
                )?;
                item = item.with("then", block(yes));
                if let Some(arm) = item.node("otherwise") {
                    let items = if arm.is("If") {
                        vec![arm.clone()]
                    } else {
                        arm.node_list("statements")
                    };
                    item = item.with(
                        "otherwise",
                        block(loop_exits(items, nested, exits, flag, target)?),
                    );
                }
                result.push(item);
            }
            "While" | "CountingLoop" => {
                let before = *exits;
                let body = loop_exits(
                    item.node("body")?.node_list("statements"),
                    true,
                    exits,
                    flag,
                    target,
                )?;
                result.push(item.with("body", block(body)));
                if *exits != before {
                    result.push(when(enabled(flag), vec![jump()]));
                }
            }
            _ => result.push(item),
        }
    }
    Some(result)
}

// Keep the predicate call in a branch so visit preserves early exits
// before selecting the wrapper's integer result for this row.
fn branch_body(function: &Node) -> Option<Vec<Node>> {
    let statements = function.node("body")?.nodes("statements");
    let [branch, fallback] = statements.as_slice() else {
        return None;
    };
    let arm = branch.node("then")?.nodes("statements");
    let [result] = arm.as_slice() else {
        return None;
    };
    let yes = result.node("value")?;
    let no = fallback.node("value")?;
    let test = branch.node("condition")?;
    let args = test.nodes("arguments");
    let params = function.nodes("parameters");
    if !branch.is("If")
        || branch.node("otherwise").is_some()
        || !result.is("Return")
        || !yes.is("Number")
        || !no.is("Number")
        || !test.is("Call")
        || args.len() != params.len()
    {
        return None;
    }
    for (param, arg) in params.iter().zip(args) {
        let id = param.str("name")?;
        if matches!(id, "utcall" | "utoutput")
            || id
                .strip_prefix("utarg")
                .is_some_and(|s| !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()))
            || !arg.is_name(id)
        {
            return None;
        }
    }
    Some(vec![
        declare("utoutput", no.clone()),
        when(test.clone(), vec![set("utoutput", yes.clone())]),
        Node::new("Print")
            .with("newline", true)
            .with("value", name("utoutput")),
    ])
}

// Transpose closed literal calls into argument vectors and execute the
// original body once per row with fresh copies of the parameters.
fn literal_calls(function: &Node, main: &Node, predicate: Option<&Node>) -> Option<Vec<Node>> {
    let params = function.nodes("parameters");
    if !(1..=16).contains(&params.len()) {
        return None;
    }
    let mut rows = Vec::new();
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Comment" | "Blank") {
            continue;
        }
        let call = item.node("value")?;
        let args = call.nodes("arguments");
        if rows.len() >= 1024
            || !item.is("Print")
            || !item.flag("newline")?
            || !call.is("Call")
            || call.str("callee")? != function.str("name")?
            || args.len() != params.len()
            || args
                .iter()
                .any(|v| !v.is("Number") || v.str("type") != Some("integer"))
        {
            return None;
        }
        rows.push(args);
    }
    if rows.is_empty() {
        return None;
    }
    let mut vectors = Vec::new();
    let mut body = Vec::new();
    // Dispatch small batches once per row to avoid carrying JSON vectors
    // through thousands of scalar transitions of a long counted loop.
    let scalar = rows.len() <= 4
        && params.len() * rows.len() <= 16
        && function.node("body")?.nodes("statements").iter().any(|v| {
            v.is("CountingLoop")
                && params.iter().enumerate().any(|(i, p)| {
                    p.str("name")
                        .is_some_and(|key| v.node("end").is_some_and(|end| end.is_name(key)))
                        && rows
                            .iter()
                            .any(|row| row[i].number("value").is_some_and(|n| n >= 1024.0))
                })
        });
    if scalar {
        for (i, row) in rows.iter().enumerate() {
            let write = if i == 0 { declare } else { set };
            let mut items = Vec::new();
            for (param, value) in params.iter().zip(row) {
                items.push(write(param.str("name")?, (*value).clone()));
            }
            if i == 0 {
                body = items;
            } else {
                body.push(when(
                    binary("equal", name("utcall"), number(i as f64)),
                    items,
                ));
            }
        }
    } else {
        for (i, param) in params.iter().enumerate() {
            let values = rows.iter().map(|row| row[i].clone()).collect();
            let value = column(values, &format!("utarg{i}"), &mut vectors)?;
            body.push(declare(param.str("name")?, value));
        }
    }
    body.extend(if predicate.is_some() {
        branch_body(function)?
    } else {
        text_body(function)?
    });
    vectors.push(
        Node::new("CountingLoop")
            .with("variable", "utcall")
            .with("start", number(0.0))
            .with("end", number(rows.len() as f64))
            .with("body", block(body)),
    );
    if let Some(predicate) = predicate {
        let rows = block(vectors);
        let helper = super::sqlite_range_helper::specialize(predicate, &rows)?;
        let isolated = bindings(&helper, &rows, false)?;
        let mut used = false;
        let expanded = visit(&rows, &isolated, &mut used, false, 0)?;
        return used.then(|| expanded.node_list("statements"));
    }
    Some(vectors)
}

pub(super) fn inline(program: &Node) -> Option<Vec<Node>> {
    let functions = program.nodes("functions");
    let main = program.node("main")?;
    if functions.is_empty()
        || functions.len() > 16
        || ["definitions", "imports", "mainParameters"]
            .iter()
            .any(|field| !program.nodes(field).is_empty())
        || !main.nodes("parameters").is_empty()
    {
        return None;
    }
    if functions.len() == 2
        && let Some(i) = functions
            .iter()
            .position(|f| f.str("returnType") == Some("text"))
    {
        let wrapper = functions[i];
        let leaf = functions[1 - i];
        integer_function(wrapper, true)?;
        integer_function(leaf, false)?;
        if wrapper.str("name")? == leaf.str("name")? {
            return None;
        }
        // Pure arithmetic calls inside loops stay under their original guards.
        let expanded = guarded_results(wrapper, leaf).or_else(|| {
            let body = direct_helpers(&[leaf], wrapper.node("body")?)?;
            Some(wrapper.clone().with("body", block(body)))
        })?;
        return literal_calls(&expanded, main, None);
    }
    if functions.len() == 2
        && let Some(predicate) = functions
            .iter()
            .find(|f| f.str("returnType") == Some("boolean"))
    {
        let wrapper = functions
            .iter()
            .find(|f| f.str("returnType") == Some("integer"))?;
        integer_function(predicate, true)?;
        integer_function(wrapper, false)?;
        if predicate.str("name")? == wrapper.str("name")? {
            return None;
        }
        return literal_calls(wrapper, main, Some(predicate));
    }
    for function in &functions {
        integer_function(function, functions.len() == 1)?;
    }
    if let [single] = functions.as_slice()
        && single.str("returnType") == Some("text")
    {
        return literal_calls(single, main, None);
    }
    // Prefer a compact recurrence for closed calls when available.
    if super::sqlite_recurrence::plans(program).is_some() {
        return None;
    }
    let mut scoped = false;
    let composed;
    let function = if let [single] = functions.as_slice() {
        let mut calls = 0;
        walk(main, |part| {
            if part.is("Call") && part.str("callee") == single.str("name") {
                calls += 1;
            }
        });
        if calls > 1 && single.str("returnType") == Some("integer") {
            if calls > 16
                || !single
                    .node("body")?
                    .nodes("statements")
                    .iter()
                    .any(|s| s.is("If"))
            {
                // Loops and early returns cannot be substituted as expressions.
                // Closed print calls can still share one body across all rows.
                return direct_helpers(&functions, main)
                    .or_else(|| literal_calls(single, main, None));
            }
            scoped = true;
            *single
        } else {
            composed = super::sqlite_range_helper::specialize(single, main)?;
            &composed
        }
    } else {
        let Some(root) = compose(&functions, main) else {
            return direct_helpers(&functions, main).or_else(|| integer_batches(&functions, main));
        };
        composed = root;
        &composed
    };
    let isolated = bindings(function, main, false)?;
    let mut used = false;
    let body = visit(main, &isolated, &mut used, scoped, 0)?;
    let mut rows = body.node_list("statements");
    if scoped {
        rows.insert(0, declare("utresult", number(0.0)));
    }
    used.then_some(rows)
}
