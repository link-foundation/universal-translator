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
    value: Option<&'a Node>,
    ty: &'a str,
    size: usize,
    text: bool,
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
    if state.text && matches!(op, "stack-peek" | "stack-push") {
        return None;
    }
    let row = Node::new(if state.text && op == "stack-pop" {
        "stack-pop-text"
    } else {
        op
    })
    .with("c", c);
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
// Short, exact decimal spellings in both writers and SQLite.
fn real(v: &Node) -> bool {
    v.is("Number")
        && v.str("type") == Some("real")
        && v.number("value").is_some_and(|n| {
            n.abs() <= 1024.0 && (n * 1024.0).fract() == 0.0 && n.to_bits() != (-0.0_f64).to_bits()
        })
}
fn scalar_type(v: &Node) -> Option<&'static str> {
    if integer(v) || real(v) {
        Some("number")
    } else if literal(v) {
        Some("text")
    } else if v.is("Boolean") {
        Some("boolean")
    } else {
        None
    }
}
fn arithmetic(op: &str, a: &Node, b: &Node) -> Option<&'static str> {
    let (x, y) = (a.number("value")?, b.number("value")?);
    if matches!(op, "floorDivide" | "modulo") {
        return (integer(a) && integer(b) && y != 0.0).then_some("scalar");
    }
    if integer(a) && integer(b) && !matches!(op, "realDivide" | "power") {
        return None;
    }
    if x.abs() > 1024.0 || y.abs() > 1024.0 {
        return None;
    }
    let z = match op {
        "add" => x + y,
        "subtract" => x - y,
        "multiply" => x * y,
        "realDivide" => x / y,
        "remainder" => x % y,
        "power" if y.abs() <= 32.0 => x.powf(y),
        _ => return None,
    };
    if !z.is_finite() || z.abs() > MAX_SAFE_INTEGER || z.to_bits() == (-0.0_f64).to_bits() {
        return None;
    }
    Some(if z.fract() == 0.0 { "whole" } else { "scalar" })
}
fn scalar_operator(op: &str, a: &Node, b: &Node) -> Option<&'static str> {
    let ty = scalar_type(a)?;
    if ty != scalar_type(b)? {
        return None;
    }
    match (ty, op) {
        (_, "equal" | "notEqual")
        | ("boolean", "and" | "or")
        | ("number", "less" | "greater" | "lessOrEqual" | "greaterOrEqual") => Some("scalar"),
        ("number", _) => arithmetic(op, a, b),
        _ => None,
    }
}
fn resolve<'a>(v: &'a Node, scope: &Scope<'a>) -> Option<&'a Node> {
    if let Some(id) = reference(v) {
        scope.get(id)?.value
    } else {
        Some(v)
    }
}
fn scalar_projection(v: &Node, scope: &Scope) -> Option<Node> {
    let op = v.str("operator")?;
    if v.is("Unary") && op == "negate" {
        let l = v.node("operand")?;
        let a = scope.get(reference(l)?)?.value?;
        if !real(a) {
            return None;
        }
        let tag = if a.number("value")?.fract() == 0.0 {
            "whole-negate"
        } else {
            "scalar-negate"
        };
        return Some(Node::new(tag).with("l", l.clone()));
    }
    if !v.is("Binary") {
        return None;
    }
    let (mut l, mut r) = (v.node("left")?, v.node("right")?);
    if l.is("TextCompare")
        && integer(r)
        && r.number("value") == Some(0.0)
        && matches!(op, "equal" | "notEqual")
    {
        let args = l.nodes("arguments");
        if args.len() != 2 {
            return None;
        }
        (l, r) = (args[0], args[1]);
        if !literal(resolve(l, scope)?) || !literal(resolve(r, scope)?) {
            return None;
        }
    }
    if reference(l).is_none() && reference(r).is_none() {
        return None;
    }
    let tag = scalar_operator(op, resolve(l, scope)?, resolve(r, scope)?)?;
    Some(
        Node::new(&format!("{tag}-{op}"))
            .with("l", l.clone())
            .with("r", r.clone()),
    )
}
fn projection(v: &Node, scope: &Scope) -> Option<Node> {
    if let Some(row) = scalar_projection(v, scope) {
        return Some(row);
    }
    let typed = |arg: &Node, ty: &str| {
        (ty == "text" && literal(arg))
            || reference(arg)
                .and_then(|key| scope.get(key))
                .is_some_and(|s| s.ty == ty)
    };
    let bound =
        |arg: &Node| integer(arg) && arg.number("value").is_some_and(|n| n.abs() < 2147483647.0);
    let op = v.kind.as_str();
    if v.is("Interpolation") {
        let parts = v.node_list("parts");
        return ((2..=32).contains(&parts.len())
            && parts.iter().any(|part| part.is("Name"))
            && parts.iter().all(|part| typed(part, "text")))
        .then(|| Node::new(op).with("p", parts));
    }
    if v.is("Unary") && v.str("operator")? == "not" && typed(v.node("operand")?, "boolean") {
        return Some(Node::new("not").with("v", v.node("operand")?.clone()));
    }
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
fn single_body<'a>(loop_: &'a Node, key: &str, scope: &Scope) -> Option<&'a Node> {
    let y = loop_.str("variable")?;
    if !loop_.is("ForEach")
        || !loop_.node("array")?.is_name(key)
        || !identifier(y)
        || scope.contains_key(y)
        || y == key
    {
        return None;
    }
    let [stmt]: [&Node; 1] = executable(loop_.node("body")?).try_into().ok()?;
    Some(stmt)
}
fn counter_operation(v: &Node, key: &str, op: &str, amount: f64) -> Option<bool> {
    let rhs = v.node("right")?;
    Some(
        v.is("Binary")
            && v.str("operator")? == op
            && v.node("left")?.is_name(key)
            && integer(rhs)
            && rhs.is_number(amount),
    )
}
fn reverse_lines(item: &Node, counter: &Node, loop_: &Node, scope: &Scope) -> Option<Node> {
    let [path]: [&Node; 1] = item.node("value")?.nodes("arguments").try_into().ok()?;
    let c = item.str("name")?;
    let y = counter.str("name")?;
    let length = counter.node("value")?;
    if !literal(path)
        || item.str("type")? != "array<text>"
        || counter.str("type")? != "integer"
        || !identifier(y)
        || y == c
        || scope.contains_key(y)
        || !length.is("Length")
        || !length.node("array")?.is_name(c)
        || !loop_.is("While")
        || !counter_operation(loop_.node("condition")?, y, "greater", 0.0)?
    {
        return None;
    }
    let [update, output]: [&Node; 2] = executable(loop_.node("body")?).try_into().ok()?;
    let access = output.node("value")?;
    (update.is("Assignment")
        && update.str("name")? == y
        && update.str("operator")? == "="
        && counter_operation(update.node("value")?, y, "subtract", 1.0)?
        && output.is("Print")
        && output.flag("newline") == Some(true)
        && access.is("Index")
        && access.node("array")?.is_name(c)
        && access.node("index")?.is_name(y))
    .then(|| {
        Node::new("ReadFileLinesReverse")
            .with("c", c)
            .with("k", path.clone())
            .with("y", y)
    })
}
fn file_pair(item: &Node, next: &Node, scope: &Scope) -> Option<Node> {
    let value = item.node("value")?;
    let [path]: [&Node; 1] = value.nodes("arguments").try_into().ok()?;
    let c = item.str("name")?;
    if !literal(path) {
        return None;
    }
    let row = Node::new(&value.kind).with("c", c).with("k", path.clone());
    match (value.kind.as_str(), item.str("type")?) {
        ("ReadFileLines", "array<text>") => {
            let out = single_body(next, c, scope)?;
            let y = next.str("variable")?;
            (out.is("Print") && out.flag("newline") == Some(true) && out.node("value")?.is_name(y))
                .then(|| row.with("y", y))
        }
        ("ReadFile", "text") if next.is("Print") => {
            (next.flag("newline") == Some(true) && next.node("value")?.is_name(c)).then(|| {
                Node::new("ReadFilePrint")
                    .with("c", c)
                    .with("k", path.clone())
            })
        }
        ("ReadFile", "text") if next.is("Evaluate") => {
            let write = next.node("expression")?;
            let [target, contents]: [&Node; 2] = write.nodes("arguments").try_into().ok()?;
            (write.is("WriteFile") && literal(target) && contents.is_name(c))
                .then(|| row.with("j", target.clone()))
        }
        _ => None,
    }
}
fn prepend<'a>(
    item: &'a Node,
    loop_: &'a Node,
    print: &Node,
    scope: &mut Scope<'a>,
) -> Option<Node> {
    let x = item.str("name")?;
    let [input]: [&Node; 1] = item.node("value")?.nodes("arguments").try_into().ok()?;
    let key = reference(input)?;
    let source = scope.get(key)?;
    let update = single_body(loop_, x, scope)?;
    if item.str("type")? != "array<text>"
        || source.ty != "text"
        || source.size > 4096
        || !update.is("Assignment")
        || update.str("operator")? != "="
        || !print.is("Print")
        || print.flag("newline") != Some(true)
    {
        return None;
    }
    let value = update.node("value")?;
    let c = update.str("name")?;
    let y = loop_.str("variable")?;
    let [first, second]: [&Node; 2] = value.nodes("parts").try_into().ok()?;
    if scope.get(c)?.ty != "text"
        || key == c
        || !value.is("Interpolation")
        || !first.is_name(y)
        || !second.is_name(c)
        || !print.node("value")?.is_name(c)
    {
        return None;
    }
    bind(scope, x, "characters");
    bind(scope, c, "result");
    Some(
        Node::new("TextCharacters")
            .with("c", c)
            .with("x", x)
            .with("y", y)
            .with("v", input.clone()),
    )
}
fn receiver<'a>(v: &'a Node, op: &str, arity: usize, scope: &Scope) -> Option<&'a str> {
    let args = v.nodes("arguments");
    if !v.is("CollectionCall") || v.str("operation")? != op || args.len() != arity {
        return None;
    }
    let key = reference(args.first()?)?;
    (scope.get(key)?.ty == op.split_once('-')?.0).then_some(key)
}
fn guarded(item: &Node, scope: &mut Scope) -> Option<Node> {
    if item.get("otherwise").is_some() {
        return None;
    }
    let [effect]: [&Node; 1] = executable(item.node("then")?).try_into().ok()?;
    let test = item.node("condition")?;
    if test.is("Unary")
        && test.str("operator")? == "not"
        && effect.is("Print")
        && effect.flag("newline") == Some(true)
    {
        let has = test.node("operand")?;
        let c = receiver(has, "map-has", 2, scope)?;
        let k = has.nodes("arguments")[1];
        let value = effect.node("value")?;
        let parts = value.node_list("parts");
        if !literal(k) || !value.is("Interpolation") || !(1..=32).contains(&parts.len()) {
            return None;
        }
        for part in &parts {
            if !literal(part) {
                let op = part.str("operation")?;
                if !matches!(op, "map-size" | "stack-size" | "queue-size") {
                    return None;
                }
                receiver(part, op, 1, scope)?;
            }
        }
        return Some(
            Node::new("map-missing-output")
                .with("c", c)
                .with("k", k.clone())
                .with("p", parts),
        );
    }
    if !test.is("Binary") || test.str("operator")? != "equal" || !effect.is("Evaluate") {
        return None;
    }
    let c = receiver(test.node("left")?, "stack-size", 1, scope)?;
    let n = test.node("right")?;
    let push = effect.node("expression")?;
    if receiver(push, "stack-push", 2, scope)? != c {
        return None;
    }
    let k = push.nodes("arguments")[1];
    let state = scope.get_mut(c)?;
    if !integer(n) || !literal(k) || (state.size > 0 && !state.text) {
        return None;
    }
    state.text = true;
    if state.size as f64 == n.number("value")? {
        state.size += 1;
    }
    Some(
        Node::new("stack-push-at-size")
            .with("c", c)
            .with("k", k.clone())
            .with("n", n.clone()),
    )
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
        if item.is("If") {
            result.push(guarded(item, &mut scope)?);
            useful = true;
            continue;
        }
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
        if item.is("Declaration") && matches!(v.kind.as_str(), "ReadFile" | "ReadFileLines") {
            let next = *items.next()?;
            if v.is("ReadFileLines") && next.is("Declaration") {
                result.push(reverse_lines(item, next, items.next()?, &scope)?);
                bind(&mut scope, next.str("name")?, "file");
            } else {
                result.push(file_pair(item, next, &scope)?);
            }
            bind(&mut scope, item.str("name")?, "file");
            useful = true;
        } else if item.is("Declaration") && v.is("TextCharacters") {
            result.push(prepend(item, items.next()?, items.next()?, &mut scope)?);
            useful = true;
        } else if v.is("CollectionCall") {
            result.push(collection(item, v, &mut scope, &mut items)?);
            useful = true;
        } else if item.is("Declaration") {
            let c = item.str("name")?;
            let ty = item.str("type")?;
            let row = Node::new(ty).with("c", c);
            result.push(match ty {
                "boolean" if v.is("Boolean") => {
                    Node::new(&v.flag("value")?.to_string()).with("c", c)
                }
                "text" if literal(v) => row.with("k", v.clone()),
                "real" if real(v) => row.with("f", v.clone()),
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
            scope.get_mut(c)?.value = Some(v);
            if ty == "text" {
                scope.get_mut(c)?.size = v.str("value")?.encode_utf16().count();
            }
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
