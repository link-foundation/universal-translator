//! Bounded SQLite lowering for a nested update loop and an ordered array scan.
use super::sqlite_recurrence::{integer_literal, operator_complement};
use super::tree::MAX_SAFE_INTEGER;
use super::{Node, binary, block, name, number};
use std::collections::{BTreeMap, BTreeSet};

pub(crate) const BINDING_SLOTS: [&str; 4] = ["array", "pass", "cursor", "index"];
const LITERALS: [&str; 7] = [
    "length",
    "fill",
    "firstpass",
    "initial",
    "lastpass",
    "firstindex",
    "lastindex",
];
const EXPRESSION_SLOTS: [&str; 6] = ["reset", "advance", "guard", "update", "select", "output"];

pub(crate) fn slot_name(written: &str) -> Option<&'static str> {
    BINDING_SLOTS
        .into_iter()
        .chain(LITERALS)
        .chain(EXPRESSION_SLOTS)
        .find(|slot| *slot == written)
}

#[derive(Default)]
pub(crate) struct IndexedArray {
    pub(crate) bindings: BTreeMap<&'static str, String>,
    pub(crate) expressions: BTreeMap<&'static str, Node>,
}

fn safe_integer(value: f64) -> bool {
    value.fract() == 0.0
        && value.abs() <= MAX_SAFE_INTEGER
        && value.to_bits() != (-0.0_f64).to_bits()
}

fn portable_literal(part: &Node) -> Option<Node> {
    integer_literal(part)
        .filter(|value| safe_integer(*value))
        .map(number)
}

fn index(array: &str, position: Node) -> Node {
    Node::new("Index")
        .with("array", name(array))
        .with("index", position)
}

fn is_name(part: &Node, binding: &str, sql: bool) -> bool {
    part.is("Name")
        && part.get("parts").is_none()
        && part.str("name").is_some_and(|value| {
            if sql {
                value.eq_ignore_ascii_case(binding)
            } else {
                value == binding
            }
        })
}

fn is_call(part: &Node, callee: &str) -> bool {
    part.is("Call")
        && part
            .str("callee")
            .is_some_and(|value| value.eq_ignore_ascii_case(callee))
}

fn array_index<'a>(part: &'a Node, array: &str, sql: bool) -> Option<&'a Node> {
    if !sql && part.is("Index") && is_name(part.node("array")?, array, sql) {
        return part.node("index");
    }
    if sql && is_call(part, "json_extract") {
        let [column, path]: [&Node; 2] = part.nodes("arguments").try_into().ok()?;
        if !is_name(column, array, sql) || !is_call(path, "printf") {
            return None;
        }
        let [format, offset]: [&Node; 2] = path.nodes("arguments").try_into().ok()?;
        return (format.is("Text") && format.str("value") == Some("$[%d]")).then_some(offset);
    }
    None
}

fn portable_expression(
    part: &Node,
    bindings: &BTreeMap<&str, String>,
    allowed: &[&str],
    sql: bool,
    depth: usize,
) -> Option<Node> {
    let remaining = depth.checked_sub(1)?;
    let sub = |part| portable_expression(part, bindings, allowed, sql, remaining);
    if let Some(value) = portable_literal(part) {
        return Some(value);
    }
    if part.is("Name") {
        return allowed
            .iter()
            .filter(|slot| **slot != "array")
            .find_map(|slot| {
                let binding = bindings.get(slot)?;
                is_name(part, binding, sql).then(|| name(binding))
            });
    }
    if part.is(if sql { "SqlBinary" } else { "Binary" }) {
        let operator = part.str("operator")?;
        if matches!(operator, "add" | "subtract" | "multiply" | "remainder") {
            return Some(binary(
                operator,
                sub(part.node("left")?)?,
                sub(part.node("right")?)?,
            ));
        }
    }
    if part.is(if sql { "SqlUnary" } else { "Unary" }) && part.str("operator") == Some("negate") {
        let operand = sub(part.node("operand")?)?;
        return (!operand.is("Number")).then(|| {
            Node::new("Unary")
                .with("operator", "negate")
                .with("operand", operand)
        });
    }
    if allowed.contains(&"array") {
        let array = bindings.get("array")?;
        let offset = array_index(part, array, sql)?;
        return Some(index(array, sub(offset)?));
    }
    None
}

