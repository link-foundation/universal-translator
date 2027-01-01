//! Ordered SQLite transitions for streams and line-consuming scalar queries.
use super::{
    lexer::TokenType,
    parser::{Parsed, Parser},
    sqlite_recurrence::SqliteQueries,
};
use crate::meta::{
    GrammarError, Node, name, number,
    sqlite_flow::{FLOW_LIMIT, Step},
    sqlite_stream::{self, DIVISIONS, OPERATIONS, OPERATORS, Program, Query},
    text,
};

fn table(query: &Query) -> String {
    query.signature.as_ref().map_or_else(
        || "ut_stream".to_owned(),
        |(name, ty)| format!("fn_{}_{}", &ty[..1], name.replace('-', "__")),
    )
}
fn column(query: &Query, key: &str) -> String {
    let ty = &query.types[key];
    let prefix = if ty == "array<text>" { "v" } else { &ty[..1] };
    format!("{prefix}_{key}")
}
fn uses_char(value: &str) -> bool {
    value == "\t" || value.contains(['\0', '\r', '\n'])
}
fn render(value: &Node, query: &Query, helper: Option<&Query>) -> String {
    let write = |v| render(v, query, helper);
    match value.kind.as_str() {
        "Number" => (value.number("value").unwrap() as i64).to_string(),
        "Text" if value.str("value").is_some_and(uses_char) => {
            let codes = value
                .str("value")
                .unwrap()
                .chars()
                .map(|c| (c as u32).to_string())
                .collect::<Vec<_>>();
            format!("char({})", codes.join(", "))
        }
        "Text" => format!("'{}'", value.str("value").unwrap().replace('\'', "''")),
        "Name" => column(query, value.str("name").unwrap()),
        "ProcessArguments" => "coalesce(:ut_arguments, '[]')".to_owned(),
        "Length" => format!("json_array_length({})", write(value.node("array").unwrap())),
        "RandomBelow" => format!("ut_random_below({})", write(value.nodes("arguments")[0])),
        "ArrayLiteral" => format!(
            "json(json_array({}))",
            value
                .nodes("elements")
                .into_iter()
                .map(write)
                .collect::<Vec<_>>()
                .join(", ")
        ),
        "NewArray" => {
            let size = value.node("length").unwrap();
            if size.is("Name") {
                format!(
                    "printf('[%s]', rtrim(replace(hex(zeroblob({})), '00', '0,'), ','))",
                    write(size)
                )
            } else {
                let length = size.number("value").unwrap() as usize;
                format!("json_array({})", vec!["0"; length].join(", "))
            }
        }
        "Index" => format!(
            "json_extract({}, printf('$[%d]', {}))",
            write(value.node("array").unwrap()),
            write(value.node("index").unwrap())
        ),
        "IndexAssignment" => format!(
            "json_set({}, printf('$[%d]', {}), {})",
            column(query, value.str("name").unwrap()),
            write(value.node("index").unwrap()),
            write(value.node("value").unwrap())
        ),
        "Interpolation" => {
            let parts = value
                .nodes("parts")
                .into_iter()
                .map(write)
                .collect::<Vec<_>>();
            format!("ut_join({})", parts.join(", "))
        }
        "Unary" => format!("(NOT {})", write(value.node("operand").unwrap())),
        "Binary" => {
            if let Some((_, function)) = DIVISIONS
                .iter()
                .find(|(key, _)| Some(*key) == value.str("operator"))
            {
                return format!(
                    "{function}({}, {})",
                    write(value.node("left").unwrap()),
                    write(value.node("right").unwrap())
                );
            }
            let op = OPERATORS
                .iter()
                .find(|(key, _)| Some(*key) == value.str("operator"))
                .unwrap()
                .1;
            format!(
                "({} {op} {})",
                write(value.node("left").unwrap()),
                write(value.node("right").unwrap())
            )
        }
        "ReadCharacter" => "ut_read_character()".to_owned(),
        "ReadLine" => "ut_read_line()".to_owned(),
        "ReadFile" if value.nodes("arguments")[0].is("Text") => format!(
            "CAST(readfile({}) AS TEXT)",
            write(value.nodes("arguments")[0])
        ),
        "Call" => {
            let helper = helper.unwrap();
            let args = if helper.literal_arity > 0 {
                value
                    .nodes("arguments")
                    .into_iter()
                    .map(write)
                    .collect::<Vec<_>>()
            } else {
                Vec::new()
            };
            format!("({})", write_query(helper, None, &args))
        }
        kind => {
            let op = OPERATIONS.iter().find(|op| op.0 == kind).unwrap().1;
            let args = value
                .nodes("arguments")
                .into_iter()
                .map(write)
                .collect::<Vec<_>>()
                .join(", ");
            format!("{op}({args})")
        }
    }
}

