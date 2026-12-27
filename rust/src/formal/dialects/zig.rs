//! Zig: functions write their result type after the parameters, output goes
//! through a buffered writer that main opens on standard output, and a
//! counting loop can be an integer range or a while with a continue expression.
//! Integer division and remainder are the builtins @divTrunc and @rem, and a
//! value the program does not use is discarded with `_ =`.

use std::collections::{HashMap, HashSet, VecDeque};

use super::{EmitterDialect, ParserDialect};
use crate::formal::array_spellings::is_array_declaration;
use crate::formal::emitter::{Emitter, Format, Result, field};
use crate::formal::lexer::{Token, TokenType};
use crate::formal::parser::{Parsed, Parser, source_type};
use crate::formal::standard_error::standard_error_output;
use crate::meta::GrammarError;
use crate::meta::loop_control::update_before_continue;
use crate::meta::names::neutral_name;
use crate::meta::{Node, add, block, number, text, walk};

pub(crate) struct Zig;

/// main opens the writer that every print uses; these lines are layout, not
/// part of the program.
const WRITER_SETUP: [&str; 4] = [
    "var buffer: [4096]u8 = undefined;",
    "var writer = std.Io.File.stdout().writer(init.io, &buffer);",
    "out = &writer.interface;",
    "defer out.flush() catch {};",
];
const WRITER_NAMES: [&str; 3] = ["out", "buffer", "writer"];
const STDERR_CALL: [&str; 5] = [")", ".", "debug", ".", "print"];

fn placeholder(kind: Option<&str>) -> &'static str {
    match kind {
        Some("integer" | "real") => "{d}",
        Some("text") => "{s}",
        Some("boolean") => "{}",
        _ => "{any}",
    }
}

fn builtin(name: &str) -> Option<&'static str> {
    match name {
        "divTrunc" => Some("divide"),
        "rem" => Some("remainder"),
        _ => None,
    }
}

/// The parts of a print format: {d}, {s} and {} take the next value, and {{
/// and }} are braces.
fn format_parts(format: &str, values: Vec<Node>) -> Vec<Node> {
    let mut values = VecDeque::from(values);
    let mut parts = Vec::new();
    let mut literal = String::new();
    let mut rest = format;
    while let Some(character) = rest.chars().next() {
        if rest.starts_with("{{") || rest.starts_with("}}") {
            literal.push(character);
            rest = &rest[2..];
            continue;
        }
        if character == '{' {
            let letters = rest[1..]
                .chars()
                .take_while(char::is_ascii_lowercase)
                .count();
            if rest[1 + letters..].starts_with('}') {
                if !literal.is_empty() {
                    parts.push(text(std::mem::take(&mut literal)));
                }
                parts.extend(values.pop_front());
                rest = &rest[letters + 2..];
                continue;
            }
        }
        literal.push(character);
        rest = &rest[character.len_utf8()..];
    }
    if !literal.is_empty() {
        parts.push(text(literal));
    }
    parts
}

/// Whether a statement reads or writes the variable.
fn mentions(statement: &Node, variable: &str) -> bool {
    let mut found = false;
    walk(statement, |current| {
        found |= (current.is("Name") || current.is("Assignment") || current.is("Declaration"))
            && current.str("name") == Some(variable);
    });
    found
}

fn is_setting(statement: &Node) -> bool {
    statement.is("Assignment") || statement.is("Declaration")
}

/// Nested counting loops bind their own counter. Their bounds and the
/// surrounding conditions can still read an outer counter.
fn reads_counter(statement: &Node, variable: &str) -> bool {
    let uses = |key| {
        statement
            .node(key)
            .is_some_and(|node| mentions(node, variable))
    };
    let nested = |key| {
        statement
            .node(key)
            .is_some_and(|node| reads_counter(node, variable))
    };
    match statement.kind.as_str() {
        "Block" => read_later(statement.nodes("statements"), variable),
        "If" => uses("condition") || nested("then") || nested("otherwise"),
        "While" => uses("condition") || uses("update") || nested("body"),
        "CountingLoop" => {
            uses("start")
                || uses("end")
                || (statement.str("variable") != Some(variable) && nested("body"))
        }
        _ => mentions(statement, variable),
    }
}

/// Whether the statements read the variable before they set it again.
fn read_later<'a>(statements: impl IntoIterator<Item = &'a Node>, variable: &str) -> bool {
    for statement in statements {
        let value = statement.node("value").cloned().unwrap_or(number(0.0));
        if is_setting(statement)
            && statement.str("name") == Some(variable)
            && statement.str("operator").unwrap_or("=") == "="
            && !mentions(&value, variable)
        {
            return false;
        }
        if reads_counter(statement, variable) {
            return true;
        }
    }
    false
}

/// `var i: i64 = a;` followed by `while (i < b) : (i += 1)` counts when i is
/// not read after the loop.
fn is_counting(start: Option<&Node>, condition: &Node, update: &Node, rest: &[Node]) -> bool {
    let Some(start) = start else {
        return false;
    };
    let name = update.str("name").unwrap_or_default();
    let step = update.node("value");
    is_setting(start)
        && start.str("name") == Some(name)
        && start.str("operator").unwrap_or("=") == "="
        && matches!(condition.str("operator"), Some("less" | "lessOrEqual"))
        && condition
            .node("left")
            .is_some_and(|left| left.is("Name") && left.str("name") == Some(name))
        && update.str("operator") == Some("+=")
        && step.is_some_and(|step| step.is("Number") && step.number("value") == Some(1.0))
        && !read_later(rest, name)
}

