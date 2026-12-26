//! Validate a closed sequence of table operations. Missing keys and empty
//! stacks or queues must never turn a throwing operation into zero rows.
use super::{
    Node, sql_values::writes_unescaped, sqlite_recurrence::closed_main, tree::MAX_SAFE_INTEGER,
};
use std::collections::{BTreeMap, BTreeSet};

fn identifier(s: &str) -> bool {
    s.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && s.split('_').all(|p| {
            !p.is_empty()
                && p.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
        })
}
fn literal(v: &Node) -> bool {
    v.is("Text")
        && v.str("value")
            .is_some_and(|s| !s.contains('\n') && writes_unescaped(s))
}
fn integer(v: &Node) -> bool {
    v.is("Number")
        && v.str("type") != Some("real")
        && v.number("value").is_some_and(|n| {
            n.abs() <= MAX_SAFE_INTEGER && n.fract() == 0.0 && n.to_bits() != (-0.0_f64).to_bits()
        })
}
fn executable(body: &Node) -> Vec<&Node> {
    body.nodes("statements")
        .into_iter()
        .filter(|n| !matches!(n.kind.as_str(), "Blank" | "Comment"))
        .collect()
}
fn reference(n: &Node) -> Option<&str> {
    n.is("Name").then(|| n.str("name"))?
}
fn iteration(item: &Node, loop_: &Node, c: &str) -> Option<Node> {
    let x = item.str("name")?;
    let y = loop_.str("variable")?;
    if !item.is("Declaration")
        || item.str("type") != Some("array<text>")
        || !loop_.is("ForEach")
        || !loop_.node("array")?.is_name(x)
        || !identifier(y)
        || x == y
    {
        return None;
    }
    let body = executable(loop_.node("body")?);
    let [out] = body.as_slice() else {
        return None;
    };
    let v = out.node("value")?;
    if !out.is("Print") || out.flag("newline") != Some(true) || !v.is("Interpolation") {
        return None;
    }
    let parts = v.nodes("parts");
    let [key, k, get] = parts.as_slice() else {
        return None;
    };
    if !key.is_name(y)
        || !literal(k)
        || !get.is("CollectionCall")
        || get.str("operation") != Some("map-get")
        || !matches!(get.nodes("arguments").as_slice(),[map,key] if map.is_name(c)&&key.is_name(y))
    {
        return None;
    }
    Some(
        Node::new("map-keys")
            .with("c", c)
            .with("x", x)
            .with("y", y)
            .with("k", (*k).clone()),
    )
}
#[derive(Default)]
struct State<'a> {
    ty: &'a str,
    size: usize,
    keys: BTreeSet<&'a str>,
}
type Scope<'a> = BTreeMap<&'a str, State<'a>>;
fn bind<'a>(scope: &mut Scope<'a>, key: &'a str, ty: &'a str) {
    scope.insert(
        key,
        State {
            ty,
            ..State::default()
        },
    );
}

