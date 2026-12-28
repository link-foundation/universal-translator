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

fn guard(item: &Node, keys: &[&str], result: &str, flag: &str, state: f64) -> Option<Node> {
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
            assign(flag, number(state)),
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
        body.push(guard(item, keys, result, READY, 1.0)?);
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

fn parameters(function: &Node) -> Option<Vec<&str>> {
    let params = function.nodes("parameters");
    if !function.is("Function")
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
    Some(keys)
}
pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let main = program.node("main")?;
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
    {
        return None;
    }
    let functions = program.nodes("functions");
    if functions.len() > 1 {
        return dispatch(&functions, main);
    }
    let function = *functions.first()?;
    let keys = parameters(function)?;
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

// One register carries both the current argument and the previous result.
// Continuations store a function or arithmetic instruction and its argument.
const PC: &str = "utframepc";
const VALUE: &str = "utframevalue";
const SAVED: &str = "utframesaved";

fn instruction(i: usize, steps: Vec<Node>) -> Node {
    branch(binary("equal", name(PC), number(i as f64)), steps)
}
fn push(steps: &mut Vec<Node>, id: usize) {
    for (i, value) in [number(id as f64), name(VALUE)].into_iter().enumerate() {
        steps.push(
            Node::new("IndexAssignment")
                .with("name", stack(i))
                .with("index", name(DEPTH))
                .with("value", value),
        );
    }
    steps.push(assign(DEPTH, binary("add", name(DEPTH), number(1.0))));
}

fn target<'a>(ids: &[&str], expr: &'a Node) -> Option<(usize, &'a Node)> {
    if !expr.is("Call") {
        return None;
    }
    let callee = expr.str("callee")?;
    let [arg]: [&Node; 1] = expr.nodes("arguments").try_into().ok()?;
    Some((ids.iter().position(|s| *s == callee)? + 1, arg))
}
fn bind(expr: Node, key: &str, register: &str) -> Node {
    super::rewrite(expr, |v| {
        if v.is("Name") && v.str("name") == Some(key) {
            name(register)
        } else {
            v
        }
    })
}

fn dispatch_function(
    function: &Node,
    ids: &[&str],
    id: usize,
    body: &mut Vec<Node>,
) -> Option<Node> {
    let [key]: [&str; 1] = parameters(function)?.try_into().ok()?;
    let items = function.node("body")?.nodes("statements");
    let (tail, guards) = items.split_last()?;
    if guards.is_empty() || !tail.is("Return") {
        return None;
    }
    let mut steps = vec![];
    for item in guards {
        steps.push(bind(guard(item, &[key], VALUE, PC, 0.0)?, key, VALUE));
    }
    let mut expr = tail.node("value")?;
    if expr.is("Binary") {
        let left = expr.node("left")?;
        let right = expr.node("right")?;
        let lhs = scalar(left, &[key]);
        let operand = if lhs { left } else { right };
        if !scalar(operand, &[key])
            || !matches!(expr.str("operator")?, "add" | "subtract" | "multiply")
            || expr.str("type") == Some("real")
        {
            return None;
        }
        let combine = expr
            .clone()
            .with(
                if lhs { "left" } else { "right" },
                bind(operand.clone(), key, SAVED),
            )
            .with(if lhs { "right" } else { "left" }, name(VALUE));
        body.push(instruction(
            ids.len() + id,
            vec![
                assign(VALUE, combine),
                assign(PC, number(0.0)),
                jump("continue"),
            ],
        ));
        push(&mut steps, ids.len() + id);
        expr = if lhs { right } else { left };
    }
    loop {
        let (callee, arg) = target(ids, expr)?;
        if arg.is("Call") {
            push(&mut steps, callee);
            expr = arg;
            continue;
        }
        if !scalar(arg, &[key]) {
            return None;
        }
        steps.push(assign(VALUE, bind(arg.clone(), key, VALUE)));
        steps.push(assign(PC, number(callee as f64)));
        steps.push(jump("continue"));
        return Some(instruction(id, steps));
    }
}

fn dispatch(functions: &[&Node], main: &Node) -> Option<Vec<Node>> {
    if functions.len() > 4 {
        return None;
    }
    let ids = functions
        .iter()
        .map(|f| f.str("name"))
        .collect::<Option<Vec<_>>>()?;
    if ids.iter().collect::<BTreeSet<_>>().len() != ids.len() {
        return None;
    }
    let mut columns = [vec![], vec![]];
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        if !item.is("Print") || !item.flag("newline")? {
            return None;
        }
        let (id, arg) = target(&ids, item.node("value")?)?;
        if !arg.is("Number") || arg.str("type")? != "integer" {
            return None;
        }
        columns[0].push(number(id as f64));
        columns[1].push(arg.clone());
    }
    let count = columns[0].len();
    if !(1..=64).contains(&count) {
        return None;
    }
    let mut body = vec![instruction(
        0,
        vec![
            branch(
                binary("equal", name(DEPTH), number(0.0)),
                vec![jump("break")],
            ),
            assign(DEPTH, binary("subtract", name(DEPTH), number(1.0))),
            assign(PC, at(&stack(0), DEPTH)),
            assign(SAVED, at(&stack(1), DEPTH)),
        ],
    )];
    for (i, function) in functions.iter().enumerate() {
        let step = dispatch_function(function, &ids, i + 1, &mut body)?;
        body.push(step);
    }
    let mut statements = vec![];
    let mut run = vec![
        variable(PC, "integer", at(&input(0), ROW)),
        variable(VALUE, "integer", at(&input(1), ROW)),
        variable(SAVED, "integer", number(0.0)),
        variable(DEPTH, "integer", number(0.0)),
    ];
    for (i, column) in columns.into_iter().enumerate() {
        statements.push(variable(
            &input(i),
            "array",
            Node::new("ArrayLiteral").with("elements", column),
        ));
        let array = Node::new("NewArray")
            .with("length", number(64.0))
            .with("fill", number(0.0));
        run.push(variable(&stack(i), "array", array).with("elementsAssigned", true));
    }
    run.push(
        Node::new("While")
            .with(
                "condition",
                binary("greaterOrEqual", name(DEPTH), number(0.0)),
            )
            .with("body", block(body)),
    );
    run.push(
        Node::new("Print")
            .with("value", name(VALUE))
            .with("newline", true),
    );
    statements.push(
        Node::new("CountingLoop")
            .with("variable", ROW)
            .with("start", number(0.0))
            .with("end", number(count as f64))
            .with("body", block(run)),
    );
    Some(statements)
}
