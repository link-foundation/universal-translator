//! Keep boolean bindings as 0 or 1 and execute each branch in SQLite.
use super::{
    Node, Value, binary, block, name, number,
    sqlite_helper::{declare, set},
    sqlite_recurrence::integer_literal,
};
use std::collections::BTreeMap;

type Flags = BTreeMap<String, Node>;

fn flag(expr: &Node, scope: &Flags) -> Option<Node> {
    match expr.kind.as_str() {
        "Boolean" => Some(number(if expr.flag("value")? { 1.0 } else { 0.0 })),
        "Name" => scope.get(expr.str("name")?).cloned(),
        "Unary" if expr.str("operator")? == "not" => Some(binary(
            "subtract",
            number(1.0),
            flag(expr.node("operand")?, scope)?,
        )),
        _ => None,
    }
}

fn outputs(items: &[&Node], scope: &Flags) -> Option<Node> {
    let (first, tail) = items.split_first()?;
    if first.is("Return") && tail.is_empty() {
        let value = first.node("value")?;
        let n = integer_literal(value)?;
        if value.str("type")? != "integer" || (n == 0.0 && n.is_sign_negative()) {
            return None;
        }
        return Some(
            Node::new("Print")
                .with("value", value.clone())
                .with("newline", true),
        );
    }
    if !first.is("If") {
        return None;
    }
    let left = flag(first.node("condition")?, scope)?;
    let yes = outputs(&first.node("then")?.nodes("statements"), scope)?;
    let no = match first.node("otherwise") {
        Some(arm) if arm.is("Block") && tail.is_empty() => {
            outputs(&arm.nodes("statements"), scope)?
        }
        None => outputs(tail, scope)?,
        _ => return None,
    };
    Some(
        Node::new("If")
            .with("condition", binary("equal", left, number(1.0)))
            .with("then", block(vec![yes]))
            .with("otherwise", block(vec![no])),
    )
}

fn populated(n: &Node, key: &str) -> bool {
    n.get(key)
        .and_then(Value::as_list)
        .is_some_and(|v| !v.is_empty())
}

pub(super) fn boolean_calls(program: &Node) -> Option<Node> {
    if program
        .nodes("functions")
        .iter()
        .any(|f| f.str("returnType") == Some("nothing"))
    {
        return boolean_procedures(program);
    }
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    let main = program.node("main")?;
    let params = function.nodes("parameters");
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !function.is("Function")
        || populated(function, "comments")
        || populated(function, "annotations")
        || function.str("returnType")? != "integer"
        || params.is_empty()
        || params
            .iter()
            .any(|p| p.str("type") != Some("boolean") || populated(p, "annotations"))
    {
        return None;
    }
    let body = function.node("body")?;
    let mut size = 0;
    super::walk(body, |_| size += 1);
    let items = main.nodes("statements");
    if size > 128 || items.len() > 128 {
        return None;
    }
    let mut scope = Flags::new();
    let mut statements = Vec::new();
    let mut called = false;
    for item in items {
        if item.is("Declaration")
            && !item.flag("mutable").unwrap_or(false)
            && item.str("type")? == "boolean"
        {
            let id = item.str("name")?;
            if scope.contains_key(id) || id == function.str("name")? {
                return None;
            }
            let value = flag(item.node("value")?, &scope)?;
            let key = format!("utflag{}", scope.len());
            statements.push(declare(&key, value));
            scope.insert(id.to_string(), name(key));
            continue;
        }
        let call = item.node("value")?;
        let args = call.nodes("arguments");
        if !item.is("Print")
            || !item.flag("newline")?
            || !call.is("Call")
            || call.str("callee")? != function.str("name")?
            || args.len() != params.len()
        {
            return None;
        }
        let mut local = Flags::new();
        for (param, arg) in params.iter().zip(args) {
            if local
                .insert(param.str("name")?.to_string(), flag(arg, &scope)?)
                .is_some()
            {
                return None;
            }
        }
        statements.push(outputs(&body.nodes("statements"), &local)?);
        called = true;
    }
    called.then(|| {
        program
            .clone()
            .with("functions", Vec::<Node>::new())
            .with("main", main.clone().with("statements", statements))
    })
}

type Functions<'a> = BTreeMap<&'a str, &'a Node>;

fn bind_call<'a>(
    call: &Node,
    functions: &Functions<'a>,
    scope: &Flags,
    result: &str,
) -> Option<(Vec<&'a Node>, Flags)> {
    let function = functions.get(call.str("callee")?)?;
    let params = function.nodes("parameters");
    let args = call.nodes("arguments");
    if !call.is("Call") || function.str("returnType")? != result || params.len() != args.len() {
        return None;
    }
    let mut local = Flags::new();
    for (param, arg) in params.iter().zip(args) {
        let id = param.str("name")?;
        if functions.contains_key(id) || local.insert(id.into(), flag(arg, scope)?).is_some() {
            return None;
        }
    }
    Some((function.node("body")?.nodes("statements"), local))
}

