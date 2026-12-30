//! Match the complete typed recurrence and the consumer of its table.
//! @ binds integers, $ binds identifiers. No extra effects may be dropped.
use super::{Node, Value, json_node, rewrite, same_meaning};
use std::collections::BTreeMap;
use std::sync::LazyLock;

pub(crate) static RULE: LazyLock<serde_json::Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/sqlite-lookup.json")).expect("lookup template")
});
static PROGRAM: LazyLock<Node> = LazyLock::new(|| json_node(&RULE["program"]));
pub(crate) type Bindings = BTreeMap<String, Value>;

// Every cell is bounded by 10^6 + 32768 * (10^6 + 65536). Subtraction
// and direct multiplication are exact in both number systems.
pub(crate) fn valid(values: &Bindings) -> bool {
    let integer = |key: &str| match values.get(key) {
        Some(Value::Number(n)) if !n.is_sign_negative() && n.fract() == 0.0 => *n,
        _ => f64::NAN,
    };
    let size = integer("@size");
    let bound = integer("@bound");
    (2.0..=65536.0).contains(&size)
        && (1.0..=32768.0).contains(&bound)
        && (1.0..=4096.0).contains(&integer("@trials"))
        && (0.0..=1_000_000.0).contains(&integer("@offset"))
        && (0.0..=1_000_000.0).contains(&integer("@seed"))
        && 2.0 * (bound - 1.0) < size
}

fn bind(key: &str, actual: &Value, slots: &mut Bindings) -> bool {
    if let Some(value) = slots.get(key) {
        return value == actual;
    }
    if key.starts_with('$')
        && (!matches!(actual, Value::Text(name) if !name.is_empty())
            || slots
                .iter()
                .any(|(id, v)| id.starts_with('$') && v == actual))
    {
        return false;
    }
    if key.starts_with('@') && !matches!(actual, Value::Number(_) | Value::Text(_)) {
        return false;
    }
    slots.insert(key.to_owned(), actual.clone());
    true
}

fn capture_value(pattern: &Value, actual: &Value, slots: &mut Bindings) -> bool {
    match (pattern, actual) {
        (Value::Text(key), _) if key.starts_with(['@', '$']) => bind(key, actual, slots),
        (Value::Node(p), Value::Node(a)) => capture(p, a, slots),
        (Value::List(p), Value::List(a)) => {
            p.len() == a.len() && p.iter().zip(a).all(|(p, a)| capture_value(p, a, slots))
        }
        _ => pattern == actual,
    }
}

pub(super) fn capture(pattern: &Node, actual: &Node, slots: &mut Bindings) -> bool {
    pattern.kind == actual.kind
        && pattern.fields.iter().all(|(key, value)| {
            matches!(
                key.as_str(),
                "mutable" | "comments" | "blankAfter" | "elementsAssigned"
            ) || actual
                .fields
                .get(key)
                .is_some_and(|field| capture_value(value, field, slots))
        })
}

pub(crate) fn lift(slots: &Bindings) -> Node {
    lift_pattern(&PROGRAM, slots)
}
pub(super) fn lift_pattern(pattern: &Node, slots: &Bindings) -> Node {
    rewrite(pattern.clone(), |mut node| {
        for value in node.fields.values_mut() {
            if let Value::Text(key) = value {
                if let Some(name) = key.strip_prefix('$') {
                    *value = slots
                        .get(key)
                        .cloned()
                        .unwrap_or_else(|| Value::Text(name.to_owned()));
                } else if key.starts_with('@') {
                    *value = slots[key.as_str()].clone();
                }
            }
        }
        node
    })
}

pub(crate) fn plan(program: &Node) -> Option<Bindings> {
    if program.nodes("functions").len() != 1 || program.node("main")?.nodes("statements").len() != 3
    {
        return None;
    }
    let mut slots = Bindings::new();
    if !capture(&PROGRAM, program, &mut slots)
        || !valid(&slots)
        || !same_meaning(program, &lift(&slots))
    {
        return None;
    }
    slots.retain(|key, _| key.starts_with('@'));
    Some(slots)
}
