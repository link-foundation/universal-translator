//! Consecutive appends and append loops over literal ranges have an exact final length.
//! During construction only initialized slots may be read. After the loop
//! sizeof reflects the actual length, so no count has to escape the loop.
use super::real_printing::names_of;
use crate::meta::{Node, add, block, name, number, rewrite, walk};
use std::collections::HashSet;

fn literal(n: usize) -> Node {
    number(n as f64).with("type", "integer")
}

fn variable(id: &str) -> Node {
    name(id).with("type", "integer")
}

fn natural(node: &Node) -> Option<usize> {
    let n = node.number("value")?;
    (node.is("Number")
        && node.str("type") != Some("real")
        && n >= 0.0
        && n.fract() == 0.0
        && n <= crate::meta::tree::MAX_SAFE_INTEGER)
        .then_some(n as usize)
}

struct Growth<'a> {
    array: &'a str,
    index: &'a str,
    start: usize,
    seeds: usize,
}

impl Growth<'_> {
    fn initialized(&self, index: &Node) -> bool {
        if let Some(position) = natural(index) {
            return position < self.seeds;
        }
        self.start < self.seeds
            && (index.is_name(self.index)
                || (index.is("Binary")
                    && index.str("operator") == Some("subtract")
                    && index.node("left").is_some_and(|v| v.is_name(self.index))
                    && index
                        .node("right")
                        .and_then(natural)
                        .is_some_and(|n| n <= self.start)))
    }

    fn safe(&self, value: &Node) -> bool {
        if value.is("Index") {
            return value.node("array").is_some_and(|v| v.is_name(self.array))
                && value.node("index").is_some_and(|v| self.initialized(v));
        }
        if value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
        {
            return ["left", "right"]
                .iter()
                .all(|key| value.node(key).is_some_and(|v| self.safe(v)));
        }
        natural(value).is_some() || value.is_name(self.index)
    }
}

fn capacity(loop_: &Node, array: &str, elements: &[Node], values: &[Node]) -> Option<usize> {
    let index = loop_.str("variable")?;
    let start = natural(loop_.node("start")?)?;
    let end = natural(loop_.node("end")?)?;
    let plan = Growth {
        array,
        index,
        start,
        seeds: elements.len(),
    };
    if !loop_.is("CountingLoop")
        || loop_.get("step").is_some()
        || end > i32::MAX as usize
        || end <= start
        || index == array
        || index == format!("ut_used_{array}")
        || elements.is_empty()
        || !elements.iter().all(|v| natural(v).is_some())
        || values.is_empty()
        || !values.iter().all(|v| plan.safe(v))
    {
        return None;
    }
    // Bound automatic storage independently of runtime inputs.
    let length = elements
        .len()
        .checked_add((end - start).checked_mul(values.len())?)?;
    (length <= 16_384).then_some(length)
}

// A straight-line initializer cannot expose unused slots or the cursor.
// Keep calls, real values and reads of the growing array out of this path.
fn direct_capacity(array: &str, elements: &[Node], values: &[Node]) -> Option<usize> {
    let length = elements.len().checked_add(values.len())?;
    let cursor = format!("ut_used_{array}");
    let independent = |v: &Node| {
        natural(v).is_some()
            || (v.is("Index")
                && matches!(v.str("type"), None | Some("integer"))
                && v.node("array")
                    .is_some_and(|a| a.is("Name") && !a.is_name(array) && !a.is_name(&cursor))
                && v.node("index").and_then(natural).is_some())
    };
    (!values.is_empty() && length <= 16_384 && elements.iter().chain(values).all(independent))
        .then_some(length)
}

fn lower(statements: &[Node], used: &HashSet<String>) -> Option<(usize, Vec<Node>)> {
    let [declaration, next, ..] = statements else {
        return None;
    };
    let array = declaration.str("name")?;
    let id = format!("ut_used_{array}");
    let value = declaration.node("value")?;
    if !declaration.is("Declaration")
        || declaration.str("type") != Some("array")
        || !value.is("ArrayLiteral")
        || used.contains(&id)
    {
        return None;
    }
    let elements = value.node_list("elements");
    let targets =
        |s: &Node| s.is("ArrayAppend") && s.node("array").is_some_and(|a| a.is_name(array));
    let mut values = Vec::new();
    let (length, count) = if next.is("CountingLoop") {
        for push in next.node("body")?.nodes("statements") {
            if !targets(push) {
                return None;
            }
            values.push(push.node("value")?.clone());
        }
        (capacity(next, array, &elements, &values)?, 2)
    } else {
        for push in statements[1..].iter().take_while(|s| targets(s)) {
            values.push(push.node("value")?.clone());
        }
        (
            direct_capacity(array, &elements, &values)?,
            1 + values.len(),
        )
    };
    let store = |value: Node, index: Node| {
        Node::new("IndexAssignment")
            .with("name", array)
            .with("index", index)
            .with("value", value)
    };
    let mut writes = Vec::new();
    for value in values {
        writes.push(store(value, variable(&id)));
        writes.push(
            Node::new("Assignment")
                .with("name", id.as_str())
                .with("operator", "=")
                .with(
                    "value",
                    add(variable(&id), literal(1)).with("type", "integer"),
                ),
        );
    }
    let storage = Node::new("NewArray")
        .with("length", literal(length))
        .with("fill", literal(0))
        .with("type", "array");
    let mut result = vec![declaration.clone().with("value", storage)];
    result.extend(
        elements
            .iter()
            .enumerate()
            .map(|(i, v)| store(v.clone(), literal(i))),
    );
    result.push(
        Node::new("Declaration")
            .with("name", id)
            .with("type", "integer")
            .with("mutable", true)
            .with("value", literal(elements.len())),
    );
    if next.is("CountingLoop") {
        result.push(next.clone().with("body", block(writes)));
    } else {
        result.extend(writes);
    }
    Some((count, result))
}