fn literal_print(item: &Node) -> bool {
    item.is("Print")
        && item.flag("newline") == Some(true)
        && item.node("value").is_some_and(|v| {
            v.is("Text")
                || (v.str("type") == Some("integer")
                    && integer_literal(v).is_some_and(|n| n != 0.0 || !n.is_sign_negative()))
        })
}

// Only evaluate the right predicate (including its prints) if the left
// result requires it. Both arms write the same private integer flag.
fn assign_flag(
    key: &str,
    expr: &Node,
    functions: &Functions,
    scope: &Flags,
    depth: usize,
) -> Option<Vec<Node>> {
    if depth > 16 {
        return None;
    }
    if expr.is("Binary") {
        let bit = match expr.str("operator")? {
            "and" => 1.0,
            "or" => 0.0,
            _ => return None,
        };
        let mut left = assign_flag(key, expr.node("left")?, functions, scope, depth + 1)?;
        let right = assign_flag(key, expr.node("right")?, functions, scope, depth + 1)?;
        left.push(
            Node::new("If")
                .with("condition", binary("equal", name(key), number(bit)))
                .with("then", block(right)),
        );
        return Some(left);
    }
    let mut steps = Vec::new();
    let value = if expr.is("Call") {
        let (body, local) = bind_call(expr, functions, scope, "boolean")?;
        let (result, prints) = body.split_last()?;
        if !result.is("Return") || !prints.iter().copied().all(literal_print) {
            return None;
        }
        steps.extend(prints.iter().copied().cloned());
        flag(result.node("value")?, &local)?
    } else {
        flag(expr, scope)?
    };
    steps.push(set(key, value));
    Some(steps)
}

fn boolean_branch(item: &Node, scope: &Flags) -> Option<Node> {
    let left = flag(item.node("condition")?, scope)?;
    if !item
        .node("then")?
        .nodes("statements")
        .iter()
        .copied()
        .all(literal_print)
        || item.node("otherwise").is_some_and(|arm| {
            !arm.is("Block") || !arm.nodes("statements").into_iter().all(literal_print)
        })
    {
        return None;
    }
    Some(
        item.clone()
            .with("condition", binary("equal", left, number(1.0))),
    )
}

fn boolean_procedures(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    if !program.texts("imports").is_empty() || !program.nodes("definitions").is_empty() {
        return None;
    }
    let mut functions = Functions::new();
    for f in program.nodes("functions") {
        if !f.is("Function")
            || populated(f, "comments")
            || populated(f, "annotations")
            || !matches!(f.str("returnType")?, "nothing" | "boolean")
            || f.nodes("parameters")
                .iter()
                .any(|p| p.str("type") != Some("boolean") || populated(p, "annotations"))
            || functions.insert(f.str("name")?, f).is_some()
        {
            return None;
        }
    }
    let mut size = 0;
    super::walk(program, |_| size += 1);
    if size > 512 {
        return None;
    }
    let mut statements = Vec::new();
    let mut count = 0;
    let mut budget = 1024;
    for action in main.nodes("statements") {
        if !action.is("Evaluate") {
            return None;
        }
        let (body, mut scope) = bind_call(
            action.node("expression")?,
            &functions,
            &Flags::new(),
            "nothing",
        )?;
        for item in body {
            let start = statements.len();
            if item.is("Declaration")
                && item.str("type")? == "boolean"
                && !item.flag("mutable").unwrap_or(false)
            {
                let id = item.str("name")?;
                if scope.contains_key(id) || functions.contains_key(id) {
                    return None;
                }
                let key = format!("utflag{count}");
                count += 1;
                statements.push(declare(&key, number(0.0)));
                statements.extend(assign_flag(
                    &key,
                    item.node("value")?,
                    &functions,
                    &scope,
                    0,
                )?);
                scope.insert(id.into(), name(key));
            } else if item.is("If") {
                statements.push(boolean_branch(item, &scope)?);
            } else {
                return None;
            }
            budget -= 1;
            for step in &statements[start..] {
                super::walk(step, |_| budget -= 1);
            }
            if budget < 0 {
                return None;
            }
        }
    }
    (count > 0).then(|| {
        program
            .clone()
            .with("functions", Vec::<Node>::new())
            .with("main", main.clone().with("statements", statements))
    })
}