fn collection<'a>(
    item: &'a Node,
    v: &'a Node,
    scope: &mut Scope<'a>,
    items: &mut std::slice::Iter<'_, &'a Node>,
) -> Option<Node> {
    let op = v.str("operation")?;
    let (container, action) = op.split_once('-')?;
    if !matches!(container, "map" | "queue" | "stack") {
        return None;
    }
    let args = v.nodes("arguments");
    if action == "create"
        && item.is("Declaration")
        && item.str("type") == Some(container)
        && args.is_empty()
    {
        let key = item.str("name")?;
        bind(scope, key, container);
        return Some(Node::new(op).with("c", key));
    }
    let c = reference(args.first()?)?;
    let state = scope.get_mut(c)?;
    if state.ty != container {
        return None;
    }
    let row = Node::new(op).with("c", c);
    match (item.kind.as_str(), op, args.as_slice()) {
        ("Declaration", "map-keys", [_]) => {
            let pair = iteration(item, items.next()?, c)?;
            if scope.contains_key(pair.str("y")?) {
                return None;
            }
            bind(scope, item.str("name")?, "keys");
            Some(pair)
        }
        ("Evaluate", "map-set", [_, k, n]) if literal(k) && integer(n) => {
            state.keys.insert(k.str("value")?);
            Some(row.with("k", (*k).clone()).with("n", (*n).clone()))
        }
        ("Evaluate", "stack-push" | "queue-enqueue", [_, n]) if integer(n) => {
            state.size += 1;
            Some(row.with("n", (*n).clone()))
        }
        ("Print", "map-get", [_, k]) if literal(k) && state.keys.contains(k.str("value")?) => {
            Some(row.with("k", (*k).clone()))
        }
        ("Print", "stack-peek" | "queue-peek", [_]) if state.size > 0 => Some(row),
        ("Print", "stack-pop" | "queue-dequeue", [_]) if state.size > 0 => {
            state.size -= 1;
            Some(row)
        }
        ("Print", _, [_]) if action == "size" => Some(row),
        _ => None,
    }
}
fn projection(v: &Node, scope: &Scope) -> Option<Node> {
    let typed = |arg: &Node, ty: &str| {
        (ty == "text" && literal(arg))
            || reference(arg)
                .and_then(|key| scope.get(key))
                .is_some_and(|s| s.ty == ty)
    };
    let bound =
        |arg: &Node| integer(arg) && arg.number("value").is_some_and(|n| n.abs() < 2147483647.0);
    let op = v.kind.as_str();
    let args = if op == "Length" {
        vec![v.node("array")?]
    } else {
        v.nodes("arguments")
    };
    let row = Node::new(op).with("v", (*args.first()?).clone());
    match (op, args.as_slice()) {
        ("TextCompare", [a, b]) if typed(a, "text") && typed(b, "text") => {
            Some(row.with("w", (*b).clone()))
        }
        ("TextSlice", [a, n, m]) if typed(a, "text") && bound(n) && bound(m) => {
            Some(row.with("n", (*n).clone()).with("m", (*m).clone()))
        }
        ("Length", [a]) if typed(a, "array") => Some(row),
        ("AbsoluteValue", [a]) if typed(a, "integer") => Some(row),
        ("TextLength" | "TextUtf16Length", [a]) if typed(a, "text") => Some(row),
        _ => None,
    }
}
pub(crate) fn actions(items: &[&Node]) -> Option<Vec<Node>> {
    if items.is_empty() || items.len() > 256 {
        return None;
    }
    let mut scope = Scope::new();
    let mut useful = false;
    let mut result = Vec::new();
    let mut items = items.iter();
    while let Some(&item) = items.next() {
        let v = item.node(if item.is("Evaluate") {
            "expression"
        } else {
            "value"
        })?;
        if item.is("Print") && item.flag("newline") != Some(true) {
            return None;
        }
        if item.is("Declaration") {
            let key = item.str("name")?;
            if !identifier(key) || scope.contains_key(key) {
                return None;
            }
        }
        if v.is("CollectionCall") {
            result.push(collection(item, v, &mut scope, &mut items)?);
            useful = true;
        } else if item.is("Declaration") {
            let c = item.str("name")?;
            let ty = item.str("type")?;
            let row = Node::new(ty).with("c", c);
            result.push(match ty {
                "text" if literal(v) => row.with("k", v.clone()),
                "integer" if integer(v) => row.with("n", v.clone()),
                "array" if v.is("ArrayLiteral") => {
                    let a = v.node_list("elements");
                    if !(1..=64).contains(&a.len()) || !a.iter().all(integer) {
                        return None;
                    }
                    row.with("a", a)
                }
                _ => return None,
            });
            bind(&mut scope, c, ty);
        } else if item.is("Print") {
            let row = projection(v, &scope)?;
            useful |= !v.is("TextLength") || row.node("v")?.is("Name");
            result.push(row);
        } else {
            return None;
        }
    }
    useful.then_some(result)
}
pub(crate) fn plan(program: &Node) -> Option<Vec<Node>> {
    actions(&executable(closed_main(program)?))
}
