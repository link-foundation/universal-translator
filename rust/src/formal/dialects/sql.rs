//! SQL selection clauses preserve scoped row expressions.
//! SQLite scripts can render portable scalar output.
use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::lexer::TokenType;
use crate::formal::parser::{Parsed, Parser};
use crate::formal::sqlite_recurrence::SqliteQueries;
use crate::meta::collections::OPERATIONS as COLLECTIONS;
use crate::meta::io::OPERATIONS as IO;
use crate::meta::map_selections::deferred_field;
use crate::meta::queries::query;
use crate::meta::runtime_operations::operation;
use crate::meta::sql_values::{
    is_output, printed_boolean, printed_integer, printed_length, printed_literal, text_value,
    writes_unescaped,
};
use crate::meta::sqlite_stream::OPERATIONS as STREAM_OPERATIONS;
use crate::meta::{GrammarError, Node, name, rewrite, text, walk};

mod aliases;
mod frame;
mod steps;

pub(crate) fn read_sql_fragment(source: &str) -> Option<Node> {
    let sql = source.trim();
    if sql.starts_with(steps::START) {
        steps::read(sql)
    } else {
        frame::read_sql_fragment(sql)
    }
}

pub(super) struct Sql;

const FRAGMENT_SEPARATOR: &str = r#".separator "|" """#;
const LINE_SEPARATOR: &str = r#".separator "|" "\n""#;
const STDERR_OUTPUT: &str = ".output stderr";
const STDOUT_OUTPUT: &str = ".output stdout";

// SQLite's .print decodes octal bytes without list-mode caret escaping.
fn terminal_line(command: &str, stderr: bool) -> Option<Node> {
    let encoded = command.strip_prefix(".print \"")?.strip_suffix('"')?;
    let (octets, remainder) = encoded.as_bytes().as_chunks::<4>();
    if octets.is_empty() || !remainder.is_empty() {
        return None;
    }
    let bytes = octets
        .iter()
        .map(|part| {
            if part[0] != b'\\' || !part[1..].iter().all(|b| matches!(b, b'0'..=b'7')) {
                return None;
            }
            u8::from_str_radix(std::str::from_utf8(&part[1..]).ok()?, 8).ok()
        })
        .collect::<Option<Vec<_>>>()?;
    let value = String::from_utf8(bytes).ok()?;
    let output = Node::new(if stderr { "PrintError" } else { "Print" })
        .with("value", text(&value))
        .with("newline", true);
    is_output(&output).then_some(output)
}

fn literal_query(quoted: &str, literal: &str) -> String {
    use std::fmt::Write;
    if writes_unescaped(literal) {
        return format!("SELECT {quoted};");
    }
    let mut command = String::from(".print \"");
    for byte in literal.bytes() {
        write!(command, "\\{byte:03o}").unwrap();
    }
    command.push('"');
    command
}

fn script_projection(projection: Node) -> Node {
    if projection.is("Text") {
        return projection;
    }
    if let Some(length) = length_projection(&projection) {
        return length;
    }
    rewrite(projection, |mut part| {
        if let Some(call) = cast_operand(&part, "integer")
            && let Some([left, right]) = call_arguments(call, "pow")
        {
            return Node::new("Binary")
                .with("operator", "power")
                .with("left", left.clone())
                .with("right", right.clone());
        }
        match part.kind.as_str() {
            "Number" if part.str("type") != Some("real") && part.number("value") == Some(0.0) => {
                return part.with("value", 0.0);
            }
            "SqlBinary" | "SqlUnary" => part.kind = part.kind[3..].into(),
            _ => {}
        }
        part
    })
}

// In SQLite, NOT binds below comparisons, BETWEEN and IN and above AND,
// including when it begins the right operand of another operation.
const OPERATORS: &[(&str, &str, usize)] = &[
    ("or", "or", 1),
    ("and", "and", 2),
    ("=", "equal", 4),
    ("==", "equal", 4),
    ("<>", "notEqual", 4),
    ("!=", "notEqual", 4),
    ("<", "less", 5),
    ("<=", "lessOrEqual", 5),
    (">", "greater", 5),
    (">=", "greaterOrEqual", 5),
    ("+", "add", 6),
    ("-", "subtract", 6),
    ("*", "multiply", 7),
    ("/", "divide", 7),
    ("%", "remainder", 7),
];

fn real_expression(part: &Node) -> bool {
    (part.is("Number") && part.str("type") == Some("real"))
        || part.str("operator") == Some("realDivide")
        || ((part.is("Unary") || part.is("SqlUnary"))
            && part.str("operator") == Some("negate")
            && part.node("operand").is_some_and(real_expression))
        || ((part.is("Binary") || part.is("SqlBinary"))
            && matches!(
                part.str("operator"),
                Some("add" | "subtract" | "multiply" | "remainder")
            )
            && (part.node("left").is_some_and(real_expression)
                || part.node("right").is_some_and(real_expression)))
}

fn in_choices(p: &mut Parser) -> Parsed {
    p.expect("(")?;
    let mut choices = Vec::new();
    if !p.accept(")") {
        loop {
            choices.push(expression(p, 0)?);
            if !p.accept(",") {
                break;
            }
        }
        p.expect(")")?;
    }
    Ok(Node::new("ArrayLiteral").with("elements", choices))
}

fn negate_if(value: Node, negated: bool) -> Node {
    if negated {
        Node::new("SqlUnary")
            .with("operator", "not")
            .with("operand", value)
    } else {
        value
    }
}