fn write_query(query: &Query, helper: Option<&Query>, args: &[String]) -> String {
    let table = table(query);
    let names = &query.flow.names;
    let columns = names
        .iter()
        .map(|key| column(query, key))
        .collect::<Vec<_>>();
    let nested = query.signature.is_some();
    let mut fields = vec!["ut_pc", "ut_row"];
    fields.extend(columns.iter().map(String::as_str));
    let mut initial = vec!["0", "NULL"];
    let seed = query.input.as_ref().map(|key| format!("ut_stream.t_{key}"));
    initial.extend(names.iter().enumerate().map(|(i, _)| {
        if let Some(arg) = args.get(i) {
            arg.as_str()
        } else if nested && i == 0 {
            if let Some(input) = &seed {
                input.as_str()
            } else if query.correlated {
                "CASE WHEN ut_stream.ut_pc >= 0 THEN ut_read_line() END"
            } else {
                "ut_read_line()"
            }
        } else {
            "NULL"
        }
    }));
    let write = |v| render(v, query, helper);
    let mut lines = vec![
        format!("WITH RECURSIVE {table}({}) AS (", fields.join(", ")),
        format!("  VALUES ({})", initial.join(", ")),
    ];
    for (i, row) in query.flow.steps.iter().enumerate() {
        let next = row.guard.as_ref().map_or_else(
            || row.next.to_string(),
            |guard| {
                format!(
                    "CASE WHEN {} THEN {} ELSE {} END",
                    write(guard),
                    i + 1,
                    row.next
                )
            },
        );
        let result = match (&row.value, &row.key) {
            (Some(value), None) if nested && !row.fragment => write(value),
            (Some(value), None) if row.fragment => format!("ut_write({})", write(value)),
            (Some(value), None) => format!("ut_emit({})", write(value)),
            _ => "NULL".to_owned(),
        };
        let mut updates = vec![next, result];
        for (key, col) in names.iter().zip(&columns) {
            updates.push(if row.key.as_ref() == Some(key) {
                write(row.value.as_ref().unwrap())
            } else {
                col.clone()
            });
        }
        lines.push(format!(
            "  UNION ALL SELECT {} FROM {table} WHERE ut_pc = {i}",
            updates.join(", ")
        ));
    }
    lines.push(format!(
        ") SELECT ut_row FROM {table} WHERE ut_row IS NOT NULL"
    ));
    lines.join("\n")
}

pub(super) fn write(program: &Program) -> String {
    format!(
        "{};",
        write_query(&program.main, program.helper.as_ref(), &[])
    )
}

fn invalid() -> GrammarError {
    GrammarError::syntax("Invalid SQLite input flow", 1)
}
fn consume(p: &mut Parser, tokens: &str) -> Parsed<()> {
    for word in tokens.split_whitespace() {
        p.skip_newlines();
        p.expect(word)?;
    }
    Ok(())
}
fn integer(p: &mut Parser, limit: u64) -> Parsed<u64> {
    if p.kind(0) != TokenType::Number {
        return Err(invalid());
    }
    let id = p.next_value()?;
    let n = id.parse::<u64>().map_err(|_| invalid())?;
    if n > limit || n.to_string() != id {
        return Err(invalid());
    }
    Ok(n)
}
fn index(p: &mut Parser) -> Parsed<usize> {
    Ok(integer(p, FLOW_LIMIT as u64)? as usize)
}
fn read_line() -> Node {
    Node::new("ReadLine").with("arguments", Vec::<Node>::new())
}