/// Every other loop with a continue expression runs it before a restart
/// or when control reaches the end of its body.
fn join_loops(items: Vec<Node>) -> Vec<Node> {
    let mut joined: Vec<Node> = Vec::new();
    for (index, item) in items.iter().enumerate() {
        let (Some(update), Some(condition), Some(body)) = (
            item.node("update"),
            item.node("condition"),
            item.node("body"),
        ) else {
            joined.push(item.clone());
            continue;
        };
        if !item.is("While") {
            joined.push(item.clone());
            continue;
        }
        if !is_counting(joined.last(), condition, update, &items[index + 1..]) {
            let mut body = body.clone();
            update_before_continue(&mut body, update);
            let mut statements = body.node_list("statements");
            statements.push(update.clone());
            joined.push(
                Node::new("While")
                    .with("condition", condition.clone())
                    .with("body", block(statements)),
            );
            continue;
        }
        let start = joined
            .pop()
            .expect("a counting loop starts after a declaration");
        let right = condition.node("right").cloned().unwrap_or(number(0.0));
        let end = if condition.str("operator") == Some("less") {
            right
        } else {
            add(right, number(1.0))
        };
        joined.push(
            Node::new("CountingLoop")
                .with("variable", update.str("name").unwrap_or_default())
                .with_opt("start", start.node("value").cloned())
                .with("end", end)
                .with("body", body.clone()),
        );
    }
    joined
}

// ---- reading ----

impl ParserDialect for Zig {
    fn items(&self, p: &mut Parser, done: &dyn Fn(&Parser) -> bool) -> Parsed<Vec<Node>> {
        Ok(join_loops(p.base_items(done)?))
    }

    fn item(&self, p: &mut Parser) -> Parsed {
        if is_writer_setup(p) {
            rest_of_line(p)?;
            return Ok(Node::new("Statements").with("statements", Vec::<Node>::new()));
        }
        // const std = @import("std");
        if p.is("const") && p.is_at("=", 2) && p.is_at("@", 3) {
            let tokens = rest_of_line(p)?;
            let words: Vec<&str> = tokens.iter().map(|token| token.value.as_str()).collect();
            let imported = words.join(" ");
            p.state::<RangeState>().numeric_library |=
                imported == "const common_library = @ import ( common_library.zig ) ;";
            return Ok(Node::new("Import").with("text", imported));
        }
        if p.is("pub") || p.is("fn") {
            return p.function_definition();
        }
        p.base_item()
    }

