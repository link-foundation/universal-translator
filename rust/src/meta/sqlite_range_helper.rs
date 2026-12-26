//! Specialize a predicate used directly as a test, or unwind a countdown
//! recurrence bottom up, preserving the order of arithmetic.
use super::{
    Node, binary, block, name, number, rewrite,
    sqlite_helper::{declare, set},
    sqlite_recurrence::integer_literal,
    walk,
};

fn predicate(function: &Node) -> Option<Node> {
    let body = rewrite(function.node("body")?.clone(), |part| {
        if part.is("Return")
            && let Some(value) = part
                .node("value")
                .filter(|v| v.is("Boolean"))
                .and_then(|v| v.flag("value"))
        {
            return part.with("value", number(if value { 1.0 } else { 0.0 }));
        }
        part
    });
    let mut statements = body.node_list("statements");
    let result = statements.last()?.node("value")?;
    if result.is("Binary") {
        let branch = Node::new("If").with("condition", result.clone()).with(
            "then",
            block(vec![Node::new("Return").with("value", number(1.0))]),
        );
        statements.pop();
        statements.push(branch);
        statements.push(Node::new("Return").with("value", number(0.0)));
    }
    Some(function.clone().with("body", block(statements)))
}
fn literal(n: &Node) -> Option<f64> {
    integer_literal(n).filter(|v| *v != 0.0 || v.is_sign_positive())
}
fn counted_call(main: &Node, id: &str) -> Option<()> {
    let items = main.nodes("statements");
    let [item] = items.as_slice() else {
        return None;
    };
    let body = item.node("body")?.nodes("statements");
    if !item.is("CountingLoop")
        || item.fields.contains_key("step")
        || literal(item.node("start")?)? < 0.0
        || literal(item.node("end")?)? > 512.0
        || body.len() != 1
        || !body[0].is("Print")
    {
        return None;
    }
    let counter = item.str("variable")?;
    let mut calls = 0;
    walk(body[0], |part| {
        if part.is("Call")
            && part.str("callee") == Some(id)
            && matches!(part.nodes("arguments").as_slice(),[arg] if arg.is_name(counter))
        {
            calls += 1;
        }
    });
    (calls == 1).then_some(())
}
fn fold(function: &Node, main: &Node) -> Option<Node> {
    let params = function.nodes("parameters");
    let [param] = params.as_slice() else {
        return None;
    };
    let key = param.str("name")?;
    let id = function.str("name")?;
    if key.is_empty() || key == id || matches!(key, "utcursor" | "utacc") {
        return None;
    }
    counted_call(main, id)?;
    let items = function.node("body")?.nodes("statements");
    let [base, recursive] = items.as_slice() else {
        return None;
    };
    let test = base.node("condition")?;
    let initial = base.node("then")?.nodes("statements");
    let [first] = initial.as_slice() else {
        return None;
    };
    let limit = test.node("right")?;
    let seed = first.node("value")?;
    if !base.is("If")
        || base.node("otherwise").is_some()
        || !test.is("Binary")
        || test.str("operator")? != "lessOrEqual"
        || !test.node("left")?.is_name(key)
        || literal(limit)? < 0.0
        || !first.is("Return")
    {
        return None;
    }
    literal(seed)?;
    let result = recursive.node("value")?;
    let op = result.str("operator")?;
    let call = result.node("right")?;
    let args = call.nodes("arguments");
    let [arg] = args.as_slice() else {
        return None;
    };
    if !result.is("Binary")
        || !matches!(op, "multiply" | "add" | "subtract")
        || !result.node("left")?.is_name(key)
        || !call.is("Call")
        || call.str("callee")? != id
        || !arg.is("Binary")
        || arg.str("operator")? != "subtract"
        || !arg.node("left")?.is_name(key)
        || literal(arg.node("right")?)? != 1.0
    {
        return None;
    }
    Some(
        function.clone().with(
            "body",
            block(vec![
                declare("utcursor", limit.clone()),
                declare("utacc", seed.clone()),
                Node::new("While")
                    .with("condition", binary("less", name("utcursor"), name(key)))
                    .with(
                        "body",
                        block(vec![
                            set("utcursor", binary("add", name("utcursor"), number(1.0))),
                            set("utacc", binary(op, name("utcursor"), name("utacc"))),
                        ]),
                    ),
                Node::new("Return").with("value", name("utacc")),
            ]),
        ),
    )
}
pub(super) fn specialize(function: &Node, main: &Node) -> Option<Node> {
    if function.str("returnType") == Some("boolean") {
        predicate(function)
    } else {
        Some(fold(function, main).unwrap_or_else(|| function.clone()))
    }
}