fn expression(p: &mut Parser, minimum: usize) -> Parsed {
    let mut left = if p.accept("not") {
        Node::new("SqlUnary")
            .with("operator", "not")
            .with("operand", expression(p, 3)?)
    } else if p.accept("-") {
        let operand = expression(p, 8)?;
        if operand.is("Number") {
            let value = -operand.number("value").unwrap_or_default();
            operand.with("value", value)
        } else {
            Node::new("SqlUnary")
                .with("operator", "negate")
                .with("operand", operand)
        }
    } else {
        p.postfix()?
    };
    loop {
        if minimum <= 4 {
            let negated = p.is("not") && (p.is_at("between", 1) || p.is_at("in", 1));
            if negated {
                p.position += 1;
            }
            if p.accept("between") {
                let lower = expression(p, 4)?;
                p.expect("and")?;
                let upper = expression(p, 5)?;
                let range = Node::new("SqlBetween")
                    .with("value", left)
                    .with("lower", lower)
                    .with("upper", upper);
                left = negate_if(range, negated);
                continue;
            }
            if p.accept("in") {
                let membership = Node::new("SqlIn")
                    .with("value", left)
                    .with("choices", in_choices(p)?);
                left = negate_if(membership, negated);
                continue;
            }
        }
        if minimum <= 4 && p.accept("is") {
            let negate = p.accept("not");
            let distinct = p.accept("distinct");
            if distinct {
                p.expect("from")?;
            }
            let operator = if negate != distinct { "isNot" } else { "is" };
            let right = expression(p, 5)?;
            left = if right.is("Boolean") {
                Node::new("SqlUnary")
                    .with(
                        "operator",
                        format!(
                            "{operator}{}",
                            if right.flag("value") == Some(true) {
                                "True"
                            } else {
                                "False"
                            }
                        ),
                    )
                    .with("operand", left)
            } else {
                Node::new("SqlBinary")
                    .with("operator", operator)
                    .with("left", left)
                    .with("right", right)
            };
            continue;
        }
        let Some(&(_, operator, level)) = OPERATORS.iter().find(|(spelling, _, _)| p.is(spelling))
        else {
            return Ok(left);
        };
        if level < minimum {
            return Ok(left);
        }
        p.position += 1;
        let right = expression(p, level + 1)?;
        let operator =
            if operator == "divide" && (real_expression(&left) || real_expression(&right)) {
                "realDivide"
            } else {
                operator
            };
        left = Node::new("SqlBinary")
            .with("operator", operator)
            .with("left", left)
            .with("right", right);
    }
}

fn identifier(value: &str) -> String {
    format!("\"{}\"", value.replace('"', "\"\""))
}
fn table(value: &str) -> String {
    value
        .split('.')
        .map(identifier)
        .collect::<Vec<_>>()
        .join(".")
}

fn identifier_parts(reference: &Node) -> Vec<String> {
    if reference.fields.contains_key("parts") {
        reference.texts("parts")
    } else {
        vec![reference.str("name").unwrap_or_default().into()]
    }
}

fn known_qualifier(parts: &[String], qualifiers: &[Vec<String>]) -> bool {
    qualifiers.iter().any(|candidate| {
        candidate.len() == parts.len()
            && candidate
                .iter()
                .zip(parts)
                .all(|(part, other)| part.eq_ignore_ascii_case(other))
    })
}

fn bind_columns(
    expression: Node,
    variable: &str,
    qualifiers: &[Vec<String>],
    line: usize,
) -> Parsed {
    let mut has_cast = false;
    walk(&expression, |part| has_cast |= part.is("SqlCast"));
    if has_cast {
        return Err(GrammarError::syntax(
            "Unsupported SQL cast in a relational query",
            line,
        ));
    }
    let mut invalid = None;
    let bound = rewrite(expression, |current| {
        if !current.is("Name") {
            return current;
        }
        let mut parts = identifier_parts(&current);
        let field = parts.pop().unwrap_or_default();
        if !parts.is_empty() && !known_qualifier(&parts, qualifiers) {
            invalid.get_or_insert_with(|| parts.join("."));
        }
        Node::new("Index")
            .with("array", name(variable))
            .with("index", text(&field))
    });
    if let Some(qualifier) = invalid {
        return Err(GrammarError::syntax(
            format!("Unknown SQL column qualifier {qualifier}"),
            line,
        ));
    }
    Ok(bound)
}

fn simple_identifier(id: &str) -> bool {
    let mut bytes = id.bytes();
    bytes
        .next()
        .is_some_and(|first| first.is_ascii_alphabetic() || first == b'_')
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || byte == b'_')
}

fn range_variable(alias: Option<&str>) -> &str {
    alias.filter(|id| simple_identifier(id)).unwrap_or("row")
}

fn projection_list(p: &mut Parser) -> Parsed {
    let first = aliases::select_item(p)?;
    if !p.accept(",") {
        return Ok(first);
    }
    let mut elements = vec![first];
    loop {
        elements.push(aliases::select_item(p)?);
        if !p.accept(",") {
            break;
        }
    }
    Ok(Node::new("ArrayLiteral").with("elements", elements))
}

fn write_select_item(e: &mut Emitter, projection: &Node) -> Result<String> {
    if projection.is("SqlAlias") {
        return Ok(format!(
            "{} AS {}",
            e.expression(field(projection, "value")?)?,
            identifier(projection.str("alias").unwrap_or_default())
        ));
    }
    e.expression(projection)
}

fn write_projection(e: &mut Emitter, projection: &Node, variable: &str) -> Result<String> {
    if projection.is_name(variable) {
        return Ok("*".into());
    }
    if projection.is("ArrayLiteral") {
        let elements = projection.nodes("elements");
        let values = elements
            .iter()
            .map(|element| write_select_item(e, element))
            .collect::<Result<Vec<_>>>()?;
        return Ok(values.join(", "));
    }
    write_select_item(e, projection)
}

fn call_arguments<'a, const N: usize>(value: &'a Node, name: &str) -> Option<[&'a Node; N]> {
    if !value.is("Call") || !value.str("callee")?.eq_ignore_ascii_case(name) {
        return None;
    }
    value.nodes("arguments").try_into().ok()
}

fn cast_operand<'a>(value: &'a Node, target: &str) -> Option<&'a Node> {
    if !value.is("SqlCast") || value.str("target") != Some(target) {
        return None;
    }
    value.node("operand")
}

fn literal_text(value: &Node) -> Option<Node> {
    if text_value(value).is_some_and(|literal| !literal.contains('\0')) {
        return Some(value.clone());
    }
    let [hex] = call_arguments(cast_operand(value, "text")?, "unhex")?;
    let digits = text_value(hex)?;
    if !digits.len().is_multiple_of(2) || !digits.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return None;
    }
    let bytes = (0..digits.len())
        .step_by(2)
        .map(|index| u8::from_str_radix(&digits[index..index + 2], 16))
        .collect::<std::result::Result<Vec<_>, _>>()
        .ok()?;
    Some(text(&String::from_utf8(bytes).ok()?))
}