    /// [pub] fn name(a: i64, b: i64) i64 { ... }; Zig before 0.1 wrote
    /// `fn main(args: [][]u8) -> %void`.
    fn function_definition(&self, p: &mut Parser) -> Parsed {
        p.accept("pub");
        p.expect("fn")?;
        let name = p.expect_name()?;
        let parameters = p.parameter_list()?;
        p.accept("->");
        let return_type = p.type_expression()?;
        let body = p.block()?;
        Ok(Node::new("Function")
            .with("name", name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", body))
    }

    /// i64, bool, []const u8 and void, as the language table spells them.
    /// An error union (!void, or %void before Zig 0.1) is its value type.
    fn type_expression(&self, p: &mut Parser) -> Parsed<Option<String>> {
        if p.is("*") && p.is_at("const", 1) && p.is_at("fn", 2) {
            return callback_type(p).map(Some);
        }
        while p.is("!") || p.is("%") {
            p.next()?;
        }
        let mut words = Vec::new();
        while !["{", "=", ",", ")", ";"].contains(&p.current().value.as_str())
            && !matches!(p.kind(0), TokenType::Newline | TokenType::End)
        {
            words.push(p.next()?.value);
        }
        let spelled = words.concat();
        if spelled == "[]const[]constu8"
            || spelled
                .strip_prefix('[')
                .and_then(|rest| rest.strip_suffix("][]constu8"))
                .is_some_and(|len| len.bytes().all(|b| b.is_ascii_digit()))
        {
            return Ok(Some("array<text>".to_owned()));
        }
        if let Some(types) = p.syntax.types {
            let found = [
                ("integer", types.integer),
                ("text", types.text),
                ("boolean", types.boolean),
                ("nothing", types.nothing),
            ]
            .into_iter()
            .find(|(_, written)| written.split_whitespace().collect::<String>() == spelled);
            if let Some((meta, _)) = found {
                return Ok(Some(meta.to_owned()));
            }
        }
        Ok(source_type(&words.join(" ")))
    }

    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.is("for") {
            return range_loop(p);
        }
        // `_ = f(x);` drops a result, and `_ = x;` marks an unused parameter.
        if p.is("_") && p.is_at("=", 1) {
            p.position += 2;
            let expression = p.expression()?;
            p.end_statement()?;
            return Ok(if expression.is("Name") {
                Node::new("Statements").with("statements", Vec::<Node>::new())
            } else {
                Node::new("Evaluate").with("expression", expression)
            });
        }
        if p.is("out") && p.is_at(".", 1) && p.is_at("print", 2) {
            return print_statement(p);
        }
        if p.is("@")
            && p.is_at("import", 1)
            && p.is_at("(", 2)
            && p.kind(3) == TokenType::Text
            && p.value(3) == "std"
            && STDERR_CALL
                .iter()
                .enumerate()
                .all(|(offset, word)| p.is_at(word, offset + 4))
        {
            return error_print_statement(p);
        }
        let legacy = legacy_print_length(p);
        if legacy > 0 {
            return legacy_print(p, legacy);
        }
        if p.is_at("page_allocator", 7) && p.is_at("alloc", 9) {
            return allocation(p);
        }
        p.base_statement()
    }

    /// while (condition) : (i += 1) { ... }
    fn while_statement(&self, p: &mut Parser) -> Parsed {
        p.position += 1;
        p.expect("(")?;
        let condition = p.expression()?;
        p.expect(")")?;
        let mut update = None;
        if p.accept(":") {
            p.expect("(")?;
            let step = p.for_update()?;
            update = Some(
                Node::new("Assignment")
                    .with("name", step.name)
                    .with("operator", step.operator)
                    .with("value", step.value),
            );
            p.expect(")")?;
        }
        Ok(Node::new("While")
            .with("condition", condition)
            .with_opt("update", update)
            .with("body", p.block()?))
    }

    fn postfix(&self, p: &mut Parser) -> Parsed {
        let value = p.base_postfix()?;
        if value.is("Call") && value.str("callee") == Some("std.math.pow") {
            let invalid = || {
                GrammarError::syntax(
                    "Expected std.math.pow(f64, base, exponent)",
                    p.current().line,
                )
            };
            let [ty, left, right]: [Node; 3] = value
                .node_list("arguments")
                .try_into()
                .map_err(|_| invalid())?;
            if !ty.is("Name") || ty.str("name") != Some("f64") {
                return Err(invalid());
            }
            return Ok(value.with("arguments", vec![left, right]));
        }
        if value.str("callee") == Some("common_library.appendValue")
            && p.state::<RangeState>().numeric_library
        {
            return Ok(value.with("zigAppend", true));
        }
        if value.is("Call")
            && value.str("callee") == Some("std.unicode.utf8CountCodepoints")
            && value.flag("catchUnreachable") != Some(true)
        {
            p.expect("catch")?;
            p.expect("unreachable")?;
            if !matches!(p.value(0), "," | ";" | ")" | "}" | "]") && p.kind(0) != TokenType::End {
                return Err(GrammarError::syntax(
                    "Group the Zig UTF-8 count before using it in an expression",
                    p.current().line,
                ));
            }
            return Ok(value.with("catchUnreachable", true));
        }
        Ok(value)
    }

    /// @divTrunc(a, b) and @rem(a, b). @intCast(x) and @as(i64, x) only
    /// change the integer type, and .{ a, b } is an array literal.
    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.has_closure_handles() && p.is("&") && p.kind(1) == TokenType::Name {
            p.position += 1;
            return Ok(Node::new("FunctionReference").with("name", p.expect_name()?));
        }
        if p.is("@") && matches!(p.value(1), "intCast" | "floatFromInt") && p.is_at("(", 2) {
            p.position += 3;
            let value = p.expression()?;
            p.expect(")")?;
            return Ok(value);
        }
        if p.is("@") && p.is_at("abs", 1) && p.is_at("(", 2) {
            p.position += 3;
            let value = p.expression()?;
            p.expect(")")?;
            return Ok(Node::new("Call")
                .with("callee", "@abs")
                .with("arguments", vec![value]));
        }
        if p.is("@") && p.is_at("as", 1) && p.is_at("(", 2) {
            p.position += 3;
            p.expect_name()?;
            p.expect(",")?;
            let value = p.expression()?;
            p.expect(")")?;
            return Ok(value);
        }
        if p.is("common_library")
            && p.is_at(".", 1)
            && matches!(p.value(2), "makeNumbers" | "copyNumbers")
            && p.is_at("(", 3)
            && (matches!(p.value(4), "i64" | "f64")
                || (p.is_at("[", 4) && p.is_at("]", 5) && p.is_at("const", 6) && p.is_at("u8", 7)))
            && p.state::<RangeState>().numeric_library
        {
            let copy = p.is_at("copyNumbers", 2);
            p.position += if p.is_at("[", 4) { 8 } else { 5 };
            p.expect(",")?;
            if copy {
                p.expect("&")?;
                p.expect(".")?;
                p.expect("{")?;
                let literal = p.array_literal("}")?;
                p.expect(")")?;
                return Ok(literal);
            }
            let length = p.expression()?;
            p.expect(",")?;
            let fill = p.expression()?;
            p.expect(")")?;
            return Ok(Node::new("NewArray")
                .with("length", length)
                .with("fill", fill));
        }
        if p.is(".") && p.is_at("{", 1) {
            p.position += 2;
            return p.array_literal("}");
        }
        if p.is("&") && p.is_at(".", 1) && p.is_at("{", 2) {
            p.position += 3;
            return p.array_literal("}");
        }
        let operator = builtin(&p.peek(1).value);
        let Some(operator) = operator.filter(|_| p.is("@") && p.is_at("(", 2)) else {
            return p.base_primary();
        };
        p.position += 3;
        let left = p.expression()?;
        p.expect(",")?;
        let right = p.expression()?;
        p.expect(")")?;
        Ok(Node::new("Binary")
            .with("operator", operator)
            .with("left", left)
            .with("right", right))
    }
}

