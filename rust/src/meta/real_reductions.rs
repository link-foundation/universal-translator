//! Match a closed sum or sum of squares. Calls, bindings and the entire
//! loop participate in the match, so specialization cannot omit effects.
use super::sqlite_recurrence::executable_statements;
use super::{Node, binary, block, name, number, same_meaning};
use std::collections::HashMap;

const ARRAY: &str = "array<real>";
const CALLEE: &str = "reduce-vector";

pub(crate) struct Reduction {
    pub squared: bool,
    pub rows: Vec<Vec<f64>>,
}

fn real(value: f64) -> Node {
    number(value).with("type", "real")
}

fn definition(squared: bool, callee: &str, vector: &str, total: &str, element: &str) -> Node {
    let x = name(element).with("type", "real");
    let term = if squared {
        binary("multiply", x.clone(), x).with("type", "real")
    } else {
        x
    };
    let sum = name(total).with("type", "real");
    let assignment = Node::new("Assignment")
        .with("name", total)
        .with("operator", "=")
        .with(
            "value",
            binary("add", sum.clone(), term).with("type", "real"),
        );
    let body = block(vec![
        Node::new("Declaration")
            .with("name", total)
            .with("type", "real")
            .with("value", real(0.0))
            .with("mutable", true),
        Node::new("ForEach")
            .with("variable", element)
            .with("type", "real")
            .with("array", name(vector).with("type", ARRAY))
            .with("body", block(vec![assignment])),
        Node::new("Return").with("value", sum),
    ]);
    Node::new("Function")
        .with("name", callee)
        .with(
            "parameters",
            vec![
                Node::new("Parameter")
                    .with("name", vector)
                    .with("type", ARRAY),
            ],
        )
        .with("returnType", "real")
        .with("body", body)
        .with("comments", Vec::<String>::new())
        .with("blankAfter", true)
}

fn operation(function: &Node) -> Option<bool> {
    let [param] = function.nodes("parameters").try_into().ok()?;
    let [init, loop_, _] = executable_statements(function.node("body")?)
        .try_into()
        .ok()?;
    let callee = function.str("name")?;
    let vector = param.str("name")?;
    let total = init.str("name")?;
    let item = loop_.str("variable")?;
    if param.str("type")? != ARRAY
        || function.str("returnType")? != "real"
        || vector == total
        || vector == item
        || total == item
        || [vector, total, item].contains(&"")
    {
        return None;
    }
    [false, true]
        .into_iter()
        .find(|&squared| same_meaning(function, &definition(squared, callee, vector, total, item)))
}

// Each partial sum times 2^20 is an integer of magnitude at most 2^52.
pub(crate) fn valid(rows: &[Vec<f64>]) -> bool {
    !rows.is_empty()
        && rows.len() <= 256
        && rows.iter().map(Vec::len).sum::<usize>() <= 4096
        && rows.iter().flatten().all(|&x| {
            x.abs() <= 1024.0 && (x * 1024.0).fract() == 0.0 && !(x == 0.0 && x.is_sign_negative())
        })
}

fn literal(expr: &Node) -> Option<Vec<f64>> {
    literal_with_bindings(expr, None)
}

fn literal_with_bindings(
    expr: &Node,
    constants: Option<&HashMap<String, f64>>,
) -> Option<Vec<f64>> {
    let value = |x: &Node| x.is("Number").then(|| x.number("value")).flatten();
    match expr.kind.as_str() {
        "ArrayLiteral" => {
            let elements = expr.nodes("elements");
            if elements.len() > 4096 {
                return None;
            }
            elements
                .into_iter()
                .map(|element| {
                    if element.is("Name") {
                        constants?.get(element.str("name")?).copied()
                    } else {
                        value(element)
                    }
                })
                .collect()
        }
        "NewArray" => {
            let n = value(expr.node("length")?)?;
            let fill = value(expr.node("fill")?)?;
            if !(0.0..=4096.0).contains(&n) || n.fract() != 0.0 {
                return None;
            }
            Some(vec![fill; n as usize])
        }
        _ => None,
    }
}

fn output(statement: &Node, callee: &str, arrays: &HashMap<&str, Vec<f64>>) -> Option<Vec<f64>> {
    let call = statement.node("value")?;
    if !statement.is("Print")
        || !statement.flag("newline")?
        || !call.is("Call")
        || call.str("callee")? != callee
    {
        return None;
    }
    let [arg] = call.nodes("arguments").try_into().ok()?;
    if arg.is("Name") && arg.get("parts").is_none() {
        arrays.get(arg.str("name")?).cloned()
    } else {
        literal(arg)
    }
}

