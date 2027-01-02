//! Read and write the SQL syntax of closed recursive SQLite queries.
use super::lexer::TokenType;
use super::parser::{Parsed, Parser};
use crate::meta::counted_line_output::LineLayout;
use crate::meta::sqlite_recurrence::{
    BRANCH_LIMIT, CountedOutput, Diagnostic, PeriodicOutput, Plan, Projection, choice, condition,
    integer_expression, integer_literal, lift_periodic_output, lift_projection, lift_recursion,
    operator_complement, read_projection, sql_binding, state_binding, validate_projection,
    validate_transitions,
};
use crate::meta::tree::MAX_SAFE_INTEGER;
use crate::meta::{GrammarError, Node, block, name, number, text};
use std::collections::BTreeSet;

struct Relation {
    table: String,
    columns: Vec<String>,
    names: Vec<String>,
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
    parser.skip_newlines();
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
        parser.skip_newlines();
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
    parser.skip_newlines();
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
    let names = list(parser, Parser::expect_name)?;
    let columns = names
        .iter()
        .map(|name| name.to_ascii_lowercase())
        .collect::<Vec<_>>();
    parser.expect(")")?;
    parser.expect("as")?;
    parser.expect("(")?;
    if columns.iter().collect::<BTreeSet<_>>().len() != columns.len() {
        return Err(fail("expected a row key and distinct state columns"));
    }
    Ok(Relation {
        table,
        columns,
        names,
    })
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
        if integer_literal(&increment) != Some(1.0) {
            return Err(fail("expected a row key increment of one"));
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
    parser.skip_newlines();
    parser.expect("from")?;
    if identifier(parser)? != state.table {
        return Err(fail(
            "expected the final selection to read the recursive table",
        ));
    }
    parser.skip_newlines();
    parser.expect("where")?;
    let stop = parser.expression()?;
    parser.skip_newlines();
    parser.expect("order")?;
    parser.expect("by")?;
    if identifier(parser)? != state.columns[0] {
        return Err(fail("expected terminal rows ordered by the seed key"));
    }
    parser.accept("asc");
    parser.end_statement()?;
    Ok((result, stop))
}

fn expect_column(parser: &mut Parser, expected: &str, fail: Diagnostic) -> Parsed<()> {
    if identifier(parser)? != expected {
        return Err(fail(&format!(
            "expected the relation reference \"{expected}\""
        )));
    }
    Ok(())
}

fn read_index(parser: &mut Parser, fail: Diagnostic) -> Parsed<u64> {
    let token = parser.next()?;
    let unsupported = || fail("expected a nonnegative safe integer index");
    if token.kind != TokenType::Number {
        return Err(unsupported());
    }
    token
        .value
        .parse::<u64>()
        .ok()
        .filter(|index| *index <= MAX_SAFE_INTEGER as u64)
        .ok_or_else(unsupported)
}

fn expect_index(parser: &mut Parser, expected: u64, fail: Diagnostic) -> Parsed<()> {
    if read_index(parser, fail)? != expected {
        return Err(fail(&format!("expected the index {expected}")));
    }
    Ok(())
}

fn read_text(parser: &mut Parser, fail: Diagnostic) -> Parsed<String> {
    let value = parser.expression()?;
    if !value.is("Text") {
        return Err(fail("expected literal SQLite text"));
    }
    Ok(value.str("value").unwrap_or("").into())
}

fn next_index(parser: &mut Parser, column: &str, fail: Diagnostic) -> Parsed<()> {
    expect_column(parser, column, fail)?;
    parser.expect("+")?;
    expect_index(parser, 1, fail)
}

fn range_query(parser: &mut Parser, seed: &Relation, fail: Diagnostic) -> Parsed<(u64, u64)> {
    let outside = &seed.columns[0];
    parser.expect("select")?;
    let start = read_index(parser, fail)?;
    parser.expect("where")?;
    expect_index(parser, start, fail)?;
    parser.expect("<")?;
    let end = read_index(parser, fail)?;
    parser.expect("union")?;
    parser.expect("all")?;
    parser.expect("select")?;
    next_index(parser, outside, fail)?;
    parser.expect("from")?;
    expect_column(parser, &seed.table, fail)?;
    parser.expect("where")?;
    next_index(parser, outside, fail)?;
    parser.expect("<")?;
    expect_index(parser, end, fail)?;
    parser.expect(")")?;
    Ok((start, end))
}

fn row_query(
    parser: &mut Parser,
    seed: &Relation,
    state: &Relation,
    fail: Diagnostic,
) -> Parsed<(u64, Option<u64>, String)> {
    let error = || fail("expected a distinct row relation carrying the range index");
    let [outside, inside, row] = state.columns.as_slice() else {
        return Err(error());
    };
    if state.table == seed.table || outside != &seed.columns[0] {
        return Err(error());
    }
    parser.expect("select")?;
    expect_column(parser, outside, fail)?;
    parser.expect(",")?;
    let position = read_index(parser, fail)?;
    parser.expect(",")?;
    if !read_text(parser, fail)?.is_empty() {
        return Err(fail("expected each row to start empty"));
    }
    parser.expect("from")?;
    expect_column(parser, &seed.table, fail)?;
    parser.expect("union")?;
    parser.expect("all")?;
    parser.expect("select")?;
    expect_column(parser, outside, fail)?;
    parser.expect(",")?;
    next_index(parser, inside, fail)?;
    parser.expect(",")?;
    expect_column(parser, row, fail)?;
    parser.expect("||")?;
    let value = read_text(parser, fail)?;
    parser.expect("from")?;
    expect_column(parser, &state.table, fail)?;
    parser.expect("where")?;
    expect_column(parser, inside, fail)?;
    parser.expect("<")?;
    let limit = if parser.kind(0) == TokenType::Name {
        expect_column(parser, outside, fail)?;
        None
    } else {
        Some(read_index(parser, fail)?)
    };
    parser.expect(")")?;
    Ok((position, limit, value))
}

fn counting_loop(variable: String, start: u64, end: Node, statements: Vec<Node>) -> Node {
    Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", number(start as f64))
        .with("end", end)
        .with("body", block(statements))
}

fn print(value: String, newline: bool) -> Node {
    Node::new("Print")
        .with("value", text(value))
        .with("newline", newline)
}

fn counted_output(
    parser: &mut Parser,
    seed: &Relation,
    state: &Relation,
    (start, end): (u64, u64),
    fail: Diagnostic,
) -> Parsed {
    let (position, limit, value) = row_query(parser, seed, state, fail)?;
    let (result, stop) = terminal_row(parser, state, fail)?;
    let column_is = |node: &Node, expected: &str| {
        node.is("Name")
            && node
                .str("name")
                .is_some_and(|name| name.eq_ignore_ascii_case(expected))
    };
    if !column_is(&result, &state.columns[2])
        || !stop.is("SqlBinary")
        || stop.str("operator") != Some("greaterOrEqual")
        || !stop
            .node("left")
            .is_some_and(|left| column_is(left, &state.columns[1]))
        || !stop.node("right").is_some_and(|right| match limit {
            Some(limit) => integer_literal(right) == Some(limit as f64),
            None => column_is(right, &state.columns[0]),
        })
    {
        return Err(fail("expected only the first complete result for each row"));
    }
    let plan = CountedOutput {
        outer: seed.names[0].clone(),
        inner: state.names[1].clone(),
        start,
        end,
        position,
        limit,
        value,
    };
    if !plan.is_bounded() {
        return Err(fail("expected bounded text output"));
    }
    let limit = plan
        .limit
        .map_or_else(|| name(plan.outer.clone()), |limit| number(limit as f64));
    let inner = counting_loop(
        plan.inner,
        plan.position,
        limit,
        vec![print(plan.value, false)],
    );
    Ok(counting_loop(
        plan.outer,
        plan.start,
        number(plan.end as f64),
        vec![inner, print(String::new(), true)],
    ))
}

fn periodic_output(
    parser: &mut Parser,
    seed: &Relation,
    state: &Relation,
    (start, end): (u64, u64),
    fail: Diagnostic,
) -> Parsed {
    let index = &state.columns[0];
    let result = &state.columns[1];
    if state.table == seed.table || index != &seed.columns[0] {
        return Err(fail(
            "expected a separate line relation carrying the range index",
        ));
    }
    parser.expect("select")?;
    expect_column(parser, index, fail)?;
    parser.expect(",")?;
    parser.expect("group_concat")?;
    parser.expect("(")?;
    expect_column(parser, index, fail)?;
    parser.expect(",")?;
    let separator = read_text(parser, fail)?;
    parser.expect(")")?;
    parser.expect("over")?;
    parser.expect("(")?;
    parser.expect("partition")?;
    parser.expect("by")?;
    parser.expect("(")?;
    expect_column(parser, index, fail)?;
    parser.expect("+")?;
    let offset = read_index(parser, fail)?;
    parser.expect(")")?;
    parser.expect("/")?;
    let period = read_index(parser, fail)?;
    parser.expect("order")?;
    parser.expect("by")?;
    expect_column(parser, index, fail)?;
    parser.accept("asc");
    parser.expect(")")?;
    parser.expect("from")?;
    expect_column(parser, &seed.table, fail)?;
    parser.expect(")")?;
    if period.checked_sub(1) != Some(offset) {
        return Err(fail("expected the period minus one as the group offset"));
    }

    parser.skip_newlines();
    parser.expect("select")?;
    expect_column(parser, result, fail)?;
    parser.expect("from")?;
    expect_column(parser, &state.table, fail)?;
    parser.expect("where")?;
    expect_column(parser, index, fail)?;
    parser.expect("%")?;
    expect_index(parser, period, fail)?;
    parser.expect("=")?;
    expect_index(parser, 0, fail)?;
    parser.expect("order")?;
    parser.expect("by")?;
    expect_column(parser, index, fail)?;
    parser.accept("asc");
    parser.end_statement()?;
    let plan = PeriodicOutput {
        layout: LineLayout { start, end, period },
        separator,
    };
    if !plan.is_bounded() {
        return Err(fail("expected bounded text output ending at a flush"));
    }
    Ok(lift_periodic_output(plan))
}

#[derive(Default)]
pub(super) struct SqliteQueries {
    pub(super) draw_loop: bool,
    pub(super) file_items: Option<usize>,
    pub(super) flow_items: Option<usize>,
    pub(super) indexed_array: bool,
    pub(super) fragment_rows: bool,
    pub(super) directives_used: bool,
    pub(super) redirect_to_stderr: bool,
    pub(super) unterminated_scalar: bool,
    recurrence_bindings: usize,
}

fn ordered_selection(parser: &mut Parser, seed: &Relation, fail: Diagnostic) -> Parsed {
    let column = &seed.columns[0];
    parser.skip_newlines();
    parser.expect("select")?;
    let selection = update_expression(parser, fail, BRANCH_LIMIT)?;
    parser.skip_newlines();
    parser.expect("from")?;
    expect_column(parser, &seed.table, fail)?;
    parser.skip_newlines();
    parser.expect("order")?;
    parser.expect("by")?;
    expect_column(parser, column, fail)?;
    parser.accept("asc");
    parser.end_statement()?;
    Ok(selection)
}

fn projected_output(
    parser: &mut Parser,
    seed: &Relation,
    (start, end): (u64, u64),
    fail: Diagnostic,
) -> Parsed {
    let column = &seed.columns[0];
    let selection = ordered_selection(parser, seed, fail)?;
    let result = read_projection(&selection, column, fail)?;
    let plan = Projection { start, end, result };
    validate_projection(&plan, fail)?;
    Ok(lift_projection(plan))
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
    if seed.table == "ut_repeat" && seed.columns == ["ut_key", "ut_text", "ut_left", "ut_line"] {
        return read_repetitions(parser, &fail);
    }
    if seed.table == "ut_list" && seed.columns == ["ut_index", "ut_value"] {
        let values = seed_rows(parser, &seed, &fail)?
            .into_iter()
            .map(|(_, row)| row[0])
            .collect();
        let selection = ordered_selection(parser, &seed, &fail)?;
        let statements = crate::meta::sqlite_list::read(values, &selection)
            .ok_or_else(|| fail("expected bounded ordered integer output"))?;
        parser.state::<SqliteQueries>().flow_items = Some(statements.len());
        return Ok(Node::new("Statements").with("statements", statements));
    }
    if seed.table == "ut_run"
        && seed
            .columns
            .iter()
            .take(3)
            .map(String::as_str)
            .eq(["ut_tick", "ut_pc", "ut_row"])
    {
        let flow = super::sqlite_flow::read(parser, &seed.columns, &fail)?;
        parser.state::<SqliteQueries>().flow_items = Some(flow.nodes("statements").len());
        return Ok(flow);
    }
    if seed.columns.len() == 3 && parser.is("select") {
        parser.state::<SqliteQueries>().draw_loop = true;
        return super::sqlite_draw_loop::read(parser, &seed.table, &seed.names, &fail);
    }
    if seed.table == "ut_fill"
        && seed.columns.len() == 2
        && seed.columns[0] == "ut_position"
        && parser.is("select")
    {
        parser.state::<SqliteQueries>().indexed_array = true;
        return super::sqlite_indexed_array::read(parser, seed.names[1].clone(), &fail);
    }
    if seed.columns.len() == 1 {
        let bounds = range_query(parser, &seed, &fail)?;
        parser.skip_newlines();
        if !parser.accept(",") {
            return projected_output(parser, &seed, bounds, &fail);
        }
        let state = cte(parser, &fail)?;
        return if state.columns.len() == 2 {
            periodic_output(parser, &seed, &state, bounds, &fail)
        } else {
            counted_output(parser, &seed, &state, bounds, &fail)
        };
    }
    let rows = seed_rows(parser, &seed, &fail)?;
    parser.expect(",")?;
    let state = cte(parser, &fail)?;
    let (next, guard, ordered) = recursion(parser, &seed, &state, &fail)?;
    let (result, stop) = terminal_row(parser, &state, &fail)?;
    if ordered && (rows.len() != 1 || rows[0].0 != 0) {
        return Err(fail("expected one ordered seed with row key zero"));
    }
    let offset = if ordered {
        let index = &mut parser.state::<SqliteQueries>().recurrence_bindings;
        let offset = *index;
        *index += state.columns.len() - 1;
        offset
    } else {
        0
    };
    let bindings = (0..state.columns.len() - 1)
        .map(|index| state_binding(offset + index))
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

pub(crate) fn write_list(
    plan: crate::meta::sqlite_list::Plan,
    quote: impl Fn(&str) -> String,
) -> String {
    let rows = plan
        .values
        .iter()
        .enumerate()
        .map(|(index, n)| format!("({index}, {n})"))
        .collect::<Vec<_>>()
        .join(", ");
    let result = if let Some(case) = plan.selection {
        let test = write_integer_value(&case.guard, |_| "ut_value".to_owned());
        format!(
            "CASE WHEN {test} THEN {} ELSE {} END",
            quote(&case.yes),
            quote(&case.no)
        )
    } else {
        "ut_value".to_owned()
    };
    format!(
        "WITH RECURSIVE ut_list(ut_index, ut_value) AS (VALUES {rows})\nSELECT {result} FROM ut_list ORDER BY ut_index;"
    )
}

pub(crate) fn write_counted_output(
    plan: CountedOutput,
    identifier: impl Fn(&str) -> String,
    quote: impl Fn(&str) -> String,
) -> String {
    let outside = identifier(&plan.outer);
    let inside = identifier(&plan.inner);
    let mut column = "ut_text".to_owned();
    while plan.outer.eq_ignore_ascii_case(&column) || plan.inner.eq_ignore_ascii_case(&column) {
        column.push('_');
    }
    let CountedOutput {
        start,
        end,
        position,
        value,
        limit,
        ..
    } = plan;
    let limit = limit.map_or_else(|| outside.clone(), |limit| limit.to_string());
    let value = quote(&value);
    format!(
        "WITH RECURSIVE\n  ut_range({outside}) AS (\n    SELECT {start} WHERE {start} < {end}\n    UNION ALL\n    SELECT {outside} + 1 FROM ut_range WHERE {outside} + 1 < {end}\n  ), ut_lines({outside}, {inside}, {column}) AS (\n    SELECT {outside}, {position}, '' FROM ut_range\n    UNION ALL\n    SELECT {outside}, {inside} + 1, {column} || {value}\n    FROM ut_lines WHERE {inside} < {limit}\n  )\nSELECT {column} FROM ut_lines WHERE {inside} >= {limit} ORDER BY {outside} ASC;"
    )
}

fn projected_sql(value: &Node, quote: &dyn Fn(&str) -> String) -> String {
    match value.kind.as_str() {
        "Text" => quote(value.str("value").expect("checked SQLite text")),
        "Choice" => write_choice(value, |part| projected_sql(part, quote)),
        _ => write_value(value),
    }
}

fn write_range(start: u64, end: u64) -> String {
    format!(
        "WITH RECURSIVE ut_range(sqlite_index) AS (\n  SELECT {start} WHERE {start} < {end}\n  UNION ALL\n  SELECT sqlite_index + 1 FROM ut_range WHERE sqlite_index + 1 < {end}\n)"
    )
}

pub(crate) fn write_projection(plan: Projection, quote: impl Fn(&str) -> String) -> String {
    let Projection { start, end, result } = plan;
    let range = write_range(start, end);
    let result = projected_sql(&result, &quote);
    format!("{range}\nSELECT {result} FROM ut_range ORDER BY sqlite_index ASC;")
}

pub(crate) fn write_periodic_output(
    plan: PeriodicOutput,
    quote: impl Fn(&str) -> String,
) -> String {
    let LineLayout { start, end, period } = plan.layout;
    let range = write_range(start, end);
    let offset = period - 1;
    let separator = quote(&plan.separator);
    format!(
        "{range}, ut_lines(sqlite_index, ut_text) AS (\n  SELECT sqlite_index, group_concat(sqlite_index, {separator}) OVER (\n    PARTITION BY (sqlite_index + {offset}) / {period} ORDER BY sqlite_index ASC\n  )\n  FROM ut_range\n)\nSELECT ut_text FROM ut_lines WHERE sqlite_index % {period} = 0 ORDER BY sqlite_index ASC;"
    )
}

fn write_choice(value: &Node, render: impl Fn(&Node) -> String) -> String {
    let mut text = String::from("CASE");
    let mut branch = value;
    for _ in 0..BRANCH_LIMIT {
        if !branch.is("Choice") {
            break;
        }
        let test = branch.node("test").expect("checked SQLite condition");
        let then = branch.node("then").expect("checked SQLite branch");
        text.push_str(&format!(" WHEN {} THEN {}", render(test), render(then)));
        branch = branch.node("otherwise").expect("checked SQLite branch");
    }
    text.push_str(&format!(" ELSE {} END", render(branch)));
    text
}

fn write_value(expression: &Node) -> String {
    write_integer_value(expression, sql_binding)
}

pub(super) fn write_integer_value(expression: &Node, binding: fn(&str) -> String) -> String {
    let render = |expr: &Node| write_integer_value(expr, binding);
    let field = |key| expression.node(key).expect("checked SQLite operand");
    match expression.kind.as_str() {
        "Number" => expression
            .number("value")
            .expect("checked SQLite integer")
            .to_string(),
        "Name" => binding(expression.str("name").expect("checked SQLite binding")),
        "Unary" => format!("(-({}))", render(field("operand"))),
        "AbsoluteValue" => format!("abs({})", render(expression.nodes("arguments")[0])),
        "NewArray" if !field("length").is("Number") => format!(
            "printf('[%s]', rtrim(replace(hex(zeroblob({})), '00', printf('%d,', {})), ','))",
            render(field("length")),
            render(field("fill"))
        ),
        "NewArray" => format!(
            "printf('[%s%d]', replace(hex(zeroblob({} - 1)), '00', printf('%d,', {})), {})",
            render(field("length")),
            render(field("fill")),
            render(field("fill"))
        ),
        "ArrayLiteral" => format!(
            "json_array({})",
            expression
                .nodes("elements")
                .into_iter()
                .map(render)
                .collect::<Vec<_>>()
                .join(", ")
        ),
        "Length" => format!("json_array_length({})", render(field("array"))),
        "Index" => format!(
            "json_extract({}, printf('$[%d]', {}))",
            render(field("array")),
            render(field("index"))
        ),
        "IndexAssignment" => format!(
            "json_set({}, printf('$[%d]', {}), {})",
            binding(expression.str("name").unwrap()),
            render(field("index")),
            render(field("value"))
        ),
        "Choice" => write_choice(expression, render),
        "Binary" if expression.flag("lazy") == Some(true) => {
            let left = render(field("left"));
            let right = render(field("right"));
            if expression.str("operator") == Some("and") {
                format!("iif({left}, {right}, 0)")
            } else {
                format!("iif({left}, 1, {right})")
            }
        }
        _ => {
            let operator = match expression.str("operator").expect("checked SQLite operator") {
                "and" => "AND",
                "or" => "OR",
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
                render(field("left")),
                render(field("right"))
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

fn read_repetitions(parser: &mut Parser, fail: Diagnostic) -> Parsed {
    parser.expect("values")?;
    let mut inputs = std::collections::BTreeMap::new();
    loop {
        parser.expect("(")?;
        let key = read_index(parser, fail)?;
        parser.expect(",")?;
        let word = read_text(parser, fail)?;
        parser.expect(",")?;
        let count = read_index(parser, fail)?;
        parser.expect(",")?;
        if !read_text(parser, fail)?.is_empty() {
            return Err(fail("expected an empty initial result"));
        }
        parser.expect(")")?;
        if inputs.insert(key, (word, count as f64)).is_some() {
            return Err(fail("expected distinct SQLite row keys"));
        }
        if !parser.accept(",") {
            break;
        }
    }
    let rows = inputs.into_values().collect::<Vec<_>>();
    if !crate::meta::text_repetition::bounded(&rows) {
        return Err(fail("unbounded or unsafe SQLite text repetition"));
    }
    for token in [
        "union", "all", "select", "ut_key", ",", "ut_text", ",", "ut_left", "-",
    ] {
        parser.expect(token)?;
    }
    expect_index(parser, 1, fail)?;
    for token in [
        ",",
        "ut_line",
        "||",
        "ut_text",
        "from",
        "ut_repeat",
        "where",
        "ut_left",
        ">",
    ] {
        parser.expect(token)?;
    }
    expect_index(parser, 0, fail)?;
    parser.expect(")")?;
    parser.skip_newlines();
    parser.expect("select")?;
    expect_column(parser, "ut_line", fail)?;
    parser.expect("from")?;
    expect_column(parser, "ut_repeat", fail)?;
    parser.expect("where")?;
    expect_column(parser, "ut_left", fail)?;
    parser.expect("=")?;
    expect_index(parser, 0, fail)?;
    parser.expect("order")?;
    parser.expect("by")?;
    expect_column(parser, "ut_key", fail)?;
    parser.accept("asc");
    parser.end_statement()?;
    let statements = crate::meta::text_repetition::lift(rows);
    parser.state::<SqliteQueries>().flow_items = Some(statements.len());
    Ok(Node::new("Statements").with("statements", statements))
}

pub(crate) fn write_repetitions(
    rows: crate::meta::text_repetition::Rows,
    quote: impl Fn(&str) -> String,
) -> String {
    let values = rows
        .iter()
        .enumerate()
        .map(|(i, (word, count))| format!("({i}, {}, {count}, '')", quote(word)))
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "WITH RECURSIVE ut_repeat(ut_key, ut_text, ut_left, ut_line) AS (
  VALUES {values}
  UNION ALL
  SELECT ut_key, ut_text, ut_left - 1, ut_line || ut_text FROM ut_repeat WHERE ut_left > 0
)
SELECT ut_line FROM ut_repeat WHERE ut_left = 0 ORDER BY ut_key;"
    )
}