#[derive(Default)]
struct RangeState {
    numeric_library: bool,
    captures: Vec<String>,
    used_names: Option<HashSet<String>>,
    discarded_count: usize,
}

fn callback_type(p: &mut Parser) -> Parsed<String> {
    let scalar = |p: &mut Parser| -> Parsed<&'static str> {
        let line = p.current().line;
        let name = p.expect_name()?;
        match name.as_str() {
            "i64" => Ok("integer"),
            "f64" => Ok("real"),
            "bool" => Ok("boolean"),
            _ => Err(GrammarError::syntax(
                format!("Unsupported callback type {name}"),
                line,
            )),
        }
    };
    p.position += 3;
    p.expect("(")?;
    let mut args = Vec::new();
    while !p.is(")") {
        args.push(scalar(p)?.to_owned());
        if !p.accept(",") {
            break;
        }
    }
    p.expect(")")?;
    let result = if p.accept("void") {
        "nothing"
    } else {
        scalar(p)?
    };
    Ok(crate::meta::callables::function_type(&args, result))
}

fn discarded_range_name(p: &mut Parser) -> String {
    if p.state::<RangeState>().used_names.is_none() {
        p.state::<RangeState>().used_names = Some(
            p.tokens
                .iter()
                .filter(|token| token.kind == TokenType::Name)
                .map(|token| neutral_name(&token.value))
                .collect(),
        );
    }
    let state = p.state::<RangeState>();
    let used = state
        .used_names
        .as_ref()
        .expect("the source names are collected");
    loop {
        let candidate = format!("zig_unused{}", state.discarded_count);
        state.discarded_count += 1;
        if !used.contains(&neutral_name(&candidate)) {
            return candidate;
        }
    }
}

fn range_loop(p: &mut Parser) -> Parsed {
    let line = p.next()?.line;
    p.expect("(")?;
    let start = p.expression()?;
    p.expect("..")?;
    let end = p.expression()?;
    p.expect(")")?;
    p.expect("|")?;
    let variable = p.expect_name()?;
    p.expect("|")?;

    // Zig evaluates usize bounds once and requires start <= end. A
    // bounded capture is immutable and safe to use as an inner limit.
    let literal_bound = |value: &Node| {
        value.number("value").filter(|number| {
            value.is("Number")
                && number.fract() == 0.0
                && (0.0..=f64::from(u32::MAX)).contains(number)
        })
    };
    let captures = &mut p.state::<RangeState>().captures;
    let captured_end = end.is("Name")
        && end
            .str("name")
            .is_some_and(|name| name != "_" && captures.iter().any(|capture| capture == name));
    let ordered = literal_bound(&start).is_some_and(|start| {
        literal_bound(&end).is_some_and(|end| start <= end) || (start == 0.0 && captured_end)
    });
    if !ordered {
        return Err(GrammarError::syntax(
            "Zig for requires an ordered portable integer range",
            line,
        ));
    }

    captures.push(variable.clone());
    let variable = if variable == "_" {
        discarded_range_name(p)
    } else {
        variable
    };
    let body = p.block();
    p.state::<RangeState>().captures.pop();
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", end)
        .with("body", body?))
}

/// const a = std.heap.page_allocator.alloc(i64, @intCast(n)) catch
/// unreachable; and the lines after it that free the array and fill it with
/// @memset(a, v): the array of n values v.
fn allocation(p: &mut Parser) -> Parsed {
    p.position += 1;
    let variable = p.expect_name()?;
    p.position += 9;
    let kind = match p.type_expression()?.as_deref() {
        Some("text") => "array<text>",
        Some("real") => "array<real>",
        _ => "array",
    };
    p.expect(",")?;
    let length = p.expression()?;
    for word in [")", "catch", "unreachable"] {
        p.expect(word)?;
    }
    p.end_statement()?;
    let mut fill = number(0.0);
    let skip_lines = |p: &mut Parser| {
        while p.kind(0) == TokenType::Newline {
            p.position += 1;
        }
    };
    skip_lines(p);
    if p.is("defer") && p.is_at("std", 1) {
        rest_of_line(p)?;
        skip_lines(p);
    }
    if p.is("@") && p.is_at("memset", 1) && p.is_at(&variable, 3) {
        p.position += 5;
        fill = p.expression()?;
        p.expect(")")?;
        p.end_statement()?;
    }
    Ok(Node::new("Declaration")
        .with("name", variable)
        .with("type", kind)
        .with(
            "value",
            Node::new("NewArray")
                .with("length", length)
                .with("fill", fill),
        ))
}

/// The tokens up to the end of the line.
fn rest_of_line(p: &mut Parser) -> Parsed<Vec<Token>> {
    let mut tokens = Vec::new();
    while !matches!(p.kind(0), TokenType::Newline | TokenType::End) {
        tokens.push(p.next()?);
    }
    Ok(tokens)
}