pub(crate) fn plan(program: &Node) -> Option<Reduction> {
    let [function] = program.nodes("functions").try_into().ok()?;
    let squared = operation(function)?;
    let main = program.node("main")?;
    let body = executable_statements(main);
    if body.len() > 512
        || ["definitions", "imports", "mainParameters"]
            .iter()
            .any(|key| !program.nodes(key).is_empty() || !program.texts(key).is_empty())
        || !main.nodes("parameters").is_empty()
        || !main.texts("parameters").is_empty()
    {
        return None;
    }
    let mut arrays = HashMap::new();
    let mut rows = Vec::new();
    let mut remaining = 4096usize;
    let mut outputs = 4096usize;
    for statement in body {
        if statement.is("Declaration") && statement.str("type")? == ARRAY {
            let row = literal(statement.node("value")?)?;
            remaining = remaining.checked_sub(row.len())?;
            if arrays.insert(statement.str("name")?, row).is_some() {
                return None;
            }
        } else {
            let row = output(statement, function.str("name")?, &arrays)?;
            outputs = outputs.checked_sub(row.len())?;
            rows.push(row);
        }
    }
    valid(&rows).then_some(Reduction { squared, rows })
}

pub(crate) fn lift(plan: Reduction) -> Node {
    let mut statements = Vec::new();
    let mut outputs = Vec::new();
    for (index, row) in plan.rows.into_iter().enumerate() {
        let id = format!("vector{index}");
        let value = if row.is_empty() {
            Node::new("NewArray")
                .with("length", number(0.0).with("type", "integer"))
                .with("fill", real(0.0))
        } else {
            Node::new("ArrayLiteral")
                .with("elements", row.into_iter().map(real).collect::<Vec<_>>())
        }
        .with("type", ARRAY);
        statements.push(
            Node::new("Declaration")
                .with("name", id.as_str())
                .with("type", ARRAY)
                .with("value", value)
                .with("mutable", false),
        );
        outputs.push(
            Node::new("Print").with("newline", true).with(
                "value",
                Node::new("Call")
                    .with("callee", CALLEE)
                    .with("type", "real")
                    .with("arguments", vec![name(id).with("type", ARRAY)]),
            ),
        );
    }
    statements.extend(outputs);
    Node::new("Program")
        .with("comments", Vec::<String>::new())
        .with("imports", Vec::<Node>::new())
        .with(
            "functions",
            vec![definition(
                plan.squared,
                CALLEE,
                "vector",
                "total",
                "coordinate",
            )],
        )
        .with("main", block(statements))
}

// Each awk definition has its own one-based codes. Keep the original
// four-operation definition readable alongside the extended scalar helper.
pub(crate) fn bash_operators(kind: &str) -> &'static [&'static str] {
    match kind {
        "RealArithmetic" => &["add", "subtract", "multiply", "realDivide"],
        "RealScalar" => &[
            "remainder",
            "power",
            "negate",
            "equal",
            "notEqual",
            "less",
            "lessOrEqual",
            "greater",
            "greaterOrEqual",
        ],
        _ => &[],
    }
}

