//! Nullable SQL operations remain distinct from host-language operations.
use super::tree::MAX_SAFE_INTEGER;
use super::{Node, Value, walk};
use std::collections::BTreeMap;

pub(crate) fn binary(operator: &str) -> bool {
    matches!(
        operator,
        "add"
            | "subtract"
            | "multiply"
            | "divide"
            | "realDivide"
            | "remainder"
            | "equal"
            | "notEqual"
            | "less"
            | "lessOrEqual"
            | "greater"
            | "greaterOrEqual"
            | "and"
            | "or"
            | "is"
            | "isNot"
    )
}
pub(crate) fn unary(operator: &str) -> bool {
    matches!(
        operator,
        "not" | "negate" | "isTrue" | "isFalse" | "isNotTrue" | "isNotFalse"
    )
}

// SQLite's shell may escape ASCII controls other than tabs and line feeds.
pub(crate) fn writes_unescaped(value: &str) -> bool {
    !value
        .bytes()
        .any(|byte| byte < 32 && !matches!(byte, b'\n' | b'\t'))
}

pub(crate) fn printed_literal(statement: &Node) -> Option<&str> {
    if !matches!(statement.kind.as_str(), "Print" | "PrintError")
        || statement.flag("newline").is_none()
    {
        return None;
    }
    let node = statement.node("value").filter(|value| value.is("Text"))?;
    let value = node.str("value")?;
    (writes_unescaped(value)
        || (statement.flag("newline") == Some(true)
            && value
                .bytes()
                .all(|byte| byte >= 32 || matches!(byte, b'\t' | b'\n' | 7 | 27))))
    .then_some(value)
}

fn is_layout(node: &Node) -> bool {
    matches!(node.kind.as_str(), "Comment" | "Blank")
}

fn is_text_length(node: &Node) -> bool {
    matches!(node.kind.as_str(), "TextLength" | "TextUtf8Length")
}

pub(crate) fn is_selection(statement: &Node) -> bool {
    let Some(expression) = statement.node("expression") else {
        return false;
    };
    if !statement.is("Evaluate") || !expression.is("Query") {
        return false;
    }
    // Core text length operations are available in standalone script output.
    let mut has_text_length = false;
    walk(expression, |part| has_text_length |= is_text_length(part));
    !has_text_length
}

pub(crate) fn text_value(node: &Node) -> Option<&str> {
    node.is("Text").then(|| node.str("value")).flatten()
}

pub(crate) fn printed_length(statement: &Node) -> Option<(&str, &str)> {
    if !statement.is("Print") || statement.flag("newline").is_none() {
        return None;
    }
    let value = statement.node("value")?;
    let [argument]: [&Node; 1] = value.nodes("arguments").try_into().ok()?;
    is_text_length(value)
        .then(|| Some((value.kind.as_str(), text_value(argument)?)))
        .flatten()
}

fn safe_integer(value: f64) -> Option<f64> {
    (value.abs() <= MAX_SAFE_INTEGER
        && value.fract() == 0.0
        && !(value == 0.0 && value.is_sign_negative()))
    .then_some(value)
}

// Prove that SQLite integer arithmetic and binary64 arithmetic agree at
// every step. Emit the original expression, keeping its recursive meaning.
fn portable_integer_result(expression: &Node) -> Option<f64> {
    if expression.is("Number") && expression.str("type") != Some("real") {
        return safe_integer(expression.number("value")?);
    }
    let operator = expression.str("operator")?;
    if expression.is("Unary") && operator == "negate" {
        return safe_integer(-portable_integer_result(expression.node("operand")?)?);
    }
    if !expression.is("Binary") {
        return None;
    }
    let left = portable_integer_result(expression.node("left")?)?;
    let right = portable_integer_result(expression.node("right")?)?;
    safe_integer(match operator {
        "add" => left + right,
        "subtract" => left - right,
        "multiply" => left * right,
        "power" if (0.0..=32.0).contains(&right) => left.powf(right),
        "remainder" => left % right,
        _ => return None,
    })
}

pub(crate) fn printed_integer(statement: &Node) -> Option<&Node> {
    if !statement.is("Print") || statement.flag("newline").is_none() {
        return None;
    }
    let value = statement.node("value")?;
    portable_integer_result(value).map(|_| value)
}

