//! Lift closed linear recursive CTEs with independent integer seed rows.
use super::parser::{Parsed, Parser};
use crate::meta::tree::MAX_SAFE_INTEGER;
use crate::meta::{GrammarError, Node, Value, binary, block, name, number};
use std::collections::{BTreeMap, BTreeSet};

const TRANSITION_LIMIT: usize = 20_000;
const INSTRUCTION_LIMIT: usize = 24;
const BRANCH_LIMIT: usize = 32;
const RECURRENCE_NAME: &str = "sqlite-recurrence";

pub(crate) struct Plan {
    rows: Vec<Vec<f64>>,
    bindings: Vec<String>,
    guard: Node,
    next: Vec<Node>,
    result: Node,
}

fn state_binding(index: usize) -> String {
    format!("sqlite-state{}", index + 1)
}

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

fn choice(test: Node, then: Node, otherwise: Node) -> Node {
    Node::new("Choice")
        .with("test", test)
        .with("then", then)
        .with("otherwise", otherwise)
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

fn safe_integer(value: f64) -> bool {
    value.abs() <= MAX_SAFE_INTEGER && value.fract() == 0.0
}

fn integer_literal(value: &Node) -> Option<f64> {
    if !value.is("Number") || value.str("type") == Some("real") {
        return None;
    }
    let value = value.number("value")?;
    safe_integer(value).then_some(value)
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
    sql: bool,
) -> Parsed {
    let unsupported = || fail("expected portable integer arithmetic over the recursion state");
    let sub = |operand| integer_expression(operand, columns, fail, sql);
    if let Some(value) = integer_literal(expression) {
        if !sql && value == 0.0 && value.is_sign_negative() {
            return Err(fail("SQLite cannot preserve a negative zero literal"));
        }
        return Ok(number(if sql { value + 0.0 } else { value }));
    }
    let operator = expression.str("operator").unwrap_or_default();
    match expression.kind.as_str() {
        "Name" if !expression.fields.contains_key("parts") => {
            let spelling = expression.str("name").ok_or_else(unsupported)?;
            let folded;
            let column = if sql {
                folded = spelling.to_ascii_lowercase();
                folded.as_str()
            } else {
                spelling
            };
            columns
                .get(column)
                .map(|binding| name(*binding))
                .ok_or_else(unsupported)
        }
        "SqlBinary" | "Binary"
            if expression.is(if sql { "SqlBinary" } else { "Binary" })
                && matches!(operator, "add" | "subtract" | "multiply" | "remainder") =>
        {
            Ok(binary(
                operator,
                sub(expression.node("left").ok_or_else(unsupported)?)?,
                sub(expression.node("right").ok_or_else(unsupported)?)?,
            ))
        }
        "SqlUnary" | "Unary"
            if expression.is(if sql { "SqlUnary" } else { "Unary" }) && operator == "negate" =>
        {
            let operand = sub(expression.node("operand").ok_or_else(unsupported)?)?;
            if let Some(value) = integer_literal(&operand) {
                if !sql && value == 0.0 {
                    return Err(fail("SQLite cannot preserve a negative zero literal"));
                }
                return Ok(number(-value + 0.0));
            }
            Ok(Node::new("Unary")
                .with("operator", operator)
                .with("operand", operand))
        }
        "Call" | "AbsoluteValue"
            if (sql
                && expression.is("Call")
                && expression
                    .str("callee")
                    .is_some_and(|callee| callee.eq_ignore_ascii_case("abs")))
                || (!sql && expression.is("AbsoluteValue")) =>
        {
            let [argument] = expression
                .nodes("arguments")
                .try_into()
                .map_err(|_| unsupported())?;
            Ok(Node::new("AbsoluteValue").with("arguments", vec![sub(argument)?]))
        }
        "Choice" if sql => Ok(choice(
            condition(
                expression.node("test").ok_or_else(unsupported)?,
                columns,
                fail,
                sql,
            )?,
            sub(expression.node("then").ok_or_else(unsupported)?)?,
            sub(expression.node("otherwise").ok_or_else(unsupported)?)?,
        )),
        _ => Err(unsupported()),
    }
}

fn condition(
    expression: &Node,
    columns: &BTreeMap<&str, &str>,
    fail: Diagnostic,
    sql: bool,
) -> Parsed {
    let unsupported = || fail("expected an integer comparison for the recursion guard");
    let operator = expression.str("operator").ok_or_else(unsupported)?;
    if !expression.is(if sql { "SqlBinary" } else { "Binary" })
        || operator_complement(operator).is_none()
    {
        return Err(unsupported());
    }
    Ok(binary(
        operator,
        integer_expression(
            expression.node("left").ok_or_else(unsupported)?,
            columns,
            fail,
            sql,
        )?,
        integer_expression(
            expression.node("right").ok_or_else(unsupported)?,
            columns,
            fail,
            sql,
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
    let next = list(parser, |parser| {
        update_expression(parser, fail, BRANCH_LIMIT)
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
        "AbsoluteValue" => evaluate(expression.nodes("arguments").first()?)?.abs(),
        "Choice" => {
            let test = expression.node("test")?;
            let field = if evaluate_condition(test, values)? {
                "then"
            } else {
                "otherwise"
            };
            return evaluate(expression.node(field)?);
        }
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

fn evaluate_condition(test: &Node, values: &BTreeMap<&str, f64>) -> Option<bool> {
    let a = evaluate_integer(test.node("left")?, values)?;
    let b = evaluate_integer(test.node("right")?, values)?;
    Some(match test.str("operator")? {
        "equal" => a == b,
        "notEqual" => a != b,
        "less" => a < b,
        "lessOrEqual" => a <= b,
        "greater" => a > b,
        "greaterOrEqual" => a >= b,
        _ => return None,
    })
}

fn validate_transitions(plan: &Plan, fail: Diagnostic, require_positive_zero: bool) -> Parsed<()> {
    let calc_error = || fail("integer overflow or zero remainder divisor in recursive query");
    let bind = |row: Vec<_>| plan.bindings.iter().map(String::as_str).zip(row).collect();
    let mut remaining = TRANSITION_LIMIT;
    for row in &plan.rows {
        let mut values = bind(row.clone());
        loop {
            let evaluate =
                |expression| evaluate_integer(expression, &values).ok_or_else(calc_error);
            let take_step = evaluate_condition(&plan.guard, &values).ok_or_else(calc_error)?;
            if !take_step {
                let output = evaluate(&plan.result)?;
                if require_positive_zero && output == 0.0 && output.is_sign_negative() {
                    return Err(fail("SQLite cannot preserve a negative zero result"));
                }
                break;
            }
            remaining = remaining.checked_sub(1).ok_or_else(|| {
                fail("could not prove termination within the recursive query analysis budget")
            })?;
            values = bind(plan.next.iter().map(evaluate).collect::<Parsed<_>>()?);
        }
    }
    Ok(())
}

fn temporary(index: usize) -> String {
    format!("sqlite-next{}", index + 1)
}

fn assignment(binding: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", binding)
        .with("operator", "=")
        .with("value", value)
}

fn update_statement(binding: &str, mut value: Node) -> Node {
    if !value.is("Choice") {
        return assignment(binding, value);
    }
    let mut branch = |field| {
        let Some(Value::Node(child)) = value.remove(field) else {
            unreachable!("checked SQLite branch");
        };
        child
    };
    let test = branch("test");
    let then = branch("then");
    let otherwise = branch("otherwise");
    Node::new("If")
        .with("condition", test)
        .with("then", block(vec![update_statement(binding, then)]))
        .with(
            "otherwise",
            block(vec![update_statement(binding, otherwise)]),
        )
}

fn lift_recursion(
    Plan {
        rows,
        bindings,
        guard,
        next,
        result,
    }: Plan,
) -> Node {
    let callee = RECURRENCE_NAME;
    let mut updates = Vec::new();
    for (index, value) in next.into_iter().enumerate() {
        let binding = temporary(index);
        let declaration = Node::new("Declaration")
            .with("name", binding.as_str())
            .with("type", "integer");
        if value.is("Choice") {
            updates.push(declaration.with("value", number(0.0)));
            updates.push(update_statement(&binding, value));
        } else {
            updates.push(declaration.with("value", value));
        }
    }
    updates.extend(
        bindings
            .iter()
            .enumerate()
            .map(|(index, binding)| assignment(binding, name(temporary(index)))),
    );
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
    let inverse = guard
        .str("operator")
        .and_then(operator_complement)
        .ok_or_else(|| fail("missing guard complement"))?;
    if stop != guard.clone().with("operator", inverse) {
        return Err(fail(
            "expected the final selection to be the complement of the recursive guard",
        ));
    }
    let result = integer_expression(&result, &columns, &fail, true)?;
    let plan = Plan {
        rows,
        bindings,
        guard,
        next,
        result,
    };
    validate_transitions(&plan, &fail, false)?;
    Ok(lift_recursion(plan))
}

struct Instruction<'a> {
    jump: Node,
    write: Option<(&'a str, Node)>,
}

struct InstructionBuilder<'a> {
    variables: BTreeMap<&'a str, &'a str>,
    instructions: Vec<Instruction<'a>>,
    result: &'a str,
    fail: Diagnostic<'a>,
}

impl<'a> InstructionBuilder<'a> {
    fn block(&mut self, body: &Node, mut successor: i32) -> Parsed<i32> {
        if !body.is("Block") {
            return Err((self.fail)("expected a closed integer block"));
        }
        for statement in body.nodes("statements").into_iter().rev() {
            successor = self.statement(statement, successor)?;
        }
        Ok(successor)
    }

    fn statement(&mut self, statement: &Node, successor: i32) -> Parsed<i32> {
        let fail = self.fail;
        if statement.is("Blank") {
            return Ok(successor);
        }
        let index = self.instructions.len();
        if index == INSTRUCTION_LIMIT {
            return Err(fail("too many instructions in the closed integer function"));
        }
        let location = index as i32 + 1;
        self.instructions.push(Instruction {
            jump: number(successor as f64),
            write: None,
        });
        let operand = |field| {
            statement
                .node(field)
                .ok_or_else(|| fail("missing value or block in closed integer function"))
        };
        let mut instruction = Instruction {
            jump: number(successor as f64),
            write: None,
        };
        match statement.kind.as_str() {
            "Assignment" if statement.str("operator") == Some("=") => {
                let binding = statement
                    .str("name")
                    .and_then(|binding| self.variables.get(binding))
                    .ok_or_else(|| fail("expected assignment to a function parameter"))?;
                let value = integer_expression(operand("value")?, &self.variables, fail, false)?;
                instruction.write = Some((*binding, value));
            }
            "Return" => {
                let value = integer_expression(operand("value")?, &self.variables, fail, false)?;
                instruction.write = Some((self.result, value));
                instruction.jump = number(0.0);
            }
            "If" => {
                let test = condition(operand("condition")?, &self.variables, fail, false)?;
                let when_true = self.block(operand("then")?, successor)?;
                let when_false = match statement.node("otherwise") {
                    Some(otherwise) if otherwise.is("If") => {
                        self.statement(otherwise, successor)?
                    }
                    Some(otherwise) => self.block(otherwise, successor)?,
                    None => successor,
                };
                instruction.jump =
                    choice(test, number(when_true as f64), number(when_false as f64));
            }
            "While" => {
                let test = condition(operand("condition")?, &self.variables, fail, false)?;
                let when_true = self.block(operand("body")?, location)?;
                instruction.jump = choice(test, number(when_true as f64), number(successor as f64));
            }
            _ => return Err(fail("unsupported statement in a closed integer function")),
        }
        self.instructions[index] = instruction;
        Ok(location)
    }
}

fn plan_inputs(main: &Node, function: &Node, arity: usize) -> Option<Vec<Vec<f64>>> {
    let callee = function.str("name")?;
    let mut rows = Vec::new();
    for statement in main.nodes("statements") {
        if statement.is("Blank") {
            continue;
        }
        if !statement.is("Print") || statement.flag("newline") != Some(true) {
            return None;
        }
        let call = statement.node("value")?;
        if !call.is("Call") || call.str("callee") != Some(callee) {
            return None;
        }
        let arguments = call.nodes("arguments");
        if arguments.len() != arity {
            return None;
        }
        let row = arguments
            .into_iter()
            .map(|argument| {
                integer_literal(argument).filter(|value| *value != 0.0 || value.is_sign_positive())
            })
            .collect::<Option<Vec<_>>>()?;
        rows.push(row);
    }
    (!rows.is_empty()).then_some(rows)
}

fn recurrence_inputs(program: &Node) -> Option<(&Node, Vec<Vec<f64>>)> {
    let [function] = program.nodes("functions").try_into().ok()?;
    let main = program.node("main")?;
    if !function.is("Function")
        || function.str("returnType") != Some("integer")
        || !function.nodes("comments").is_empty()
        || function.fields.keys().any(|field| {
            !matches!(
                field.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
        || !program.nodes("definitions").is_empty()
        || !program.nodes("imports").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
    {
        return None;
    }
    let parameters = function.nodes("parameters");
    let arity = parameters.len();
    if arity == 0
        || parameters.iter().any(|parameter| {
            parameter.str("type") != Some("integer") || !parameter.nodes("annotations").is_empty()
        })
    {
        return None;
    }
    Some((function, plan_inputs(main, function, arity)?))
}

fn control_plan(function: &Node, mut rows: Vec<Vec<f64>>, fail: Diagnostic) -> Option<Plan> {
    let parameters = function.nodes("parameters");
    let arity = parameters.len();
    if arity > 12 {
        return None;
    }
    let bindings: Vec<_> = (0..arity + 2).map(state_binding).collect();
    let variables = parameters
        .iter()
        .map(|parameter| parameter.str("name"))
        .collect::<Option<Vec<_>>>()?
        .into_iter()
        .zip(bindings.iter().map(String::as_str))
        .collect::<BTreeMap<_, _>>();
    if variables.len() != arity {
        return None;
    }
    let result_binding = &bindings[arity];
    let location_binding = &bindings[arity + 1];
    let location = name(location_binding);
    let result = name(result_binding);
    let mut builder = InstructionBuilder {
        variables,
        instructions: Vec::new(),
        result: result_binding,
        fail,
    };
    // A missing return leaves the program at a location that cannot halt.
    // The transition proof rejects the program if an input follows that path.
    let entry = builder.block(function.node("body")?, -1).ok()?;
    let next = bindings
        .iter()
        .map(|binding| {
            builder.instructions.iter().enumerate().rev().fold(
                name(binding),
                |fallback, (index, step)| {
                    let value = if binding == location_binding {
                        Some(&step.jump)
                    } else {
                        step.write
                            .as_ref()
                            .and_then(|(target, value)| (*target == binding).then_some(value))
                    };
                    match value {
                        Some(value) => choice(
                            binary("equal", location.clone(), number((index + 1) as f64)),
                            value.clone(),
                            fallback,
                        ),
                        None => fallback,
                    }
                },
            )
        })
        .collect();
    for row in &mut rows {
        row.extend([0.0, entry as f64]);
    }
    Some(Plan {
        rows,
        bindings,
        guard: binary("notEqual", location, number(0.0)),
        next,
        result,
    })
}

fn assigned_value<'a>(update: &'a Node, binding: &str) -> Option<&'a Node> {
    (update.is("Assignment")
        && update.str("operator") == Some("=")
        && update.str("name") == Some(binding))
    .then(|| update.node("value"))
    .flatten()
}

fn recover_update(
    statement: &Node,
    binding: &str,
    variables: &BTreeMap<&str, &str>,
    fail: Diagnostic,
) -> Option<Node> {
    if statement.is("If") {
        let [then] = statement
            .node("then")?
            .nodes("statements")
            .try_into()
            .ok()?;
        let [otherwise] = statement
            .node("otherwise")?
            .nodes("statements")
            .try_into()
            .ok()?;
        return Some(choice(
            condition(statement.node("condition")?, variables, fail, false).ok()?,
            recover_update(then, binding, variables, fail)?,
            recover_update(otherwise, binding, variables, fail)?,
        ));
    }
    let value = assigned_value(statement, binding)?;
    integer_expression(value, variables, fail, false).ok()
}

fn recover_plan(function: &Node, rows: &[Vec<f64>], fail: Diagnostic) -> Option<Plan> {
    let function_name = function.str("name")?;
    let spelling = if function_name == RECURRENCE_NAME {
        str::to_owned as fn(&str) -> String
    } else {
        sql_binding
    };
    if function_name != spelling(RECURRENCE_NAME) {
        return None;
    }
    let bindings = function
        .nodes("parameters")
        .iter()
        .enumerate()
        .map(|(index, parameter)| {
            let binding = state_binding(index);
            (parameter.str("name") == Some(spelling(&binding).as_str())).then_some(binding)
        })
        .collect::<Option<Vec<_>>>()?;
    let [loop_, returned] = function.node("body")?.nodes("statements").try_into().ok()?;
    let output = returned.node("value")?;
    if !loop_.is("While")
        || !returned.is("Return")
        || !output.is("Binary")
        || output.str("operator") != Some("add")
    {
        return None;
    }
    let zero = integer_literal(output.node("right")?)?;
    if zero != 0.0 || zero.is_sign_negative() {
        return None;
    }
    let variables = function
        .nodes("parameters")
        .into_iter()
        .zip(&bindings)
        .map(|(parameter, binding)| Some((parameter.str("name")?, binding.as_str())))
        .collect::<Option<BTreeMap<_, _>>>()?;
    let items = loop_.node("body")?.nodes("statements");
    let mut body = items.into_iter().peekable();
    let next = (0..bindings.len())
        .map(|index| {
            let declaration = body.next()?;
            let binding = spelling(&temporary(index));
            if !declaration.is("Declaration") || declaration.str("name") != Some(binding.as_str()) {
                return None;
            }
            let value = declaration.node("value")?;
            if integer_literal(value).is_some_and(|value| value == 0.0 && value.is_sign_positive())
                && body.peek().is_some_and(|item| item.is("If"))
            {
                recover_update(body.next()?, &binding, &variables, fail)
            } else {
                integer_expression(value, &variables, fail, false).ok()
            }
        })
        .collect::<Option<Vec<_>>>()?;
    for (index, binding) in bindings.iter().enumerate() {
        let value = assigned_value(body.next()?, &spelling(binding))?;
        if !value.is("Name") || value.str("name") != Some(spelling(&temporary(index)).as_str()) {
            return None;
        }
    }
    if body.next().is_some() {
        return None;
    }
    let guard = condition(loop_.node("condition")?, &variables, fail, false).ok()?;
    let result = integer_expression(output.node("left")?, &variables, fail, false).ok()?;
    Some(Plan {
        rows: rows.to_vec(),
        bindings,
        guard,
        next,
        result,
    })
}

pub(crate) fn plan(program: &Node) -> Option<Plan> {
    let fail = |message: &str| GrammarError::new(message.to_owned());
    let (function, rows) = recurrence_inputs(program)?;
    let (plan, require_positive_zero) = match recover_plan(function, &rows, &fail) {
        Some(plan) => (plan, false),
        None => (control_plan(function, rows, &fail)?, true),
    };
    validate_transitions(&plan, &fail, require_positive_zero).ok()?;
    Some(plan)
}

fn sql_binding(binding: &str) -> String {
    binding.replace('-', "_")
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
    let complement = plan
        .guard
        .str("operator")
        .and_then(operator_complement)
        .expect("checked SQLite guard");
    let stop = plan.guard.clone().with("operator", complement);
    let result = write_value(&plan.result);
    let guard = write_value(&plan.guard);
    let stop = write_value(&stop);
    let next = plan
        .next
        .iter()
        .map(write_value)
        .collect::<Vec<_>>()
        .join(", ");
    format!(
        "WITH RECURSIVE\n  ut_seed({columns}) AS (VALUES {values}),\n  ut_step({columns}) AS (\n    SELECT {columns} FROM ut_seed\n    UNION ALL\n    SELECT ut_key, {next}\n    FROM ut_step WHERE {guard}\n  )\nSELECT {result} FROM ut_step WHERE {stop} ORDER BY ut_key;"
    )
}

pub(crate) fn normalize(program: Node) -> Node {
    let Some(plan) = plan(&program) else {
        return program;
    };
    let mut lifted = lift_recursion(plan).node_list("statements").into_iter();
    let function = lifted.next().expect("lifted SQLite function");
    let main = program.node("main").expect("checked SQLite main").clone();
    program
        .with("functions", vec![function])
        .with("main", main.with("statements", lifted.collect::<Vec<_>>()))
}