fn scalar_length(operand: &Node) -> Option<Node> {
    if let Some(direct) = literal_text(operand)
        && text_value(&direct).is_some_and(|literal| !literal.contains('\0'))
    {
        return Some(direct);
    }
    let [unhex] = call_arguments(cast_operand(operand, "text")?, "unhex")?;
    let [hex, zeros, nonzero] = call_arguments(unhex, "replace")?;
    if text_value(zeros) != Some("00") || text_value(nonzero) != Some("11") {
        return None;
    }
    let [argument] = call_arguments(hex, "hex")?;
    literal_text(argument)
}

fn hexadecimal_length(value: &Node) -> Option<Node> {
    let divisor = value.node("right")?;
    if !value.is("SqlBinary")
        || value.str("operator") != Some("divide")
        || !divisor.is("Number")
        || divisor.number("value") != Some(2.0)
    {
        return None;
    }
    let [hex] = call_arguments(value.node("left")?, "length")?;
    let [argument] = call_arguments(hex, "hex")?;
    literal_text(argument)
}

fn length_projection(value: &Node) -> Option<Node> {
    if let Some([operand]) = call_arguments(value, "length") {
        if let Some(bytes) = cast_operand(operand, "blob").and_then(literal_text) {
            return operation("TextUtf8Length")?.expression(vec![bytes]);
        }
        return operation("TextLength")?.expression(vec![scalar_length(operand)?]);
    }
    operation("TextUtf8Length")?.expression(vec![hexadecimal_length(value)?])
}

fn write_text_length(value: &str, kind: &str, quoted: impl FnOnce(&str) -> String) -> String {
    use std::fmt::Write as _;
    let has_nul = value.contains('\0');
    let literal = if has_nul {
        let mut hex = String::new();
        for byte in value.bytes() {
            let _ = write!(hex, "{byte:02x}");
        }
        format!("CAST(unhex('{hex}') AS TEXT)")
    } else {
        quoted(value)
    };
    if kind == "TextUtf8Length" {
        return format!("length(CAST({literal} AS BLOB))");
    }
    // Removing pairs of zero nibbles keeps every byte's continuation class.
    if has_nul {
        return format!("length(CAST(unhex(replace(hex({literal}), '00', '11')) AS TEXT))");
    }
    format!("length({literal})")
}

impl ParserDialect for Sql {
    fn program(&self, p: &mut Parser) -> Parsed {
        let program = p.base_program()?;
        let items = program.nodes("items");
        let state = p.state::<SqliteQueries>();
        if items
            .iter()
            .any(|n| n.node("expression").is_some_and(deferred_field))
            && items
                .iter()
                .filter(|n| !matches!(n.kind.as_str(), "Blank" | "Comment"))
                .count()
                != 1
        {
            return Err(GrammarError::syntax(
                "A deferred SQLite view must be standalone",
                1,
            ));
        }
        if let Some(size) = state.file_items {
            if state.directives_used
                || items
                    .iter()
                    .filter(|n| !matches!(n.kind.as_str(), "Blank" | "Comment"))
                    .count()
                    != size
            {
                return Err(GrammarError::syntax(
                    "SQLite file operations must be a standalone script",
                    1,
                ));
            }
            return Ok(program);
        }
        if state.directives_used
            && items.iter().any(|item| {
                !matches!(
                    item.kind.as_str(),
                    "Comment" | "Blank" | "Print" | "PrintError"
                )
            })
        {
            return Err(GrammarError::syntax(
                "SQLite output directives require standalone scalar queries",
                1,
            ));
        }
        if state.directives_used && state.unterminated_scalar {
            return Err(GrammarError::syntax(
                "SQLite output directives require semicolon-terminated queries",
                1,
            ));
        }
        let single_query = if let Some(size) = state.flow_items {
            Some((size, "An integer flow"))
        } else if state.draw_loop {
            Some((1, "A SQLite bounded draw loop"))
        } else if state.indexed_array {
            Some((4, "An indexed SQLite recurrence"))
        } else {
            None
        };
        if let Some((expected, query)) = single_query {
            let count = items
                .iter()
                .filter(|part| !matches!(part.kind.as_str(), "Comment" | "Blank"))
                .count();
            if count != expected {
                return Err(GrammarError::syntax(
                    format!("{query} must be the only query in its script"),
                    1,
                ));
            }
        }
        if items.iter().filter(|item| item.is("Function")).count() > 1 {
            return Err(GrammarError::syntax(
                "SQL accepts one closed recursive query per script",
                1,
            ));
        }
        if state.flow_items.is_none()
            && items.iter().any(|item| item.is("Print"))
            && items.iter().any(|item| item.is("Evaluate"))
        {
            return Err(GrammarError::syntax(
                "SQL mixes script output and relational queries",
                1,
            ));
        }
        Ok(program)
    }

    fn expression(&self, p: &mut Parser) -> Parsed {
        expression(p, 0)
    }

