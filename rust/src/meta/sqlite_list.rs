//! SQL VALUES rows have no guaranteed order. Keep an explicit position
//! column, including duplicates, and a checked CASE predicate.
use super::sql_values::writes_unescaped;
use super::sqlite_flow::{evaluate_guard, guard};
use super::sqlite_recurrence::{closed_main, integer_call_inputs, integer_literal};
use super::{GrammarError, Node, block, name, number, text};
use std::collections::BTreeMap;

const ITEM: &str = "sqlite-value";
const LIST: &str = "sqlite-values";

pub(crate) struct Plan {
    pub(crate) values: Vec<f64>,
    pub(crate) selection: Option<Selection>,
}

pub(crate) struct Selection {
    pub(crate) guard: Node,
    pub(crate) yes: String,
    pub(crate) no: String,
}

fn line(node: &Node) -> Option<&str> {
    let literal = node.str("value")?;
    (node.is("Text") && writes_unescaped(literal)).then_some(literal)
}

fn selection(test: &Node, yes: &Node, no: &Node, key: &str, sql: bool) -> Option<Selection> {
    let fail = |message: &str| GrammarError::new(message.to_owned());
    Some(Selection {
        guard: guard(test, &BTreeMap::from([(key, ITEM)]), &fail, sql).ok()?,
        yes: line(yes)?.to_owned(),
        no: line(no)?.to_owned(),
    })
}

fn checked(values: Vec<f64>, selection: Option<Selection>) -> Option<Plan> {
    if values.is_empty() || values.len() > 4096 {
        return None;
    }
    if let Some(case) = &selection {
        let longest = case
            .yes
            .encode_utf16()
            .count()
            .max(case.no.encode_utf16().count());
        if longest.checked_mul(values.len())? > 8_000_000 {
            return None;
        }
        let mut state = BTreeMap::new();
        for n in &values {
            state.insert(ITEM, *n);
            evaluate_guard(&case.guard, &state)?;
        }
    }
    Some(Plan { values, selection })
}

fn calls(program: &Node) -> Option<Plan> {
    let (function, rows) = integer_call_inputs(program, "text")?;
    let [param] = function.nodes("parameters").try_into().ok()?;
    let [branch, fallback] = function.node("body")?.nodes("statements").try_into().ok()?;
    let [first] = branch.node("then")?.nodes("statements").try_into().ok()?;
    if !branch.is("If")
        || branch.node("otherwise").is_some()
        || !first.is("Return")
        || !fallback.is("Return")
    {
        return None;
    }
    let case = selection(
        branch.node("condition")?,
        first.node("value")?,
        fallback.node("value")?,
        param.str("name")?,
        false,
    )?;
    checked(rows.into_iter().map(|row| row[0]).collect(), Some(case))
}

fn output(statement: &Node) -> Option<&Node> {
    if !statement.is("Print") || statement.flag("newline") != Some(true) {
        return None;
    }
    statement.node("value")
}

fn array(program: &Node) -> Option<Plan> {
    let [init, loop_] = closed_main(program)?.nodes("statements").try_into().ok()?;
    let literal = init.node("value")?;
    let array = loop_.node("array")?;
    if !init.is("Declaration")
        || init.str("type") != Some("array")
        || !literal.is("ArrayLiteral")
        || !loop_.is("ForEach")
        || !array.is("Name")
        || array.get("parts").is_some()
        || array.str("name")? != init.str("name")?
    {
        return None;
    }
    let values = literal
        .nodes("elements")
        .into_iter()
        .map(|value| integer_literal(value).filter(|n| *n != 0.0 || n.is_sign_positive()))
        .collect::<Option<Vec<_>>>()?;
    let variable = loop_.str("variable")?;
    let [statement] = loop_.node("body")?.nodes("statements").try_into().ok()?;
    let case = if statement.is("If") {
        let [yes] = statement
            .node("then")?
            .nodes("statements")
            .try_into()
            .ok()?;
        let [no] = statement
            .node("otherwise")?
            .nodes("statements")
            .try_into()
            .ok()?;
        Some(selection(
            statement.node("condition")?,
            output(yes)?,
            output(no)?,
            variable,
            false,
        )?)
    } else {
        let item = output(statement)?;
        if !item.is("Name") || item.get("parts").is_some() || item.str("name")? != variable {
            return None;
        }
        None
    };
    checked(values, case)
}

pub(crate) fn plan(program: &Node) -> Option<Plan> {
    if program.nodes("functions").is_empty() {
        array(program)
    } else {
        calls(program)
    }
}

pub(crate) fn read(values: Vec<f64>, expr: &Node) -> Option<Vec<Node>> {
    let case = if expr.is("Name")
        && expr.get("parts").is_none()
        && expr.str("name")?.eq_ignore_ascii_case("ut_value")
    {
        None
    } else if expr.is("Choice") {
        Some(selection(
            expr.node("test")?,
            expr.node("then")?,
            expr.node("otherwise")?,
            "ut_value",
            true,
        )?)
    } else {
        return None;
    };
    Some(lift(checked(values, case)?))
}

pub(crate) fn lift(plan: Plan) -> Vec<Node> {
    let print = |value: Node| {
        Node::new("Print")
            .with("value", value)
            .with("newline", true)
    };
    let result = if let Some(case) = plan.selection {
        Node::new("If")
            .with("condition", case.guard)
            .with("then", block(vec![print(text(case.yes))]))
            .with("otherwise", block(vec![print(text(case.no))]))
    } else {
        print(name(ITEM))
    };
    let elements: Vec<Node> = plan.values.into_iter().map(number).collect();
    vec![
        Node::new("Declaration")
            .with("name", LIST)
            .with("type", "array")
            .with("mutable", false)
            .with(
                "value",
                Node::new("ArrayLiteral").with("elements", elements),
            ),
        Node::new("ForEach")
            .with("variable", ITEM)
            .with("array", name(LIST))
            .with("body", block(vec![result])),
    ]
}
