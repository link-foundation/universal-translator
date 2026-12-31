//! Exact fixed-point literals, helpers and vectors. SQLite performs the arithmetic on
//! integers. Verify all divisions are exact on the 1/16 grid before emission.
use super::{
    Node, binary, name, number, sqlite_helper::declare, sqlite_recurrence::integer_literal,
};
use std::collections::BTreeMap;
fn exact(x: f64) -> Option<f64> {
    (x.fract() == 0.0 && x.abs() <= 1_600_000_000.0 && (x != 0.0 || x.is_sign_positive()))
        .then_some(x)
}
fn literal(n: &Node) -> Option<f64> {
    if !n.is("Number") {
        return None;
    }
    exact(n.number("value")? * 16.0)
}
pub(super) fn scaled(left: Node) -> Node {
    binary("realDivide", left, number(16.0).with("type", "real"))
}
fn output(left: Node) -> Node {
    Node::new("Print")
        .with("value", scaled(left))
        .with("newline", true)
}
fn expression(expr: &Node, key: &str, arg: f64, depth: usize) -> Option<(f64, Node)> {
    if depth > 16 {
        return None;
    }
    if expr.is_name(key) {
        return Some((arg, number(arg)));
    }
    let right = expr.node("right")?;
    if !expr.is("Binary") || !right.is("Number") {
        return None;
    }
    let (value, term) = expression(expr.node("left")?, key, arg, depth + 1)?;
    let op = expr.str("operator")?;
    let n = if matches!(op, "multiply" | "realDivide") {
        exact(right.number("value")?)?
    } else {
        literal(right)?
    };
    let result = match op {
        "multiply" => value * n,
        "realDivide" => value / n,
        "add" => value + n,
        "subtract" => value - n,
        _ => return None,
    };
    Some((
        exact(result)?,
        binary(
            if op == "realDivide" { "divide" } else { op },
            term,
            number(n),
        ),
    ))
}
fn scalar(item: &Node, functions: &BTreeMap<&str, &Node>) -> Option<Node> {
    let call = item.node("value")?;
    if !item.is("Print") || item.flag("newline") != Some(true) {
        return None;
    }
    if functions.is_empty() {
        // SQLite prints a trailing .0 for integral REAL values.
        if call.str("type")? == "real" && call.number("value")?.fract() != 0.0 {
            return Some(number(literal(call)?));
        }
        return None;
    }
    if !call.is("Call") {
        return None;
    }
    let [arg]: [&Node; 1] = call.nodes("arguments").try_into().ok()?;
    let f = functions.get(call.str("callee")?)?;
    let [param]: [&Node; 1] = f.nodes("parameters").try_into().ok()?;
    let [result]: [&Node; 1] = f.node("body")?.nodes("statements").try_into().ok()?;
    if f.str("returnType")? != "real" || param.str("type")? != "real" || !result.is("Return") {
        return None;
    }
    let (_, term) = expression(result.node("value")?, param.str("name")?, literal(arg)?, 0)?;
    Some(term)
}
fn helper(item: &Node, functions: &BTreeMap<&str, &Node>, index: usize) -> Option<[Node; 2]> {
    let term = scalar(item, functions)?;
    let key = format!("utreal{index}");
    Some([declare(&key, term), output(name(key))])
}
fn vector(items: &[&Node]) -> Option<Vec<Node>> {
    let (first, rest) = items.split_first()?;
    let value = first.node("value")?;
    if !first.is("Declaration") || first.str("type")? != "array<real>" || !value.is("ArrayLiteral")
    {
        return None;
    }
    let key = first.str("name")?;
    let elements = value
        .nodes("elements")
        .into_iter()
        .map(|v| literal(v).map(number))
        .collect::<Option<Vec<_>>>()?;
    let mut binding = Node::new("Declaration")
        .with("name", key)
        .with("type", "array")
        .with(
            "value",
            Node::new("ArrayLiteral").with("elements", elements),
        )
        .with("mutable", false);
    if rest.iter().any(|v| v.is("IndexAssignment")) {
        binding.set("elementsAssigned", true);
    }
    let mut statements = vec![binding];
    let access = |v: &Node| {
        v.is("Index")
            && v.node("array").is_some_and(|a| a.is_name(key))
            && v.node("index").and_then(integer_literal).is_some()
    };
    for &item in rest {
        let v = item.node("value")?;
        if item.is("IndexAssignment")
            && item.str("name")? == key
            && integer_literal(item.node("index")?).is_some()
            && v.is("Binary")
            && matches!(v.str("operator")?, "add" | "subtract")
            && access(v.node("left")?)
        {
            let term = binary(
                v.str("operator")?,
                v.node("left")?.clone(),
                number(literal(v.node("right")?)?),
            );
            statements.push(
                Node::new("IndexAssignment")
                    .with("name", key)
                    .with("index", item.node("index")?.clone())
                    .with("value", term),
            );
        } else if !item.is("Print") || item.flag("newline") != Some(true) {
            return None;
        } else if access(v) {
            statements.push(output(v.clone()));
        } else if v.is("Length") && v.node("array")?.is_name(key) {
            statements.push(item.clone());
        } else {
            return None;
        }
    }
    Some(statements)
}

pub(super) fn specialize(program: &Node) -> Option<Node> {
    let main = program.node("main")?;
    let items = main.nodes("statements");
    if items.len() > 128
        || !main.nodes("parameters").is_empty()
        || ["mainParameters", "definitions", "imports"]
            .iter()
            .any(|k| !program.nodes(k).is_empty())
    {
        return None;
    }
    let items = items
        .into_iter()
        .filter(|n| !matches!(n.kind.as_str(), "Comment" | "Blank"))
        .collect::<Vec<_>>();
    let mut functions = BTreeMap::new();
    for f in program.nodes("functions") {
        if functions.insert(f.str("name")?, f).is_some() {
            return None;
        }
    }
    let statements = if functions.is_empty() && items.first()?.is("Declaration") {
        vector(&items)?
    } else {
        let mut output = Vec::new();
        for (i, item) in items.iter().enumerate() {
            output.extend(helper(item, &functions, i)?);
        }
        output
    };
    if statements.is_empty() {
        return None;
    }
    Some(
        program
            .clone()
            .with("functions", Vec::<Node>::new())
            .with("main", main.clone().with("statements", statements)),
    )
}
pub(super) fn operand(expr: &Node, sql: bool) -> Option<&Node> {
    let value = if sql {
        let [format, arg]: [&Node; 2] = expr.nodes("arguments").try_into().ok()?;
        if !expr.is("Call")
            || !expr.str("callee")?.eq_ignore_ascii_case("printf")
            || !format.is("Text")
            || format.str("value")? != "%.14g"
        {
            return None;
        }
        arg
    } else {
        expr
    };
    let right = value.node("right")?;
    if value.is(if sql { "SqlBinary" } else { "Binary" })
        && value.str("operator")? == "realDivide"
        && right.is_number(16.0)
        && right.str("type")? == "real"
    {
        value.node("left")
    } else {
        None
    }
}