    fn item(&self, p: &mut Parser) -> Parsed {
        if p.kind(0) == TokenType::Comment {
            return p.base_item();
        }
        if p.kind(0) == TokenType::Directive {
            let token = p.next()?;
            let state = p.state::<SqliteQueries>();
            state.directives_used = true;
            if let Some(output) = terminal_line(&token.value, state.redirect_to_stderr) {
                return Ok(output);
            }
            match token.value.as_str() {
                FRAGMENT_SEPARATOR | LINE_SEPARATOR => {
                    state.fragment_rows = token.value == FRAGMENT_SEPARATOR;
                }
                STDERR_OUTPUT | STDOUT_OUTPUT => {
                    state.redirect_to_stderr = token.value == STDERR_OUTPUT;
                }
                _ => {
                    return Err(GrammarError::syntax(
                        "Unsupported SQLite output directive",
                        token.line,
                    ));
                }
            }
            return Ok(Node::new("Statements").with("statements", Vec::<Node>::new()));
        }
        if p.is("savepoint") {
            return crate::formal::sqlite_actions::read(p);
        }
        let deferred = p.is("create") && p.is_at("temp", 1) && p.is_at("view", 2);
        if deferred {
            for word in ["create", "temp", "view", "ut_deferred", "as"] {
                p.expect(word)?;
            }
        } else if p.is("create") {
            return crate::formal::sqlite_files::read(p, FRAGMENT_SEPARATOR, LINE_SEPARATOR);
        }
        if !deferred && p.is("with") && p.is_at("ut_stream", 2) {
            return crate::formal::sqlite_stream::read(p);
        }
        if !deferred && p.is("with") {
            return crate::formal::sqlite_recurrence::read(p);
        }
        let line = p.current().line;
        p.expect("select")?;
        // A qualified star selects the whole row. A quoted "*" is a column.
        let wildcard = if p.kind(0) == TokenType::Name && p.is_at(".", 1) && p.is_at("*", 2) {
            let qualifier = p.expect_name()?;
            p.expect(".")?;
            Some(qualifier)
        } else {
            None
        };
        let projection = if p.accept("*") {
            None
        } else {
            Some(projection_list(p)?)
        };
        if !deferred
            && !p.is("from")
            && let Some(projection) = projection
        {
            let state = p.state::<SqliteQueries>();
            let kind = if state.redirect_to_stderr {
                "PrintError"
            } else {
                "Print"
            };
            // Bare SQLite predicates produce 0 or 1. Require the exact
            // text-rendering wrapper when lifting boolean output.
            let wrapped = call_arguments(&projection, "iif").and_then(|[test, yes, no]| {
                (text_value(yes) == Some("true") && text_value(no) == Some("false")).then_some(test)
            });
            let wrapped_boolean = wrapped.is_some();
            let output = Node::new(kind)
                .with(
                    "value",
                    script_projection(wrapped.cloned().unwrap_or(projection)),
                )
                .with("newline", !state.fragment_rows);
            if wrapped_boolean != printed_boolean(&output).is_some()
                || !is_output(&output)
                || printed_literal(&output).is_some_and(|s| !writes_unescaped(s))
            {
                return Err(GrammarError::syntax(
                    "Unsupported standalone SQL projection",
                    line,
                ));
            }
            let terminated = p.is(";");
            p.state::<SqliteQueries>().unterminated_scalar |= !terminated;
            p.end_statement()?;
            return Ok(output);
        }
        p.expect("from")?;
        let mut source = p.postfix()?;
        if !source.is("Name") {
            return Err(GrammarError::syntax("Expected a named SQL relation", line));
        }
        let alias = aliases::table_alias(p)?;
        let variable = range_variable(alias.as_deref());
        let parts = identifier_parts(&source);
        let qualifiers = alias.as_ref().map_or_else(
            || {
                vec![
                    parts.clone(),
                    vec![parts.last().cloned().unwrap_or_default()],
                ]
            },
            |alias| vec![vec![alias.clone()]],
        );
        if let Some(qualifier) = wildcard
            && !known_qualifier(std::slice::from_ref(&qualifier), &qualifiers)
        {
            return Err(GrammarError::syntax(
                format!("Unknown SQL column qualifier {qualifier}"),
                line,
            ));
        }
        if source.fields.contains_key("parts") {
            source.kind = "SqlRelation".into();
            source.remove("name");
        }
        let bind = |node| bind_columns(node, variable, &qualifiers, line);
        let condition = if p.accept("where") {
            let condition = p.expression()?;
            if let Some(selected) = &projection {
                aliases::check_references(selected, &condition, line)?;
            }
            Some(Node::new("SqlTruth").with("operand", bind(condition)?))
        } else {
            None
        };
        let projection = projection
            .map(bind)
            .transpose()?
            .unwrap_or_else(|| name(variable));
        let selection = query(source, variable, projection, condition, !deferred);
        if deferred {
            if !deferred_field(&selection) {
                return Err(GrammarError::syntax(
                    "Expected a deferred field selection",
                    line,
                ));
            }
            p.expect("order")?;
            p.expect("by")?;
            p.expect("_rowid_")?;
        }
        p.end_statement()?;
        Ok(Node::new("Evaluate").with("expression", selection))
    }

    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.accept("null") {
            return Ok(Node::new("Null"));
        }
        if p.is_at("(", 1) && p.accept("cast") {
            p.expect("(")?;
            let operand = p.expression()?;
            p.expect("as")?;
            let target = p.expect_name()?.to_ascii_lowercase();
            p.expect(")")?;
            return Ok(Node::new("SqlCast")
                .with("operand", operand)
                .with("target", target));
        }
        if p.kind(0) == TokenType::Name && (p.is_at(".", 1) || (!p.is("true") && !p.is("false"))) {
            let mut parts = vec![p.expect_name()?];
            while p.accept(".") {
                parts.push(p.expect_name()?);
            }
            return Ok(if parts.len() > 1 || parts[0].contains('.') {
                name(parts.join(".")).with("parts", parts)
            } else {
                name(&parts[0])
            });
        }
        p.base_primary()
    }
}

fn with_row_separator(statement: &Node, query: String) -> String {
    if statement.flag("newline") == Some(false) {
        format!("{FRAGMENT_SEPARATOR}\n{query}\n{LINE_SEPARATOR}")
    } else {
        query
    }
}

// Only pure operations can be embedded in other expressions.
fn read_text_projection(part: &Node) -> Option<Node> {
    let id = part.str("callee")?;
    if id.eq_ignore_ascii_case("ut_join") {
        return Some(
            Node::new("Interpolation")
                .with("parts", part.node_list("arguments"))
                .with("type", "text"),
        );
    }
    let (kind, ..) = STREAM_OPERATIONS.iter().find(|(kind, function, ..)| {
        kind.starts_with("Text") && function.eq_ignore_ascii_case(id)
    })?;
    operation(kind)?.expression(part.node_list("arguments"))
}

