//! Plan, validate and normalize closed recursive SQLite queries over portable values.
use super::counted_line_output::{LineLayout, restart_output};
use super::tree::MAX_SAFE_INTEGER;
use super::{GrammarError, Node, Value, binary, block, name, number, text};
use std::collections::{BTreeMap, BTreeSet};

type Result<T> = std::result::Result<T, GrammarError>;

const TRANSITION_LIMIT: usize = 20_000;
const INSTRUCTION_LIMIT: usize = 24;
// Bound the original program's call stack as well as the emitted query.
const RECURSIVE_CALL_LIMIT: f64 = 512.0;
pub(crate) const BRANCH_LIMIT: usize = 32;
const RECURRENCE_NAME: &str = "sqlite-recurrence";
const PROJECTION_INDEX: &str = "sqlite-index";

pub(crate) struct Plan {
    pub(crate) ordered: bool,
    pub(crate) rows: Vec<Vec<f64>>,
    pub(crate) bindings: Vec<String>,
    pub(crate) guard: Node,
    pub(crate) next: Vec<Node>,
    pub(crate) result: Node,
}

pub(crate) struct CountedOutput {
    pub(crate) outer: String,
    pub(crate) inner: String,
    pub(crate) start: u64,
    pub(crate) end: u64,
    pub(crate) position: u64,
    pub(crate) limit: Option<u64>,
    pub(crate) value: String,
}

pub(crate) struct Projection {
    pub(crate) start: u64,
    pub(crate) end: u64,
    pub(crate) result: Node,
}

pub(crate) struct PeriodicOutput {
    pub(crate) layout: LineLayout,
    pub(crate) separator: String,
}

impl PeriodicOutput {
    pub(crate) fn is_bounded(&self) -> bool {
        let LineLayout { start, end, period } = self.layout;
        let rows = end.saturating_sub(start) as u128;
        let width = end.saturating_sub(1).to_string().len() + self.separator.encode_utf16().count();
        self.layout.is_complete(&self.separator)
            && rows <= TRANSITION_LIMIT as u128
            // The window can hold a partial line for every counter.
            && rows * rows.min(period as u128) * width as u128 <= 8_000_000
            && super::sql_values::writes_unescaped(&self.separator)
    }
}

impl CountedOutput {
    // Bound both the recursive row count and total work constructing text.
    pub(crate) fn is_bounded(&self) -> bool {
        let rows = self.end.saturating_sub(self.start) as u128;
        let limit = self.limit.unwrap_or_else(|| self.end.saturating_sub(1));
        let copies = limit.saturating_sub(self.position) as u128;
        let work = rows * (copies + 1);
        !self.value.is_empty()
            && !self.value.contains(['\0', '\r', '\n'])
            && work <= 20_000
            && work * (copies * self.value.encode_utf16().count() as u128 + 1) <= 8_000_000
    }
}

pub(crate) fn state_binding(index: usize) -> String {
    format!("sqlite-state{}", index + 1)
}

pub(crate) type Diagnostic<'a> = &'a dyn Fn(&str) -> GrammarError;

pub(crate) fn choice(test: Node, then: Node, otherwise: Node) -> Node {
    Node::new("Choice")
        .with("test", test)
        .with("then", then)
        .with("otherwise", otherwise)
}

fn safe_integer(value: f64) -> bool {
    value.abs() <= MAX_SAFE_INTEGER && value.fract() == 0.0
}

pub(crate) fn integer_literal(value: &Node) -> Option<f64> {
    if !value.is("Number") || value.str("type") == Some("real") {
        return None;
    }
    let value = value.number("value")?;
    safe_integer(value).then_some(value)
}

pub(crate) fn operator_complement(operator: &str) -> Option<&'static str> {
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

