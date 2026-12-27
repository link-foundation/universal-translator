//! Lower a nested call followed by a tail call to checked SQLite vector
//! operations. The flow planner validates every index and arithmetic result.
use super::{Node, Value, binary, block, name, number, walk};
use std::collections::BTreeSet;

const DEPTH: &str = "utframedepth";
const READY: &str = "utframeready";
const ROW: &str = "utframerow";

fn stack(i: usize) -> String {
    format!("utframestack{i}")
}
fn next(i: usize) -> String {
    format!("utframenext{i}")
}
fn input(i: usize) -> String {
    format!("utframeinput{i}")
}

fn at(key: &str, i: &str) -> Node {
    Node::new("Index")
        .with("array", name(key))
        .with("index", name(i))
}
fn assign(key: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", key)
        .with("operator", "=")
        .with("value", value)
}
fn variable(key: &str, ty: &str, value: Node) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", ty)
        .with("value", value)
        .with("mutable", true)
}
fn branch(condition: Node, items: Vec<Node>) -> Node {
    Node::new("If")
        .with("condition", condition)
        .with("then", block(items))
}
fn jump(action: &str) -> Node {
    Node::new("LoopControl").with("action", action)
}

fn scalar(value: &Node, names: &[&str]) -> bool {
    let mut valid = true;
    walk(value, |v| {
        valid &= match v.kind.as_str() {
            "Binary" => v.str("type") != Some("real"),
            "Number" => v.str("type") == Some("integer"),
            "Name" => v.str("name").is_some_and(|key| names.contains(&key)),
            _ => false,
        }
    });
    valid
}

fn call<'a>(v: &'a Node, function: &Node, names: &[&str]) -> Option<Vec<&'a Node>> {
    let args = v.nodes("arguments");
    (v.is("Call")
        && v.str("callee")? == function.str("name")?
        && args.len() == function.nodes("parameters").len()
        && args.iter().all(|arg| scalar(arg, names)))
    .then_some(args)
}

fn columns(function: &Node, main: &Node, arity: usize) -> Option<Vec<Vec<Node>>> {
    let mut result = vec![Vec::new(); arity];
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        if !item.is("Print") || !item.flag("newline")? {
            return None;
        }
        for (i, arg) in call(item.node("value")?, function, &[])?
            .into_iter()
            .enumerate()
        {
            if !arg.is("Number") {
                return None;
            }
            result[i].push(arg.clone());
        }
    }
    (1..=64).contains(&result[0].len()).then_some(result)
}

// Evaluate all arguments before replacing any of the caller's bindings.
fn transfer(args: Vec<&Node>, keys: &[&str]) -> Vec<Node> {
    args.into_iter()
        .enumerate()
        .map(|(i, arg)| assign(&next(i), arg.clone()))
        .chain(
            keys.iter()
                .enumerate()
                .map(|(i, key)| assign(key, name(next(i)))),
        )
        .collect()
}

fn guard(item: &Node, keys: &[&str], result: &str) -> Option<Node> {
    let [exit]: [&Node; 1] = item.node("then")?.nodes("statements").try_into().ok()?;
    let condition = item.node("condition")?;
    let value = exit.node("value")?;
    if !item.is("If")
        || item.node("otherwise").is_some()
        || !exit.is("Return")
        || !scalar(condition, keys)
        || !scalar(value, keys)
    {
        return None;
    }
    Some(branch(
        condition.clone(),
        vec![
            assign(result, value.clone()),
            assign(READY, number(1.0)),
            jump("continue"),
        ],
    ))
}

fn transitions(function: &Node, keys: &[&str]) -> Option<Vec<Node>> {
    let items = function.node("body")?.nodes("statements");
    let [guards @ .., inner, tail] = items.as_slice() else {
        return None;
    };
    let result = inner.str("name")?;
    if guards.is_empty()
        || !inner.is("Declaration")
        || inner.str("type")? != "integer"
        || inner.flag("mutable") == Some(true)
        || keys.contains(&result)
        || result.starts_with("utframe")
        || !tail.is("Return")
    {
        return None;
    }
    let descend = call(inner.node("value")?, function, keys)?;
    let mut names = keys.to_vec();
    names.push(result);
    let resume = call(tail.node("value")?, function, &names)?;
    let mut unwind = vec![
        branch(
            binary("equal", name(DEPTH), number(0.0)),
            vec![jump("break")],
        ),
        assign(DEPTH, binary("subtract", name(DEPTH), number(1.0))),
    ];
    unwind.extend(
        keys.iter()
            .enumerate()
            .map(|(i, key)| assign(key, at(&stack(i), DEPTH))),
    );
    unwind.extend(transfer(resume, keys));
    unwind.push(assign(READY, number(0.0)));
    unwind.push(jump("continue"));
    let mut body = vec![branch(binary("equal", name(READY), number(1.0)), unwind)];
    for item in guards {
        body.push(guard(item, keys, result)?);
    }
    for (i, &key) in keys.iter().enumerate() {
        body.push(
            Node::new("IndexAssignment")
                .with("name", stack(i))
                .with("index", name(DEPTH))
                .with("value", name(key)),
        );
    }
    body.push(assign(DEPTH, binary("add", name(DEPTH), number(1.0))));
    body.extend(transfer(descend, keys));
    Some(vec![
        variable(result, "integer", number(0.0)),
        Node::new("While")
            .with(
                "condition",
                binary("greaterOrEqual", name(DEPTH), number(0.0)),
            )
            .with("body", block(body)),
        Node::new("Print")
            .with("value", name(result))
            .with("newline", true),
    ])
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    let main = program.node("main")?;
    let params = function.nodes("parameters");
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
        || !function.is("Function")
        || function.str("returnType")? != "integer"
        || !(1..=4).contains(&params.len())
        || params.iter().any(|p| p.str("type") != Some("integer"))
        || function
            .get("comments")
            .and_then(Value::as_list)
            .is_some_and(|v| !v.is_empty())
        || function.fields.keys().any(|key| {
            !matches!(
                key.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
    {
        return None;
    }
    let keys = params
        .into_iter()
        .map(|p| p.str("name"))
        .collect::<Option<Vec<_>>>()?;
    if keys.iter().any(|key| key.starts_with("utframe"))
        || keys.iter().collect::<BTreeSet<_>>().len() != keys.len()
    {
        return None;
    }
    let steps = transitions(function, &keys)?;
    let args = columns(function, main, keys.len())?;
    let count = args[0].len();
    let mut statements = vec![];
    let mut body = vec![];
    for (i, column) in args.into_iter().enumerate() {
        statements.push(variable(
            &input(i),
            "array",
            Node::new("ArrayLiteral").with("elements", column),
        ));
        body.push(variable(keys[i], "integer", at(&input(i), ROW)));
        body.push(variable(&next(i), "integer", number(0.0)));
        let array = Node::new("NewArray")
            .with("length", number(64.0))
            .with("fill", number(0.0));
        body.push(variable(&stack(i), "array", array).with("elementsAssigned", true));
    }
    body.push(variable(DEPTH, "integer", number(0.0)));
    body.push(variable(READY, "integer", number(0.0)));
    body.extend(steps);
    statements.push(
        Node::new("CountingLoop")
            .with("variable", ROW)
            .with("start", number(0.0))
            .with("end", number(count as f64))
            .with("body", block(body)),
    );
    Some(statements)
}