fn integer_part(part: &Node) -> bool {
    match part.kind.as_str() {
        "Unary" => {
            part.str("operator") == Some("negate") && part.node("operand").is_some_and(integer_part)
        }
        "Binary" => {
            matches!(
                part.str("operator"),
                Some("add" | "subtract" | "multiply" | "divide" | "remainder")
            ) && part.node("left").is_some_and(integer_part)
                && part.node("right").is_some_and(integer_part)
        }
        "Number" => {
            part.str("type") != Some("real")
                && part
                    .number("value")
                    .is_some_and(|n| n.abs() <= 9_007_199_254_740_991.0 && n.fract() == 0.0)
        }
        "Name" | "Length" | "Index" | "Call" => true,
        kind => {
            kind.starts_with("Text") && operation(kind).is_some_and(|op| op.result == "integer")
        }
    }
}

// Free columns get their types from the enclosing query. For known
// arguments avoid implicit conversions of reals and booleans.
fn text_argument(part: &Node, expected: Option<&str>) -> bool {
    if !scalar_operand(part) {
        return false;
    }
    if part.is("CollectionCall") {
        let spec = &COLLECTIONS[part.str("operation").unwrap()];
        return (spec.result == "element" && expected.is_none())
            || (spec.result == "integer" && expected != Some("text"));
    }
    let textual = matches!(
        part.kind.as_str(),
        "Name" | "Index" | "Text" | "Interpolation" | "Call"
    ) || (part.kind.starts_with("Text")
        && operation(&part.kind).is_some_and(|op| op.result == "text"));
    (expected != Some("integer") && textual) || (expected != Some("text") && integer_part(part))
}

fn text_projection(part: &Node) -> bool {
    if part.is("Interpolation") {
        let parts = part.nodes("parts");
        return (2..=32).contains(&parts.len())
            && parts.into_iter().all(|p| text_argument(p, None));
    }
    let Some((_, _, _, params)) = STREAM_OPERATIONS
        .iter()
        .find(|(kind, ..)| kind.starts_with("Text") && part.is(kind))
    else {
        return false;
    };
    let args = part.nodes("arguments");
    args.len() == params.len()
        && args
            .into_iter()
            .zip(*params)
            .all(|(arg, ty)| text_argument(arg, Some(ty)))
}

// A stateful action must be the entire projection. SQLite does not
// guarantee an evaluation order for sibling expressions.
const INPUT_BINDINGS: [&str; 4] = ["ReadLine", "ReadFile", "ReadFileLines", "WriteFile"];

fn input_binding(kind: &str) -> String {
    format!("ut_{}", IO[kind].name.replace('-', "_"))
}

fn collection_projection(part: &Node, root: bool) -> bool {
    let Some(spec) = part.str("operation").and_then(|name| COLLECTIONS.get(name)) else {
        return false;
    };
    let args = part.nodes("arguments");
    spec.arity == args.len()
        && (root || spec.access.as_deref() == Some("read"))
        && (spec.access.is_none() || args[0].is("Name"))
        && (!spec.key || matches!(args[1].kind.as_str(), "Name" | "Text"))
        && args.into_iter().all(scalar_operand)
}

fn projection(part: &Node) -> bool {
    match part.kind.as_str() {
        kind if INPUT_BINDINGS.contains(&kind) => {
            let args = part.nodes("arguments");
            args.len() == IO[kind].parameters.len()
                && args
                    .into_iter()
                    .all(|arg| (arg.is("Name") || arg.is("Text")) && scalar_operand(arg))
        }
        "ProcessArguments" => part.flag("includeProgram") != Some(true),
        "TextCharacters" => {
            matches!(part.nodes("arguments").as_slice(), [arg] if text_argument(arg, Some("text")))
        }
        "NewArray" => {
            part.node("length")
                .is_some_and(|n| scalar_operand(n) && integer_part(n))
                && part.node("fill").is_some_and(|v| {
                    matches!(v.kind.as_str(), "Number" | "Text" | "Name") && scalar_operand(v)
                })
        }
        "CollectionCall" => collection_projection(part, true),
        _ => scalar_operand(part),
    }
}

fn read_host_projection(part: &Node) -> Option<Node> {
    let id = part.str("callee")?;
    if let Some(kind) = INPUT_BINDINGS
        .into_iter()
        .find(|kind| id.eq_ignore_ascii_case(&input_binding(kind)))
    {
        return Some(Node::new(kind).with("arguments", part.node_list("arguments")));
    }
    if id.eq_ignore_ascii_case("ut_collection") {
        let mut args = part.node_list("arguments");
        if args.first()?.is("Text") {
            let name = args.remove(0);
            return Some(
                Node::new("CollectionCall")
                    .with("operation", name.str("value")?)
                    .with("arguments", args),
            );
        }
    }
    if let Some([length, fill]) = call_arguments(part, "ut_array_fill") {
        return Some(
            Node::new("NewArray")
                .with("length", length.clone())
                .with("fill", fill.clone()),
        );
    }
    if id.eq_ignore_ascii_case("ut_scalar_characters") {
        return operation("TextCharacters")?.expression(part.node_list("arguments"));
    }
    if let Some([]) = call_arguments(part, "ut_arguments") {
        return Some(Node::new("ProcessArguments").with("includeProgram", false));
    }
    None
}

// Scalar projection fragments have no SELECT or output of their own.
// Use the same SQLite JSON arrays as whole programs. Only the path
// format emitted for zero-based integer indices is reversible.
fn read_scalar_call(part: Node) -> Node {
    if !part.is("Call") {
        return part;
    }
    if part
        .str("callee")
        .is_some_and(|id| id.eq_ignore_ascii_case("json_array"))
    {
        return Node::new("ArrayLiteral").with("elements", part.node_list("arguments"));
    }
    if let Some([operand]) = call_arguments(&part, "abs") {
        return Node::new("AbsoluteValue").with("arguments", vec![operand.clone()]);
    }
    if let Some([array]) = call_arguments(&part, "json_array_length") {
        return Node::new("Length").with("array", array.clone());
    }
    if let Some([array, path]) = call_arguments(&part, "json_extract")
        && let Some([format, index]) = call_arguments(path, "printf")
        && format.is("Text")
        && format.str("value") == Some("$[%d]")
    {
        return Node::new("Index")
            .with("array", array.clone())
            .with("index", index.clone());
    }
    read_text_projection(&part)
        .or_else(|| read_host_projection(&part))
        .unwrap_or(part)
}