pub(crate) fn integer_expression(
    expression: &Node,
    columns: &BTreeMap<&str, &str>,
    fail: Diagnostic,
    sql: bool,
) -> Result<Node> {
    let unsupported = || fail("expected portable integer arithmetic over the recursion state");
    let sub = |operand| integer_expression(operand, columns, fail, sql);
    if let Some(value) = integer_literal(expression) {
        if !sql && value == 0.0 && value.is_sign_negative() {
            return Err(fail("SQLite cannot preserve a negative zero literal"));
        }
        let literal = number(if sql { value + 0.0 } else { value });
        return Ok(crate::source_origins::inherit(literal, expression));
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
                .map(|binding| crate::source_origins::inherit(name(*binding), expression))
                .ok_or_else(unsupported)
        }
        "SqlBinary" | "Binary"
            if expression.is(if sql { "SqlBinary" } else { "Binary" })
                && matches!(
                    operator,
                    "add" | "subtract" | "multiply" | "divide" | "remainder"
                ) =>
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

pub(crate) fn condition(
    expression: &Node,
    columns: &BTreeMap<&str, &str>,
    fail: Diagnostic,
    sql: bool,
) -> Result<Node> {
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

pub(crate) fn evaluate_integer(expression: &Node, values: &BTreeMap<&str, f64>) -> Option<f64> {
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
                "divide" => (left / right).trunc(),
                "remainder" => left % right,
                _ => return None,
            }
        }
        _ => return None,
    };
    safe_integer(result).then_some(result)
}

