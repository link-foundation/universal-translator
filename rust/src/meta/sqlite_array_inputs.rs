//! Reuse one loop body for closed calls with fresh writable integer arrays.
//! The checked SQLite flow planner still validates every read and update.
use super::{Node, Value, binary, block, name, number, rewrite, tree::MAX_SAFE_INTEGER, walk};
use std::collections::{BTreeMap, BTreeSet};

const SCALARS: &str = "utarrayscalars";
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

struct Inputs {
    values: Vec<Node>,
    starts: Vec<Node>,
    args: Vec<Node>,
}
fn inputs(main: &Node, function: &Node, index: usize) -> Option<Inputs> {
    let params = function.nodes("parameters");
    let arity = params.len();
    let mut args = Vec::new();
    let mut values = Vec::new();
    let mut starts = vec![number(0.0)];
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        let call = item.node("value")?;
        let arguments = call.nodes("arguments");
        if arguments.len() != arity {
            return None;
        }
        if arity == 2 && params[1 - index].str("type")? == "integer" {
            let scalar = arguments[1 - index];
            if !integer(scalar) {
                return None;
            }
            args.push(scalar.clone());
        }
        let arg = arguments[index];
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
    (starts.len() > 1).then_some(Inputs {
        values,
        starts,
        args,
    })
}