fn matches_type(declaration: &Node, expected: &str, untyped: bool) -> bool {
    declaration
        .str("type")
        .map_or(untyped, |kind| kind == expected)
}

fn raise(statements: &[Node], untyped: bool) -> Option<(usize, Vec<Node>)> {
    let declaration = statements.first()?;
    let value = declaration.node("value")?;
    if !declaration.is("Declaration")
        || !matches_type(declaration, "array", untyped)
        || !value.is("NewArray")
        || natural(value.node("fill")?) != Some(0)
    {
        return None;
    }
    let length = natural(value.node("length")?)?;
    let array = declaration.str("name")?;
    let id = format!("ut_used_{array}");
    let stores = |s: &Node| s.is("IndexAssignment") && s.str("name") == Some(array);
    let mut elements = Vec::new();
    let mut i = 1;
    while stores(statements.get(i)?) {
        let store = &statements[i];
        if natural(store.node("index")?)? != elements.len() {
            return None;
        }
        elements.push(store.node("value")?.clone());
        i += 1;
    }
    let counter = statements.get(i)?;
    let next = statements.get(i + 1)?;
    if !counter.is("Declaration")
        || counter.str("name") != Some(id.as_str())
        || !matches_type(counter, "integer", untyped)
        || natural(counter.node("value")?)? != elements.len()
        || length <= elements.len()
        || length > 16_384
    {
        return None;
    }
    let (writes, end) = if next.is("CountingLoop") {
        (next.node("body")?.nodes("statements"), i + 2)
    } else {
        let end = i + 1 + (length - elements.len()) * 2;
        (statements.get(i + 1..end)?.iter().collect(), end)
    };
    let mut values = Vec::new();
    for pair in writes.chunks(2) {
        let [store, update] = pair else { return None };
        let increment = update.node("value")?;
        if !stores(store)
            || !store.node("index")?.is_name(&id)
            || !update.is("Assignment")
            || update.str("name") != Some(id.as_str())
            || update.str("operator") != Some("=")
            || !increment.is("Binary")
            || increment.str("operator") != Some("add")
            || !increment.node("left")?.is_name(&id)
            || natural(increment.node("right")?)? != 1
        {
            return None;
        }
        values.push(store.node("value")?.clone());
    }
    let expected = if next.is("CountingLoop") {
        capacity(next, array, &elements, &values)?
    } else {
        direct_capacity(array, &elements, &values)?
    };
    if expected != length
        || statements[end..]
            .iter()
            .any(|s| names_of(s, str::to_owned).contains(&id))
    {
        return None;
    }
    let pushes: Vec<_> = values
        .into_iter()
        .map(|v| {
            Node::new("ArrayAppend")
                .with("array", name(array))
                .with("value", v)
        })
        .collect();
    let mut items = vec![declaration.clone().with(
        "value",
        Node::new("ArrayLiteral").with("elements", elements),
    )];
    if next.is("CountingLoop") {
        items.push(next.clone().with("body", block(pushes)));
    } else {
        items.extend(pushes);
    }
    Some((end, items))
}

pub(crate) fn uses_fixed_append_storage(language: &str) -> bool {
    matches!(
        language,
        "c" | "java" | "csharp" | "kotlin" | "scala" | "groovy" | "dart" | "d"
    )
}

pub(crate) fn bounded_growth(program: Node, reading: bool) -> Node {
    adapt(program, reading, false)
}

// Machine declarations and Kotlin val/var bindings can omit their types.
pub(crate) fn raise_inferred(program: Node) -> Node {
    adapt(program, true, true)
}

fn adapt(program: Node, reading: bool, untyped: bool) -> Node {
    let mut needed = false;
    walk(&program, |n| {
        needed |= if reading {
            n.is("Declaration") && n.str("name").is_some_and(|s| s.starts_with("ut_used_"))
        } else {
            n.is("ArrayAppend")
        };
    });
    if !needed {
        return program;
    }
    let used = (!reading).then(|| names_of(&program, str::to_owned));
    rewrite(program, |current| {
        if !current.is("Block") {
            return current;
        }
        let statements = current.node_list("statements");
        let mut result = Vec::new();
        let mut i = 0;
        while i < statements.len() {
            let found = match &used {
                Some(used) => lower(&statements[i..], used),
                None => raise(&statements[i..], untyped),
            };
            if let Some((count, items)) = found {
                result.extend(items);
                i += count;
            } else {
                result.push(statements[i].clone());
                i += 1;
            }
        }
        current.with("statements", result)
    })
}