pub(crate) fn evaluate_condition(test: &Node, values: &BTreeMap<&str, f64>) -> Option<bool> {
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

pub(crate) fn validate_transitions(
    plan: &Plan,
    fail: Diagnostic,
    require_positive_zero: bool,
) -> Result<()> {
    let calc_error = || fail("integer overflow or zero divisor in recursive query");
    let bind = |row: Vec<_>| plan.bindings.iter().map(String::as_str).zip(row).collect();
    let mut remaining = TRANSITION_LIMIT;
    for row in &plan.rows {
        let mut values = bind(row.clone());
        loop {
            let evaluate =
                |expression| evaluate_integer(expression, &values).ok_or_else(calc_error);
            let take_step = evaluate_condition(&plan.guard, &values).ok_or_else(calc_error)?;
            let emits_row = if plan.ordered { take_step } else { !take_step };
            if emits_row {
                let output = evaluate(&plan.result)?;
                if require_positive_zero && output == 0.0 && output.is_sign_negative() {
                    return Err(fail("SQLite cannot preserve a negative zero result"));
                }
            }
            if !take_step {
                break;
            }
            remaining = remaining.checked_sub(1).ok_or_else(|| {
                fail("could not prove termination within the recursive query analysis budget")
            })?;
            values = bind(plan.next.iter().map(evaluate).collect::<Result<_>>()?);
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

pub(crate) fn lift_recursion(
    Plan {
        ordered,
        rows,
        bindings,
        guard,
        next,
        result,
    }: Plan,
) -> Node {
    if ordered {
        let mut statements = bindings
            .iter()
            .zip(&rows[0])
            .map(|(binding, value)| {
                Node::new("Declaration")
                    .with("name", binding.as_str())
                    .with("type", "integer")
                    .with("value", number(*value))
            })
            .collect::<Vec<_>>();
        let output = Node::new("Print")
            .with("value", result)
            .with("newline", true);
        let mut body = vec![output];
        if let [binding] = bindings.as_slice() {
            let value = next.into_iter().next().expect("checked scalar update");
            body.push(assignment(binding, value));
        } else {
            body.extend(simultaneous_updates(&bindings, next));
        }
        statements.push(
            Node::new("While")
                .with("condition", guard)
                .with("body", block(body)),
        );
        return Node::new("Statements").with("statements", statements);
    }
    let loop_ = Node::new("While")
        .with("condition", guard)
        .with("body", block(simultaneous_updates(&bindings, next)));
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
        .with("name", RECURRENCE_NAME)
        .with("parameters", parameters)
        .with("returnType", "integer")
        .with("body", block(vec![loop_, result]));
    let mut statements = vec![function];
    statements.extend(rows.into_iter().map(|row| {
        let call = Node::new("Call")
            .with("callee", RECURRENCE_NAME)
            .with("arguments", row.into_iter().map(number).collect::<Vec<_>>());
        Node::new("Print").with("value", call).with("newline", true)
    }));
    Node::new("Statements").with("statements", statements)
}

fn simultaneous_updates(bindings: &[String], next: Vec<Node>) -> Vec<Node> {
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
    updates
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
    // Give each right operand a separate instruction so short-circuit
    // evaluation follows the same path even for nested guards.
    fn branch(&mut self, expr: &Node, yes: i32, no: i32) -> Result<Node> {
        if expr.is("Binary")
            && let Some(op @ ("and" | "or")) = expr.str("operator")
        {
            let index = self.instructions.len();
            if index == INSTRUCTION_LIMIT {
                return Err((self.fail)(
                    "too many instructions in the closed integer function",
                ));
            }
            self.instructions.push(Instruction {
                jump: number(0.0),
                write: None,
            });
            let next = index as i32 + 1;
            let operand = |key| {
                expr.node(key)
                    .ok_or_else(|| (self.fail)("missing guard operand"))
            };
            let left = operand("left")?;
            let right = operand("right")?;
            let jump = self.branch(right, yes, no)?;
            self.instructions[index].jump = jump;
            return if op == "and" {
                self.branch(left, next, no)
            } else {
                self.branch(left, yes, next)
            };
        }
        let test = condition(expr, &self.variables, self.fail, false)?;
        Ok(choice(test, number(yes as f64), number(no as f64)))
    }

    fn block(&mut self, body: &Node, mut successor: i32) -> Result<i32> {
        if !body.is("Block") {
            return Err((self.fail)("expected a closed integer block"));
        }
        for statement in body.nodes("statements").into_iter().rev() {
            successor = self.statement(statement, successor)?;
        }
        Ok(successor)
    }

    fn statement(&mut self, statement: &Node, successor: i32) -> Result<i32> {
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
                let when_true = self.block(operand("then")?, successor)?;
                let when_false = match statement.node("otherwise") {
                    Some(otherwise) if otherwise.is("If") => {
                        self.statement(otherwise, successor)?
                    }
                    Some(otherwise) => self.block(otherwise, successor)?,
                    None => successor,
                };
                instruction.jump = self.branch(operand("condition")?, when_true, when_false)?;
            }
            "While" => {
                let when_true = self.block(operand("body")?, location)?;
                instruction.jump = self.branch(operand("condition")?, when_true, successor)?;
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

pub(crate) fn integer_call_inputs<'a>(
    program: &'a Node,
    return_type: &str,
) -> Option<(&'a Node, Vec<Vec<f64>>)> {
    let [function] = program.nodes("functions").try_into().ok()?;
    let main = program.node("main")?;
    if !function.is("Function")
        || function.str("returnType") != Some(return_type)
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

fn is_name(expression: &Node, spelling: &str) -> bool {
    expression.is("Name")
        && expression.str("name") == Some(spelling)
        && !expression.fields.contains_key("parts")
}

fn calls_previous_value(call: &Node, callee: &str, parameter: &str) -> bool {
    let Ok([step]) = <[_; 1]>::try_from(call.nodes("arguments")) else {
        return false;
    };
    call.is("Call")
        && call.str("callee") == Some(callee)
        && step.is("Binary")
        && step.str("operator") == Some("subtract")
        && step
            .node("left")
            .is_some_and(|left| is_name(left, parameter))
        && step.node("right").and_then(integer_literal) == Some(1.0)
}

fn reduction_operator<'a>(value: &'a Node, callee: &str, parameter: &str) -> Option<&'a str> {
    let operator = value.str("operator")?;
    if !value.is("Binary") || !matches!(operator, "add" | "multiply") {
        return None;
    }
    let left = value.node("left")?;
    let right = value.node("right")?;
    ((is_name(left, parameter) && calls_previous_value(right, callee, parameter))
        || (is_name(right, parameter) && calls_previous_value(left, callee, parameter)))
    .then_some(operator)
}

fn countdown_plan(function: &Node, rows: &[Vec<f64>]) -> Option<Plan> {
    let [parameter] = function.nodes("parameters").try_into().ok()?;
    let parameter = parameter.str("name")?;
    let callee = function.str("name")?;
    let body = function.node("body")?;
    let [stop, recurse] = executable_statements(body).try_into().ok()?;
    if parameter == callee
        || !body.is("Block")
        || !stop.is("If")
        || stop.fields.contains_key("otherwise")
        || !recurse.is("Return")
    {
        return None;
    }
    let test = stop.node("condition")?;
    let then = stop.node("then")?;
    let [base_case] = executable_statements(then).try_into().ok()?;
    if !then.is("Block")
        || !base_case.is("Return")
        || !test.is("Binary")
        || test.str("operator") != Some("lessOrEqual")
        || !is_name(test.node("left")?, parameter)
    {
        return None;
    }
    let operator = reduction_operator(recurse.node("value")?, callee, parameter)?;
    let lower = integer_literal(test.node("right")?)?;
    let base = integer_literal(base_case.node("value")?)?;
    // Positive terms and a nonnegative sum or positive product permit
    // regrouping. validate_transitions checks every reached integer result.
    if lower.is_sign_negative()
        || base.is_sign_negative()
        || (operator == "multiply" && base < 1.0)
        || rows.iter().any(|row| row[0] - lower > RECURSIVE_CALL_LIMIT)
    {
        return None;
    }
    let bindings = vec![state_binding(0), state_binding(1)];
    let remaining = name(&bindings[0]);
    let accumulator = name(&bindings[1]);
    Some(Plan {
        ordered: false,
        rows: rows.iter().map(|row| vec![row[0], base]).collect(),
        bindings,
        guard: binary("greater", remaining.clone(), number(lower)),
        next: vec![
            binary("subtract", remaining.clone(), number(1.0)),
            binary(operator, remaining, accumulator.clone()),
        ],
        result: accumulator,
    })
}

// Initializers execute in source order. The extra columns are unobservable
// until initialized, so an earlier declaration cannot read a later seed.
fn local_plan(function: &Node, rows: &[Vec<f64>], fail: Diagnostic) -> Option<Plan> {
    let body = function.node("body")?;
    let statements = body
        .nodes("statements")
        .into_iter()
        .filter(|item| !item.is("Blank"))
        .collect::<Vec<_>>();
    if !statements.first()?.is("Declaration") {
        return None;
    }
    let mut parameters = function.node_list("parameters");
    let mut scope = function
        .nodes("parameters")
        .into_iter()
        .map(|p| p.str("name").map(|key| (key, key)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    let mut constants = BTreeSet::new();
    let mut updates = Vec::new();
    for item in statements.iter().take_while(|item| item.is("Declaration")) {
        let key = item.str("name")?;
        if key.is_empty()
            || item.str("type") != Some("integer")
            || scope.contains_key(key)
            || parameters.len() >= 12
        {
            return None;
        }
        let value = item.node("value")?;
        integer_expression(value, &scope, fail, false).ok()?;
        scope.insert(key, key);
        parameters.push(
            Node::new("Parameter")
                .with("name", key)
                .with("type", "integer"),
        );
        updates.push(assignment(key, value.clone()));
        if item.flag("mutable") != Some(true) {
            constants.insert(key);
        }
    }
    let mut immutable_write = false;
    super::tree::walk(body, |item| {
        immutable_write |=
            item.is("Assignment") && item.str("name").is_some_and(|key| constants.contains(key));
    });
    if immutable_write {
        return None;
    }
    let count = updates.len();
    updates.extend(statements.into_iter().skip(count).cloned());
    let lowered = function
        .clone()
        .with("parameters", parameters)
        .with("body", block(updates));
    let rows = rows
        .iter()
        .map(|row| {
            row.iter()
                .copied()
                .chain(std::iter::repeat_n(0.0, count))
                .collect()
        })
        .collect();
    control_plan(&lowered, rows, fail)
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
        ordered: false,
        rows,
        bindings,
        guard: binary("notEqual", location, number(0.0)),
        next,
        result,
    })
}

// Flatten one counted loop into the existing instruction plan. Check each
// value against the bindings that are visible at that point in the program.
fn counted_plan(function: &Node, rows: &[Vec<f64>], fail: Diagnostic) -> Option<Plan> {
    let body = function.node("body")?;
    let statements = body
        .nodes("statements")
        .into_iter()
        .filter(|item| !item.is("Blank"))
        .collect::<Vec<_>>();
    let [initial @ .., loop_, result] = statements.as_slice() else {
        return None;
    };
    if !body.is("Block")
        || !loop_.is("CountingLoop")
        || loop_.node("step").is_some()
        || !result.is("Return")
    {
        return None;
    }
    let loop_body = loop_.node("body").filter(|body| body.is("Block"))?;
    let counter = loop_.str("variable")?;
    let start = counted_literal(loop_.node("start")?)?;
    let end = loop_.node("end")?;
    let mut parameters = function.node_list("parameters");
    let mut scope = function
        .nodes("parameters")
        .into_iter()
        .map(|parameter| parameter.str("name").map(|binding| (binding, binding)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    if scope.len() != parameters.len()
        || (counted_literal(end).is_none() && !scope.keys().any(|binding| is_name(end, binding)))
    {
        return None;
    }

    let mut seeds = Vec::new();
    let mut writable = BTreeSet::new();
    let mut add_local = |scope: &mut BTreeMap<_, _>, binding, size| {
        if parameters.len() >= 12 || scope.insert(binding, binding).is_some() {
            return None;
        }
        parameters.push(
            Node::new("Parameter")
                .with("name", binding)
                .with("type", "integer"),
        );
        seeds.push(size);
        Some(())
    };
    for declaration in initial {
        if !declaration.is("Declaration") || declaration.str("type") != Some("integer") {
            return None;
        }
        let binding = declaration.str("name")?;
        add_local(
            &mut scope,
            binding,
            counted_literal(declaration.node("value")?)?,
        )?;
        if declaration.flag("mutable") == Some(true) {
            writable.insert(binding);
        }
    }
    integer_expression(result.node("value")?, &scope, fail, false).ok()?;
    add_local(&mut scope, counter, start)?;
    let mut updates = Vec::new();
    for statement in loop_body
        .nodes("statements")
        .into_iter()
        .filter(|item| !item.is("Blank"))
    {
        let bind = statement.str("name")?;
        let value = statement.node("value")?;
        integer_expression(value, &scope, fail, false).ok()?;
        if statement.is("Declaration") && statement.str("type") == Some("integer") {
            add_local(&mut scope, bind, 0.0)?;
            if statement.flag("mutable") == Some(true) {
                writable.insert(bind);
            }
        } else if assigned_value(statement, bind).is_none() || !writable.contains(bind) {
            return None;
        }
        updates.push(assignment(bind, value.clone()));
    }
    let cursor = name(counter);
    updates.push(assignment(
        counter,
        binary("add", cursor.clone(), number(1.0)),
    ));
    let loop_ = Node::new("While")
        .with("condition", binary("less", cursor, end.clone()))
        .with("body", block(updates));
    let lowered = function
        .clone()
        .with("parameters", parameters)
        .with("body", block(vec![loop_, (*result).clone()]));
    let rows = rows
        .iter()
        .map(|row| row.iter().chain(&seeds).copied().collect())
        .collect();
    control_plan(&lowered, rows, fail)
}

fn counted_literal(value: &Node) -> Option<f64> {
    integer_literal(value).filter(|number| *number != 0.0 || !number.is_sign_negative())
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
        ordered: false,
        rows: rows.to_vec(),
        bindings,
        guard,
        next,
        result,
    })
}

pub(crate) fn closed_main(program: &Node) -> Option<&Node> {
    let main = program.node("main")?;
    if ["definitions", "imports", "functions", "mainParameters"]
        .iter()
        .any(|field| !program.nodes(field).is_empty())
        || !main.nodes("parameters").is_empty()
    {
        return None;
    }
    Some(main)
}

// Each query reads one row per iteration, with every update based on that row.
fn printed_loop_plan(
    initials: &[&Node],
    loop_: &Node,
    offset: usize,
    fail: Diagnostic,
) -> Option<Plan> {
    if initials.is_empty() || !loop_.is("While") {
        return None;
    }
    let mut row = Vec::with_capacity(initials.len());
    let mut names = Vec::with_capacity(initials.len());
    for initial in initials {
        if !initial.is("Declaration") || initial.str("type") != Some("integer") {
            return None;
        }
        names.push(initial.str("name")?);
        row.push(counted_literal(initial.node("value")?)?);
    }
    let body = executable_statements(loop_.node("body")?);
    let (output, updates) = body.split_first()?;
    if !output.is("Print") || output.flag("newline") != Some(true) {
        return None;
    }
    let bindings = (offset..offset + names.len())
        .map(state_binding)
        .collect::<Vec<_>>();
    let variables = names
        .iter()
        .copied()
        .zip(bindings.iter().map(String::as_str))
        .collect::<BTreeMap<_, _>>();
    if variables.len() != names.len() {
        return None;
    }
    let guard = condition(loop_.node("condition")?, &variables, fail, false).ok()?;
    let result = integer_expression(output.node("value")?, &variables, fail, false).ok()?;
    let next = printed_loop_updates(updates, &names, &variables, fail)?;
    Some(Plan {
        ordered: true,
        rows: vec![row],
        bindings,
        guard,
        next,
        result,
    })
}

fn printed_loop_updates(
    updates: &[&Node],
    names: &[&str],
    variables: &BTreeMap<&str, &str>,
    fail: Diagnostic,
) -> Option<Vec<Node>> {
    let integer = |expression| integer_expression(expression, variables, fail, false).ok();
    if let ([binding], [update]) = (names, updates) {
        return Some(vec![integer(assigned_value(update, binding)?)?]);
    }
    if updates.len() != names.len() * 2 {
        return None;
    }
    let (declarations, assignments) = updates.split_at(names.len());
    let mut temporaries = BTreeSet::new();
    declarations
        .iter()
        .zip(assignments)
        .zip(names)
        .map(|((declaration, update), binding)| {
            let temporary = declaration.str("name")?;
            let value = assigned_value(update, binding)?;
            if !declaration.is("Declaration")
                || declaration.str("type") != Some("integer")
                || variables.contains_key(temporary)
                || !temporaries.insert(temporary)
                || !value.is("Name")
                || value.str("name") != Some(temporary)
            {
                return None;
            }
            integer(declaration.node("value")?)
        })
        .collect()
}

fn nonnegative_bound(node: &Node) -> Option<u64> {
    let value = integer_literal(node)?;
    (!value.is_sign_negative()).then_some(value as u64)
}

fn branch_statement(branch: &Node) -> Option<&Node> {
    if branch.is("If") {
        return Some(branch);
    }
    let [statement] = executable_statements(branch).try_into().ok()?;
    Some(statement)
}

fn projected_value(
    statement: &Node,
    columns: &BTreeMap<&str, &str>,
    depth: usize,
    fail: Diagnostic,
) -> Option<Node> {
    if statement.is("Print") && statement.flag("newline") == Some(true) {
        let value = statement.node("value")?;
        return if value.is("Text") {
            Some(value.clone())
        } else {
            integer_expression(value, columns, fail, false).ok()
        };
    }
    if depth == 0 || !statement.is("If") {
        return None;
    }
    Some(choice(
        condition(statement.node("condition")?, columns, fail, false).ok()?,
        projected_value(
            branch_statement(statement.node("then")?)?,
            columns,
            depth - 1,
            fail,
        )?,
        projected_value(
            branch_statement(statement.node("otherwise")?)?,
            columns,
            depth - 1,
            fail,
        )?,
    ))
}

pub(crate) fn read_projection(expression: &Node, column: &str, fail: Diagnostic) -> Result<Node> {
    fn convert(
        expression: &Node,
        columns: &BTreeMap<&str, &str>,
        depth: usize,
        fail: Diagnostic,
    ) -> Result<Node> {
        let missing = || fail("expected a complete projection branch");
        match expression.kind.as_str() {
            "Choice" if depth == 0 => Err(fail("too many nested SQLite projection branches")),
            "Choice" => Ok(choice(
                condition(
                    expression.node("test").ok_or_else(missing)?,
                    columns,
                    fail,
                    true,
                )?,
                convert(
                    expression.node("then").ok_or_else(missing)?,
                    columns,
                    depth - 1,
                    fail,
                )?,
                convert(
                    expression.node("otherwise").ok_or_else(missing)?,
                    columns,
                    depth - 1,
                    fail,
                )?,
            )),
            "Text" => Ok(text(expression.str("value").ok_or_else(missing)?)),
            _ => integer_expression(expression, columns, fail, true),
        }
    }
    convert(
        expression,
        &BTreeMap::from([(column, PROJECTION_INDEX)]),
        BRANCH_LIMIT,
        fail,
    )
}

fn projected_line_size(result: &Node, values: &BTreeMap<&str, f64>) -> Option<usize> {
    let mut value = result;
    while value.is("Choice") {
        value = value.node(if evaluate_condition(value.node("test")?, values)? {
            "then"
        } else {
            "otherwise"
        })?;
    }
    if value.is("Text") {
        return Some(value.str("value")?.encode_utf16().count() + 1);
    }
    let output = evaluate_integer(value, values)?;
    if output == 0.0 && output.is_sign_negative() {
        return None;
    }
    Some(output.to_string().len() + 1)
}

pub(crate) fn validate_projection(plan: &Projection, fail: Diagnostic) -> Result<()> {
    if plan.end.saturating_sub(plan.start) > TRANSITION_LIMIT as u64 {
        return Err(fail("too many rows in the SQLite range"));
    }
    let mut nodes = 0;
    let mut supported = true;
    super::tree::walk(&plan.result, |value| {
        nodes += 1;
        supported &= value.str("operator") != Some("divide")
            && !(value.is("Text") && value.str("value").is_some_and(|text| text.contains('\0')));
    });
    if nodes > 128 || !supported {
        return Err(fail(
            "expected a bounded SQLite projection without division or NUL text",
        ));
    }
    let mut budget = 8_000_000_usize;
    let mut values = BTreeMap::new();
    for cursor in plan.start..plan.end {
        values.insert(PROJECTION_INDEX, cursor as f64);
        budget = projected_line_size(&plan.result, &values)
            .and_then(|size| budget.checked_sub(size))
            .ok_or_else(|| fail("SQLite cannot preserve the projected output within its budget"))?;
    }
    Ok(())
}

pub(crate) fn lift_projection(plan: Projection) -> Node {
    fn statement(result: &Node) -> Node {
        let field = |key| result.node(key).expect("checked SQLite projection");
        if result.is("Choice") {
            return Node::new("If")
                .with("condition", field("test").clone())
                .with("then", block(vec![statement(field("then"))]))
                .with("otherwise", block(vec![statement(field("otherwise"))]));
        }
        Node::new("Print")
            .with("value", result.clone())
            .with("newline", true)
    }
    Node::new("CountingLoop")
        .with("variable", PROJECTION_INDEX)
        .with("start", number(plan.start as f64))
        .with("end", number(plan.end as f64))
        .with("body", block(vec![statement(&plan.result)]))
}

pub(crate) fn plan_projection(program: &Node) -> Option<Projection> {
    let [loop_] = executable_statements(closed_main(program)?)
        .try_into()
        .ok()?;
    if !loop_.is("CountingLoop") || loop_.node("step").is_some() {
        return None;
    }
    let [output] = executable_statements(loop_.node("body")?).try_into().ok()?;
    let columns = BTreeMap::from([(loop_.str("variable")?, PROJECTION_INDEX)]);
    let fail = |message: &str| GrammarError::new(message.to_owned());
    let plan = Projection {
        start: nonnegative_bound(loop_.node("start")?)?,
        end: nonnegative_bound(loop_.node("end")?)?,
        result: projected_value(output, &columns, BRANCH_LIMIT, &fail)?,
    };
    validate_projection(&plan, &fail).ok()?;
    Some(plan)
}

pub(crate) fn plan_counted_output(program: &Node) -> Option<CountedOutput> {
    let [outer] = executable_statements(closed_main(program)?)
        .try_into()
        .ok()?;
    let [inner, flush] = executable_statements(outer.node("body")?).try_into().ok()?;
    let [write] = executable_statements(inner.node("body")?).try_into().ok()?;
    if !outer.is("CountingLoop")
        || !inner.is("CountingLoop")
        || outer.node("step").is_some()
        || inner.node("step").is_some()
        || !flush.is("Print")
        || flush.flag("newline") != Some(true)
        || !flush
            .node("value")
            .is_some_and(|value| value.is("Text") && value.str("value") == Some(""))
        || !write.is("Print")
        || write.flag("newline") == Some(true)
    {
        return None;
    }
    let outside = outer.str("variable")?;
    let inside = inner.str("variable")?;
    let value = write.node("value")?;
    if !value.is("Text") || outside.eq_ignore_ascii_case(inside) {
        return None;
    }
    let inner_end = inner.node("end")?;
    let limit = if inner_end.is("Name") && inner_end.str("name") == Some(outside) {
        None
    } else {
        Some(nonnegative_bound(inner_end)?)
    };
    let plan = CountedOutput {
        outer: outside.into(),
        inner: inside.into(),
        start: nonnegative_bound(outer.node("start")?)?,
        end: nonnegative_bound(outer.node("end")?)?,
        position: nonnegative_bound(inner.node("start")?)?,
        limit,
        value: value.str("value")?.into(),
    };
    plan.is_bounded().then_some(plan)
}

pub(crate) fn plan_periodic_output(program: &Node) -> Option<PeriodicOutput> {
    let [loop_] = executable_statements(closed_main(program)?)
        .try_into()
        .ok()?;
    let output = restart_output(loop_)?;
    let plan = PeriodicOutput {
        layout: output.layout,
        separator: output.separator.str("value")?.into(),
    };
    plan.is_bounded().then_some(plan)
}

pub(crate) fn lift_periodic_output(plan: PeriodicOutput) -> Node {
    let LineLayout { start, end, period } = plan.layout;
    let index = name(PROJECTION_INDEX);
    let condition = binary(
        "equal",
        binary("remainder", index.clone(), number(period as f64)),
        number(0.0),
    );
    let print = |value, newline| {
        Node::new("Print")
            .with("value", value)
            .with("newline", newline)
    };
    let value = Node::new("Interpolation")
        .with("parts", vec![index.clone(), text(plan.separator)])
        .with("type", "text");
    Node::new("CountingLoop")
        .with("variable", PROJECTION_INDEX)
        .with("start", number(start as f64))
        .with("end", number(end as f64))
        .with(
            "body",
            block(vec![
                Node::new("If").with("condition", condition).with(
                    "then",
                    block(vec![
                        print(index, true),
                        Node::new("LoopControl").with("action", "continue"),
                    ]),
                ),
                print(value, false),
            ]),
        )
}

pub(crate) fn executable_statements(body: &Node) -> Vec<&Node> {
    body.nodes("statements")
        .into_iter()
        .filter(|statement| !matches!(statement.kind.as_str(), "Comment" | "Blank"))
        .collect()
}

pub(crate) fn plans(program: &Node) -> Option<Vec<Plan>> {
    let fail = |message: &str| GrammarError::new(message.to_owned());
    if let Some((function, rows)) = integer_call_inputs(program, "integer") {
        let (plan, require_positive_zero) = match recover_plan(function, &rows, &fail) {
            Some(plan) => (plan, false),
            None => (
                countdown_plan(function, &rows)
                    .or_else(|| counted_plan(function, &rows, &fail))
                    .or_else(|| local_plan(function, &rows, &fail))
                    .or_else(|| control_plan(function, rows, &fail))?,
                true,
            ),
        };
        validate_transitions(&plan, &fail, require_positive_zero).ok()?;
        return Some(vec![plan]);
    }

    let statements = executable_statements(closed_main(program)?);
    if statements.is_empty() {
        return None;
    }
    let mut offset = 0;
    statements
        .split_inclusive(|statement| statement.is("While"))
        .map(|group| {
            let (loop_, initials) = group.split_last()?;
            let plan = printed_loop_plan(initials, loop_, offset, &fail)?;
            validate_transitions(&plan, &fail, true).ok()?;
            offset += initials.len();
            Some(plan)
        })
        .collect()
}

pub(crate) fn sql_binding(binding: &str) -> String {
    binding.replace('-', "_")
}

pub(crate) fn normalize(program: Node) -> Node {
    if let Some(rows) = super::text_repetition::plan(&program) {
        let main = program.node("main").expect("checked SQLite main").clone();
        let mut statements = super::text_repetition::lift(rows);
        let function = statements.remove(0);
        return program
            .with("functions", vec![function])
            .with("main", main.with("statements", statements));
    }
    if let Some(plan) = super::sqlite_list::plan(&program) {
        let main = program.node("main").expect("checked SQLite main").clone();
        return program.with("functions", Vec::<Node>::new()).with(
            "main",
            main.with("statements", super::sqlite_list::lift(plan)),
        );
    }
    if let Some(plan) = plan_periodic_output(&program) {
        let main = program.node("main").expect("checked SQLite main").clone();
        return program.with(
            "main",
            main.with("statements", vec![lift_periodic_output(plan)]),
        );
    }
    if let Some(plan) = plan_projection(&program) {
        let main = program.node("main").expect("checked SQLite main").clone();
        return program.with("main", main.with("statements", vec![lift_projection(plan)]));
    }
    let Some(plans) = plans(&program) else {
        return program;
    };
    let ordered = plans[0].ordered;
    let mut lifted = plans
        .into_iter()
        .flat_map(|plan| lift_recursion(plan).node_list("statements"));
    let functions: Vec<_> = if ordered {
        Vec::new()
    } else {
        lifted.next().into_iter().collect()
    };
    let main = program.node("main").expect("checked SQLite main").clone();
    program
        .with("functions", functions)
        .with("main", main.with("statements", lifted.collect::<Vec<_>>()))
}