fn nested(p: &mut Parser, helper: &mut Option<Query>) -> Parsed {
    let mut args = Vec::new();
    let query = read_query(p, &mut None, true, &mut args)?;
    if helper.as_ref().is_some_and(|other| other != &query) {
        return Err(invalid());
    }
    let callee = query.signature.as_ref().ok_or_else(invalid)?.0.clone();
    if query.literal_arity == 0 {
        args.push(query.input.as_deref().map_or_else(read_line, name));
    }
    *helper = Some(query);
    Ok(Node::new("Call")
        .with("callee", callee)
        .with("arguments", args))
}

fn sized_array(p: &mut Parser, query: &Query) -> Parsed {
    fn literal(p: &mut Parser, value: &str) -> Parsed<()> {
        if p.kind(0) != TokenType::Text || p.next_value()? != value {
            return Err(invalid());
        }
        Ok(())
    }
    p.expect("(")?;
    literal(p, "[%s]")?;
    consume(p, ", rtrim ( replace ( hex ( zeroblob (")?;
    let id = p.expect_name()?.to_ascii_lowercase();
    let key = id.strip_prefix("i_").ok_or_else(invalid)?;
    if query.types.get(key).is_none_or(|ty| ty != "integer") {
        return Err(invalid());
    }
    consume(p, ") ) ,")?;
    literal(p, "00")?;
    p.expect(",")?;
    literal(p, "0,")?;
    consume(p, ") ,")?;
    literal(p, ",")?;
    consume(p, ") )")?;
    Ok(Node::new("NewArray")
        .with("type", "array")
        .with("length", name(key))
        .with("fill", number(0.0)))
}

fn array_operation(
    p: &mut Parser,
    query: &Query,
    helper: &mut Option<Query>,
    depth: usize,
    id: &str,
) -> Parsed {
    p.expect("(")?;
    if id == "json_array" {
        let mut length = 0;
        loop {
            if length >= 64 || index(p)? != 0 {
                return Err(invalid());
            }
            length += 1;
            if !p.accept(",") {
                break;
            }
        }
        p.expect(")")?;
        return Ok(Node::new("NewArray")
            .with("type", "array")
            .with("length", number(length as f64))
            .with("fill", number(0.0)));
    }
    let array = p.expect_name()?.to_ascii_lowercase();
    let (array, ty) = typed_key(&array, false)?;
    if query.types.get(&array) != Some(&ty) {
        return Err(invalid());
    }
    if id == "json_array_length" {
        if ty != "array<text>" {
            return Err(invalid());
        }
        p.expect(")")?;
        return Ok(Node::new("Length").with("array", name(array)));
    }
    if !(ty == "array" || (ty == "array<text>" && id == "json_extract")) {
        return Err(invalid());
    }
    consume(p, ", printf (")?;
    if p.kind(0) != TokenType::Text || p.next_value()? != "$[%d]" {
        return Err(invalid());
    }
    p.expect(",")?;
    let index = if ty == "array" || p.is("ut_random_below") {
        expression(p, query, helper, depth + 1)?
    } else if p.is("(") {
        let expr = expression(p, query, helper, depth + 1)?;
        if !expr.is("Binary") {
            return Err(invalid());
        }
        expr
    } else if p.kind(0) == TokenType::Number {
        number(integer(p, 63)? as f64)
    } else {
        let key = p.expect_name()?.to_ascii_lowercase();
        let key = key.strip_prefix("i_").ok_or_else(invalid)?;
        if query.types.get(key).is_none_or(|ty| ty != "integer") {
            return Err(invalid());
        }
        name(key)
    };
    p.expect(")")?;
    if id == "json_extract" {
        p.expect(")")?;
        return Ok(Node::new("Index")
            .with("array", name(array))
            .with("index", index));
    }
    p.expect(",")?;
    let value = expression(p, query, helper, depth + 1)?;
    p.expect(")")?;
    Ok(Node::new("IndexAssignment")
        .with("name", array.as_str())
        .with("index", index)
        .with("value", value))
}