/// `var out ...`, `out = ...` and `defer ...` open and close the writer.
fn is_writer_setup(p: &Parser) -> bool {
    p.is("defer")
        || (p.is("out") && p.is_at("=", 1))
        || ((p.is("var") || p.is("const")) && WRITER_NAMES.contains(&p.peek(1).value.as_str()))
}

/// The values of `.{ a, b }`.
fn tuple(p: &mut Parser) -> Parsed<Vec<Node>> {
    p.expect(".")?;
    p.expect("{")?;
    let mut values = Vec::new();
    while !p.accept("}") {
        values.push(p.expression()?);
        p.accept(",");
    }
    Ok(values)
}

/// Zig before 0.1: %%io.stdout.printf("format\n", values) writes to
/// standard output (io is @import("std").io), and %% stops the program on
/// an error. The number of tokens up to the format, or 0.
fn legacy_print_length(p: &Parser) -> usize {
    let mut offset = if p.is("%") && p.is_at("%", 1) { 2 } else { 0 };
    while p.kind(offset) == TokenType::Name && p.is_at(".", offset + 1) {
        offset += 2;
    }
    if offset >= 2
        && p.is_at("stdout", offset - 2)
        && p.is_at("printf", offset)
        && p.is_at("(", offset + 1)
    {
        offset + 2
    } else {
        0
    }
}

fn legacy_print(p: &mut Parser, length: usize) -> Parsed {
    p.position += length;
    let format = p.next()?;
    let mut values = Vec::new();
    while p.accept(",") {
        values.push(p.expression()?);
    }
    p.expect(")")?;
    p.end_statement()?;
    formatted_print(p, &format, values)
}

/// out.print("format\n", .{ values }) catch {};
fn print_statement(p: &mut Parser) -> Parsed {
    p.position += 3;
    p.expect("(")?;
    let format = p.next()?;
    p.expect(",")?;
    let values = tuple(p)?;
    for word in [")", "catch", "{", "}"] {
        p.expect(word)?;
    }
    p.end_statement()?;
    formatted_print(p, &format, values)
}

fn error_print_statement(p: &mut Parser) -> Parsed {
    p.position += 4 + STDERR_CALL.len();
    p.expect("(")?;
    let format = p.next()?;
    p.expect(",")?;
    let values = tuple(p)?;
    p.expect(")")?;
    p.end_statement()?;
    if format.kind == TokenType::Text {
        let literal = p.text_literal(&format)?;
        let written = literal.str("value").unwrap_or_default();
        if written == "{s}"
            && let [value] = values.as_slice()
            && value.is("Text")
        {
            return Ok(standard_error_output(
                value.str("value").unwrap_or_default().to_owned(),
                false,
            ));
        }
        if values.is_empty() {
            let mut output = String::new();
            let mut characters = written.chars();
            while let Some(character) = characters.next() {
                if matches!(character, '{' | '}') && characters.next() != Some(character) {
                    return Err(GrammarError::syntax(
                        "Zig standard error requires a literal text format and arguments",
                        format.line,
                    ));
                }
                output.push(character);
            }
            return Ok(standard_error_output(output, false));
        }
    }
    Err(GrammarError::syntax(
        "Zig standard error requires a literal text format and arguments",
        format.line,
    ))
}

/// The text a format token and its values print.
fn formatted_print(p: &Parser, format: &Token, values: Vec<Node>) -> Parsed {
    if format.kind != TokenType::Text {
        return Err(GrammarError::syntax("A format must be text", format.line));
    }
    let literal = p.text_literal(format)?;
    let written = literal.str("value").unwrap_or_default();
    let newline = written.ends_with('\n');
    let written = if newline {
        &written[..written.len() - 1]
    } else {
        written
    };
    let mut parts = format_parts(written, values);
    let value = if parts.len() > 1 {
        Node::new("Interpolation").with("parts", parts)
    } else if parts.is_empty() {
        text("")
    } else {
        parts.remove(0)
    };
    Ok(Node::new("Print")
        .with("value", value)
        .with("newline", newline))
}

// ---- writing ----

/// Arrays of n values live as long as the function, in pages of memory.
const ALLOCATOR: &str = "std.heap.page_allocator";

fn slice_element(kind: Option<&str>) -> Option<&'static str> {
    match kind {
        Some("array") => Some("i64"),
        Some("array<real>") => Some("f64"),
        _ => None,
    }
}