pub(crate) fn bash_real_helper(item: &Node) -> Option<(&'static str, usize)> {
    let op = item.str("operator")?;
    let real = item.str("type") == Some("real");
    let kind = if item.is("Unary") && op == "negate" && real {
        "RealScalar"
    } else if item.is("Binary") {
        if real && bash_operators("RealArithmetic").contains(&op) {
            "RealArithmetic"
        } else {
            let types = [
                item.node("left")?.str("type")?,
                item.node("right")?.str("type")?,
            ];
            // Named integer exponents can be negative. Bash arithmetic
            // expansion only handles powers known to be integer-valued.
            if !(types.contains(&"real") || (op == "power" && real))
                || !types.iter().all(|t| matches!(*t, "integer" | "real"))
            {
                return None;
            }
            "RealScalar"
        }
    } else {
        return None;
    };
    bash_operators(kind)
        .iter()
        .position(|v| *v == op)
        .map(|i| (kind, i + 1))
}
// Fill and for-each are counting loops after lowering. Keep the original
// vector bounds and permit one addition of the element or its square.
fn numeric_loop(item: &Node) -> Option<bool> {
    let variable = item.str("variable")?;
    if !item.node("start")?.is_number(0.0) {
        return None;
    }
    let end = item.node("end")?;
    let steps = executable_statements(item.node("body")?);
    if let [store] = steps.as_slice() {
        let created = Node::new("NewArray")
            .with("length", end.clone())
            .with("fill", store.node("value")?.clone());
        return Some(
            store.is("IndexAssignment")
                && store.node("index")?.is_name(variable)
                && valid(&[literal(&created)?]),
        );
    }
    let [load, update] = steps.as_slice() else {
        return None;
    };
    let read = load.node("value")?;
    let element = load.str("name")?;
    let sum = update.node("value")?;
    let term = sum.node("right")?;
    Some(
        end.str("type") == Some("integer")
            && load.is("Declaration")
            && read.is("Index")
            && read.node("index")?.is_name(variable)
            && update.is("Assignment")
            && sum.str("operator") == Some("add")
            && sum.node("left")?.is_name(update.str("name")?)
            && (term.is_name(element)
                || (term.str("operator") == Some("multiply")
                    && term.node("left")?.is_name(element)
                    && term.node("right")?.is_name(element))),
    )
}

pub(crate) fn bash_real_formatter(item: &Node) -> bool {
    item.str("returnType") == Some("text")
        && item
            .nodes("parameters")
            .iter()
            .any(|p| matches!(p.str("type"), Some("real" | ARRAY)))
}

fn numeric_function(item: &Node) -> bool {
    let formatter = bash_real_formatter(item);
    let mut prints = false;
    if formatter
        || item
            .nodes("parameters")
            .iter()
            .any(|p| p.str("type") == Some(ARRAY))
    {
        super::walk(item, |node| prints |= node.is("Print"));
    }
    !prints
        && item
            .nodes("parameters")
            .iter()
            .all(|p| matches!(p.str("type"), Some("integer" | "real" | "array" | ARRAY)))
        && (formatter
            || matches!(
                item.str("returnType"),
                Some("integer" | "real" | "array" | ARRAY)
            ))
}

fn integer_power(item: &Node) -> bool {
    item.is("Binary")
        && item.str("operator") == Some("power")
        && item.str("type") == Some("real")
        && ["left", "right"]
            .iter()
            .all(|key| item.node(key).and_then(|n| n.str("type")) == Some("integer"))
}

fn remember_literal(constants: &mut HashMap<String, f64>, statement: &Node) {
    if statement.is("Declaration") {
        let name = statement.str("name").unwrap_or_default();
        if let Some(n) = statement
            .node("value")
            .filter(|v| v.is("Number"))
            .and_then(|v| v.number("value"))
        {
            constants.insert(name.to_owned(), n);
        } else {
            constants.remove(name);
        }
    }
}

// Resolve literal bindings in order before invoking awk for a potentially
// negative exponent. Reject singular, overflowing and underflowing powers.
fn bounded_powers(program: &Node) -> bool {
    const MAX: f64 = 9_007_199_254_740_991.0;
    fn read(operand: &Node, constants: &HashMap<String, f64>) -> Option<f64> {
        let value = match operand.kind.as_str() {
            "Number" => operand.number("value")?,
            "Name" => *constants.get(operand.str("name")?)?,
            "Binary"
                if operand.str("operator") == Some("power")
                    && operand.str("type") == Some("integer") =>
            {
                let base = read(operand.node("left")?, constants)?;
                let degree = read(operand.node("right")?, constants)?;
                if degree < 0.0 {
                    return None;
                }
                base.powf(degree)
            }
            _ => return None,
        };
        (value.abs() <= MAX && value.fract() == 0.0).then_some(value)
    }
    if !program.nodes("functions").is_empty() {
        return false;
    }
    let Some(main) = program.node("main") else {
        return false;
    };
    let mut constants: HashMap<String, f64> = HashMap::new();
    for statement in executable_statements(main) {
        if !matches!(statement.kind.as_str(), "Declaration" | "Print") {
            return false;
        }
        let read = |operand: &Node| read(operand, &constants);
        let mut safe = true;
        super::walk(statement, |item| {
            if integer_power(item) {
                let base = item.node("left").and_then(read);
                let degree = item.node("right").and_then(read);
                safe &= base.zip(degree).is_some_and(|(x, y)| {
                    let result = x.powf(y);
                    result.is_finite() && result.abs() <= MAX && (result != 0.0 || x == 0.0)
                });
            }
        });
        if !safe {
            return false;
        }
        remember_literal(&mut constants, statement);
    }
    true
}