fn expression(p: &mut Parser, query: &Query, helper: &mut Option<Query>, depth: usize) -> Parsed {
    if depth > 32 {
        return Err(invalid());
    }
    if p.accept("(") {
        let value = if p.accept("not") {
            Node::new("Unary")
                .with("operator", "not")
                .with("operand", expression(p, query, helper, depth + 1)?)
        } else if p.is("with") && query.signature.is_none() {
            nested(p, helper)?
        } else {
            let left = expression(p, query, helper, depth + 1)?;
            let op = OPERATORS
                .iter()
                .find(|(_, token)| p.is(token))
                .ok_or_else(invalid)?
                .0;
            p.next()?;
            let right = expression(p, query, helper, depth + 1)?;
            crate::meta::binary(op, left, right)
        };
        p.expect(")")?;
        return Ok(value);
    }
    if p.kind(0) == TokenType::Text {
        return Ok(text(p.next_value()?));
    }
    if p.kind(0) == TokenType::Number || p.is("-") {
        let sign = if p.accept("-") { -1.0 } else { 1.0 };
        return Ok(number(sign * integer(p, 9_007_199_254_740_991)? as f64));
    }
    let id = p.expect_name()?.to_ascii_lowercase();
    if id == "printf" {
        return sized_array(p, query);
    }
    if matches!(
        id.as_str(),
        "json_array" | "json_array_length" | "json_extract" | "json_set"
    ) {
        return array_operation(p, query, helper, depth, &id);
    }
    if let Some(key) = id.get(2..)
        && query.types.contains_key(key)
        && column(query, key) == id
    {
        return Ok(name(key));
    }
    if id == "ut_random_below" {
        p.expect("(")?;
        let limit = number(integer(p, 2147483647)? as f64);
        p.expect(")")?;
        return Ok(Node::new("RandomBelow")
            .with("arguments", vec![limit])
            .with("type", "integer"));
    }
    if id == "json" {
        consume(p, "( json_array (")?;
        let mut elements = Vec::new();
        let words = p.kind(0) == TokenType::Text;
        for _ in 0..64 {
            elements.push(if words && p.kind(0) == TokenType::Text {
                text(p.next_value()?)
            } else {
                number(integer(p, 9_007_199_254_740_991)? as f64)
            });
            if !p.accept(",") {
                consume(p, ") )")?;
                return Ok(Node::new("ArrayLiteral")
                    .with("elements", elements)
                    .with("type", if words { "array<text>" } else { "array" }));
            }
        }
        return Err(invalid());
    }
    if id == "coalesce" {
        consume(p, "( : ut_arguments ,")?;
        if p.kind(0) != TokenType::Text || p.next_value()? != "[]" {
            return Err(invalid());
        }
        p.expect(")")?;
        return Ok(Node::new("ProcessArguments").with("includeProgram", false));
    }
    if id == "char" {
        p.expect("(")?;
        let mut value = String::new();
        for _ in 0..64 {
            value.push(char::from_u32(integer(p, 0x10ffff)? as u32).ok_or_else(invalid)?);
            if !p.accept(",") {
                p.expect(")")?;
                return uses_char(&value).then(|| text(value)).ok_or_else(invalid);
            }
        }
        return Err(invalid());
    }
    if id == "ut_read_character" {
        consume(p, "( )")?;
        return Ok(Node::new("ReadCharacter").with("arguments", Vec::<Node>::new()));
    }
    if id == "ut_read_line" {
        consume(p, "( )")?;
        return Ok(read_line());
    }
    if id == "cast" {
        consume(p, "( readfile (")?;
        if p.kind(0) != TokenType::Text {
            return Err(invalid());
        }
        let path = text(p.next_value()?);
        consume(p, ") as text )")?;
        return Ok(Node::new("ReadFile").with("arguments", vec![path]));
    }
    if id == "ut_join" {
        p.expect("(")?;
        let mut parts = Vec::new();
        loop {
            if parts.len() == 32 {
                return Err(invalid());
            }
            parts.push(expression(p, query, helper, depth + 1)?);
            if !p.accept(",") {
                break;
            }
        }
        p.expect(")")?;
        return Ok(Node::new("Interpolation")
            .with("parts", parts)
            .with("type", "text"));
    }
    if let Some((operator, _)) = DIVISIONS.iter().find(|(_, function)| *function == id) {
        p.expect("(")?;
        let left = expression(p, query, helper, depth + 1)?;
        p.expect(",")?;
        let right = expression(p, query, helper, depth + 1)?;
        p.expect(")")?;
        return Ok(crate::meta::binary(operator, left, right));
    }
    let (kind, _, _, params) = OPERATIONS
        .iter()
        .find(|op| op.1 == id)
        .ok_or_else(invalid)?;
    let mut args = Vec::new();
    for i in 0..params.len() {
        p.expect(if i == 0 { "(" } else { "," })?;
        args.push(expression(p, query, helper, depth + 1)?);
    }
    p.expect(")")?;
    if id == "ut_read_file" && !args.first().is_some_and(|arg| arg.is("Name")) {
        return Err(invalid());
    }
    Ok(Node::new(kind).with("arguments", args))
}