fn scalar_call(part: Node) -> Node {
    let call = |callee: &str, arguments: Vec<Node>| {
        Node::new("Call")
            .with("callee", callee)
            .with("arguments", arguments)
    };
    if let Some((_, function, ..)) = STREAM_OPERATIONS
        .iter()
        .find(|(kind, ..)| kind.starts_with("Text") && part.is(kind))
    {
        return call(function, part.node_list("arguments"));
    }
    match part.kind.as_str() {
        kind if INPUT_BINDINGS.contains(&kind) => {
            call(&input_binding(kind), part.node_list("arguments"))
        }
        "CollectionCall" => {
            let mut args = part.node_list("arguments");
            args.insert(0, text(part.str("operation").unwrap()));
            call("ut_collection", args)
        }
        "NewArray" => call(
            "ut_array_fill",
            vec![
                part.node("length").unwrap().clone(),
                part.node("fill").unwrap().clone(),
            ],
        ),
        "TextCharacters" => call("ut_scalar_characters", part.node_list("arguments")),
        "ProcessArguments" => call("ut_arguments", vec![]),
        "Interpolation" => call("ut_join", part.node_list("parts")),
        "AbsoluteValue" => call("abs", part.node_list("arguments")),
        "ArrayLiteral" => call("json_array", part.node_list("elements")),
        "Length" => call(
            "json_array_length",
            vec![part.node("array").unwrap().clone()],
        ),
        "Index" => call(
            "json_extract",
            vec![
                part.node("array").unwrap().clone(),
                call(
                    "printf",
                    vec![text("$[%d]"), part.node("index").unwrap().clone()],
                ),
            ],
        ),
        _ => part,
    }
}

fn array_index(part: &Node) -> bool {
    match part.kind.as_str() {
        "Number" => {
            part.str("type") != Some("real")
                && part.number("value").is_some_and(|value| {
                    (0.0..=9_007_199_254_740_991.0).contains(&value) && value.fract() == 0.0
                })
        }
        "Name" => scalar_operand(part),
        "Binary" => {
            matches!(
                part.str("operator"),
                Some("add" | "subtract" | "multiply" | "divide" | "remainder")
            ) && part.node("left").is_some_and(array_index)
                && part.node("right").is_some_and(array_index)
        }
        _ => false,
    }
}

// Pass a free function's name as a literal to an explicitly registered
// dispatcher, preserving case and separating bindings from SQLite builtins.
fn bound_call(part: &Node) -> bool {
    let arguments = part.nodes("arguments");
    let Some((callee, args)) = arguments.split_first() else {
        return false;
    };
    part.str("callee") == Some("ut_call")
        && part.get("typeArguments").is_none()
        && callee.is("Text")
        && callee.str("value").is_some_and(simple_identifier)
        && args.len() <= 126
        && args.iter().all(|arg| scalar_operand(arg))
}

fn unbind_call(part: Node) -> Node {
    if !part.is("Call") {
        return part;
    }
    let mut args = part.node_list("arguments");
    let name = args.remove(0);
    Node::new("Call")
        .with("callee", name.str("value").unwrap())
        .with("arguments", args)
}

fn bind_column(part: Node, javascript: bool) -> Node {
    if part.is("Call") && part.get("typeArguments").is_none() {
        let mut args = part.node_list("arguments");
        args.insert(0, text(part.str("callee").unwrap_or_default()));
        return Node::new("Call")
            .with("callee", "ut_call")
            .with("arguments", args);
    }
    // A free JS binding has no declaration to resolve .length against.
    // As with free indexed columns, its query must provide a JSON array.
    if javascript
        && part.is("Name")
        && let Some(array) = part.str("name").and_then(|id| id.strip_suffix(".length"))
    {
        return Node::new("Length").with("array", name(array));
    }
    part
}

// Only use operators with matching scalar syntax in both directions.
fn scalar_operand(part: &Node) -> bool {
    match part.kind.as_str() {
        "CollectionCall" => collection_projection(part, false),
        "Call" => bound_call(part),
        "ArrayLiteral" => {
            let elements = part.nodes("elements");
            elements.len() <= 127
                && elements.iter().all(|item| {
                    matches!(item.kind.as_str(), "Number" | "Text" | "Name") && scalar_operand(item)
                })
        }
        "Length" | "Index" => {
            part.node("array").is_some_and(|array| {
                matches!(array.kind.as_str(), "Name" | "ArrayLiteral") && scalar_operand(array)
            }) && (part.is("Length") || part.node("index").is_some_and(array_index))
        }
        "AbsoluteValue" => {
            matches!(part.nodes("arguments").as_slice(), [value] if scalar_operand(value))
        }
        "Name" => {
            part.get("parts").is_none()
                && part.str("name").is_some_and(|name| {
                    let mut chars = name.chars();
                    chars.next().is_some_and(|c| c == '_' || c.is_alphabetic())
                        && chars.all(|c| c == '_' || c.is_alphanumeric())
                })
        }
        "Number" | "Boolean" => true,
        "Text" => part.str("value").is_some_and(|s| !s.contains('\0')),
        "Unary" => {
            matches!(part.str("operator"), Some("not" | "negate"))
                && part.node("operand").is_some_and(scalar_operand)
        }
        "Binary" => {
            let registered = OPERATORS
                .iter()
                .any(|(_, op, _)| part.str("operator") == Some(*op));
            let real_division = part.str("operator") == Some("realDivide")
                && (part.node("left").is_some_and(real_expression)
                    || part.node("right").is_some_and(real_expression));
            (registered || real_division)
                && part.node("left").is_some_and(scalar_operand)
                && part.node("right").is_some_and(scalar_operand)
        }
        _ => text_projection(part),
    }
}

fn indexed_update(name: &str, expression: &Node) -> Option<Node> {
    let [array, path, value] = call_arguments(expression, "json_replace")?;
    let [format, index] = call_arguments(path, "printf")?;
    (array.is("Name")
        && array.str("name") == Some(name)
        && scalar_operand(array)
        && format.is("Text")
        && format.str("value") == Some("$[%d]")
        && array_index(index)
        && projection(value))
    .then(|| {
        Node::new("IndexAssignment")
            .with("name", name)
            .with("index", index.clone())
            .with("value", rewrite(value.clone(), unbind_call))
    })
}