// From a finite literal, division by at least two drops below one in
// at most 1024 iterations. Return the number of loops this proves safe.
fn scaling_loops(item: &Node, bounds: &HashMap<String, f64>) -> Option<usize> {
    let condition = item.node("condition")?;
    let left = condition.node("left")?;
    let name = left.str("name")?;
    let limit = condition.node("right")?;
    if !matches!(
        condition.str("operator"),
        Some("greater" | "greaterOrEqual")
    ) || !left.is("Name")
        || left.str("type") != Some("real")
        || !bounds.contains_key(name)
        || !limit.is("Number")
        || limit.number("value")? < 1.0
    {
        return None;
    }
    let steps = executable_statements(item.node("body")?);
    let scale = steps.first()?;
    if shrinks_value(scale, name) == Some(true)
        && (steps.len() == 1
            || (steps.len() == 2
                && bounds.get(steps[1].str("name")?) == Some(&0.0)
                && unit_counter(steps[1])?))
    {
        return Some(1);
    }
    digit_steps(&steps, name, bounds)?.then_some(2)
}

fn shrinks_value(scale: &Node, name: &str) -> Option<bool> {
    let value = scale.node("value")?;
    let divisor = value.node("right")?;
    Some(
        scale.is("Assignment")
            && scale.str("name") == Some(name)
            && value.str("operator") == Some("realDivide")
            && value.node("left")?.is_name(name)
            && divisor.is("Number")
            && divisor.number("value")? >= 2.0,
    )
}

// The inner loop may only count and subtract the current place. Since
// place >= 1 and the remainder is bounded by 1024, all passes together
// can execute at most 1024 subtractions.
fn digit_steps(steps: &[&Node], place: &str, bounds: &HashMap<String, f64>) -> Option<bool> {
    let [init, inner, append, marks @ .., scale] = steps else {
        return None;
    };
    let digit = init.str("name")?;
    let text = append.str("name")?;
    let rest = inner.node("condition")?.node("left")?.str("name")?;
    let distinct = std::collections::HashSet::from([place, digit, text, rest]);
    Some(
        distinct.len() == 4
            && init.is("Declaration")
            && init.str("type") == Some("integer")
            && init.node("value")?.is_number(0.0)
            && inner.is("While")
            && subtracts_place(inner, place, digit, bounds)?
            && appends_field(append, Some(digit))?
            && (marks.is_empty() || (marks.len() == 1 && appends_mark(marks[0], text, place)?))
            && shrinks_value(scale, place)?,
    )
}

fn subtracts_place(
    inner: &Node,
    place: &str,
    digit: &str,
    bounds: &HashMap<String, f64>,
) -> Option<bool> {
    let condition = inner.node("condition")?;
    let left = condition.node("left")?;
    let rest = left.str("name")?;
    let steps = executable_statements(inner.node("body")?);
    let [count, update] = steps.as_slice() else {
        return None;
    };
    let value = update.node("value")?;
    Some(
        condition.str("operator") == Some("greaterOrEqual")
            && left.is("Name")
            && left.str("type") == Some("real")
            && condition.node("right")?.is_name(place)
            && valid(&[vec![*bounds.get(rest)?]])
            && count.str("name") == Some(digit)
            && unit_counter(count)?
            && update.is("Assignment")
            && update.str("name") == Some(rest)
            && value.str("operator") == Some("subtract")
            && value.node("left")?.is_name(rest)
            && value.node("right")?.is_name(place),
    )
}

fn appends_field(item: &Node, digit: Option<&str>) -> Option<bool> {
    let value = item.node("value")?;
    let parts = value.nodes("parts");
    let [prefix, field] = parts.as_slice() else {
        return None;
    };
    Some(
        item.is("Assignment")
            && value.is("Interpolation")
            && prefix.is_name(item.str("name")?)
            && match digit {
                Some(name) => field.is_name(name),
                None => field.is("Text"),
            },
    )
}