// Only closed, non-null predicates can cross SQLite's three-valued logic.
// Require like operands to avoid implicit coercions.
fn portable_boolean(value: &Node) -> bool {
    if value.is("Boolean") {
        return value.flag("value").is_some();
    }
    if value.is("Unary") && value.str("operator") == Some("not") {
        return value.node("operand").is_some_and(portable_boolean);
    }
    let (Some(left), Some(right)) = (value.node("left"), value.node("right")) else {
        return false;
    };
    if !value.is("Binary") {
        return false;
    }
    let integers =
        || portable_integer_result(left).is_some() && portable_integer_result(right).is_some();
    match value.str("operator") {
        Some("and" | "or") => portable_boolean(left) && portable_boolean(right),
        Some("equal" | "notEqual") => {
            (portable_boolean(left) && portable_boolean(right)) || integers()
        }
        Some("less" | "lessOrEqual" | "greater" | "greaterOrEqual") => integers(),
        _ => false,
    }
}

pub(crate) fn printed_boolean(statement: &Node) -> Option<&Node> {
    if !statement.is("Print") || statement.flag("newline").is_none() {
        return None;
    }
    statement
        .node("value")
        .filter(|value| portable_boolean(value))
}

pub(crate) fn is_output(statement: &Node) -> bool {
    printed_literal(statement).is_some()
        || printed_length(statement).is_some()
        || printed_boolean(statement).is_some()
        || printed_integer(statement).is_some()
}

fn inline_output(statement: &Node, bindings: &BTreeMap<&str, &Node>) -> Option<Node> {
    if is_layout(statement) || is_output(statement) {
        return Some(statement.clone());
    }
    let value = statement.node("value")?;
    let [argument]: [&Node; 1] = value.nodes("arguments").try_into().ok()?;
    if !statement.is("Print") || !argument.is("Name") {
        return None;
    }
    let bound = bindings.get(argument.str("name")?)?;
    let result = statement.clone().with(
        "value",
        value.clone().with("arguments", vec![(*bound).clone()]),
    );
    printed_length(&result)?;
    Some(result)
}

// Adjacent strings form a single template literal segment on readback.
fn literal_segments(parts: Vec<Node>) -> Vec<Node> {
    let mut result = Vec::new();
    for part in parts {
        if let Some(left) = result.last().and_then(text_value)
            && let Some(right) = text_value(&part)
        {
            let joined = super::text(format!("{left}{right}"));
            result.pop();
            result.push(joined);
        } else {
            result.push(part);
        }
    }
    result
}

// Keep each call's parameters and locals in separate text columns. SQLite
// evaluates every interpolation and rebinding, including self-references.
fn text_result(
    statement: &Node,
    function: &Node,
    arguments: Vec<&Node>,
    index: usize,
    literals: bool,
) -> Option<Vec<Node>> {
    let mut slots = BTreeMap::new();
    let mut body = Vec::new();
    let column = |n| format!("uttext{index}x{n}");
    let declare =
        |key: &str, value: Node| super::sqlite_helper::declare(key, value).with("type", "text");
    for (parameter, argument) in function.nodes("parameters").into_iter().zip(arguments) {
        let key = parameter.str("name")?;
        if literals {
            if slots.contains_key(key)
                || parameter
                    .get("annotations")
                    .and_then(Value::as_list)
                    .is_some_and(|v| !v.is_empty())
            {
                return None;
            }
            match parameter.str("type")? {
                "text" => {
                    text_value(argument)?;
                }
                "integer" if argument.is("Number") => {
                    portable_integer_result(argument)?;
                }
                _ => return None,
            }
            slots.insert(key, argument.clone());
        } else {
            let id = column(slots.len());
            body.push(declare(&id, argument.clone()));
            slots.insert(key, super::name(id));
        }
    }
    let items = function.node("body")?.nodes("statements");
    for (i, item) in items.iter().enumerate() {
        let expr = item.node("value")?;
        let terms = if expr.is("Interpolation") {
            expr.nodes("parts")
        } else {
            vec![expr]
        };
        if terms.is_empty() || terms.len() > 32 {
            return None;
        }
        let parts = terms
            .into_iter()
            .map(|term| {
                if text_value(term).is_some() {
                    Some(term.clone())
                } else if term.is("Name") {
                    slots.get(term.str("name")?).cloned()
                } else {
                    None
                }
            })
            .collect::<Option<Vec<_>>>()?;
        let parts = if literals {
            literal_segments(parts)
        } else {
            parts
        };
        let value = if literals && parts.len() == 1 && parts[0].is("Text") {
            parts[0].clone()
        } else {
            Node::new("Interpolation")
                .with("parts", parts)
                .with("type", "text")
        };
        if item.is("Return") && i + 1 == items.len() {
            body.push(statement.clone().with("value", value));
            return Some(body);
        }
        let key = item.str("name")?;
        if item.is("Declaration") && item.str("type")? == "text" && !slots.contains_key(key) {
            let id = column(slots.len());
            body.push(declare(&id, value));
            slots.insert(key, super::name(id));
        } else if !literals && item.is("Assignment") && item.str("operator")? == "=" {
            body.push(super::sqlite_helper::set(
                slots.get(key)?.str("name")?,
                value,
            ));
        } else {
            return None;
        }
    }
    None
}

