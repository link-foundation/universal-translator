//! Lift closed linear recursive CTEs with independent integer seed rows.
use super::parser::{Parsed, Parser};
use crate::meta::tree::MAX_SAFE_INTEGER;
use crate::meta::{GrammarError, Node, binary, block, name, number};
use std::collections::{BTreeMap, BTreeSet};

const TRANSITION_LIMIT: usize = 20_000;

struct Relation {
    table: String,
    columns: Vec<String>,
}

type Diagnostic<'a> = &'a dyn Fn(&str) -> GrammarError;

fn identifier(parser: &mut Parser) -> Parsed<String> {
    parser.expect_name().map(|name| name.to_ascii_lowercase())
}

fn list<T>(parser: &mut Parser, mut item: impl FnMut(&mut Parser) -> Parsed<T>) -> Parsed<Vec<T>> {
    let mut items = vec![item(parser)?];
    while parser.accept(",") {
        items.push(item(parser)?);
    }
    Ok(items)
}

fn cte(parser: &mut Parser, fail: Diagnostic) -> Parsed<Relation> {
    parser.skip_newlines();
    let table = identifier(parser)?;
    parser.expect("(")?;
    let columns = list(parser, identifier)?;
    parser.expect(")")?;
    parser.expect("as")?;
    parser.expect("(")?;
    if columns.len() < 2 || columns.iter().collect::<BTreeSet<_>>().len() != columns.len() {
        return Err(fail("expected a row key and distinct state columns"));
    }
    Ok(Relation { table, columns })
}

fn safe_integer(value: f64) -> bool {
    value.abs() <= MAX_SAFE_INTEGER && value.fract() == 0.0
}

fn integer_literal(value: &Node) -> Option<f64> {
    if !value.is("Number") || value.str("type") == Some("real") {
        return None;
    }
    let value = value.number("value")?;
    safe_integer(value).then_some(value + 0.0)
}

fn seed_rows(parser: &mut Parser, seed: &Relation, fail: Diagnostic) -> Parsed<Vec<Vec<f64>>> {
    parser.expect("values")?;
    let mut keys = BTreeSet::new();
    let mut rows = list(parser, |parser| {
        parser.expect("(")?;
        let values = list(parser, Parser::expression)?;
        parser.expect(")")?;
        let Some(values) = values
            .iter()
            .map(integer_literal)
            .collect::<Option<Vec<_>>>()
        else {
            return Err(fail("expected safe integer literals for every seed column"));
        };
        if values.len() != seed.columns.len() {
            return Err(fail("expected safe integer literals for every seed column"));
        }
        let key = values[0] as i64;
        if !keys.insert(key) {
            return Err(fail("expected a distinct seed key for every row"));
        }
        Ok((key, values[1..].to_vec()))
    })?;
    parser.expect(")")?;
    rows.sort_unstable_by_key(|(key, _)| *key);
    Ok(rows.into_iter().map(|(_, values)| values).collect())
}

fn operator_complement(operator: &str) -> Option<&'static str> {
    match operator {
        "equal" => Some("notEqual"),
        "notEqual" => Some("equal"),
        "less" => Some("greaterOrEqual"),
        "lessOrEqual" => Some("greater"),
        "greater" => Some("lessOrEqual"),
        "greaterOrEqual" => Some("less"),
        _ => None,
    }
}

fn integer_expression(
    expression: &Node,
    columns: &BTreeMap<&str, &str>,
    fail: Diagnostic,
) -> Parsed {
    let unsupported = || fail("expected portable integer arithmetic over the recursion state");
    let sub = |operand| integer_expression(operand, columns, fail);
    if let Some(value) = integer_literal(expression) {
        return Ok(number(value));
    }
    let operator = expression.str("operator").unwrap_or_default();
    match expression.kind.as_str() {
        "Name" if !expression.fields.contains_key("parts") => {
            let column = expression
                .str("name")
                .unwrap_or_default()
                .to_ascii_lowercase();
            columns
                .get(column.as_str())
                .map(|binding| name(*binding))
                .ok_or_else(unsupported)
        }
        "SqlBinary" if matches!(operator, "add" | "subtract" | "multiply" | "remainder") => {
            Ok(binary(
                operator,
                sub(expression.node("left").ok_or_else(unsupported)?)?,
                sub(expression.node("right").ok_or_else(unsupported)?)?,
            ))
        }
        "SqlUnary" if operator == "negate" => {
            Ok(Node::new("Unary").with("operator", operator).with(
                "operand",
                sub(expression.node("operand").ok_or_else(unsupported)?)?,
            ))
        }
        "Call"
            if expression
                .str("callee")
                .is_some_and(|callee| callee.eq_ignore_ascii_case("abs")) =>
        {
            let [argument] = expression
                .nodes("arguments")
                .try_into()
                .map_err(|_| unsupported())?;
            Ok(Node::new("AbsoluteValue").with("arguments", vec![sub(argument)?]))
        }
        _ => Err(unsupported()),
    }
}