// Follow aliases from writes and mutable results back to parameters.
// A work list handles forwarding through mutually recursive functions.
fn writable_slices(program: &Node) -> HashSet<String> {
    let functions: HashMap<_, _> = program
        .nodes("functions")
        .into_iter()
        .filter_map(|item| Some((item.str("name")?, item)))
        .collect();
    let mut aliases: HashMap<String, Vec<String>> = HashMap::new();
    let mut work = Vec::new();
    let mut parameters = HashSet::new();
    for (&scope, function) in &functions {
        for parameter in function.nodes("parameters") {
            if slice_element(parameter.str("type")).is_some()
                && let Some(name) = parameter.str("name")
            {
                parameters.insert(format!("{scope}/{name}"));
            }
        }
        let Some(body) = function.node("body") else {
            continue;
        };
        let mut bind = |dest: String, value: &Node| {
            if value.is("Name")
                && let Some(name) = value.str("name")
            {
                aliases
                    .entry(dest)
                    .or_default()
                    .push(format!("{scope}/{name}"));
            }
        };
        walk(body, |item| {
            if item.is("IndexAssignment")
                && let Some(name) = item.str("name")
            {
                work.push(format!("{scope}/{name}"));
            }
            if item.is("Return")
                && slice_element(function.str("returnType")).is_some()
                && let Some(value) = item.node("value").filter(|v| v.is("Name"))
                && let Some(name) = value.str("name")
            {
                work.push(format!("{scope}/{name}"));
            }
            if matches!(item.kind.as_str(), "Declaration" | "Assignment")
                && let (Some(name), Some(value)) = (item.str("name"), item.node("value"))
            {
                bind(format!("{scope}/{name}"), value);
            }
            if item.is("Call")
                && let Some(callee) = item.str("callee")
                && let Some(target) = functions.get(callee)
            {
                for (parameter, arg) in target
                    .nodes("parameters")
                    .into_iter()
                    .zip(item.nodes("arguments"))
                {
                    if slice_element(parameter.str("type")).is_some()
                        && let Some(name) = parameter.str("name")
                    {
                        bind(format!("{callee}/{name}"), arg);
                    }
                }
            }
        });
    }
    let mut seen = HashSet::new();
    while let Some(dest) = work.pop() {
        if let Some(sources) = aliases.remove(&dest) {
            work.extend(sources);
        }
        seen.insert(dest);
    }
    parameters.retain(|name| seen.contains(name));
    parameters
}

/// Slices returned from functions must survive the end of their stack frame.
/// Store new arrays and literal initializers in the program arena.
fn stored_array(e: &mut Emitter, value: &Node, element: &str) -> Result<String> {
    if value.is("NewArray") {
        let length = e.expression(field(value, "length")?)?;
        let fill = e.expression(field(value, "fill")?)?;
        return Ok(format!(
            "common_library.makeNumbers({element}, @intCast({length}), {fill})"
        ));
    }
    Ok(format!(
        "common_library.copyNumbers({element}, &{})",
        e.expression(value)?
    ))
}

/// An array of values is a Zig array of their count; an array of n values
/// is allocated, freed when the function ends and filled.
fn array_declaration(e: &mut Emitter, statement: &Node) -> Result<String> {
    let name = statement.str("name").unwrap_or_default();
    let value = field(statement, "value")?;
    let element = match statement.str("type") {
        Some("array<real>") => "f64",
        Some("array<text>") => "[]const u8",
        _ => "i64",
    };
    if let Some(scope) = e.state::<Writing>().scopes.last_mut() {
        scope.insert(name.to_owned());
    }
    if (e.state::<Writing>().return_element.is_some()
        || !e.state::<Writing>().writable.is_empty()
        || e.state::<Writing>().grows)
        && (value.is("NewArray") || value.is("ArrayLiteral"))
    {
        let keyword = if statement.flag("mutable") == Some(true) {
            "var"
        } else {
            "const"
        };
        return Ok(format!(
            "{keyword} {name} = {};",
            stored_array(e, value, element)?
        ));
    }
    if value.is("NewArray") {
        let length = e.expression(field(value, "length")?)?;
        e.line(&format!(
            "const {name} = {ALLOCATOR}.alloc({element}, @intCast({length})) catch unreachable;"
        ));
        e.line(&format!("defer {ALLOCATOR}.free({name});"));
        return Ok(format!(
            "@memset({name}, {});",
            e.expression(field(value, "fill")?)?
        ));
    }
    if !value.is("ArrayLiteral") {
        let keyword = if statement.flag("mutable") == Some(true) {
            "var"
        } else {
            "const"
        };
        return Ok(format!("{keyword} {name} = {};", e.expression(value)?));
    }
    let changes =
        statement.flag("mutable") == Some(true) || statement.flag("elementsAssigned") == Some(true);
    let count = value.nodes("elements").len();
    Ok(format!(
        "{} {name}: [{count}]{element} = {};",
        if changes { "var" } else { "const" },
        e.expression(value)?
    ))
}

/// Whether the program prints and allocates arrays, and the names declared
/// in each open block, so that a variable two loops share is declared once.
#[derive(Default)]
struct Writing {
    writes: bool,
    allocates: bool,
    reads: bool,
    uses_arena: bool,
    writable: HashSet<String>,
    grows: bool,
    return_element: Option<&'static str>,
    scopes: Vec<HashSet<String>>,
}

impl EmitterDialect for Zig {
    fn body(&self, e: &mut Emitter, block: &Node) -> Result<()> {
        e.state::<Writing>().scopes.push(HashSet::new());
        let result = e.base_body(block);
        e.state::<Writing>().scopes.pop();
        result
    }

