//! Keep boolean bindings as 0 or 1 and execute each branch in SQLite.
use super::{
    Node, Value, binary, block, name, number, sqlite_helper::declare,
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