fn condition(expression: &Node, columns: &BTreeMap<&str, &str>, fail: Diagnostic) -> Parsed {
    let unsupported = || fail("expected an integer comparison for the recursion guard");
    let operator = expression.str("operator").ok_or_else(unsupported)?;
    if !expression.is("SqlBinary") || operator_complement(operator).is_none() {
        return Err(unsupported());
    }
    Ok(binary(
        operator,
        integer_expression(
            expression.node("left").ok_or_else(unsupported)?,
            columns,
            fail,
        )?,
        integer_expression(
            expression.node("right").ok_or_else(unsupported)?,
            columns,
            fail,
        )?,
    ))
}

fn recursion(
    parser: &mut Parser,
    seed: &Relation,
    state: &Relation,
    fail: Diagnostic,
) -> Parsed<(Vec<Node>, Node)> {
    if state.table == seed.table || state.columns.len() != seed.columns.len() {
        return Err(fail(
            "expected a separate recursive table with the seed arity",
        ));
    }
    parser.expect("select")?;
    let initial = list(parser, identifier)?;
    parser.expect("from")?;
    if identifier(parser)? != seed.table || initial != seed.columns {
        return Err(fail(
            "expected the recursive seed to project every seed column in order",
        ));
    }
    parser.expect("union")?;
    parser.expect("all")?;
    parser.expect("select")?;
    if identifier(parser)? != state.columns[0] {
        return Err(fail("expected the recursive term to preserve the row key"));
    }
    parser.expect(",")?;
    let next = list(parser, Parser::expression)?;
    parser.expect("from")?;
    if identifier(parser)? != state.table || next.len() + 1 != state.columns.len() {
        return Err(fail(
            "expected one update per state column from the recursive table",
        ));
    }
    parser.expect("where")?;
    let guard = parser.expression()?;
    parser.expect(")")?;
    Ok((next, guard))
}

fn terminal_row(parser: &mut Parser, state: &Relation, fail: Diagnostic) -> Parsed<(Node, Node)> {
    parser.skip_newlines();
    parser.expect("select")?;
    let result = parser.expression()?;
    parser.expect("from")?;
    if identifier(parser)? != state.table {
        return Err(fail(
            "expected the final selection to read the recursive table",
        ));
    }
    parser.expect("where")?;
    let stop = parser.expression()?;
    parser.expect("order")?;
    parser.expect("by")?;
    if identifier(parser)? != state.columns[0] {
        return Err(fail("expected terminal rows ordered by the seed key"));
    }
    parser.accept("asc");
    parser.end_statement()?;
    Ok((result, stop))
}

fn evaluate_integer(expression: &Node, values: &BTreeMap<&str, f64>) -> Option<f64> {
    let evaluate = |operand| evaluate_integer(operand, values);
    let result = match expression.kind.as_str() {
        "Number" => expression.number("value")?,
        "Name" => *values.get(expression.str("name")?)?,
        "Unary" => -evaluate(expression.node("operand")?)?,
        "AbsoluteValue" => evaluate(expression.nodes("arguments")[0])?.abs(),
        "Binary" => {
            let left = evaluate(expression.node("left")?)?;
            let right = evaluate(expression.node("right")?)?;
            match expression.str("operator")? {
                "add" => left + right,
                "subtract" => left - right,
                "multiply" => left * right,
                "remainder" => left % right,
                _ => return None,
            }
        }
        _ => return None,
    };
    safe_integer(result).then_some(result)
}

