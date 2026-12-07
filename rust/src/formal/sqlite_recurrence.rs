//! Read and write the SQL syntax of closed recursive SQLite queries.
use super::parser::{Parsed, Parser};
use crate::meta::sqlite_recurrence::{
    BRANCH_LIMIT, Diagnostic, Plan, choice, condition, integer_expression, integer_literal,
    lift_recursion, operator_complement, sql_binding, state_binding, validate_transitions,
};
use crate::meta::{GrammarError, Node};
use std::collections::BTreeSet;

struct Relation {
    table: String,
    columns: Vec<String>,
}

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

fn update_expression(parser: &mut Parser, fail: Diagnostic, remaining: usize) -> Parsed {
    if !parser.accept("case") {
        return parser.expression();
    }
    if remaining == 0 {
        return Err(fail("too many nested SQLite CASE updates"));
    }
    let mut branches = Vec::new();
    loop {
        parser.expect("when")?;
        let test = parser.expression()?;
        parser.expect("then")?;
        let then = update_expression(parser, fail, remaining - 1)?;
        branches.push((test, then));
        if branches.len() > BRANCH_LIMIT {
            return Err(fail("too many SQLite CASE branches in one update"));
        }
        if !parser.is("when") {
            break;
        }
    }
    parser.expect("else")?;
    let otherwise = update_expression(parser, fail, remaining - 1)?;
    parser.expect("end")?;
    Ok(branches
        .into_iter()
        .rev()
        .fold(otherwise, |fallback, (test, then)| {
            choice(test, then, fallback)
        }))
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

fn seed_rows(
    parser: &mut Parser,
    seed: &Relation,
    fail: Diagnostic,
) -> Parsed<Vec<(i64, Vec<f64>)>> {
    parser.expect("values")?;
    let mut keys = BTreeSet::new();
    let mut rows = list(parser, |parser| {
        parser.expect("(")?;
        let values = list(parser, Parser::expression)?;
        parser.expect(")")?;
        let Some(values) = values
            .iter()
            .map(|value| integer_literal(value).map(|value| value + 0.0))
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
    Ok(rows)
}

fn recursion(
    parser: &mut Parser,
    seed: &Relation,
    state: &Relation,
    fail: Diagnostic,
) -> Parsed<(Vec<Node>, Node, bool)> {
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
        return Err(fail("expected the recursive term to carry the row key"));
    }
    let ordered = parser.accept("+");
    if ordered {
        let increment = parser.expression()?;
        if state.columns.len() != 2 || integer_literal(&increment) != Some(1.0) {
            return Err(fail(
                "expected a scalar state and a row key increment of one",
            ));
        }
    }
    parser.expect(",")?;
    let next = list(parser, |parser| {
        if ordered {
            parser.expression()
        } else {
            update_expression(parser, fail, BRANCH_LIMIT)
        }
    })?;
    parser.expect("from")?;
    if identifier(parser)? != state.table || next.len() + 1 != state.columns.len() {
        return Err(fail(
            "expected one update per state column from the recursive table",
        ));
    }
    parser.expect("where")?;
    let guard = parser.expression()?;
    parser.expect(")")?;
    Ok((next, guard, ordered))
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
    let (next, guard, ordered) = recursion(parser, &seed, &state, &fail)?;
    let (result, stop) = terminal_row(parser, &state, &fail)?;
    if ordered && (rows.len() != 1 || rows[0].0 != 0) {
        return Err(fail("expected one ordered seed with row key zero"));
    }
    let bindings = (0..state.columns.len() - 1)
        .map(state_binding)
        .collect::<Vec<_>>();
    let columns = state.columns[1..]
        .iter()
        .map(String::as_str)
        .zip(bindings.iter().map(String::as_str))
        .collect();
    let next = next
        .iter()
        .map(|item| integer_expression(item, &columns, &fail, true))
        .collect::<Parsed<Vec<_>>>()?;
    let guard = condition(&guard, &columns, &fail, true)?;
    let stop = condition(&stop, &columns, &fail, true)?;
    if ordered {
        if stop != guard {
            return Err(fail(
                "expected the ordered selection to match the recursive guard",
            ));
        }
    } else {
        let inverse = guard
            .str("operator")
            .and_then(operator_complement)
            .ok_or_else(|| fail("missing guard complement"))?;
        if stop != guard.clone().with("operator", inverse) {
            return Err(fail(
                "expected the final selection to be the complement of the recursive guard",
            ));
        }
    }
    let result = integer_expression(&result, &columns, &fail, true)?;
    let plan = Plan {
        ordered,
        rows: rows.into_iter().map(|(_, values)| values).collect(),
        bindings,
        guard,
        next,
        result,
    };
    validate_transitions(&plan, &fail, ordered)?;
    Ok(lift_recursion(plan))
}

fn write_choice(value: &Node) -> String {
    let mut text = String::from("CASE");
    let mut branch = value;
    for _ in 0..BRANCH_LIMIT {
        if !branch.is("Choice") {
            break;
        }
        let test = branch.node("test").expect("checked SQLite condition");
        let then = branch.node("then").expect("checked SQLite branch");
        text.push_str(&format!(
            " WHEN {} THEN {}",
            write_value(test),
            write_value(then)
        ));
        branch = branch.node("otherwise").expect("checked SQLite branch");
    }
    text.push_str(&format!(" ELSE {} END", write_value(branch)));
    text
}

fn write_value(expression: &Node) -> String {
    let field = |key| expression.node(key).expect("checked SQLite operand");
    match expression.kind.as_str() {
        "Number" => expression
            .number("value")
            .expect("checked SQLite integer")
            .to_string(),
        "Name" => sql_binding(expression.str("name").expect("checked SQLite binding")),
        "Unary" => format!("(-({}))", write_value(field("operand"))),
        "AbsoluteValue" => format!("abs({})", write_value(expression.nodes("arguments")[0])),
        "Choice" => write_choice(expression),
        _ => {
            let operator = match expression.str("operator").expect("checked SQLite operator") {
                "add" => "+",
                "subtract" => "-",
                "multiply" => "*",
                "divide" => "/",
                "remainder" => "%",
                "equal" => "=",
                "notEqual" => "<>",
                "less" => "<",
                "lessOrEqual" => "<=",
                "greater" => ">",
                "greaterOrEqual" => ">=",
                _ => unreachable!("checked SQLite integer operator"),
            };
            format!(
                "({} {operator} {})",
                write_value(field("left")),
                write_value(field("right"))
            )
        }
    }
}

pub(crate) fn write(plan: Plan) -> String {
    let columns = std::iter::once("ut_key".to_owned())
        .chain(plan.bindings.iter().map(|binding| sql_binding(binding)))
        .collect::<Vec<_>>()
        .join(", ");
    let values = plan
        .rows
        .iter()
        .enumerate()
        .map(|(key, row)| {
            let row = row
                .iter()
                .map(f64::to_string)
                .collect::<Vec<_>>()
                .join(", ");
            format!("({key}, {row})")
        })
        .collect::<Vec<_>>()
        .join(", ");
    let result = write_value(&plan.result);
    let guard = write_value(&plan.guard);
    let (key_update, selection) = if plan.ordered {
        ("ut_key + 1", guard.clone())
    } else {
        let complement = plan
            .guard
            .str("operator")
            .and_then(operator_complement)
            .expect("checked SQLite guard");
        (
            "ut_key",
            write_value(&plan.guard.with("operator", complement)),
        )
    };
    let next = plan
        .next
        .iter()
        .map(write_value)
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "WITH RECURSIVE\n  ut_seed({columns}) AS (VALUES {values}),\n  ut_step({columns}) AS (\n    SELECT {columns} FROM ut_seed\n    UNION ALL\n    SELECT {key_update}, {next}\n    FROM ut_step WHERE {guard}\n  )\nSELECT {result} FROM ut_step WHERE {selection} ORDER BY ut_key;"
    )
}
