//! Reuse one loop body for closed calls with fresh writable integer arrays.
//! The checked SQLite flow planner still validates every read and update.
use super::sqlite_array_updates::{compose_arrays, inline_array_updates};
use super::sqlite_helper::{RETURNED, lower_text_exits};
use super::sqlite_word_inputs::Words;
use super::{Node, Value, binary, block, name, number, rewrite, tree::MAX_SAFE_INTEGER, walk};
use std::collections::{BTreeMap, BTreeSet};

const SCALARS: &str = "utarrayscalars";
const ROW: &str = "utarrayrow";
const DATA: &str = "utarraydata";
const OFFSETS: &str = "utarrayoffsets";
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

pub(super) fn integer(v: &Node) -> bool {
    v.is("Number")
        && v.str("type") == Some("integer")
        && v.number("value").is_some_and(|n| {
            n.fract() == 0.0 && n.abs() <= MAX_SAFE_INTEGER && n.to_bits() != (-0.0_f64).to_bits()
        })
}

struct Inputs {
    values: Vec<Node>,
    starts: Vec<Node>,
    args: Vec<Vec<Node>>,
}
// Boolean calls may be rendered as an explicit numeric choice.
fn printed_call(item: &Node) -> Option<&Node> {
    if item.is("Print") && item.flag("newline")? {
        return item.node("value");
    }
    let prints = |branch: &Node, n: f64| {
        let statements = branch.nodes("statements");
        let [s] = statements.as_slice() else {
            return false;
        };
        s.is("Print")
            && s.flag("newline") == Some(true)
            && s.node("value")
                .is_some_and(|v| integer(v) && v.number("value") == Some(n))
    };
    let test = item.node("condition")?;
    (item.is("If")
        && test.str("type") == Some("boolean")
        && prints(item.node("then")?, 1.0)
        && prints(item.node("otherwise")?, 0.0))
    .then_some(test)
}