impl IndexedArray {
    pub(crate) fn expression(&self, slot: &str, part: &Node, sql: bool) -> Option<Node> {
        if LITERALS.contains(&slot) {
            return portable_literal(part);
        }
        let allowed: &[&str] = match slot {
            "reset" | "advance" | "guard" => &["pass", "cursor"],
            "update" => &["pass", "cursor", "array"],
            "select" | "output" => &["index", "array"],
            _ => return None,
        };
        let sub = |part| portable_expression(part, &self.bindings, allowed, sql, 32);
        if !matches!(slot, "guard" | "select") {
            return sub(part);
        }
        if !part.is(if sql { "SqlBinary" } else { "Binary" }) {
            return None;
        }
        let operator = part.str("operator")?;
        operator_complement(operator)?;
        Some(binary(
            operator,
            sub(part.node("left")?)?,
            sub(part.node("right")?)?,
        ))
    }

    pub(crate) fn distinct_bindings(&self) -> bool {
        let mut used = BTreeSet::from(["ut_position".to_owned(), "ut_active".to_owned()]);
        BINDING_SLOTS.iter().all(|slot| {
            self.bindings.get(slot).is_some_and(|name| {
                let mut chars = name.bytes();
                chars
                    .next()
                    .is_some_and(|ch| ch.is_ascii_alphabetic() || ch == b'_')
                    && chars.all(|ch| ch.is_ascii_alphanumeric() || ch == b'_')
                    && used.insert(name.to_ascii_lowercase())
            })
        })
    }

    // Evaluate closed state to prove bounded native work and portable integer
    // values. SQLite still executes every transition in the emitted query.
    pub(crate) fn bounded(&self) -> Option<()> {
        let literal = |slot| self.expressions.get(slot)?.number("value");
        let length = literal("length")?;
        if !(0.0..=1024.0).contains(&length) {
            return None;
        }
        let length = length as usize;
        let mut array = vec![literal("fill")?; length];
        let mut state = BTreeMap::new();
        let [pass, cursor, index] =
            ["pass", "cursor", "index"].map(|slot| self.bindings[slot].as_str());
        state.insert(cursor, literal("initial")?);
        let mut budget = 20_000usize.min(500_000 / length.max(1));
        for term in literal("firstpass")? as i64..literal("lastpass")? as i64 {
            budget = budget.checked_sub(1)?;
            state.insert(pass, term as f64);
            let initial = evaluate(&self.expressions["reset"], &state, &array)?;
            state.insert(cursor, initial);
            while compare(&self.expressions["guard"], &state, &array)? {
                let offset = state[cursor];
                if offset < 0.0 || offset >= length as f64 {
                    return None;
                }
                budget = budget.checked_sub(1)?;
                let update = evaluate(&self.expressions["update"], &state, &array)?;
                let advance = evaluate(&self.expressions["advance"], &state, &array)?;
                array[offset as usize] = update;
                state.insert(cursor, advance);
            }
        }
        for term in literal("firstindex")? as i64..literal("lastindex")? as i64 {
            budget = budget.checked_sub(1)?;
            state.insert(index, term as f64);
            if compare(&self.expressions["select"], &state, &array)? {
                evaluate(&self.expressions["output"], &state, &array)?;
            }
        }
        Some(())
    }

    pub(crate) fn lift(mut self) -> Node {
        let mut part = |slot| {
            self.expressions
                .remove(slot)
                .expect("validated recurrence expression")
        };
        let array = self.bindings["array"].as_str();
        let cursor = self.bindings["cursor"].as_str();
        let set_cursor = |value| {
            Node::new("Assignment")
                .with("name", cursor)
                .with("operator", "=")
                .with("value", value)
        };
        let counted = |variable, start, end, statements| {
            Node::new("CountingLoop")
                .with("variable", variable)
                .with("start", start)
                .with("end", end)
                .with("body", block(statements))
        };
        let array_declaration = Node::new("Declaration")
            .with("name", array)
            .with("type", "array")
            .with("mutable", true)
            .with(
                "value",
                Node::new("NewArray")
                    .with("length", part("length"))
                    .with("fill", part("fill")),
            );
        let scalar = Node::new("Declaration")
            .with("name", cursor)
            .with("type", "integer")
            .with("mutable", true)
            .with("value", part("initial"));
        let changes = counted(
            self.bindings["pass"].as_str(),
            part("firstpass"),
            part("lastpass"),
            vec![
                set_cursor(part("reset")),
                Node::new("While").with("condition", part("guard")).with(
                    "body",
                    block(vec![
                        Node::new("IndexAssignment")
                            .with("name", array)
                            .with("index", name(cursor))
                            .with("value", part("update")),
                        set_cursor(part("advance")),
                    ]),
                ),
            ],
        );
        let scan = counted(
            self.bindings["index"].as_str(),
            part("firstindex"),
            part("lastindex"),
            vec![Node::new("If").with("condition", part("select")).with(
                "then",
                block(vec![
                Node::new("Print").with("value", part("output")).with("newline", true),
            ]),
            )],
        );
        Node::new("Statements").with("statements", vec![array_declaration, scalar, changes, scan])
    }
}

