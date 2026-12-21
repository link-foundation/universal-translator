//! Keep ordinary array parameters and results. Grow only locals that own
//! their storage, and read elements by value before any reallocation.
use crate::meta::{Node, rewrite};
use std::collections::{HashMap, HashSet};

pub(crate) type Instance = (&'static str, &'static str, &'static str, &'static str);
pub(crate) const VECTORS: [Instance; 3] = [
    ("array", "Ut_Integers", "Long_Long_Integer", "Integer_Array"),
    ("array<real>", "Ut_Reals", "Long_Float", "Real_Array"),
    ("array<text>", "Ut_Texts", "Unbounded_String", "Text_Array"),
];

pub(crate) fn instance(kind: &str) -> &'static str {
    VECTORS
        .iter()
        .find(|row| row.0 == kind)
        .expect("Ada vector type")
        .1
}

fn call(owner: &str, method: &str, args: Vec<Node>, kind: Option<&str>) -> Node {
    Node::new("Call")
        .with("library", "standard")
        .with("callee", format!("{owner}.{method}"))
        .with("arguments", args)
        .with_opt("type", kind)
}

fn write_access(n: &Node) -> Option<Node> {
    let view = n
        .node("array")
        .filter(|v| v.flag("vectorView") == Some(true))?;
    let array = view.nodes("arguments")[0];
    let owner = instance(array.str("type")?);
    match n.kind.as_str() {
        "ArrayAppend" => Some(Node::new("Evaluate").with(
            "expression",
            call(
                owner,
                "Push",
                vec![array.clone(), n.node("value")?.clone()],
                None,
            ),
        )),
        "Length" => Some(call(owner, "Count", vec![array.clone()], Some("integer"))),
        "Index" => Some(call(
            owner,
            "Get",
            vec![array.clone(), n.node("index")?.clone()],
            n.str("type"),
        )),
        _ => None,
    }
}

pub(crate) fn write_vectors(body: &Node, locals: &HashSet<String>) -> Node {
    rewrite(body.clone(), |n| {
        if n.str("name").is_some_and(|id| locals.contains(id)) {
            if n.is("Declaration") {
                return n.with("growing", true);
            }
            if n.is("Name") {
                let kind = n.str("type").unwrap_or("array");
                return call(instance(kind), "Items", vec![n.clone()], Some(kind))
                    .with("vectorView", true);
            }
        }
        write_access(&n).unwrap_or(n)
    })
}

fn read_access(n: &Node, owners: &HashMap<String, &'static str>) -> Option<Node> {
    let push = n.is("Evaluate");
    let expr = if push { n.node("expression")? } else { n };
    if !expr.is("Call") {
        return None;
    }
    let args = expr.nodes("arguments");
    let array = *args.first().filter(|a| a.is("Name"))?;
    let owner = owners.get(array.str("name")?)?;
    let (prefix, operation) = expr.str("callee")?.split_once('.')?;
    if *owner != prefix {
        return None;
    }
    match (push, operation, args.as_slice()) {
        (true, "Push", [_, value]) => Some(
            Node::new("ArrayAppend")
                .with("array", array.clone())
                .with("value", (*value).clone()),
        ),
        (false, "Items", [_]) => Some(array.clone()),
        (false, "Count", [_]) => Some(Node::new("Length").with("array", array.clone())),
        (false, "Get", [_, index]) => Some(
            Node::new("Index")
                .with("array", array.clone())
                .with("index", (*index).clone()),
        ),
        _ => None,
    }
}

// Limit recognition to the vector instances and variables declared in this
// block. The parser checks the import, generic arguments and initializer.
pub(crate) fn read_vectors(mut statements: Vec<Node>) -> Vec<Node> {
    let mut owners = HashMap::new();
    for statement in &mut statements {
        if statement.flag("growing") == Some(true) {
            let kind = statement.str("type").unwrap_or("array");
            owners.insert(
                statement.str("name").unwrap_or_default().to_owned(),
                instance(kind),
            );
            statement.remove("growing");
        }
    }
    if owners.is_empty() {
        return statements;
    }
    statements
        .into_iter()
        .map(|s| rewrite(s, |n| read_access(&n, &owners).unwrap_or(n)))
        .collect()
}