fn validate_transitions(
    rows: &[Vec<f64>],
    bindings: &[String],
    guard: &Node,
    next: &[Node],
    result: &Node,
    fail: Diagnostic,
) -> Parsed<()> {
    let calc_error = || fail("integer overflow or zero remainder divisor in recursive query");
    let left = guard.node("left").ok_or_else(calc_error)?;
    let right = guard.node("right").ok_or_else(calc_error)?;
    let operator = guard.str("operator").ok_or_else(calc_error)?;
    let bind = |row: Vec<_>| bindings.iter().map(String::as_str).zip(row).collect();
    let mut remaining = TRANSITION_LIMIT;
    for row in rows {
        let mut values = bind(row.clone());
        loop {
            let evaluate =
                |expression| evaluate_integer(expression, &values).ok_or_else(calc_error);
            let a = evaluate(left)?;
            let b = evaluate(right)?;
            let take_step = match operator {
                "equal" => a == b,
                "notEqual" => a != b,
                "less" => a < b,
                "lessOrEqual" => a <= b,
                "greater" => a > b,
                "greaterOrEqual" => a >= b,
                _ => return Err(calc_error()),
            };
            if !take_step {
                evaluate(result)?;
                break;
            }
            remaining = remaining.checked_sub(1).ok_or_else(|| {
                fail("could not prove termination within the recursive query analysis budget")
            })?;
            values = bind(next.iter().map(evaluate).collect::<Parsed<_>>()?);
        }
    }
    Ok(())
}

fn lift_recursion(
    rows: Vec<Vec<f64>>,
    bindings: Vec<String>,
    guard: Node,
    next: Vec<Node>,
    result: Node,
) -> Node {
    let callee = "sqliteRecurrence";
    let temporary = |index: usize| format!("sqliteNext{}", index + 1);
    let mut updates = next
        .into_iter()
        .enumerate()
        .map(|(index, value)| {
            Node::new("Declaration")
                .with("name", temporary(index))
                .with("value", value)
                .with("type", "integer")
        })
        .collect::<Vec<_>>();
    updates.extend(bindings.iter().enumerate().map(|(index, binding)| {
        Node::new("Assignment")
            .with("name", binding.as_str())
            .with("operator", "=")
            .with("value", name(&temporary(index)))
    }));
    let loop_ = Node::new("While")
        .with("condition", guard)
        .with("body", block(updates));
    // SQLite renders zero without a sign, including zero remainders.
    let result = Node::new("Return").with("value", binary("add", result, number(0.0)));
    let parameters = bindings
        .into_iter()
        .map(|binding| {
            Node::new("Parameter")
                .with("name", binding)
                .with("type", "integer")
        })
        .collect::<Vec<_>>();
    let function = Node::new("Function")
        .with("name", callee)
        .with("parameters", parameters)
        .with("returnType", "integer")
        .with("body", block(vec![loop_, result]));
    let mut statements = vec![function];
    statements.extend(rows.into_iter().map(|row| {
        let call = Node::new("Call")
            .with("callee", callee)
            .with("arguments", row.into_iter().map(number).collect::<Vec<_>>());
        Node::new("Print").with("value", call).with("newline", true)
    }));
    Node::new("Statements").with("statements", statements)
}

pub(super) fn read(parser: &mut Parser) -> Parsed {
    let line = parser.current().line;
    let fail = |message: &str| {
        GrammarError::syntax(
            format!("Unsupported recursive SQLite query: {message}"),
            line,
        )
    };
    parser.expect("with")?;
    parser.expect("recursive")?;
    let seed = cte(parser, &fail)?;
    let rows = seed_rows(parser, &seed, &fail)?;
    parser.expect(",")?;
    let state = cte(parser, &fail)?;
    let (next, guard) = recursion(parser, &seed, &state, &fail)?;
    let (result, stop) = terminal_row(parser, &state, &fail)?;
    let bindings = (1..state.columns.len())
        .map(|index| format!("sqliteState{index}"))
        .collect::<Vec<_>>();
    let columns = state.columns[1..]
        .iter()
        .map(String::as_str)
        .zip(bindings.iter().map(String::as_str))
        .collect();
    let next = next
        .iter()
        .map(|item| integer_expression(item, &columns, &fail))
        .collect::<Parsed<Vec<_>>>()?;
    let guard = condition(&guard, &columns, &fail)?;
    let stop = condition(&stop, &columns, &fail)?;
    let inverse = guard
        .str("operator")
        .and_then(operator_complement)
        .ok_or_else(|| fail("missing guard complement"))?;
    if stop != guard.clone().with("operator", inverse) {
        return Err(fail(
            "expected the final selection to be the complement of the recursive guard",
        ));
    }
    let result = integer_expression(&result, &columns, &fail)?;
    validate_transitions(&rows, &bindings, &guard, &next, &result, &fail)?;
    Ok(lift_recursion(rows, bindings, guard, next, result))
}