fn transition(p: &mut Parser, query: &Query, helper: &mut Option<Query>) -> Parsed<Step> {
    consume(p, "all select")?;
    let mut row = Step::default();
    let i = query.flow.steps.len();
    if p.accept("case") {
        p.expect("when")?;
        row.guard = Some(expression(p, query, helper, 0)?);
        p.expect("then")?;
        if index(p)? != i + 1 {
            return Err(invalid());
        }
        p.expect("else")?;
    }
    row.next = index(p)?;
    if row.guard.is_some() {
        p.expect("end")?;
    }
    p.expect(",")?;
    if !p.accept("null") {
        row.fragment = p.accept("ut_write");
        if query.signature.is_none() || row.fragment {
            consume(p, if row.fragment { "(" } else { "ut_emit (" })?;
        }
        row.value = Some(expression(p, query, helper, 0)?);
        if query.signature.is_some()
            && row.fragment
            && !sqlite_stream::effect(row.value.as_ref().ok_or_else(invalid)?)
        {
            return Err(invalid());
        }
        if query.signature.is_none() || row.fragment {
            p.expect(")")?;
        }
    }
    for key in &query.flow.names {
        p.expect(",")?;
        if !p.accept(&column(query, key)) {
            if row.value.is_some() {
                return Err(invalid());
            }
            row.key = Some(key.clone());
            let value = expression(p, query, helper, 0)?;
            if value.is("IndexAssignment") && value.str("name") != Some(key.as_str()) {
                return Err(invalid());
            }
            row.value = Some(value);
        }
    }
    consume(p, &format!("from {} where ut_pc =", table(query)))?;
    if index(p)? != i || (row.guard.is_some() && row.value.is_some()) {
        return Err(invalid());
    }
    Ok(row)
}

fn typed_key(id: &str, function: bool) -> Parsed<(String, String)> {
    let (ty, key) = id.split_once('_').ok_or_else(invalid)?;
    let key = if function {
        // Only a double underscore separates hyphenated function names.
        // Replacing it with one separator rejects ambiguous longer runs.
        if !sqlite_stream::identifier(&key.replace("__", "_")) {
            return Err(invalid());
        }
        key.replace("__", "-")
    } else {
        if !sqlite_stream::column_identifier(key) {
            return Err(invalid());
        }
        key.to_owned()
    };
    let ty = match ty {
        "t" => "text",
        "i" => "integer",
        "a" if !function => "array",
        "v" if !function => "array<text>",
        _ => return Err(invalid()),
    };
    Ok((key, ty.to_owned()))
}