fn inline_call(
    statement: &Node,
    functions: &BTreeMap<&str, &Node>,
    index: usize,
) -> Option<Vec<Node>> {
    if is_layout(statement) || is_output(statement) {
        return Some(vec![statement.clone()]);
    }
    let printed = statement.is("Print") && statement.flag("newline")?;
    let call = statement.node(if printed { "value" } else { "expression" })?;
    if (!printed && !statement.is("Evaluate")) || !call.is("Call") {
        return None;
    }
    let function = functions.get(call.str("callee")?)?;
    let parameters = function.nodes("parameters");
    let arguments = call.nodes("arguments");
    if parameters.len() != arguments.len() || arguments.iter().any(|arg| text_value(arg).is_none())
    {
        return None;
    }
    if printed {
        return if function.str("returnType")? == "text" {
            text_result(statement, function, arguments, index, false)
        } else {
            None
        };
    }
    if function.str("returnType")? != "nothing" {
        return None;
    }
    let bindings = parameters
        .into_iter()
        .zip(arguments)
        .map(|(parameter, value)| Some((parameter.str("name")?, value)))
        .collect::<Option<BTreeMap<_, _>>>()?;
    function
        .node("body")?
        .nodes("statements")
        .into_iter()
        .map(|item| inline_output(item, &bindings))
        .collect()
}