fn inputs(main: &Node, function: &Node, index: usize) -> Option<Inputs> {
    let params = function.nodes("parameters");
    let arity = params.len();
    let mut args = vec![Vec::new(); arity];
    let mut values = Vec::new();
    let mut starts = vec![number(0.0)];
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        let call = printed_call(item)?;
        let arguments = call.nodes("arguments");
        if arguments.len() != arity {
            return None;
        }
        for (i, param) in params.iter().enumerate() {
            if param.str("type")? == "integer" {
                if !integer(arguments[i]) {
                    return None;
                }
                args[i].push(arguments[i].clone());
            }
        }
        let arg = arguments[index];
        if (function.str("returnType") == Some("boolean")) != item.is("If")
            || !call.is("Call")
            || call.str("callee")? != function.str("name")?
            || !arg.is("ArrayLiteral")
            || arg.str("type")? != "array"
        {
            return None;
        }
        let elements = arg.nodes("elements");
        if starts.len() >= 64
            || values.len() + elements.len() > 1024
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

fn inspect(body: &Node, key: &str, function: &Node, max_nodes: usize) -> Option<BTreeSet<String>> {
    let mut names = BTreeSet::new();
    let mut arrays = BTreeSet::new();
    for p in function.nodes("parameters") {
        let id = p.str("name")?;
        if id.starts_with("utarray") || !names.insert(id.to_owned()) {
            return None;
        }
        if p.str("type")? == "array" {
            arrays.insert(id);
        }
    }
    let mut lengths = BTreeSet::new();
    let mut valid = true;
    let mut count = 0;
    walk(body, |v| {
        count += 1;
        let id = v
            .str("name")
            .or_else(|| v.str("variable"))
            .unwrap_or_default();
        if count > max_nodes
            || id.starts_with("utarray")
            || v.is("Call")
            || (v.is("ForEach")
                && !v
                    .node("array")
                    .filter(|a| a.is("Name"))
                    .and_then(|a| a.str("name"))
                    .is_some_and(|n| arrays.contains(n)))
        {
            valid = false;
        }
        if v.is("Declaration") || v.is("CountingLoop") || v.is("ForEach") {
            valid &= names.insert(id.to_owned());
        }
        if v.is("Assignment")
            && (arrays.contains(id)
                || v.node("value")
                    .is_some_and(|n| n.is("NewArray") || n.is("ArrayLiteral")))
        {
            valid = false;
        }
        if v.is("Declaration")
            && v.flag("mutable") != Some(true)
            && let Some(value) = v.node("value").filter(|n| n.is("Length"))
            && value.node("array").and_then(|a| a.str("name")) == Some(key)
        {
            lengths.insert(id.to_owned());
        }
    });
    valid.then_some(lengths)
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
pub(super) fn substitute(function: &Node, call: &Node) -> Option<Vec<Node>> {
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

// Bind arguments once before running a text helper. The enclosing inspect
// pass rejects collisions between these bindings and caller locals.
pub(super) fn append_helper(item: &Node, helpers: &Helpers<'_>, index: usize) -> Option<Vec<Node>> {
    let value = item.node("value")?;
    if item.str("operator")? != "=" || !value.is("Interpolation") {
        return None;
    }
    let [receiver, call]: [&Node; 2] = value.nodes("parts").try_into().ok()?;
    if !receiver.is_name(item.str("name")?) || !call.is("Call") {
        return None;
    }
    let leaf = *helpers.get(call.str("callee")?)?;
    let prefix = format!("utleaf{index}x");
    let helper = rewrite(leaf.clone(), |mut node| {
        let field = if node.is("CountingLoop") {
            "variable"
        } else {
            "name"
        };
        if !node.is("Function")
            && let Some(key) = node.str(field)
        {
            node.set(field, format!("{prefix}{key}"));
        }
        node
    });
    let params = helper.nodes("parameters");
    let arguments = call.nodes("arguments");
    if helper.str("returnType")? != "text" || params.len() != arguments.len() {
        return None;
    }
    let mut bindings = Vec::new();
    let mut names = Vec::new();
    for (param, arg) in params.into_iter().zip(arguments) {
        if param.str("type")? != "integer" {
            return None;
        }
        let key = param.str("name")?;
        names.push(name(key).with("type", "integer"));
        bindings.push(declare(key, "integer", arg.clone()));
    }
    let mut body = substitute(&helper, &call.clone().with("arguments", names))?;
    let last = body.pop().filter(|n| n.is("Return"))?;
    finish_output(&mut body, last.node("value")?.clone(), |part| {
        let mut parts = vec![receiver.clone()];
        if part.is("Interpolation") {
            parts.extend(part.node_list("parts"));
        } else {
            parts.push(part);
        }
        item.clone()
            .with("value", value.clone().with("parts", parts))
    });
    bindings.extend(body);
    Some(bindings)
}

// A constant fallback can be initialized before the final counted loop.
// An early return overrides that result and immediately exits the loop.
fn expand(item: &Node, helpers: &Helpers<'_>, index: usize) -> Option<Vec<Node>> {
    if item.is("Assignment") {
        return append_helper(item, helpers, index);
    }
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

const NONEMPTY: &str = "utarraynonempty";

fn compared_text(v: &Node) -> Option<&str> {
    if v.is("TextCompare")
        && let [a, b] = v.nodes("arguments").as_slice()
        && a.is("Name")
        && b.is("Text")
        && b.str("value") == Some("")
    {
        return a.str("name");
    }
    None
}

// Track emptiness only when all writes have a known length category.
// Printing an integer always produces at least one digit.
pub(super) fn track_text(body: Node) -> Option<Node> {
    track_words(body, None)
}

fn track_words(body: Node, words: Option<&BTreeSet<String>>) -> Option<Node> {
    let (body, mut tables) = super::sqlite_text_tables::text_tables(body);
    if let Some(words) = words {
        tables.extend(words.iter().cloned());
    }
    let mut keys = BTreeSet::new();
    walk(&body, |v| {
        if let Some(key) = compared_text(v) {
            keys.insert(key.to_owned());
        }
    });
    if keys.len() != 1 {
        return Some(body);
    }
    let key = keys.first()?.as_str();
    let mut valid = true;
    let result = rewrite(body, |v| {
        if v.is("Block") {
            let mut items = vec![];
            for item in v.node_list("statements") {
                if item.str("name") != Some(key)
                    || !(item.is("Declaration") || item.is("Assignment"))
                {
                    items.push(item);
                    continue;
                }
                let Some(value) = item.node("value") else {
                    valid = false;
                    return v;
                };
                let nonempty = if value.is("Text") {
                    value.str("value") != Some("")
                } else {
                    valid &= value.is("Interpolation")
                        && value.nodes("parts").iter().any(|p| {
                            p.str("type") == Some("integer")
                                || (p.is("Text") && p.str("value") != Some(""))
                                || (p.is("Index")
                                    && p.node("array")
                                        .and_then(|a| a.str("name"))
                                        .is_some_and(|id| tables.contains(id)))
                        });
                    true
                };
                let n = number(if nonempty { 1.0 } else { 0.0 });
                let update = if item.is("Declaration") {
                    declare(NONEMPTY, "integer", n).with("mutable", true)
                } else {
                    Node::new("Assignment")
                        .with("name", NONEMPTY)
                        .with("operator", "=")
                        .with("value", n)
                };
                items.extend([item, update]);
            }
            return block(items);
        }
        if v.is("Binary")
            && matches!(v.str("operator"), Some("equal" | "notEqual"))
            && v.node("left").and_then(compared_text) == Some(key)
            && v.node("right")
                .is_some_and(|r| integer(r) && r.number("value") == Some(0.0))
        {
            return v.with("left", name(NONEMPTY));
        }
        v
    });
    valid.then_some(result)
}

const ACTIVE: &str = "utarrayactive";

// Only rewrite false returns in the outer loop. Nested loops must keep
// their own break targets.
fn predicate_block(body: &Node) -> Node {
    let mut items = vec![];
    for mut s in body.node_list("statements") {
        if s.is("Return")
            && s.node("value")
                .is_some_and(|n| n.is("Boolean") && n.flag("value") == Some(false))
        {
            items.push(
                Node::new("Assignment")
                    .with("name", ACTIVE)
                    .with("operator", "=")
                    .with("value", number(0.0)),
            );
            items.push(Node::new("LoopControl").with("action", "break"));
            continue;
        }
        if s.is("If") {
            for field in ["then", "otherwise"] {
                if let Some(branch) = s.node(field) {
                    let updated = predicate_block(branch);
                    s = s.with(field, updated);
                }
            }
        }
        items.push(s);
    }
    block(items)
}

fn predicate(items: &mut Vec<Node>, condition: Node) -> Option<()> {
    let outer = items.pop().filter(|n| n.is("While"))?;
    let body = predicate_block(outer.node("body")?);
    let print = |n: f64| {
        block(vec![
            Node::new("Print")
                .with("value", number(n))
                .with("newline", true),
        ])
    };
    let test = Node::new("If")
        .with("condition", condition)
        .with("then", print(1.0))
        .with("otherwise", print(0.0));
    items.push(declare(ACTIVE, "integer", number(1.0)).with("mutable", true));
    items.push(outer.with("body", body));
    items.push(
        Node::new("If")
            .with("condition", binary("equal", name(ACTIVE), number(1.0)))
            .with("then", block(vec![test]))
            .with("otherwise", print(0.0)),
    );
    Some(())
}

// Nest the fallthrough suffix so a taken return skips all following reads.
fn finish_output(items: &mut Vec<Node>, result: Node, print: impl Fn(Node) -> Node) {
    let end = items.len();
    items.push(print(result));
    for i in (0..end).rev() {
        let guard = &items[i];
        if guard.is("If")
            && guard.node("otherwise").is_none()
            && let Some(then) = guard.node("then")
            && let [returned] = then.nodes("statements").as_slice()
            && returned.is("Return")
            && let Some(value) = returned.node("value")
        {
            let updated = guard
                .clone()
                .with("then", block(vec![print(value.clone())]));
            let suffix = items.split_off(i + 1);
            items[i] = updated.with("otherwise", block(suffix));
        }
    }
}

// Only unmodified parameters retain their input values throughout the body.
// Check every call before pruning a guard or proving a divisor positive.
fn scalar_columns<'a>(
    function: &Node,
    args: &'a [Vec<Node>],
) -> Option<BTreeMap<String, &'a [Node]>> {
    let mut columns = BTreeMap::new();
    for (p, values) in function.nodes("parameters").into_iter().zip(args) {
        if p.str("type")? == "integer" {
            columns.insert(p.str("name")?.to_owned(), values.as_slice());
        }
    }
    walk(function.node("body")?, |v| {
        if matches!(
            v.kind.as_str(),
            "Assignment" | "Declaration" | "CountingLoop" | "ForEach"
        ) && let Some(id) = v.str("name").or_else(|| v.str("variable"))
        {
            columns.remove(id);
        }
    });
    Some(columns)
}

fn unreachable_guard(item: &Node, columns: &BTreeMap<String, &[Node]>) -> bool {
    item.is("If")
        && item.node("otherwise").is_none()
        && item.node("condition").is_some_and(|test| {
            if test.str("operator") == Some("equal")
                && let Some(key) = test
                    .node("left")
                    .filter(|n| n.is("Name"))
                    .and_then(|n| n.str("name"))
                && let Some(target) = test.node("right").filter(|n| integer(n))
                && let Some(values) = columns.get(key)
            {
                return values
                    .iter()
                    .all(|n| n.number("value") != target.number("value"));
            }
            false
        })
}

fn body_of(
    function: &Node,
    key: &str,
    helpers: &Helpers<'_>,
    args: &[Vec<Node>],
    words: Option<&BTreeSet<String>>,
) -> Option<Vec<Node>> {
    let body = function.node("body")?;
    let mut count = 0;
    walk(body, |_| count += 1);
    for helper in helpers.values() {
        walk(helper, |_| count += 1);
    }
    if count > 512 {
        return None;
    }
    let updated;
    let function = if let Some(helper) = helpers
        .values()
        .find(|f| f.str("returnType") == Some("array"))
    {
        if helpers.len() != 1 {
            return None;
        }
        updated = function
            .clone()
            .with("body", inline_array_updates(function, key, helper)?);
        &updated
    } else {
        function
    };
    let body = function.node("body")?;
    let columns = scalar_columns(function, args)?;
    let mut reachable = body.node_list("statements");
    reachable.retain(|s| !unreachable_guard(s, &columns));
    let mut site = 0;
    let body = rewrite(block(reachable), |v| {
        if !v.is("Block") {
            return v;
        }
        block(
            v.node_list("statements")
                .into_iter()
                .flat_map(|s| {
                    let items = expand(&s, helpers, site);
                    site += 1;
                    items.unwrap_or_else(|| vec![s])
                })
                .collect(),
        )
    });
    // Without helpers the body cannot expand beyond the original input.
    let max_nodes = if helpers.is_empty() { 512 } else { 256 };
    let lengths = inspect(&body, key, function, max_nodes)?;
    let mut items = body.node_list("statements");
    let last = items.pop().filter(|n| n.is("Return"))?;
    if function.str("returnType") == Some("boolean") {
        predicate(&mut items, last.node("value")?.clone())?;
    } else {
        finish_output(&mut items, last.node("value")?.clone(), |value| {
            Node::new("Print")
                .with("value", value)
                .with("newline", true)
        });
    }
    let mut guard_id = 0;
    let rewritten = rewrite(track_words(block(items), words)?, |v| {
        if v.is("Block") {
            return guarded_branches(v, &mut guard_id);
        }
        let array = v.node("array").and_then(|a| a.str("name"));
        if v.is("While") {
            return guarded_loop(v);
        }
        if v.is("Length") && array == Some(key) {
            return name(SIZE);
        }
        if length_division(&v, &lengths) {
            return v.with("operator", "divide");
        }
        // Subtract the divisor-signed remainder for an exact quotient,
        // for either sign. Flow validation rejects zero divisors and overflow.
        if v.is("Binary")
            && v.str("operator") == Some("floorDivide")
            && let Some(left) = v.node("left").filter(|n| n.is("Index") || n.is("Name"))
            && let Some(right) = v
                .node("right")
                .filter(|n| n.is("Name") || (integer(n) && n.number("value") != Some(0.0)))
        {
            let rem = binary("remainder", left.clone(), right.clone());
            let modulo = binary(
                "remainder",
                binary("add", rem, right.clone()),
                right.clone(),
            );
            return binary(
                "divide",
                binary("subtract", left.clone(), modulo),
                right.clone(),
            );
        }
        if v.is("If")
            && ["then", "otherwise"].iter().all(|field| {
                v.node(field).is_some_and(|b| {
                    b.nodes("statements")
                        .iter()
                        .all(|s| s.is("Assignment") || s.is("IndexAssignment"))
                })
            })
            && let Some(test) = v
                .node("condition")
                .filter(|t| t.str("operator") == Some("or"))
            && let Some(right) = test
                .node("right")
                .filter(|t| t.str("operator") == Some("and"))
            && let (Some(a), Some(b), Some(c)) =
                (test.node("left"), right.node("left"), right.node("right"))
        {
            let last = v.clone().with("condition", c.clone());
            let inner = v
                .clone()
                .with("condition", b.clone())
                .with("then", block(vec![last]));
            return v
                .clone()
                .with("condition", a.clone())
                .with("otherwise", block(vec![inner]));
        }
        if v.is("If")
            && v.node("otherwise").is_none()
            && let Some(test) = v
                .node("condition")
                .filter(|t| t.str("operator") == Some("or"))
            && let (Some(left), Some(right), Some(yes)) =
                (test.node("left"), test.node("right"), v.node("then"))
            && yes
                .nodes("statements")
                .iter()
                .all(|s| s.is("Assignment") || s.is("IndexAssignment"))
        {
            let inner = v.clone().with("condition", right.clone());
            return v
                .clone()
                .with("condition", left.clone())
                .with("otherwise", block(vec![inner]));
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

// Evaluate each bound before the following indexed operand. A fresh flag
// avoids copying either arm, which may itself contain local declarations.
fn guarded_branches(body: Node, next: &mut usize) -> Node {
    let mut items = Vec::new();
    for s in body.node_list("statements") {
        if s.is("If")
            && s.node("otherwise").is_some()
            && let Some(condition) = s
                .node("condition")
                .filter(|v| v.str("operator") == Some("and"))
            && let (Some(left), Some(right)) = (condition.node("left"), condition.node("right"))
        {
            let id = format!("utarrayguard{next}");
            *next += 1;
            let set = Node::new("Assignment")
                .with("name", id.as_str())
                .with("operator", "=")
                .with("value", number(1.0));
            let inner = Node::new("If")
                .with("condition", right.clone())
                .with("then", block(vec![set]));
            items.push(declare(&id, "integer", number(0.0)).with("mutable", true));
            items.push(
                Node::new("If")
                    .with("condition", left.clone())
                    .with("then", block(vec![inner])),
            );
            items.push(s.with("condition", binary("equal", name(&id), number(1.0))));
        } else {
            items.push(s);
        }
    }
    block(items)
}

fn guarded_loop(mut item: Node) -> Node {
    while let Some(test) = item
        .node("condition")
        .filter(|v| v.str("operator") == Some("and"))
        && let (Some(left), Some(right), Some(body)) = (
            test.node("left").cloned(),
            test.node("right"),
            item.node("body"),
        )
    {
        let guard = Node::new("If")
            .with("condition", right.clone())
            .with("then", body.clone())
            .with(
                "otherwise",
                block(vec![Node::new("LoopControl").with("action", "break")]),
            );
        item = item
            .with("condition", left)
            .with("body", block(vec![guard]));
    }
    item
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

// Once the signature is checked, the ordinary input validator can pack
// every row into the same vector regardless of which function reads it.
fn tagged_rows(main: &Node, functions: &[&Node]) -> Option<(Vec<Node>, Inputs)> {
    let first = functions.first()?;
    let mut tags = Vec::new();
    let mut rows = Vec::new();
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            continue;
        }
        let call = printed_call(item)?;
        let tag = functions
            .iter()
            .position(|f| f.str("name") == call.str("callee"))?;
        if !item.is("Print") || tags.len() >= 63 {
            return None;
        }
        tags.push(number(tag as f64));
        let value = call.clone().with("callee", first.str("name")?);
        rows.push(item.clone().with("value", value));
    }
    Some((tags, inputs(&block(rows), first, 0)?))
}

// Dispatch each row to its original helper. Only the input vector and
// its length are shared. Local slots (including counters) stay private.
fn dispatch(main: &Node, functions: &[&Node]) -> Option<Vec<Node>> {
    let mut count = 0;
    for f in functions {
        walk(f, |_| count += 1);
        let params = f.nodes("parameters");
        if count > 512
            || params.len() != 1
            || params[0].str("type")? != "array"
            || !matches!(f.str("returnType")?, "integer" | "text")
        {
            return None;
        }
    }
    let (tags, table) = tagged_rows(main, functions)?;
    let key = "utarrayinput";
    let target = "utarraytarget";
    let mut inner = copy_input(key, table.values.len(), "");
    for (i, f) in functions.iter().enumerate() {
        let param = f.nodes("parameters")[0].str("name")?;
        let body = body_of(f, param, &Helpers::new(), &table.args, None)?;
        let yes = rewrite(block(body), |v| {
            for field in ["name", "variable"] {
                if let Some(id) = v.str(field) {
                    let local = if id == param {
                        key.to_owned()
                    } else if id == SIZE {
                        SIZE.to_owned()
                    } else {
                        format!("utarrayfn{i}x{id}")
                    };
                    return v.with(field, local);
                }
            }
            v
        });
        let condition = binary("equal", at(target, name(ROW)), number(i as f64));
        inner.push(
            Node::new("If")
                .with("condition", condition)
                .with("then", yes),
        );
    }
    let count = tags.len();
    let mut statements = chunks(DATA, table.values);
    statements.push(vector(target, tags));
    statements.push(vector(OFFSETS, table.starts));
    statements.push(counted(ROW, number(count as f64), inner));
    Some(statements)
}

// Collect one or more closed calls. Lengths belong to each individual
// literal and are only constant for read-only inputs.
fn closed_calls<'a>(
    main: &'a Node,
    function: &Node,
    output: &str,
    max_params: usize,
) -> Option<Vec<Vec<&'a Node>>> {
    let items = super::sqlite_recurrence::executable_statements(main);
    let arity = function.nodes("parameters").len();
    if !(1..=64).contains(&items.len())
        || function.str("returnType")? != output
        || arity > max_params
    {
        return None;
    }
    items
        .into_iter()
        .map(|item| {
            let call = printed_call(item)?;
            let args = call.nodes("arguments");
            (item.is("Print")
                && call.is("Call")
                && call.str("callee")? == function.str("name")?
                && args.len() == arity)
                .then_some(args)
        })
        .collect()
}

fn shared_vector(calls: &[Vec<&Node>], i: usize, ty: &str) -> Option<Node> {
    let arg = calls[0][i];
    let elements = arg.nodes("elements");
    if !matches!(ty, "array" | "array<text>")
        || !arg.is("ArrayLiteral")
        || arg.str("type")? != ty
        || !(1..=64).contains(&elements.len())
        || !elements.iter().all(|v| {
            if ty == "array" {
                integer(v)
            } else {
                v.is("Text")
            }
        })
        || !calls.iter().all(|args| args[i] == arg)
    {
        return None;
    }
    Some(arg.clone())
}

// Split literals into Unicode scalars once. Flow validation still proves
// the bounds of each indexed read for each row.
fn scalar_lookups(items: Vec<Node>, bindings: &mut Vec<Node>) -> Vec<Node> {
    let mut keys = BTreeMap::new();
    rewrite(block(items), |v| {
        if v.is("TextItem")
            && let [literal, index] = v.nodes("arguments").as_slice()
            && literal.is("Text")
            && let Some(value) = literal.str("value")
            && (1..=64).contains(&value.chars().count())
        {
            let id = keys.len();
            let key = keys.entry(value.to_owned()).or_insert_with(|| {
                let key = format!("utarrayliteral{id}");
                let chars: Vec<_> = value
                    .chars()
                    .map(|ch| super::text(ch.to_string()))
                    .collect();
                bindings.push(declare(
                    &key,
                    "array<text>",
                    Node::new("ArrayLiteral").with("elements", chars),
                ));
                key
            });
            return at(key, (*index).clone()).with("type", "text");
        }
        v
    })
    .node_list("statements")
}

// Early text results need a loop to continue even for a single call.
fn finish_array_calls(items: Vec<Node>, params: &[&Node]) -> Option<(Vec<Node>, bool)> {
    let mut early = false;
    let mut collision = params.iter().any(|p| p.str("name") == Some(RETURNED));
    for item in &items {
        walk(item, |v| {
            early |= v.is("Return");
            collision |= v.str("name").or_else(|| v.str("variable")) == Some(RETURNED);
        });
    }
    if !early {
        return Some((items, false));
    }
    if collision {
        return None;
    }
    Some((lower_text_exits(items)?, true))
}

fn bind_arrays(main: &Node, function: &Node) -> Option<Vec<Node>> {
    let mut nonempty = BTreeSet::new();
    let calls = closed_calls(main, function, "text", 5)?;
    let params = function.nodes("parameters");
    let mut columns = vec![Vec::new(); params.len()];
    let mut names = BTreeSet::new();
    let mut lengths = BTreeMap::new();
    let mut bindings = Vec::new();
    let mut locals = Vec::new();
    for (i, param) in params.iter().enumerate() {
        let ty = param.str("type")?;
        let key = param.str("name")?;
        if key.starts_with("utarray") || !names.insert(key) {
            return None;
        }
        if ty == "integer" && calls.iter().all(|args| integer(args[i])) {
            let column = format!("{SCALARS}{}", locals.len());
            columns[i] = calls.iter().map(|args| args[i].clone()).collect();
            bindings.push(vector(&column, columns[i].clone()));
            locals.push(declare(key, ty, at(&column, name(ROW))));
            continue;
        }
        let arg = shared_vector(&calls, i, ty)?;
        if ty == "array<text>"
            && arg
                .nodes("elements")
                .iter()
                .all(|v| v.str("value").is_some_and(|s| !s.is_empty()))
        {
            nonempty.insert(key.to_owned());
        }
        lengths.insert(key, arg.nodes("elements").len());
        bindings.push(declare(key, ty, arg));
    }
    let mut changed = false;
    let body = rewrite(function.node("body")?.clone(), |v| {
        if matches!(v.kind.as_str(), "Assignment" | "IndexAssignment")
            && v.str("name").is_some_and(|key| lengths.contains_key(key))
        {
            changed = true;
        }
        if v.is("Length")
            && let Some(key) = v.node("array").and_then(|a| a.str("name"))
            && let Some(length) = lengths.get(key)
        {
            return number(*length as f64);
        }
        v
    });
    if changed {
        return None;
    }
    let bound = function.clone().with("body", body);
    let items = body_of(&bound, "", &Helpers::new(), &columns, Some(&nonempty))?;
    let (items, early) = finish_array_calls(items, &params)?;
    let single = !early && calls.len() == 1 && locals.is_empty();
    locals.extend(scalar_lookups(items, &mut bindings));
    if single {
        bindings.extend(locals);
    } else {
        bindings.push(counted(ROW, number(calls.len() as f64), locals));
    }
    Some(bindings)
}

// The argument may determine scratch capacity and the end of a counted
// loop. It cannot affect the initial state or any individual iteration.
fn prefix_body<'a>(function: &'a Node, limit: &str) -> Option<[&'a Node; 4]> {
    let body = function.node("body")?;
    let [table, state, scan, result]: [&Node; 4] = body.nodes("statements").try_into().ok()?;
    let array = table.node("value")?;
    let start = scan.node("start")?;
    let bound = |v: &Node| v.is("Name") && v.str("name") == Some(limit);
    if !table.is("Declaration")
        || !array.is("NewArray")
        || !bound(array.node("length")?)
        || !integer(array.node("fill")?)
        || !state.is("Declaration")
        || !integer(state.node("value")?)
        || !scan.is("CountingLoop")
        || !integer(start)
        || !matches!(start.number("value")?, 0.0 | 1.0)
        || !bound(scan.node("end")?)
        || !result.is("Return")
        || !result.node("value")?.is("Name")
        || result.node("value")?.str("name")? != state.str("name")?
    {
        return None;
    }
    let mut independent = true;
    walk(scan.node("body")?, |v| {
        if v.str("name") == Some(limit)
            || matches!(
                v.kind.as_str(),
                "Length"
                    | "NewArray"
                    | "ArrayLiteral"
                    | "While"
                    | "CountingLoop"
                    | "ForEach"
                    | "LoopControl"
                    | "Return"
                    | "Print"
            )
        {
            independent = false;
        }
    });
    walk(body, |v| {
        for key in ["name", "variable"] {
            if matches!(v.str(key), Some(ROW | DATA)) {
                independent = false;
            }
        }
    });
    independent.then_some([table, state, scan, result])
}

// Resume an increasing series of pure calls at each requested prefix.
// Planning every original call separately prevents the larger scratch
// allocation from hiding an out-of-bounds access on an earlier call.
fn prefix_inputs(program: &Node) -> Option<Vec<Node>> {
    let (function, rows) = super::sqlite_recurrence::integer_call_inputs(program, "integer")?;
    let [parameter]: [&Node; 1] = function.nodes("parameters").try_into().ok()?;
    let limit = parameter.str("name")?;
    let [table, state, scan, result] = prefix_body(function, limit)?;
    if !(2..=32).contains(&rows.len()) {
        return None;
    }
    let output = Node::new("Print")
        .with("value", result.node("value")?.clone())
        .with("newline", true);
    let check = |statements| {
        super::sqlite_flow::plan(&Node::new("Program").with("main", block(statements)))
    };
    let mut maximum = 0.0;
    let mut stops = Vec::new();
    for args in rows {
        let stop = *args.first()?;
        if stop <= maximum || stop > 1024.0 {
            return None;
        }
        maximum = stop;
        stops.push(number(stop));
        check(vec![
            declare(limit, "integer", number(stop)),
            table.clone(),
            state.clone(),
            scan.clone(),
            output.clone(),
        ])?;
    }
    let key = scan.str("variable")?;
    let mut steps = scan.node("body")?.node_list("statements");
    steps.push(
        Node::new("Assignment")
            .with("name", key)
            .with("operator", "=")
            .with("value", binary("add", name(key), number(1.0))),
    );
    let count = number(stops.len() as f64);
    let array = table.node("value")?.clone().with("length", number(maximum));
    let statements = vec![
        vector(DATA, stops),
        table.clone().with("value", array),
        state.clone(),
        declare(key, "integer", scan.node("start")?.clone()).with("mutable", true),
        counted(
            ROW,
            count,
            vec![
                declare(limit, "integer", at(DATA, name(ROW))),
                Node::new("While")
                    .with("condition", binary("less", name(key), name(limit)))
                    .with("body", block(steps)),
                output,
            ],
        ),
    ];
    check(statements.clone())?;
    Some(statements)
}

// Only fold direct returns to one shared target. Preserve the order of
// all arguments and leave literal and array checks to its usual planner.
fn forwarded_rows(program: &Node, main: &Node, functions: &Helpers<'_>) -> Option<Node> {
    let mut used = BTreeSet::new();
    let mut statements = Vec::new();
    let mut target = None;
    for item in main.nodes("statements") {
        if matches!(item.kind.as_str(), "Blank" | "Comment") {
            statements.push(item.clone());
            continue;
        }
        let call = printed_call(item)?;
        let wrapper = *functions.get(call.str("callee")?)?;
        let params = wrapper.nodes("parameters");
        let values = call.nodes("arguments");
        let body = wrapper.node("body")?.nodes("statements");
        let [exit] = body.as_slice() else { return None };
        let inner = exit.node("value")?;
        if !item.is("Print")
            || !call.is("Call")
            || params.len() != values.len()
            || !exit.is("Return")
            || !inner.is("Call")
        {
            return None;
        }
        let callee = inner.str("callee")?;
        let common = *functions.get(callee)?;
        let signature = common.nodes("parameters");
        let args = inner.nodes("arguments");
        if *target.get_or_insert(callee) != callee
            || common.str("returnType")? != wrapper.str("returnType")?
            || signature.len() != args.len()
        {
            return None;
        }
        let mut forwarded = Vec::new();
        let mut next = 0;
        for (arg, expected) in args.into_iter().zip(signature) {
            if integer(arg) && expected.str("type")? == "integer" {
                forwarded.push(arg.clone());
                continue;
            }
            let param = params.get(next)?;
            if !arg.is("Name")
                || arg.str("name")? != param.str("name")?
                || expected.str("type")? != param.str("type")?
            {
                return None;
            }
            forwarded.push(values[next].clone());
            next += 1;
        }
        if next != values.len() {
            return None;
        }
        used.insert(wrapper.str("name")?);
        statements.push(
            item.clone()
                .with("value", inner.clone().with("arguments", forwarded)),
        );
    }
    let id = target?;
    if used.contains(id) || used.len() + 1 != functions.len() {
        return None;
    }
    Some(
        program
            .clone()
            .with("functions", vec![(*functions.get(id)?).clone()])
            .with("main", main.clone().with("statements", statements)),
    )
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let main = program.node("main")?;
    let id = main
        .nodes("statements")
        .into_iter()
        .find_map(printed_call)?
        .str("callee")?;
    let mut helpers = Helpers::new();
    for f in program.nodes("functions") {
        if !supported(f) || helpers.insert(f.str("name")?, f).is_some() {
            return None;
        }
    }
    if helpers.len() > 1
        && let Some(folded) = forwarded_rows(program, main, &helpers)
    {
        return specialize(&folded);
    }
    let function = helpers.remove(id)?;
    let params = function.nodes("parameters");
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
        || !matches!(function.str("returnType")?, "text" | "integer" | "boolean")
    {
        return None;
    }
    if helpers.len() == 2
        && helpers
            .values()
            .any(|f| f.str("returnType") == Some("array"))
    {
        let composed = compose_arrays(function, &helpers)?;
        return columns(program, main, &composed, &Helpers::new(), None);
    }
    if helpers.is_empty()
        && let [key] = params.as_slice()
        && key.str("type") == Some("text")
        && let Some(calls) = closed_calls(main, function, "integer", 5)
        && let Some(lookup) = Words::lookup(function, key.str("name")?, &calls, DATA, SCALARS, ROW)
    {
        return Some(vec![
            vector(DATA, lookup.entries),
            vector(SCALARS, lookup.keys),
            counted(
                ROW,
                number(calls.len() as f64),
                lower_text_exits(lookup.body)?,
            ),
        ]);
    }
    if params.iter().any(|p| p.str("type") == Some("array<text>")) {
        if helpers.is_empty() && params.iter().any(|p| p.str("type") == Some("text")) {
            let calls = closed_calls(main, function, "text", 16)?;
            let (main, function) =
                super::sqlite_word_inputs::shared_delimiters(main, function, &calls)?;
            return specialize(
                &program
                    .clone()
                    .with("main", main)
                    .with("functions", vec![function]),
            );
        }
        if helpers.is_empty()
            && let Some(statements) = bind_arrays(main, function)
        {
            return Some(statements);
        }
        closed_calls(main, function, "text", 5)?;
        let (words, encoded, lowered) = Words::encode_batch(main, function)?;
        let mut nonempty = BTreeSet::new();
        words.mark_nonempty(&mut nonempty);
        let statements = columns(program, &encoded, &lowered, &helpers, Some(&nonempty))?;
        let mut bindings = Vec::new();
        let projected = scalar_lookups(words.project(statements), &mut bindings);
        bindings.extend(projected);
        return Some(bindings);
    }
    columns(program, main, function, &helpers, None)
}

fn columns(
    program: &Node,
    main: &Node,
    function: &Node,
    helpers: &Helpers<'_>,
    words: Option<&BTreeSet<String>>,
) -> Option<Vec<Node>> {
    let id = function.str("name")?;
    let params = function.nodes("parameters");
    let Some(index) = params.iter().position(|p| p.str("type") == Some("array")) else {
        return prefix_inputs(program);
    };
    // Every vector gets its own data and offset columns. The flow planner
    // checks the combined storage, step count and bounds of every read.
    if params.len() > 6
        || params
            .iter()
            .filter(|p| p.str("type") == Some("array"))
            .count()
            > 4
        || params
            .iter()
            .any(|p| !matches!(p.str("type"), Some("integer" | "array")))
    {
        return None;
    }
    let key = params[index].str("name")?;
    if main
        .nodes("statements")
        .into_iter()
        .filter_map(printed_call)
        .any(|call| call.is("Call") && call.str("callee") != Some(id))
    {
        return dispatch(main, &program.nodes("functions"));
    }
    if helpers
        .values()
        .any(|f| !matches!(f.str("returnType"), Some("integer" | "array" | "text")))
    {
        return None;
    }
    let Inputs {
        values,
        starts,
        args,
    } = inputs(main, function, index)?;
    let items = body_of(function, key, helpers, &args, words)?;
    let (items, _) = finish_array_calls(items, &params)?;
    let count = starts.len() - 1;
    let mut inner = copy_input(key, values.len(), "");
    let mut statements = chunks(DATA, values);
    for (i, (position, param)) in params
        .iter()
        .enumerate()
        .filter(|(_, p)| p.str("type") == Some("array"))
        .enumerate()
        .skip(1)
    {
        let column = inputs(main, function, position)?;
        let suffix = (i + 1).to_string();
        inner.extend(copy_input(param.str("name")?, column.values.len(), &suffix));
        statements.extend(chunks(&format!("{DATA}{suffix}"), column.values));
        statements.push(vector(&format!("{OFFSETS}{suffix}"), column.starts));
    }
    for (i, (p, column)) in params
        .iter()
        .zip(args)
        .filter(|(_, col)| !col.is_empty())
        .enumerate()
    {
        let label = if i == 0 {
            SCALARS.to_owned()
        } else {
            format!("{SCALARS}{i}")
        };
        statements.push(vector(&label, column));
        inner.push(declare(p.str("name")?, "integer", at(&label, name(ROW))));
    }
    inner.extend(scalar_lookups(items, &mut statements));
    statements.push(vector(OFFSETS, starts));
    statements.push(counted(ROW, number(count as f64), inner));
    Some(statements)
}

// Keep each literal within the SQLite writer's 64-element bound. A row
// can span the split, so choose its source by absolute element position.
fn chunks(key: &str, values: Vec<Node>) -> Vec<Node> {
    let mut groups = values.chunks(64);
    let mut arrays = vec![vector(key, groups.next().unwrap_or_default().to_vec())];
    for (i, group) in groups.enumerate() {
        arrays.push(vector(
            &format!("{key}tail{}", (i + 1) * 64),
            group.to_vec(),
        ));
    }
    arrays
}

fn copy_input(key: &str, count: usize, suffix: &str) -> Vec<Node> {
    // Named lengths support empty fills, so input arrays need no padding.
    let data = format!("{DATA}{suffix}");
    let offsets = format!("{OFFSETS}{suffix}");
    let start = at(&offsets, name(ROW));
    let size = format!("{SIZE}{suffix}");
    let cursor = format!("{CURSOR}{suffix}");
    let end = at(&offsets, binary("add", name(ROW), number(1.0)));
    let array = Node::new("NewArray")
        .with("length", name(&size))
        .with("fill", number(0.0));
    let pos = binary("add", start.clone(), name(&cursor));
    let assign = |value: Node| {
        Node::new("IndexAssignment")
            .with("name", key)
            .with("index", name(&cursor))
            .with("value", value)
    };
    // At most four guards for sixteen chunks. A branch never reads a
    // chunk unless it owns the selected element.
    fn select(
        data: &str,
        pos: &Node,
        assign: &impl Fn(Node) -> Node,
        lo: usize,
        hi: usize,
    ) -> Node {
        if hi - lo <= 1 {
            if lo == 0 {
                return assign(at(data, pos.clone()));
            }
            let offset = lo * 64;
            let index = binary("subtract", pos.clone(), number(offset as f64));
            return assign(at(&format!("{data}tail{offset}"), index));
        }
        let mid = (lo + hi).div_ceil(2);
        Node::new("If")
            .with(
                "condition",
                binary("less", pos.clone(), number((mid * 64) as f64)),
            )
            .with("then", block(vec![select(data, pos, assign, lo, mid)]))
            .with("otherwise", block(vec![select(data, pos, assign, mid, hi)]))
    }
    let copy = select(&data, &pos, &assign, 0, count.div_ceil(64));
    vec![
        declare(&size, "integer", binary("subtract", end, start)),
        declare(key, "array", array).with("elementsAssigned", true),
        counted(&cursor, name(&size), vec![copy]),
    ]
}