fn read_sql_scalar(source: &str, receiver: Option<&str>) -> Option<Node> {
    let syntax = crate::formal::languages::language_syntax("sql").ok()?;
    let tokens = crate::formal::lexer::tokenize(source, &syntax).ok()?;
    if tokens.iter().any(|token| {
        token.kind == TokenType::Name
            && token.quote.is_none()
            && matches!(
                token.value.to_ascii_lowercase().as_str(),
                "select"
                    | "from"
                    | "where"
                    | "as"
                    | "insert"
                    | "delete"
                    | "update"
                    | "drop"
                    | "create"
                    | "with"
                    | "order"
                    | "group"
                    | "by"
                    | "limit"
            )
    }) {
        return None;
    }
    let mut parser = Parser::new(tokens, syntax);
    parser.skip_newlines();
    let expression = rewrite(
        script_projection(parser.expression().ok()?),
        read_scalar_call,
    );
    parser.skip_newlines();
    if parser.kind(0) != TokenType::End {
        return None;
    }
    if projection(&expression) {
        return Some(rewrite(expression, unbind_call));
    }
    indexed_update(receiver?, &expression)
}

fn sql_scalar(e: &mut Emitter, scalar: &Node) -> Result<String> {
    let expression = rewrite(scalar.clone(), |mut part| {
        if matches!(part.kind.as_str(), "Binary" | "Unary") {
            part.kind.insert_str(0, "Sql");
        }
        part
    });
    e.expression(&expression)
}

fn scalar_fragment(expression: &Node, javascript: bool) -> Option<Result<String>> {
    let scalar = rewrite(expression.clone(), |part| bind_column(part, javascript));
    if !projection(&scalar) {
        return None;
    }
    let syntax = crate::formal::languages::language_syntax("sql").ok()?;
    Some(sql_scalar(
        &mut Emitter::new(syntax),
        &rewrite(scalar, scalar_call),
    ))
}

pub(crate) fn write_sql_fragment(program: &Node, from: &str) -> Option<Result<String>> {
    use crate::formal::languages::Convention;
    use crate::formal::names::{neutral_name, rename_declared, spell_name};
    let mut body = program.node("main")?.nodes("statements");
    body.extend(program.nodes("functions"));
    let [item] = body.as_slice() else { return None };
    if !program.texts("comments").is_empty()
        || !program.texts("mainComments").is_empty()
        || !program.nodes("definitions").is_empty()
        || is_output(item)
    {
        return None;
    }
    let javascript = matches!(from.split('@').next(), Some("javascript" | "typescript"));
    if let Some(direct) = frame::write(item, |expression| scalar_fragment(expression, javascript)) {
        return Some(direct);
    }
    let scoped = rename_declared(program.clone(), |name, _| {
        spell_name(&neutral_name(name), Convention::Camel)
    });
    let item = scoped
        .nodes("functions")
        .first()
        .copied()
        .or_else(|| scoped.node("main")?.nodes("statements").first().copied())?;
    steps::write(item, javascript).map(Ok)
}