fn output_function(function: &Node, integers: bool) -> bool {
    function.is("Function")
        && matches!(function.str("returnType"), Some("nothing" | "text"))
        && function
            .get("comments")
            .and_then(Value::as_list)
            .is_none_or(|v| v.is_empty())
        && function.node("body").is_some()
        && function.nodes("parameters").iter().all(|p| {
            p.str("type") == Some("text") || (integers && p.str("type") == Some("integer"))
        })
        && function.fields.keys().all(|field| {
            matches!(
                field.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
}

fn output_statements(program: &Node) -> Option<Vec<Node>> {
    let functions = program.nodes("functions");
    let main = program.node("main")?;
    if functions.is_empty()
        || !main.nodes("parameters").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("imports").is_empty()
    {
        return None;
    }
    let mut by_name = BTreeMap::new();
    for function in functions {
        if !output_function(function, false)
            || by_name.insert(function.str("name")?, function).is_some()
        {
            return None;
        }
    }
    let mut outputs = Vec::new();
    for (index, statement) in main.nodes("statements").into_iter().enumerate() {
        outputs.extend(inline_call(statement, &by_name, index)?);
    }
    Some(outputs)
}

// SQLite emits a newline per result row. Accumulate fragments in execution
// order only if the closed flow can prove that the single row fits its limits.
fn buffered_line(program: &Node) -> Option<Node> {
    use super::sqlite_helper::{declare, set};
    use super::{name, text};
    let main = program.node("main")?;
    let items = main.nodes("statements");
    let (&last, body) = items.split_last()?;
    if !program.nodes("functions").is_empty()
        || !last.is("Print")
        || last.flag("newline") == Some(false)
        || !last.node("value")?.is("Text")
        || !last.node("value")?.str("value")?.is_empty()
    {
        return None;
    }
    let mut used = std::collections::BTreeSet::new();
    let mut fragments = false;
    let mut lines = false;
    for item in body {
        walk(item, |item| {
            for field in ["name", "variable"] {
                if let Some(id) = item.str(field) {
                    used.insert(id.to_owned());
                }
            }
            if item.is("Print") {
                if item.flag("newline") == Some(false) && item.node("value").is_some() {
                    fragments = true;
                } else {
                    lines = true;
                }
            }
        });
    }
    if !fragments || lines {
        return None;
    }
    let mut key = String::from("utline");
    let mut i = 1;
    while used.contains(&key) {
        key = format!("utline{i}");
        i += 1;
    }
    let mut statements = vec![declare(&key, text("")).with("type", "text")];
    for &item in body {
        statements.push(super::rewrite_opt(item.clone(), |item| {
            if !item.is("Print") {
                return Some(item);
            }
            let value = item.node("value")?;
            let mut parts = vec![name(key.as_str())];
            if value.is("Interpolation") {
                parts.extend(value.nodes("parts").into_iter().cloned());
            } else {
                parts.push(value.clone());
            }
            Some(set(
                &key,
                Node::new("Interpolation")
                    .with("parts", parts)
                    .with("type", "text"),
            ))
        })?);
    }
    statements.push(last.clone().with("value", name(key)));
    let result = program
        .clone()
        .with("main", main.clone().with("statements", statements));
    super::sqlite_flow::plan(&result)?;
    Some(result)
}

// For SQLite scripts, substitute literal arguments in single-effect output
// statements. The order and number of output effects stay fixed.
pub(crate) fn lower_output(mut program: Node) -> Node {
    let imports = program.texts("imports");
    if !imports.is_empty()
        && imports.iter().all(|line| {
            matches!(
                line.as_str(),
                "use strict"
                    | "use warnings"
                    | "package main"
                    | "import \"fmt\""
                    | "import \"math/rand\""
            )
        })
    {
        program.set("imports", Vec::<String>::new());
    }
    if super::sqlite_actions::plan(&program).is_some() {
        return program;
    }
    program = super::rewrite(program, |expr| {
        // The SQL reader canonicalizes underscores in column identifiers.
        if let Some(cursor) = expr.str("name").filter(|s| s.starts_with("ut_used_")) {
            let canonical = cursor.replace('_', "-");
            return expr.with("name", canonical);
        }
        // Give the remainder the divisor's sign. Only duplicate inert
        // divisors and leave overflow checks to the integer planner.
        if expr.is("Binary")
            && expr.str("operator") == Some("modulo")
            && expr.str("type") != Some("real")
            && expr
                .node("right")
                .is_some_and(|right| right.is("Name") || right.is("Number"))
        {
            let rem = expr.clone().with("operator", "remainder");
            let sum = expr.with("operator", "add").with("left", rem.clone());
            rem.with("left", sum)
        } else {
            expr
        }
    });
    // Whole-program specialization can scale real arrays without restoring
    // their values when a declaration is emitted in isolation.
    if program.flag("statementFragment") == Some(true) {
        return program;
    }
    // Preserve ordered path calls before specializing literal calls to vectors.
    if program
        .nodes("functions")
        .first()
        .and_then(|f| f.node("body"))
        .is_some_and(super::sqlite_stream::uses_filesystem)
        && super::sqlite_stream::plan(&program)
            .and_then(|p| p.helper)
            .is_some_and(|q| q.literal_arity > 0)
    {
        return program;
    }
    if let Some(stream) = super::sqlite_stream::scanner::inline(&program)
        .or_else(|| inline_procedures(&program))
        .or_else(|| inline_records(&program))
        .or_else(|| inline_stream_printer(&program))
    {
        return stream;
    }
    if let Some(buffered) = buffered_line(&program) {
        return buffered;
    }
    if let Some(script) = super::sqlite_recursions::plan(&program) {
        return script.program;
    }
    if let Some(specialized) = super::sqlite_specialize::specialize(&program)
        .or_else(|| super::sqlite_fixed::specialize(&program))
        .or_else(|| super::sqlite_array_calls::specialize(&program))
    {
        return specialized;
    }
    super::sqlite_radix::lower(specialize_output(program))
}

fn stream_printer(function: &Node) -> Option<&str> {
    let [param]: [&Node; 1] = function.nodes("parameters").try_into().ok()?;
    let [item]: [&Node; 1] = function.node("body")?.nodes("statements").try_into().ok()?;
    (output_function(function, false)
        && function.str("returnType")? == "nothing"
        && param
            .get("annotations")
            .and_then(Value::as_list)
            .is_none_or(|a| a.is_empty())
        && item.is("Print")
        && item.flag("newline")?
        && item.node("value")?.is_name(param.str("name")?))
    .then_some(function.str("name")?)
}

// A call's local names cannot alias another invocation or a global.
// The planner rejects unbound names after this rewrite.
fn procedure_call(
    function: &Node,
    call: &Node,
    index: usize,
    argv: Option<&str>,
    integer: bool,
) -> Option<Vec<Node>> {
    let parameters = function.nodes("parameters");
    let arguments = call.nodes("arguments");
    if !call.is("Call")
        || call.str("callee")? != function.str("name")?
        || parameters.len() != arguments.len()
    {
        return None;
    }
    let tag = if integer { "utproc" } else { "utpath" };
    let prefix = format!("{tag}{index}x");
    let mut items = Vec::new();
    for (parameter, value) in parameters.into_iter().zip(arguments) {
        if parameter
            .get("annotations")
            .and_then(Value::as_list)
            .is_some_and(|v| !v.is_empty())
        {
            return None;
        }
        if integer {
            let n = super::sqlite_recurrence::integer_literal(value)?;
            if n == 0.0 && n.is_sign_negative() {
                return None;
            }
        } else if !(value.is("Text")
            || (value.is("Index")
                && value.node("array")?.is_name(argv?)
                && value.node("index")?.is("Number")))
        {
            return None;
        }
        let key = format!("{prefix}{}", parameter.str("name")?);
        items.push(
            super::sqlite_helper::declare(&key, value.clone()).with("type", parameter.str("type")?),
        );
    }
    let body = super::rewrite(function.node("body")?.clone(), |mut item| {
        for field in ["name", "variable"] {
            if let Some(key) = item.str(field) {
                let local = format!("{prefix}{key}");
                item = item.with(field, local);
            }
        }
        item
    });
    items.extend(body.nodes("statements").into_iter().cloned());
    Some(items)
}

fn inline_procedures(program: &Node) -> Option<Node> {
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    let integer = !super::sqlite_stream::uses_filesystem(function.node("body")?);
    let argument_type = if integer { "integer" } else { "text" };
    let parameters = function.nodes("parameters");
    if function.str("returnType")? != "nothing"
        || !output_function(function, true)
        || (integer && parameters.is_empty())
        || parameters
            .iter()
            .any(|p| p.str("type") != Some(argument_type))
    {
        return None;
    }
    let main = program.node("main")?;
    let mut statements = Vec::new();
    let mut calls = 0;
    let mut argv = None;
    for item in main.nodes("statements") {
        if !integer
            && statements.is_empty()
            && item.is("Declaration")
            && item.node("value")?.is("ProcessArguments")
            && !item.str("name")?.starts_with("utpath")
        {
            argv = item.str("name");
            statements.push(item.clone());
            continue;
        }
        if !item.is("Evaluate") || calls >= 16 {
            return None;
        }
        statements.extend(procedure_call(
            function,
            item.node("expression")?,
            calls,
            argv,
            integer,
        )?);
        calls += 1;
    }
    if calls == 0 {
        return None;
    }
    let result = program
        .clone()
        .with("functions", Vec::<Node>::new())
        .with("main", main.clone().with("statements", statements));
    // Check the complete sequence so the calls share one execution budget.
    if integer {
        super::sqlite_flow::plan(&result)?;
    } else {
        super::sqlite_stream::plan(&result)?;
    }
    Some(result)
}

// Keep each local in a separate column and each write at its original
// point in the stream. Only inert literal arguments can be substituted.
fn inline_records(program: &Node) -> Option<Node> {
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    if function.str("returnType")? != "text" || !output_function(function, true) {
        return None;
    }
    let main = program.node("main")?;
    let mut reserved = false;
    walk(main, |item| {
        reserved |= ["name", "variable"]
            .into_iter()
            .any(|field| item.str(field).is_some_and(|key| key.starts_with("uttext")));
    });
    if reserved {
        return None;
    }
    let mut statements = Vec::new();
    let mut calls = 0;
    let mut writes = false;
    for item in main.nodes("statements") {
        let write = item.node("expression").filter(|op| {
            item.is("Evaluate")
                && (op.is("WriteFile") || op.is("AppendFile"))
                && op.nodes("arguments").len() == 2
        });
        let value = if let Some(op) = write {
            writes = true;
            Some(op.nodes("arguments")[1])
        } else {
            item.node("value").filter(|_| item.is("Declaration"))
        };
        let Some(call) = value.filter(|v| v.is("Call")) else {
            statements.push(item.clone());
            continue;
        };
        let arguments = call.nodes("arguments");
        if call.str("callee")? != function.str("name")?
            || arguments.len() != function.nodes("parameters").len()
        {
            return None;
        }
        let mut body = text_result(item, function, arguments, calls, true)?;
        calls += 1;
        if let Some(op) = write {
            let value = body.pop()?.node("value")?.clone();
            let args = vec![op.nodes("arguments")[0].clone(), value];
            body.push(
                item.clone()
                    .with("expression", op.clone().with("arguments", args)),
            );
        }
        statements.extend(body);
    }
    if calls == 0 || !writes {
        return None;
    }
    let result = program
        .clone()
        .with("functions", Vec::<Node>::new())
        .with("main", main.clone().with("statements", statements));
    super::sqlite_stream::plan(&result)?;
    Some(result)
}

// Inline only a direct parameter print, preserving the position and
// multiplicity of each stream read. Validate the resulting stream query.
fn inline_stream_printer(program: &Node) -> Option<Node> {
    let [a, b]: [&Node; 2] = program.nodes("functions").try_into().ok()?;
    let (printer, helper) = if let Some(id) = stream_printer(a) {
        (id, b)
    } else {
        (stream_printer(b)?, a)
    };
    if helper.str("name")? == printer {
        return None;
    }
    let mut called = false;
    let main = super::rewrite(program.node("main")?.clone(), |item| {
        if item.is("Evaluate")
            && let Some(call) = item.node("expression")
            && call.is("Call")
            && call.str("callee") == Some(printer)
            && let [arg] = call.nodes("arguments").as_slice()
            && matches!(arg.kind.as_str(), "ReadLine" | "ReadCharacter" | "Name")
        {
            called = true;
            return Node::new("Print")
                .with("value", (*arg).clone())
                .with("newline", true);
        }
        item
    });
    if !called {
        return None;
    }
    let helper = super::rewrite(helper.clone(), |expr| {
        if expr.is("Unary")
            && expr.str("operator") == Some("negate")
            && expr.str("type") == Some("integer")
            && let Some(operand) = expr.node("operand")
        {
            return super::binary("subtract", super::number(0.0), operand.clone())
                .with("type", "integer");
        }
        expr
    });
    let result = program
        .clone()
        .with("functions", vec![helper])
        .with("main", main);
    super::sqlite_stream::plan(&result)?;
    Some(result)
}

fn specialize_output(mut program: Node) -> Node {
    let text = super::sqlite_text_inputs::specialize(&program);
    if text.is_some()
        && let [function] = program.nodes("functions").as_slice()
    {
        let comments = function.texts("comments");
        if !comments.is_empty() {
            let mut header = program.texts("comments");
            header.extend(comments);
            program = program.with("comments", header);
        }
    }
    let Some(statements) = text
        .or_else(|| super::sqlite_array_inputs::specialize(&program))
        .or_else(|| super::sqlite_continuations::specialize(&program))
        .or_else(|| super::sqlite_helper::inline(&program))
        .or_else(|| super::sqlite_eager::inline(&program))
        .or_else(|| output_statements(&program))
    else {
        return program;
    };
    let Some(main) = program.node("main") else {
        return program;
    };
    let main = main.clone().with("statements", statements);
    program
        .with("functions", Vec::<Node>::new())
        .with("main", main)
}