fn read_query(
    p: &mut Parser,
    helper: &mut Option<Query>,
    is_helper: bool,
    args: &mut Vec<Node>,
) -> Parsed<Query> {
    consume(p, "with recursive")?;
    let mut query = Query::default();
    if is_helper {
        let table = p.expect_name()?.to_ascii_lowercase();
        query.signature = Some(typed_key(
            table.strip_prefix("fn_").ok_or_else(invalid)?,
            true,
        )?);
    } else {
        p.expect("ut_stream")?;
    }
    consume(p, "( ut_pc , ut_row")?;
    while p.accept(",") {
        let (key, ty) = typed_key(&p.expect_name()?.to_ascii_lowercase(), false)?;
        if query.types.len() >= sqlite_stream::STREAM_COLUMNS
            || query.types.insert(key.clone(), ty).is_some()
        {
            return Err(invalid());
        }
        query.flow.names.push(key);
    }
    consume(p, ") as ( values (")?;
    if index(p)? != 0 {
        return Err(invalid());
    }
    consume(p, ", null")?;
    for i in 0..query.flow.names.len() {
        p.expect(",")?;
        if is_helper && query.literal_arity == i && p.kind(0) == TokenType::Text {
            query.literal_arity += 1;
            args.push(text(p.next_value()?));
        } else if query.literal_arity > 0
            && query.literal_arity == i
            && (p.kind(0) == TokenType::Number || p.is("-"))
        {
            query.literal_arity += 1;
            let sign = if p.accept("-") { -1.0 } else { 1.0 };
            args.push(number(sign * integer(p, 9_007_199_254_740_991)? as f64));
        } else if is_helper && i == 0 {
            if p.accept("ut_stream") {
                p.expect(".")?;
                let (key, ty) = typed_key(&p.expect_name()?.to_ascii_lowercase(), false)?;
                if ty != "text" {
                    return Err(invalid());
                }
                query.input = Some(key);
                continue;
            }
            query.correlated = p.accept("case");
            if query.correlated {
                consume(p, "when ut_stream . ut_pc >=")?;
                if index(p)? != 0 {
                    return Err(invalid());
                }
                p.expect("then")?;
            }
            consume(p, "ut_read_line ( )")?;
            if query.correlated {
                p.expect("end")?;
            }
        } else {
            p.expect("null")?;
        }
    }
    p.expect(")")?;
    loop {
        p.skip_newlines();
        if !p.accept("union") {
            break;
        }
        if query.flow.steps.len() >= FLOW_LIMIT {
            return Err(invalid());
        }
        let row = transition(p, &query, helper)?;
        query.flow.steps.push(row);
    }
    consume(
        p,
        &format!(
            ") select ut_row from {} where ut_row is not null",
            table(&query)
        ),
    )?;
    Ok(query)
}

fn lift_helper(query: &Query) -> Option<Node> {
    let (key, ty) = query.signature.as_ref()?;
    let arg = query.flow.names.first()?;
    if query.types.get(arg)? != "text" {
        return None;
    }
    let mut params = vec![
        Node::new("Parameter")
            .with("name", arg.as_str())
            .with("type", "text"),
    ];
    for key in query.flow.names.iter().take(query.literal_arity).skip(1) {
        let ty = query.types.get(key)?.as_str();
        if !matches!(ty, "integer" | "text") {
            return None;
        }
        params.push(
            Node::new("Parameter")
                .with("name", key.as_str())
                .with("type", ty),
        );
    }
    let body = query.flow.read_block(Some(&query.types), true)?;
    Some(
        Node::new("Function")
            .with("name", key.as_str())
            .with("returnType", ty.as_str())
            .with("parameters", params)
            .with(
                "body",
                crate::meta::sqlite_vector::lift_typed_each(&body, "text"),
            ),
    )
}

pub(super) fn read(p: &mut Parser) -> Parsed {
    let mut helper = None;
    let main = read_query(p, &mut helper, false, &mut Vec::new())?;
    p.expect(";")?;
    let mut functions = Vec::new();
    if let Some(query) = &helper {
        functions.push(lift_helper(query).ok_or_else(invalid)?);
    }
    let body = main
        .flow
        .read_block(Some(&main.types), false)
        .ok_or_else(invalid)?;
    let body = crate::meta::sqlite_vector::lift_typed_each(&body, "text");
    let mut statements = functions.clone();
    statements.extend(body.node_list("statements"));
    let program = Node::new("Program")
        .with("functions", functions)
        .with("main", body);
    let plan = sqlite_stream::plan(&program).ok_or_else(invalid)?;
    if plan.main != main || plan.helper != helper {
        return Err(invalid());
    }
    p.state::<SqliteQueries>().flow_items = Some(statements.len());
    Ok(Node::new("Statements").with("statements", statements))
}