impl EmitterDialect for Sql {
    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let predicate = printed_boolean(statement);
        let query = if let Some((kind, value)) = printed_length(statement) {
            let expression = write_text_length(value, kind, |value| self.quote(e, value));
            format!("SELECT {expression};")
        } else if let Some(scalar) = predicate.or_else(|| printed_integer(statement)) {
            let sql = sql_scalar(e, scalar)?;
            if predicate.is_some() {
                format!("SELECT iif({sql}, 'true', 'false');")
            } else {
                format!("SELECT {sql};")
            }
        } else {
            let literal = printed_literal(statement)
                .ok_or_else(|| GrammarError::new("Unsupported SQLite script output"))?;
            literal_query(&self.quote(e, literal), literal)
        };
        Ok(with_row_separator(statement, query))
    }

    fn print_error(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let literal = printed_literal(statement)
            .ok_or_else(|| GrammarError::new("Unsupported SQLite script output"))?;
        let quoted = self.quote(e, literal);
        let query = literal_query(&quoted, literal);
        let query = format!("{STDERR_OUTPUT}\n{query}\n{STDOUT_OUTPUT}");
        Ok(with_row_separator(statement, query))
    }

    fn unary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.str("operator") == Some("not") {
            Ok(format!(
                "(NOT ({}))",
                e.expression(field(expression, "operand")?)?
            ))
        } else {
            e.base_unary(expression, parent)
        }
    }

    fn quote(&self, _e: &Emitter, value: &str) -> String {
        format!("'{}'", value.replace('\'', "''"))
    }

    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        match expression.kind.as_str() {
            "Null" => return Ok("NULL".into()),
            "SqlRelation" => {
                return Ok(expression
                    .texts("parts")
                    .iter()
                    .map(|part| identifier(part))
                    .collect::<Vec<_>>()
                    .join("."));
            }
            "SqlTruth" => {
                return Ok(format!(
                    "({}) IS TRUE",
                    e.expression(field(expression, "operand")?)?
                ));
            }
            "SqlBetween" => {
                return Ok(format!(
                    "({} BETWEEN {} AND {})",
                    e.expression(field(expression, "value")?)?,
                    e.expression(field(expression, "lower")?)?,
                    e.expression(field(expression, "upper")?)?
                ));
            }
            "SqlIn" => {
                let choices = field(expression, "choices")?;
                if !choices.is("ArrayLiteral") {
                    return Err(GrammarError::new(
                        "SQL IN requires a literal list of choices",
                    ));
                }
                let values = choices
                    .nodes("elements")
                    .iter()
                    .map(|choice| e.expression(choice))
                    .collect::<Result<Vec<_>>>()?;
                return Ok(format!(
                    "({} IN ({}))",
                    e.expression(field(expression, "value")?)?,
                    values.join(", ")
                ));
            }
            "SqlUnary" => {
                let truth = match expression.str("operator") {
                    Some("isTrue") => Some("IS TRUE"),
                    Some("isFalse") => Some("IS FALSE"),
                    Some("isNotTrue") => Some("IS NOT TRUE"),
                    Some("isNotFalse") => Some("IS NOT FALSE"),
                    _ => None,
                };
                if let Some(truth) = truth {
                    return Ok(format!(
                        "({} {truth})",
                        e.expression(field(expression, "operand")?)?
                    ));
                }
                let operator = match expression.str("operator") {
                    Some("not") => "NOT ",
                    Some("negate") => "-",
                    _ => return Err(GrammarError::new("Unknown SQL unary operation")),
                };
                return Ok(format!(
                    "({operator}({}))",
                    e.expression(field(expression, "operand")?)?
                ));
            }
            "SqlBinary" => {
                let operator = expression.str("operator").unwrap_or_default();
                if operator == "power" {
                    return Ok(format!(
                        "CAST(pow({}, {}) AS INTEGER)",
                        e.expression(field(expression, "left")?)?,
                        e.expression(field(expression, "right")?)?
                    ));
                }
                if matches!(operator, "is" | "isNot") {
                    let not = if operator == "isNot" { " NOT" } else { "" };
                    return Ok(format!(
                        "({} IS{not} {})",
                        e.expression(field(expression, "left")?)?,
                        e.expression(field(expression, "right")?)?
                    ));
                }
                let mut binary = expression.clone();
                binary.kind = "Binary".into();
                if operator == "realDivide" {
                    binary.set("operator", "divide");
                }
                return Ok(format!("({})", e.base_binary(&binary, 0.0)?));
            }
            _ => {}
        }
        if expression.is("Name") {
            return Ok(table(expression.str("name").unwrap_or_default()));
        }
        if expression.is("Index")
            && field(expression, "index")?.is("Text")
            && field(expression, "array")?.is("Name")
        {
            return Ok(format!(
                "{}.{}",
                identifier(field(expression, "array")?.str("name").unwrap_or_default()),
                identifier(field(expression, "index")?.str("value").unwrap_or_default())
            ));
        }
        if !expression.is("Query") {
            return e.base_expression_in(expression, parent);
        }
        let source = field(expression, "source")?;
        let relation = match source.kind.as_str() {
            "Name" => table(source.str("name").unwrap_or_default()),
            "SqlRelation" => e.expression(source)?,
            _ => format!("({})", e.expression(source)?),
        };
        let variable = expression.str("variable").unwrap_or_default();
        let projection = field(expression, "projection")?;
        let selected = write_projection(e, projection, variable)?;
        let condition = field(expression, "condition")?;
        let filter = if condition.is("Boolean") && condition.flag("value") == Some(true) {
            String::new()
        } else {
            format!(
                " WHERE {}",
                e.expression(if condition.is("SqlTruth") {
                    field(condition, "operand")?
                } else {
                    condition
                })?
            )
        };
        let select = format!(
            "SELECT {selected} FROM {relation} AS {}{filter}",
            identifier(variable)
        );
        if deferred_field(expression) {
            Ok(format!(
                "CREATE TEMP VIEW ut_deferred AS {select} ORDER BY _rowid_"
            ))
        } else {
            Ok(select)
        }
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let main = field(program, "main")?;
        e.comments(program, "comments");
        // Whole-file actions materialize the read once and check the write status.
        if let Some(plan) = crate::meta::sqlite_actions::plan(program) {
            e.lines.push(crate::formal::sqlite_actions::write(&plan));
        } else if let Some(stream) = crate::meta::sqlite_stream::plan(program) {
            e.lines.push(crate::formal::sqlite_stream::write(&stream));
        } else if let Some(items) = crate::meta::sqlite_files::plan(program) {
            e.lines.push(crate::formal::sqlite_files::write(
                &items,
                FRAGMENT_SEPARATOR,
                LINE_SEPARATOR,
            ));
        } else if let Some(plan) = crate::meta::sqlite_draw_loop::plan(program) {
            e.lines
                .push(crate::formal::sqlite_draw_loop::write(&plan, identifier));
        } else if let Some(plan) = crate::meta::sqlite_indexed_array::plan(program) {
            e.lines.push(crate::formal::sqlite_indexed_array::write(
                &plan, identifier,
            ));
        } else if let Some(plans) = crate::meta::sqlite_recurrence::plans(program) {
            e.lines.extend(
                plans
                    .into_iter()
                    .map(crate::formal::sqlite_recurrence::write),
            );
        } else if let Some(plan) = crate::meta::sqlite_recurrence::plan_counted_output(program) {
            let query =
                crate::formal::sqlite_recurrence::write_counted_output(plan, identifier, |value| {
                    self.quote(e, value)
                });
            e.lines.push(query);
        } else if let Some(plan) = crate::meta::sqlite_recurrence::plan_periodic_output(program) {
            let query = crate::formal::sqlite_recurrence::write_periodic_output(plan, |value| {
                self.quote(e, value)
            });
            e.lines.push(query);
        } else if let Some(plan) = crate::meta::sqlite_recurrence::plan_projection(program) {
            let query = crate::formal::sqlite_recurrence::write_projection(plan, |value| {
                self.quote(e, value)
            });
            e.lines.push(query);
        } else if let Some(rows) = crate::meta::text_repetition::plan(program) {
            let query = crate::formal::sqlite_recurrence::write_repetitions(rows, |value| {
                self.quote(e, value)
            });
            e.lines.push(query);
        } else if let Some(plan) = crate::meta::sqlite_list::plan(program) {
            let query =
                crate::formal::sqlite_recurrence::write_list(plan, |value| self.quote(e, value));
            e.lines.push(query);
        } else if let Some(plan) = crate::meta::sqlite_flow::plan(program) {
            let lines = crate::formal::sqlite_flow::write(&plan, |value| self.quote(e, value));
            e.lines.extend(lines);
            return Ok(e.lines.render(e.syntax.id));
        } else {
            for item in main.nodes("statements") {
                e.statement(item)?;
            }
        }
        Ok(if e.lines.is_empty() {
            String::new()
        } else {
            format!("{}\n", e.lines.join("\n"))
        })
    }
}