fn inspect(body: &Node, key: &str, other: Option<&str>, pair: bool) -> Option<BTreeSet<String>> {
    let mut names = BTreeSet::from([key.to_owned()]);
    names.extend(other.map(str::to_owned));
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
        if count > 256 || id.starts_with("utarray") || v.is("Call") || v.is("ForEach") {
            valid = false;
        }
        if v.is("Declaration") || v.is("CountingLoop") {
            valid &= names.insert(id.to_owned());
        }
        if v.is("Assignment")
            && (id == key
                || (pair && Some(id) == other)
                || v.node("value")
                    .is_some_and(|n| n.is("NewArray") || n.is("ArrayLiteral")))
        {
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
    (valid && (writes || other.is_some())).then_some(lengths)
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

type Helpers<'a> = BTreeMap<&'a str, &'a Node>;

// Inline only read-only arguments. Reject capture of caller bindings and
// leave duplicate locals for inspect to reject after expansion.
fn substitute(function: &Node, call: &Node) -> Option<Vec<Node>> {
    let args = call.nodes("arguments");
    let params = function.nodes("parameters");
    if args.len() != params.len() {
        return None;
    }
    let mut bindings = BTreeMap::new();
    for (param, arg) in params.into_iter().zip(args) {
        if !arg.is("Name")
            || param.str("type")? != arg.str("type")?
            || bindings.insert(param.str("name")?, arg).is_some()
        {
            return None;
        }
    }
    let body = function.node("body")?;
    let mut locals = BTreeSet::new();
    let mut valid = true;
    walk(body, |v| {
        if (v.is("Declaration") || v.is("CountingLoop"))
            && let Some(key) = v.str("name").or_else(|| v.str("variable"))
        {
            locals.insert(key.to_owned());
        }
        if matches!(v.kind.as_str(), "Call" | "IndexAssignment" | "Print")
            || (v.is("Assignment") && v.str("name").is_some_and(|key| bindings.contains_key(key)))
        {
            valid = false;
        }
    });
    walk(body, |v| {
        if (v.is("Name") || v.is("Assignment"))
            && let Some(key) = v.str("name")
            && !bindings.contains_key(key)
            && !locals.contains(key)
        {
            valid = false;
        }
    });
    if !valid
        || bindings.iter().any(|(key, arg)| {
            locals.contains(*key) || arg.str("name").is_some_and(|id| locals.contains(id))
        })
    {
        return None;
    }
    Some(
        rewrite(body.clone(), |v| {
            if v.is("Name")
                && let Some(arg) = v.str("name").and_then(|k| bindings.get(k))
            {
                return (**arg).clone();
            }
            v
        })
        .node_list("statements"),
    )
}

// A constant fallback can be initialized before the final counted loop.
// An early return overrides that result and immediately exits the loop.
fn expand(item: &Node, helpers: &Helpers<'_>) -> Option<Vec<Node>> {
    if !item.is("Declaration") {
        return None;
    }
    let key = item.str("name")?;
    let call = item.node("value").filter(|v| v.is("Call"))?;
    let mut body = substitute(helpers.get(call.str("callee")?)?, call)?;
    let last = body.pop().filter(|v| v.is("Return"))?;
    let value = last.node("value")?;
    let result = item.clone().with("value", value.clone());
    if body.is_empty() {
        return Some(vec![result]);
    }
    let counted = body.pop().filter(|v| v.is("CountingLoop"))?;
    if !integer(value)
        || !body.iter().all(|v| v.is("Declaration"))
        || call
            .nodes("arguments")
            .iter()
            .any(|a| a.str("name") == Some(key))
    {
        return None;
    }
    let mut nested = false;
    walk(counted.node("body")?, |v| {
        nested |= v.is("While") || v.is("CountingLoop")
    });
    if nested {
        return None;
    }
    body.push(result.with("mutable", true));
    body.push(rewrite(counted, |v| {
        if !v.is("Block") {
            return v;
        }
        let mut statements = Vec::new();
        for s in v.node_list("statements") {
            if s.is("Return")
                && let Some(value) = s.node("value")
            {
                statements.push(
                    Node::new("Assignment")
                        .with("name", key)
                        .with("operator", "=")
                        .with("value", value.clone()),
                );
                statements.push(Node::new("LoopControl").with("action", "break"));
            } else {
                statements.push(s);
            }
        }
        block(statements)
    }));
    Some(body)
}

fn body_of(
    body: &Node,
    key: &str,
    other: Option<&str>,
    pair: bool,
    helpers: &Helpers<'_>,
) -> Option<Vec<Node>> {
    let mut count = 0;
    walk(body, |_| count += 1);
    for helper in helpers.values() {
        walk(helper, |_| count += 1);
    }
    if count > 512 {
        return None;
    }
    let body = rewrite(body.clone(), |v| {
        if !v.is("Block") {
            return v;
        }
        block(
            v.node_list("statements")
                .into_iter()
                .flat_map(|s| expand(&s, helpers).unwrap_or_else(|| vec![s]))
                .collect(),
        )
    });
    let lengths = inspect(&body, key, other, pair)?;
    let mut padded = BTreeSet::new();
    if pair {
        padded.insert(other?.to_owned());
    }
    walk(&body, |v| {
        if v.is("Declaration")
            && v.node("value").is_some_and(|a| a.is("NewArray"))
            && let Some(id) = v.str("name")
        {
            padded.insert(id.to_owned());
        }
    });
    let mut items = body.node_list("statements");
    let last = items.pop().filter(|n| n.is("Return"))?;
    items.push(
        Node::new("Print")
            .with("value", last.node("value")?.clone())
            .with("newline", true),
    );
    let rewritten = rewrite(block(items), |v| {
        let array = v.node("array").and_then(|a| a.str("name"));
        if v.is("NewArray")
            && let Some(length) = v.node("length").cloned()
        {
            return v.with("length", slot(length));
        }
        if v.is("Length") && array.is_some_and(|id| padded.contains(id)) {
            return binary("divide", binary("subtract", v, number(1.0)), number(2.0));
        }
        // Test the right operand only when the left guard holds.
        if v.is("While")
            && let Some(test) = v
                .node("condition")
                .filter(|t| t.str("operator") == Some("and"))
            && let (Some(left), Some(right), Some(body)) = (
                test.node("left").cloned(),
                test.node("right"),
                v.node("body"),
            )
        {
            let guard = Node::new("If")
                .with("condition", right.clone())
                .with("then", body.clone())
                .with(
                    "otherwise",
                    block(vec![Node::new("LoopControl").with("action", "break")]),
                );
            return v.with("condition", left).with("body", block(vec![guard]));
        }
        let encoded = |id: &str| id == key || padded.contains(id);
        if v.is("Length") && array == Some(key) {
            return name(SIZE);
        }
        if ((v.is("Index") && array.is_some_and(encoded))
            || (v.is("IndexAssignment") && v.str("name").is_some_and(encoded)))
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

fn supported(function: &Node) -> bool {
    function.is("Function")
        && function
            .get("comments")
            .and_then(Value::as_list)
            .is_none_or(|items| items.is_empty())
        && function.fields.keys().all(|field| {
            matches!(
                field.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let main = program.node("main")?;
    let id = main
        .nodes("statements")
        .into_iter()
        .find(|s| s.is("Print"))?
        .node("value")?
        .str("callee")?;
    let mut helpers = Helpers::new();
    for f in program.nodes("functions") {
        if !supported(f) || helpers.insert(f.str("name")?, f).is_some() {
            return None;
        }
    }
    let function = helpers.remove(id)?;
    let params = function.nodes("parameters");
    let (index, other) = match params.as_slice() {
        [_] => (0, None),
        [first, second]
            if first.str("type") == Some("integer") && second.str("type") == Some("array") =>
        {
            (1, Some(first.str("name")?))
        }
        [_, second] if matches!(second.str("type")?, "integer" | "array") => {
            (0, Some(second.str("name")?))
        }
        _ => return None,
    };
    let key = params[index].str("name")?;
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
        || !matches!(function.str("returnType")?, "text" | "integer")
        || params[index].str("type")? != "array"
        || key.starts_with("utarray")
        || other.is_some_and(|s| s == key || s.starts_with("utarray"))
        || helpers
            .values()
            .any(|f| f.str("returnType") != Some("integer"))
    {
        return None;
    }
    let Inputs {
        values,
        starts,
        args,
    } = inputs(main, function, index)?;
    let count = starts.len() - 1;
    let pair = params.len() == 2 && params[1 - index].str("type")? == "array";
    let mut inner = copy_input(key, "");
    let mut statements = vec![vector(DATA, values)];
    if let Some(id) = other {
        if pair {
            let second = inputs(main, function, 1)?;
            statements.push(vector(&format!("{DATA}2"), second.values));
            statements.push(vector(&format!("{OFFSETS}2"), second.starts));
            inner.extend(copy_input(id, "2"));
        } else {
            statements.push(vector(SCALARS, args));
            inner.push(declare(id, "integer", at(SCALARS, name(ROW))));
        }
    }
    inner.extend(body_of(function.node("body")?, key, other, pair, &helpers)?);
    statements.push(vector(OFFSETS, starts));
    statements.push(counted(ROW, number(count as f64), inner));
    Some(statements)
}

fn copy_input(key: &str, suffix: &str) -> Vec<Node> {
    let data = format!("{DATA}{suffix}");
    let offsets = format!("{OFFSETS}{suffix}");
    let start = format!("{START}{suffix}");
    let size = format!("{SIZE}{suffix}");
    let cursor = format!("{CURSOR}{suffix}");
    let end = at(&offsets, binary("add", name(ROW), number(1.0)));
    let array = Node::new("NewArray")
        .with("length", slot(name(&size)))
        .with("fill", number(0.0));
    let copy = Node::new("IndexAssignment")
        .with("name", key)
        .with("index", slot(name(&cursor)))
        .with(
            "value",
            at(&data, binary("add", name(&start), name(&cursor))),
        );
    vec![
        declare(&start, "integer", at(&offsets, name(ROW))),
        declare(&size, "integer", binary("subtract", end, name(&start))),
        declare(key, "array", array).with("elementsAssigned", true),
        counted(&cursor, name(&size), vec![copy]),
    ]
}