    /// Zig always puts conditions in parentheses.
    fn condition(&self, e: &mut Emitter, expression: &Node) -> Result<String> {
        Ok(format!("({})", e.expression(expression)?))
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let parts = if value.is("Interpolation") {
            value.node_list("parts")
        } else {
            vec![value.clone()]
        };
        let mut values = Vec::new();
        let mut format = String::new();
        for part in &parts {
            if part.is("Text") {
                format.push_str(&e.escape(part.str("value").unwrap_or_default(), Format::Braces));
            } else {
                values.push(e.expression(part)?);
                format.push_str(placeholder(part.str("type")));
            }
        }
        let tuple = if values.len() > 1 {
            format!(".{{ {} }}", values.join(", "))
        } else {
            format!(".{{{}}}", values.join(","))
        };
        let end = if statement.flag("newline") == Some(true) {
            "\\n"
        } else {
            ""
        };
        Ok(format!("out.print(\"{format}{end}\", {tuple}) catch {{}};"))
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if statement.is("PrintError") {
            let value = field(statement, "value")?;
            if !value.is("Text") {
                return Err(GrammarError::new(
                    "Zig standard error requires literal text",
                ));
            }
            let mut output = value.str("value").unwrap_or_default().to_owned();
            if statement.flag("newline") == Some(true) {
                output.push('\n');
            }
            let literal = e.escape(&output, Format::None);
            e.line(&format!(
                r#"@import("std").debug.print("{{s}}", .{{"{literal}"}});"#
            ));
            return Ok(());
        }
        // A result the program does not use is discarded explicitly.
        if statement.is("Evaluate") {
            let expression = field(statement, "expression")?;
            if expression.str("type").is_some_and(|kind| kind != "nothing") {
                let written = e.expression(expression)?;
                e.line(&format!("_ = {written};"));
                return Ok(());
            }
        }
        if is_array_declaration(statement) {
            let written = array_declaration(e, statement)?;
            e.line(&written);
            return Ok(());
        }
        e.base_statement(statement)
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let declared = statement.str("type").unwrap_or("integer");
        let initial = match statement.node("value") {
            Some(value) => e.initial_value(value, declared)?,
            None => e.initial_value(&number(0.0), declared)?,
        };
        let state = e.state::<Writing>();
        if state.scopes.iter().any(|scope| scope.contains(name)) {
            return Ok(format!("{name} = {initial};"));
        }
        if let Some(scope) = state.scopes.last_mut() {
            scope.insert(name.to_owned());
        }
        let keyword = if statement.flag("mutable") == Some(true) {
            "var"
        } else {
            "const"
        };
        let kind = e.type_name(declared);
        Ok(format!("{keyword} {name}: {kind} = {initial};"))
    }