fn evaluate(part: &Node, state: &BTreeMap<&str, f64>, array: &[f64]) -> Option<f64> {
    let sub = |key| evaluate(part.node(key)?, state, array);
    let value = match part.kind.as_str() {
        "Number" => part.number("value")?,
        "Name" => *state.get(part.str("name")?)?,
        "Index" => {
            let offset = sub("index")?;
            if offset < 0.0 {
                return None;
            }
            *array.get(offset as usize)?
        }
        "Unary" => -sub("operand")?,
        "Binary" => {
            let left = sub("left")?;
            let right = sub("right")?;
            match part.str("operator")? {
                "add" => left + right,
                "subtract" => left - right,
                "multiply" => left * right,
                "remainder" => left % right,
                _ => return None,
            }
        }
        _ => return None,
    };
    safe_integer(value).then_some(value)
}

fn compare(part: &Node, state: &BTreeMap<&str, f64>, array: &[f64]) -> Option<bool> {
    let left = evaluate(part.node("left")?, state, array)?;
    let right = evaluate(part.node("right")?, state, array)?;
    Some(match part.str("operator")? {
        "equal" => left == right,
        "notEqual" => left != right,
        "less" => left < right,
        "lessOrEqual" => left <= right,
        "greater" => left > right,
        "greaterOrEqual" => left >= right,
        _ => return None,
    })
}

fn statements<'a>(node: &'a Node, field: &str) -> Option<Vec<&'a Node>> {
    Some(
        node.node(field)?
            .nodes("statements")
            .into_iter()
            .filter(|part| !matches!(part.kind.as_str(), "Comment" | "Blank"))
            .collect(),
    )
}

pub(crate) fn plan(program: &Node) -> Option<IndexedArray> {
    if ["functions", "definitions", "imports", "mainParameters"]
        .into_iter()
        .any(|key| {
            program
                .get(key)
                .and_then(super::Value::as_list)
                .is_some_and(|items| !items.is_empty())
        })
    {
        return None;
    }
    let [array, cursor, changes, scan]: [&Node; 4] =
        statements(program, "main")?.try_into().ok()?;
    let fill = array.node("value")?;
    if !array.is("Declaration")
        || !fill.is("NewArray")
        || !cursor.is("Declaration")
        || !changes.is("CountingLoop")
        || changes.get("step").is_some()
        || !scan.is("CountingLoop")
        || scan.get("step").is_some()
    {
        return None;
    }
    let [reset, inner]: [&Node; 2] = statements(changes, "body")?.try_into().ok()?;
    let [select]: [&Node; 1] = statements(scan, "body")?.try_into().ok()?;
    if !inner.is("While") || !select.is("If") || select.get("otherwise").is_some() {
        return None;
    }
    let [update, advance]: [&Node; 2] = statements(inner, "body")?.try_into().ok()?;
    let [output]: [&Node; 1] = statements(select, "then")?.try_into().ok()?;
    let array_binding = array.str("name")?;
    let cursor_binding = cursor.str("name")?;
    let set_cursor = |part: &Node| {
        part.is("Assignment")
            && part.str("operator") == Some("=")
            && part.str("name") == Some(cursor_binding)
    };
    if !set_cursor(reset)
        || !set_cursor(advance)
        || !update.is("IndexAssignment")
        || update.str("name") != Some(array_binding)
        || !is_name(update.node("index")?, cursor_binding, false)
        || !output.is("Print")
        || output.flag("newline") != Some(true)
    {
        return None;
    }
    let mut plan = IndexedArray {
        bindings: BTreeMap::from([
            ("array", array_binding.to_owned()),
            ("cursor", cursor_binding.to_owned()),
            ("pass", changes.str("variable")?.to_owned()),
            ("index", scan.str("variable")?.to_owned()),
        ]),
        expressions: BTreeMap::new(),
    };
    if !plan.distinct_bindings() {
        return None;
    }
    for (slot, expression) in [
        ("length", fill.node("length")?),
        ("fill", fill.node("fill")?),
        ("firstpass", changes.node("start")?),
        ("lastpass", changes.node("end")?),
        ("initial", cursor.node("value")?),
        ("reset", reset.node("value")?),
        ("guard", inner.node("condition")?),
        ("update", update.node("value")?),
        ("advance", advance.node("value")?),
        ("firstindex", scan.node("start")?),
        ("lastindex", scan.node("end")?),
        ("select", select.node("condition")?),
        ("output", output.node("value")?),
    ] {
        let value = plan.expression(slot, expression, false)?;
        plan.expressions.insert(slot, value);
    }
    plan.bounded()?;
    Some(plan)
}