fn appends_mark(item: &Node, text: &str, place: &str) -> Option<bool> {
    let condition = item.node("condition")?;
    let body = executable_statements(item.node("then")?);
    let [append] = body.as_slice() else {
        return None;
    };
    Some(
        item.is("If")
            && item.node("otherwise").is_none()
            && condition.str("operator") == Some("equal")
            && condition.node("left")?.is_name(place)
            && condition.node("right")?.is("Number")
            && append.str("name") == Some(text)
            && appends_field(append, None)?,
    )
}

fn unit_counter(count: &Node) -> Option<bool> {
    let name = count.str("name")?;
    let value = count.node("value")?;
    Some(
        count.is("Assignment")
            && value.str("type") == Some("integer")
            && matches!(value.str("operator"), Some("add" | "subtract"))
            && value.node("left")?.is_name(name)
            && value.node("right")?.is_number(1.0),
    )
}

// A successful comparison bounds the assigned product by the limit.
// Only values already at least one can grow, so a zero bound still
// proves a fresh counter.
fn growing_scale(item: &Node, bounds: &mut HashMap<String, f64>) -> Option<()> {
    let condition = item.node("condition")?;
    let left = condition.node("left")?;
    let limit = match left.kind.as_str() {
        "Name" => *bounds.get(left.str("name")?)?,
        "Number" => left.number("value")?,
        _ => return None,
    };
    let product = condition.node("right")?;
    let place = product.node("left")?;
    let factor = product.node("right")?;
    let steps = executable_statements(item.node("body")?);
    let [update] = steps.as_slice() else {
        return None;
    };
    let name = update.str("name")?;
    if !matches!(
        condition.str("operator"),
        Some("greater" | "greaterOrEqual")
    ) || product.str("operator") != Some("multiply")
        || !place.is_name(name)
        || place.str("type") != Some("real")
        || !factor.is("Number")
        || !update.is("Assignment")
        || !same_meaning(update.node("value")?, product)
    {
        return None;
    }
    let maximum = growth_bound(*bounds.get(name)?, limit, factor.number("value")?)?;
    bounds.insert(name.to_owned(), maximum);
    Some(())
}

fn growth_bound(start: f64, limit: f64, factor: f64) -> Option<f64> {
    let maximum = start.max(limit);
    // The final failed test also multiplies. Require exact integers even there.
    (start >= 1.0
        && factor >= 2.0
        && [start, limit, factor, maximum * factor]
            .into_iter()
            .all(|n| n.abs() <= super::tree::MAX_SAFE_INTEGER && n.fract() == 0.0))
    .then_some(maximum)
}

fn checked_loops(block: &Node) -> usize {
    let mut bounds = HashMap::new();
    let mut checked = 0;
    for item in executable_statements(block) {
        if item.is("While") {
            if growing_scale(item, &mut bounds).is_some() {
                checked += 1;
                continue;
            }
            checked += scaling_loops(item, &bounds).unwrap_or(0);
        }
        if item.is("Declaration") && item.node("value").is_some_and(|v| v.is("Number")) {
            remember_literal(&mut bounds, item);
        } else {
            bounds.clear();
        }
    }
    checked
}

fn arithmetic_node(item: &Node, constants: &HashMap<String, f64>) -> bool {
    match item.kind.as_str() {
        "Parameter" | "Comment" | "Blank" | "Block" | "Program" | "Return" | "Call" | "Print"
        | "Length" | "AbsoluteValue" | "Name" | "Text" | "Declaration" | "Assignment"
        | "Evaluate" => true,
        "Function" => numeric_function(item),
        "CountingLoop" => numeric_loop(item) == Some(true),
        // An elif test has no preceding statement in which to lift a call.
        "If" => {
            item.node("condition").and_then(|n| n.str("type")) == Some("boolean")
                && item
                    .node("otherwise")
                    .filter(|n| n.is("If"))
                    .and_then(|n| n.node("condition"))
                    .and_then(bash_real_helper)
                    .is_none()
        }
        "Interpolation" => {
            let parts = item.nodes("parts");
            matches!(parts.as_slice(), [part] if part.str("type") == Some("real"))
                || parts.iter().all(|p| p.is("Name") || p.is("Text"))
        }
        "ArrayLiteral" => {
            item.str("type") != Some(ARRAY)
                || literal_with_bindings(item, Some(constants)).is_some_and(|row| valid(&[row]))
        }
        "Index" | "IndexAssignment" => item.node("index").is_some_and(|index| {
            index.str("type") == Some("integer")
                || (index.is("Name") && index.str("type").is_none())
        }),
        "Unary" => bash_real_helper(item).is_some(),
        "Binary" => {
            (item.str("type") != Some("real")
                && ["left", "right"]
                    .iter()
                    .all(|key| item.node(key).and_then(|n| n.str("type")) == Some("integer")))
                || (bash_real_helper(item).is_some()
                    && (!matches!(item.str("operator"), Some("realDivide" | "remainder"))
                        || item
                            .node("right")
                            .is_some_and(|n| n.is("Number") && n.number("value") != Some(0.0))))
        }
        "Number" => item.number("value").is_some_and(f64::is_finite),
        _ => false,
    }
}