    /// Signed integers have no %= operator.
    fn assignment(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        if value.str("operator") == Some("remainder") {
            let name = statement.str("name").unwrap_or_default();
            return Ok(format!("{name} = {};", e.expression(value)?));
        }
        e.base_assignment(statement)
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        e.statement(
            &Node::new("Declaration")
                .with("name", variable)
                .with_opt("value", statement.node("start").cloned())
                .with("mutable", true),
        )?;
        // `i <= 10` reads better than `i < 11`, and `i < count` better than
        // `i <= count - 1`.
        let end = field(statement, "end")?;
        let last = add(end.clone(), number(-1.0));
        let condition = if last.is("Binary") {
            format!("{variable} < {}", e.expression_in(end, 5.0)?)
        } else {
            format!("{variable} <= {}", e.expression_in(&last, 5.0)?)
        };
        e.open_block(&format!("while ({condition}) : ({variable} += 1)"));
        e.body(field(statement, "body")?)?;
        e.close_block();
        Ok(())
    }

    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.str("operator") != Some("remainder") {
            return e.base_binary(expression, parent);
        }
        let left = e.expression(field(expression, "left")?)?;
        let right = e.expression(field(expression, "right")?)?;
        Ok(format!("@rem({left}, {right})"))
    }

    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if let Some(element) = e.state::<Writing>().return_element
            && let Some(value) = statement.node("value")
            && (value.is("NewArray") || value.is("ArrayLiteral"))
        {
            return Ok(format!("return {};", stored_array(e, value, element)?));
        }
        e.base_return_statement(statement)
    }

    fn signature(&self, e: &mut Emitter, item: &Node) -> String {
        let list = item
            .nodes("parameters")
            .iter()
            .map(|parameter| {
                let kind = parameter.str("type");
                let kind = match slice_element(kind) {
                    Some(element) => {
                        let scope = item.str("name").unwrap_or_default();
                        let name = parameter.str("name").unwrap_or_default();
                        let qualifier = if e
                            .state::<Writing>()
                            .writable
                            .contains(&format!("{scope}/{name}"))
                        {
                            ""
                        } else {
                            "const "
                        };
                        format!("[]{qualifier}{element}")
                    }
                    None => e.type_name(kind.unwrap_or_default()),
                };
                format!("{}: {kind}", parameter.str("name").unwrap_or_default())
            })
            .collect::<Vec<_>>()
            .join(", ");
        let returns = match slice_element(item.str("returnType")) {
            Some(element) => format!("[]{element}"),
            None => e.type_name(item.str("returnType").unwrap_or("nothing")),
        };
        format!(
            "fn {}({list}) {returns}",
            item.str("name").unwrap_or_default()
        )
    }

    fn call_argument(&self, e: &mut Emitter, argument: &Node) -> Result<String> {
        if !e.state::<Writing>().writable.is_empty()
            && matches!(argument.kind.as_str(), "NewArray" | "ArrayLiteral")
        {
            return stored_array(
                e,
                argument,
                slice_element(argument.str("type")).unwrap_or("i64"),
            );
        }
        let written = e.expression(argument)?;
        if argument.is("ArrayLiteral") {
            return Ok(format!("&{written}"));
        }
        if argument.is("Name") && slice_element(argument.str("type")).is_some() {
            return Ok(format!("{written}[0..]"));
        }
        Ok(written)
    }

    /// Zig rejects a parameter that is never read, so it is discarded.
    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        let body = field(item, "body")?;
        e.comments(item, "comments");
        let signature = e.signature(item);
        e.open_block(&signature);
        for parameter in item.nodes("parameters") {
            let name = parameter.str("name").unwrap_or_default();
            if !body
                .nodes("statements")
                .iter()
                .any(|part| mentions(part, name))
            {
                e.line(&format!("_ = {name};"));
            }
        }
        e.state::<Writing>().return_element = slice_element(item.str("returnType"));
        e.body(body)?;
        e.state::<Writing>().return_element = None;
        e.close_block();
        Ok(())
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut format = String::new();
        let mut values = Vec::new();
        for part in parts {
            if part.is("Text") {
                format.push_str(&e.escape(part.str("value").unwrap_or_default(), Format::Braces));
            } else {
                values.push(e.expression(part)?);
                format.push_str(match part.str("type") {
                    Some("text") => "{s}",
                    Some("integer" | "real") => "{d}",
                    Some("boolean") => "{}",
                    _ => "{any}",
                });
            }
        }
        Ok(format!(
            "{}(\"{format}\", .{{{}}})",
            e.text_builder,
            values.join(", ")
        ))
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let (mut writes, mut allocates, mut reads) = (false, false, false);
        let mut owned_text = false;
        let mut grows = false;
        walk(program, |current| {
            owned_text |= current.is("TextCharacters") || current.is("FormatIntegerRadix");
            grows |= current.str("callee") == Some("common_library.appendValue");
            writes |= current.is("Print");
            allocates |= current.is("NewArray");
            reads |= matches!(
                current.kind.as_str(),
                "ReadLine"
                    | "ReadCharacter"
                    | "ReadFile"
                    | "ReadFileBytes"
                    | "ReadFileLines"
                    | "RealPath"
                    | "ListDirectory"
            );
        });
        e.state::<Writing>().writes = writes;
        e.state::<Writing>().allocates = allocates;
        e.state::<Writing>().reads = reads;
        let writable = writable_slices(program);
        e.state::<Writing>().grows = grows;
        e.state::<Writing>().uses_arena = owned_text
            || program.flag("subprogramClosures") == Some(true)
            || grows
            || !writable.is_empty()
            || program
                .nodes("functions")
                .iter()
                .any(|item| slice_element(item.str("returnType")).is_some());
        e.state::<Writing>().writable = writable;
        e.base_program(program)
    }

    fn main(&self, e: &mut Emitter, program: &Node) -> Result<()> {
        e.comments(program, "mainComments");
        let writes = e.state::<Writing>().writes;
        let state = e.state::<crate::formal::objpak_objc::State>();
        let arguments = state.arguments;
        let init = if arguments {
            state.values.clone()
        } else {
            "init".to_owned()
        };
        if writes || arguments {
            let result = if field(program, "main")?.str("returnType") == Some("integer") {
                "u8"
            } else {
                "void"
            };
            e.open_block(&format!("pub fn main({init}: std.process.Init) {result}"));
        } else {
            e.open_block("pub fn main() void");
        }
        if arguments {
            e.line(&format!("common_library.setProcessArguments({init});"));
        }
        if arguments || e.state::<Writing>().reads || e.state::<Writing>().uses_arena {
            e.line("defer common_library.releaseInput();");
        }
        if e.built_text {
            e.line(&format!("defer {}_arena.deinit();", e.text_builder));
        }
        if writes {
            for line in WRITER_SETUP {
                e.line(&line.replace("init.io", &format!("{init}.io")));
            }
            e.line("");
        }
        e.body(field(program, "main")?)?;
        e.close_block();
        Ok(())
    }

    fn prelude(&self, e: &mut Emitter, program: &Node) -> Vec<String> {
        // Printing, allocation, scalar counting and bounded draws use std.
        let Writing {
            writes, allocates, ..
        } = *e.state::<Writing>();
        let mut lines = Vec::new();
        if writes
            || e.state::<crate::formal::objpak_objc::State>().arguments
            || allocates
            || e.built_text
            || e.runtime_operations.iter().any(|(kind, _)| {
                matches!(
                    *kind,
                    "TextLength" | "TextItem" | "TextCompare" | "TextUtf16Length" | "RandomBelow"
                )
            })
        {
            lines.push("const std = @import(\"std\");".to_owned());
        }
        if writes {
            lines.push(String::new());
            lines.push("var out: *std.Io.Writer = undefined;".to_owned());
        }
        let imports = program.texts("libraryImports");
        if e.state::<Writing>().uses_arena && imports.is_empty() {
            lines.extend(crate::formal::common_library::library_imports("zig", &[]));
        } else {
            lines.extend(imports);
        }
        if e.built_text {
            lines.push(String::new());
            lines.extend(super::super::text_building::runtime_lines(e));
        }
        lines.extend(crate::formal::subprogram_closures::prelude(program, "zig"));
        if !lines.is_empty() {
            lines.push(String::new());
        }
        lines
    }
}
