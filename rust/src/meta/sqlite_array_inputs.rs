//! Reuse one loop body for closed calls with fresh writable integer arrays.
//! The checked SQLite flow planner still validates every read and update.
use super::{Node, Value, binary, block, name, number, rewrite, tree::MAX_SAFE_INTEGER, walk};
use std::collections::BTreeSet;

const ROW: &str = "utarrayrow";
const DATA: &str = "utarraydata";
const OFFSETS: &str = "utarrayoffsets";
const START: &str = "utarraystart";
const SIZE: &str = "utarraysize";
const CURSOR: &str = "utarraycursor";

fn at(key: &str, index: Node) -> Node {
    Node::new("Index")
        .with("array", name(key))
        .with("index", index)
}

fn declare(key: &str, ty: &str, value: Node) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", ty)
        .with("value", value)
        .with("mutable", false)
}

fn vector(key: &str, elements: Vec<Node>) -> Node {
    declare(
        key,
        "array",
        Node::new("ArrayLiteral").with("elements", elements),
    )
}

fn counted(key: &str, end: Node, items: Vec<Node>) -> Node {
    Node::new("CountingLoop")
        .with("variable", key)
        .with("start", number(0.0))
        .with("end", end)
        .with("body", block(items))
}

// The SQLite fill operation needs a positive length. Odd slots 2*i+1 in
// 2*n+1 cells preserve both bounds, including the empty input.
fn slot(value: Node) -> Node {
    binary("add", binary("multiply", value, number(2.0)), number(1.0))
}

fn integer(v: &Node) -> bool {
    v.is("Number")
        && v.str("type") == Some("integer")
        && v.number("value").is_some_and(|n| {
            n.fract() == 0.0 && n.abs() <= MAX_SAFE_INTEGER && n.to_bits() != (-0.0_f64).to_bits()
        })
}

fn inputs(main: &Node, function: &Node) -> Option<(Vec<Node>, Vec<Node>)> {
    let mut values = Vec::new();
    let mut starts = vec![number(0.0)];
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        let call = item.node("value")?;
        let [arg]: [&Node; 1] = call.nodes("arguments").try_into().ok()?;
        if !item.is("Print")
            || !item.flag("newline")?
            || !call.is("Call")
            || call.str("callee")? != function.str("name")?
            || !arg.is("ArrayLiteral")
            || arg.str("type")? != "array"
        {
            return None;
        }
        let elements = arg.nodes("elements");
        if starts.len() >= 64
            || values.len() + elements.len() > 64
            || !elements.iter().all(|v| integer(v))
        {
            return None;
        }
        values.extend(elements.into_iter().cloned());
        starts.push(number(values.len() as f64));
    }
    (starts.len() > 1).then_some((values, starts))
}

fn inspect(body: &Node, key: &str) -> Option<BTreeSet<String>> {
    let mut names = BTreeSet::from([key.to_owned()]);
    let mut lengths = BTreeSet::new();
    let mut writes = false;
    let mut valid = true;
    let mut count = 0;
    walk(body, |v| {
        count += 1;
        let id = v
            .str("name")
            .or_else(|| v.str("variable"))
            .unwrap_or_default();
        if count > 256 || id.starts_with("utarray") || v.is("Call") {
            valid = false;
        }
        if v.is("Declaration") || v.is("CountingLoop") {
            valid &= names.insert(id.to_owned());
        }
        if v.is("Assignment") && id == key {
            valid = false;
        }
        if v.is("IndexAssignment") && id == key {
            writes = true;
        }
        if v.is("Declaration")
            && v.flag("mutable") != Some(true)
            && let Some(value) = v.node("value").filter(|n| n.is("Length"))
            && value.node("array").and_then(|a| a.str("name")) == Some(key)
        {
            lengths.insert(id.to_owned());
        }
    });
    (valid && writes).then_some(lengths)
}

// Truncation agrees with floor for a nonnegative length and positive divisor.
fn length_division(v: &Node, lengths: &BTreeSet<String>) -> bool {
    v.is("Binary")
        && v.str("operator") == Some("floorDivide")
        && v.node("left")
            .filter(|left| left.is("Name"))
            .and_then(|left| left.str("name"))
            .is_some_and(|id| id == SIZE || lengths.contains(id))
        && v.node("right")
            .is_some_and(|r| integer(r) && r.number("value").is_some_and(|n| n > 0.0))
}

fn body_of(body: &Node, key: &str) -> Option<Vec<Node>> {
    let lengths = inspect(body, key)?;
    let mut items = body.node_list("statements");
    let last = items.pop().filter(|n| n.is("Return"))?;
    items.push(
        Node::new("Print")
            .with("value", last.node("value")?.clone())
            .with("newline", true),
    );
    let rewritten = rewrite(block(items), |v| {
        let input = v.node("array").and_then(|a| a.str("name")) == Some(key);
        if v.is("Length") && input {
            return name(SIZE);
        }
        if ((v.is("Index") && input) || (v.is("IndexAssignment") && v.str("name") == Some(key)))
            && let Some(index) = v.node("index").cloned()
        {
            return v.with("index", slot(index));
        }
        if length_division(&v, &lengths) {
            return v.with("operator", "divide");
        }
        // Preserve the short circuit if the first guard protects an indexed read.
        if v.is("If")
            && v.node("otherwise").is_none()
            && let Some(test) = v
                .node("condition")
                .filter(|n| n.str("operator") == Some("and"))
            && let (Some(left), Some(right), Some(yes)) =
                (test.node("left"), test.node("right"), v.node("then"))
        {
            let inner = Node::new("If")
                .with("condition", right.clone())
                .with("then", yes.clone());
            return Node::new("If")
                .with("condition", left.clone())
                .with("then", block(vec![inner]));
        }
        v
    });
    Some(rewritten.node_list("statements"))
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    let [param]: [&Node; 1] = function.nodes("parameters").try_into().ok()?;
    let key = param.str("name")?;
    let main = program.node("main")?;
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
        || !function.is("Function")
        || !matches!(function.str("returnType")?, "text" | "integer")
        || param.str("type")? != "array"
        || key.starts_with("utarray")
        || function
            .get("comments")
            .and_then(Value::as_list)
            .is_some_and(|items| !items.is_empty())
        || function.fields.keys().any(|field| {
            !matches!(
                field.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
    {
        return None;
    }
    let (values, starts) = inputs(main, function)?;
    let count = starts.len() - 1;
    let end = at(OFFSETS, binary("add", name(ROW), number(1.0)));
    let array = Node::new("NewArray")
        .with("length", slot(name(SIZE)))
        .with("fill", number(0.0));
    let copy = Node::new("IndexAssignment")
        .with("name", key)
        .with("index", slot(name(CURSOR)))
        .with("value", at(DATA, binary("add", name(START), name(CURSOR))));
    let mut inner = vec![
        declare(START, "integer", at(OFFSETS, name(ROW))),
        declare(SIZE, "integer", binary("subtract", end, name(START))),
        declare(key, "array", array).with("elementsAssigned", true),
        counted(CURSOR, name(SIZE), vec![copy]),
    ];
    inner.extend(body_of(function.node("body")?, key)?);
    Some(vec![
        vector(DATA, values),
        vector(OFFSETS, starts),
        counted(ROW, number(count as f64), inner),
    ])
}