fn formatted_type(value: Option<&str>) -> bool {
    matches!(value, Some("text" | "integer" | "real" | "array" | ARRAY))
}

fn iterative_formatter(function: &Node) -> bool {
    if !bash_real_formatter(function) {
        return false;
    }
    let mut iterates = false;
    if let Some(body) = function.node("body") {
        super::walk(body, |item| {
            iterates |= item.is("CountingLoop") || item.is("While")
        });
    }
    iterates
}

// Numeric kernels can consume and produce non-dyadic values when their
// output is formatted by the program itself. Keep binary64 intermediates
// in awk and never expose the shell's decimal spelling as user output.
fn formatted_arithmetic(program: &Node) -> bool {
    if !program
        .nodes("functions")
        .into_iter()
        .any(iterative_formatter)
    {
        return false;
    }
    let constants = HashMap::new();
    let mut supported = true;
    let mut output = false;
    super::walk(program, |item| {
        supported &= match item.kind.as_str() {
            "WriteFile" | "Print" => {
                output = true;
                item.is("WriteFile")
                    || item.node("value").and_then(|v| v.str("type")) == Some("text")
            }
            "Function" => {
                item.nodes("parameters")
                    .iter()
                    .all(|p| formatted_type(p.str("type")))
                    && formatted_type(item.str("returnType"))
            }
            "ArrayLiteral" => {
                item.str("type") != Some(ARRAY)
                    || item
                        .nodes("elements")
                        .iter()
                        .all(|e| matches!(e.str("type"), Some("real" | "integer")))
            }
            "Binary" => {
                arithmetic_node(item, &constants)
                    || (item.str("operator") == Some("realDivide")
                        && item.node("right").is_some_and(|r| !r.is("Number")))
                    || (matches!(
                        item.str("operator"),
                        Some("and" | "or" | "equal" | "notEqual")
                    ) && ["left", "right"]
                        .iter()
                        .all(|key| item.node(key).and_then(|n| n.str("type")) == Some("boolean")))
            }
            "Unary" => {
                item.str("operator") == Some("negate")
                    && matches!(item.str("type"), Some("integer" | "real"))
            }
            "Interpolation" => item
                .nodes("parts")
                .iter()
                .all(|p| matches!(p.str("type"), Some("text" | "integer"))),
            "CountingLoop" | "While" | "LoopControl" | "TextCompare" | "TextLength"
            | "TextItem" => true,
            _ => arithmetic_node(item, &constants),
        }
    });
    supported && output
}

pub(crate) fn bash_arithmetic(program: &Node) -> bool {
    let mut supported = true;
    let mut check_powers = false;
    let mut unchecked = 0usize;
    // Resolve numeric bindings only within one straight-line scope.
    let mut constants = HashMap::new();
    let straight = program.nodes("functions").is_empty()
        && program.node("main").is_some_and(|main| {
            executable_statements(main).iter().all(|item| {
                matches!(
                    item.kind.as_str(),
                    "Declaration" | "IndexAssignment" | "Print"
                )
            })
        });
    super::walk(program, |item| {
        if straight {
            remember_literal(&mut constants, item);
        }
        // Walk visits children first. Only a containing block can prove
        // the starting value, so an isolated loop remains unsupported.
        if item.is("While") {
            unchecked += 1;
            return;
        }
        if unchecked > 0 && item.is("Block") {
            unchecked -= checked_loops(item);
        }
        check_powers |= integer_power(item);
        supported &= arithmetic_node(item, &constants);
    });
    ((supported && unchecked == 0) || formatted_arithmetic(program))
        && (!check_powers || bounded_powers(program))
}
