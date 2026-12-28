//! Fortran (free form, Fortran 2018): a main program whose variables are
//! declared before its statements, and procedures after `contains`.

mod arguments;
mod declarations;
mod guards;
use declarations::{CONTROL_CHARACTERS, specification, type_word};

use std::collections::{HashMap, HashSet};

use super::shared::{comment_node, declared_variables};
use super::{EmitterDialect, ParserDialect};
use crate::formal::arrays::offset;
use crate::formal::emitter::{Emitter, Result, field, spaced_after};
use crate::formal::lexer::TokenType;
use crate::formal::numbers::number_text;
use crate::formal::parser::{Parsed, Parser};
use crate::formal::real_printing::{printed, routine_lines};
use crate::meta::loop_control::update_before_continue;
use crate::meta::runtime_operations::operation;
use crate::meta::{GrammarError, Node, Value, add, block, name, number, subtract, text, walk};

pub(crate) struct Fortran;

const FORMAT: &str = "'(*(g0))'";

/// The result variable of the function being read or written, and the
/// text of each labelled format statement of the program being read.
#[derive(Default)]
struct Result_ {
    common_library: bool,
    box_text_arrays: bool,
    separate_output: bool,
    name: Option<String>,
    formats: HashMap<String, String>,
    text_scope: TextScope,
    host_character_aliases: HashMap<String, &'static str>,
    output_control_aliases: HashMap<&'static str, String>,
    host_error_aliases: HashSet<String>,
    output_error_alias: Option<String>,
}

#[derive(Default)]
struct TextScope {
    integer: HashSet<String>,
    arrays: HashSet<String>,
    integer_arrays: HashSet<String>,
    byte_text: HashSet<String>,
    default_integers: HashSet<String>,
    intrinsics: HashSet<String>,
    character_aliases: HashMap<String, &'static str>,
    error_aliases: HashSet<String>,
    ordinary_do: HashSet<String>,
    stepped_do: HashSet<String>,
}

// gfortran warns about implicit truncation of constant integer quotients.
// Subtract the remainder first, then recover the original division on input.
fn integer_constant(value: &Node) -> Option<i64> {
    if value.str("type") == Some("real") {
        return None;
    }
    if value.is("Number") {
        let digits = number_text(value);
        return digits.strip_suffix("_8").unwrap_or(&digits).parse().ok();
    }
    let operation = match value.str("operator")? {
        "add" => i64::checked_add,
        "subtract" => i64::checked_sub,
        "multiply" => i64::checked_mul,
        _ => return None,
    };
    operation(
        integer_constant(value.node("left")?)?,
        integer_constant(value.node("right")?)?,
    )
}

fn needs_remainder(left: &Node, right: &Node) -> Option<bool> {
    Some(integer_constant(left)?.checked_rem(integer_constant(right)?)? != 0)
}

fn quotient_numerator(value: &Node) -> Option<Node> {
    let difference = value.node("left")?;
    let remainder = difference.node("right")?;
    let numerator = difference.node("left")?;
    let divisor = value.node("right")?;
    (value.str("operator")? == "divide"
        && difference.str("operator")? == "subtract"
        && remainder.str("operator")? == "remainder"
        && needs_remainder(numerator, divisor)?
        && integer_constant(numerator)? == integer_constant(remainder.node("left")?)?
        && integer_constant(divisor)? == integer_constant(remainder.node("right")?)?)
    .then(|| numerator.clone())
}

// ---- reading ----

impl ParserDialect for Fortran {
    fn expression(&self, p: &mut Parser) -> Parsed {
        let mut left = p.base_expression()?;
        while p.is(".eqv.") || p.is(".neqv.") {
            let operator = if p.next_value()?.eq_ignore_ascii_case(".eqv.") {
                "equal"
            } else {
                "notEqual"
            };
            left = Node::new("Binary")
                .with("operator", operator)
                .with("left", left)
                .with("right", p.base_expression()?);
        }
        if let Some(numerator) = quotient_numerator(&left) {
            left.set("left", numerator);
        }
        Ok(left)
    }
    fn program(&self, p: &mut Parser) -> Parsed {
        p.state::<Result_>().formats = format_statements(p)?;
        let mut items = Vec::new();
        p.gather_comments(&mut items);
        p.expect("program")?;
        p.skip_line();
        specification(p, &mut items)?;
        let state = p.state::<Result_>();
        state.host_character_aliases = state.text_scope.character_aliases.clone();
        state.host_error_aliases = state.text_scope.error_aliases.clone();
        items.extend(statements_until(
            p,
            &|p| p.is("contains") || p.is("end"),
            true,
        )?);
        if p.accept("contains") {
            p.gather_comments(&mut items);
            while !p.is("end") {
                items.push(procedure(p)?);
                p.gather_comments(&mut items);
            }
        }
        p.expect("end")?;
        p.skip_line();
        p.skip_lines();
        Ok(Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items))
    }

    /// Statements: if, do while, counted do, print, write, call and
    /// assignments.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.is("stop")
            && p.kind(1) == TokenType::Number
            && p.is_at(",", 2)
            && p.state::<Result_>().name.is_none()
        {
            p.position += 1;
            let value = p.expression()?;
            p.expect(",")?;
            p.expect("quiet")?;
            p.expect("=")?;
            p.expect(".true.")?;
            return Ok(Node::new("Return").with("value", value));
        }
        if p.is("block") && p.kind(1) == TokenType::Newline {
            return if p.is_at("logical", 2) {
                guards::read(p)
            } else {
                arguments::read(p)
            };
        }
        if p.accept("if") {
            return fortran_if(p, false);
        }
        if p.accept("do") {
            return fortran_do(p);
        }
        action_statement(p, false)
    }

    /// mod(a, b) is the remainder, and logical constants are dotted words.
    fn primary(&self, p: &mut Parser) -> Parsed {
        if ["[", "integer", "(", "8", ")", "::"]
            .iter()
            .enumerate()
            .all(|(i, token)| {
                if i == 3 {
                    p.peek(i).kind == TokenType::Number && p.value(i) == "8"
                } else {
                    p.is_at(token, i)
                }
            })
        {
            p.position += 6;
            let elements = p.element_list("]")?;
            if elements.is_empty() {
                return Ok(Node::new("ArrayLiteral").with("elements", elements));
            }
            let scope = &p.state::<Result_>().text_scope;
            let declared = |v: &Node, names: &HashSet<String>| {
                v.is("Name")
                    && v.str("name")
                        .is_some_and(|id| names.contains(&id.to_ascii_lowercase()))
            };
            if let [array, value] = elements.as_slice()
                && declared(array, &scope.integer_arrays)
                && (declared(value, &scope.integer)
                    || (value.is("Number")
                        && value.str("type") != Some("real")
                        && value.number("value").is_some_and(|n| n.fract() == 0.0)))
            {
                return Ok(Node::new("Call")
                    .with("callee", "$integerAppend")
                    .with("arguments", elements)
                    .with("type", "array"));
            }
            return Err(GrammarError::syntax(
                "Expected an integer array and scalar",
                p.current().line,
            ));
        }
        if let Some(measure) = read_text_intrinsic(p) {
            return Ok(measure);
        }
        let token = p.current().clone();
        let lower = token.value.to_ascii_lowercase();
        if token.kind == TokenType::Name
            && p.is_at("(", 1)
            && p.state::<Result_>().text_scope.arrays.contains(&lower)
        {
            p.position += 2;
            let index = offset(p.expression()?, -1);
            p.expect(")")?;
            return Ok(Node::new("Index")
                .with("array", name(token.value))
                .with("index", index));
        }
        if token.kind == TokenType::Name
            && let Some(&value) = p
                .state::<Result_>()
                .text_scope
                .character_aliases
                .get(&lower)
        {
            p.position += 1;
            return Ok(text(value));
        }
        if token.kind == TokenType::Symbol && (lower == ".true." || lower == ".false.") {
            p.position += 1;
            return Ok(Node::new("Boolean").with("value", lower == ".true."));
        }
        // new_line('a') is the line end character.
        if p.is("new_line") && p.is_at("(", 1) {
            p.position += 2;
            skip_control_item(p)?;
            p.expect(")")?;
            return Ok(text("\n"));
        }
        let library = p.state::<Result_>().common_library;
        if library
            && ["[", "ut_key", "::", "]"]
                .iter()
                .enumerate()
                .all(|(i, token)| p.is_at(token, i))
        {
            p.position += 4;
            return Ok(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
        }
        if (p.is("ut_map_key_text") || (library && p.is("ut_key"))) && p.is_at("(", 1) {
            p.position += 2;
            let element = p.expression()?;
            p.expect(")")?;
            return Ok(element);
        }
        if p.is("mod") && p.is_at("(", 1) {
            p.position += 2;
            let left = p.expression()?;
            p.expect(",")?;
            let right = p.expression()?;
            p.expect(")")?;
            return Ok(Node::new("Binary")
                .with("operator", "remainder")
                .with("left", left)
                .with("right", right));
        }
        p.base_primary()
    }
}

fn read_text_intrinsic(p: &mut Parser) -> Option<Node> {
    let intrinsic = p.current().value.to_ascii_lowercase();
    let text = p.peek(2).value.clone();
    let scope = &p.state::<Result_>().text_scope;
    if !scope.intrinsics.contains(&intrinsic)
        || !scope.byte_text.contains(&text.to_ascii_lowercase())
        || p.kind(0) != TokenType::Name
        || !p.is_at("(", 1)
        || p.kind(2) != TokenType::Name
    {
        return None;
    }
    if intrinsic == "len" && p.is_at(")", 3) {
        p.position += 4;
        return operation("TextUtf8Length")?.expression(vec![name(text)]);
    }
    if intrinsic == "iachar" {
        return read_text_octet(p, text);
    }
    None
}

fn read_text_octet(p: &mut Parser, text: String) -> Option<Node> {
    let position = p.peek(4).value.clone();
    let integer = p
        .state::<Result_>()
        .text_scope
        .integer
        .contains(&position.to_ascii_lowercase());
    if !integer
        || !p.is_at("(", 3)
        || p.kind(4) != TokenType::Name
        || !p.is_at(":", 5)
        || !p.peek(6).value.eq_ignore_ascii_case(&position)
        || !p.is_at(")", 7)
        || !p.is_at(")", 8)
    {
        return None;
    }
    p.position += 9;
    operation("TextUtf8Byte")?.expression(vec![name(text), subtract(name(position), number(1.0))])
}

fn action_statement(p: &mut Parser, conditional: bool) -> Parsed {
    if !p.is_at("=", 1) && !p.is_at("(", 1) {
        let terminates = |p: &Parser, offset| {
            p.is_at(";", offset)
                || matches!(
                    p.kind(offset),
                    TokenType::Newline | TokenType::Comment | TokenType::End
                )
        };
        let action = if p.is("cycle") { "continue" } else { "break" };
        if p.accept("cycle") || p.accept("exit") {
            if !terminates(p, 0) {
                return Err(GrammarError::syntax(
                    "Named Fortran loop transfers are unsupported",
                    p.current().line,
                ));
            }
            return Ok(Node::new("LoopControl").with("action", action));
        }
        if p.is("continue") && terminates(p, 1) {
            p.position += 1;
            return Ok(Node::new("Blank").with("lines", 1.0));
        }
    }
    if p.accept("print") {
        p.position += 1;
        return output(p, "print", false);
    }
    if p.accept("write") {
        return fortran_write(p);
    }
    if p.accept("call") {
        let expression = Parser::called(p.expression()?);
        return Ok(Node::new("Evaluate").with("expression", expression));
    }
    if p.accept("return") {
        return Ok(Node::new("Return"));
    }
    if let Some(close) = p.is_element_assignment() {
        return p.element_assignment(close);
    }
    let name = p.expect_name()?;
    p.expect("=")?;
    let value = p.expression()?;
    // A function returns by setting its result variable and leaving.
    let result = p.state::<Result_>().name.clone();
    if result.is_some_and(|result| result.eq_ignore_ascii_case(&name)) {
        if conditional {
            return Err(GrammarError::syntax(
                "Conditional assignment to a Fortran function result is unsupported",
                p.current().line,
            ));
        }
        p.skip_lines();
        p.accept("return");
        return Ok(Node::new("Return").with("value", value));
    }
    Ok(Node::new("Assignment")
        .with("name", name)
        .with("operator", "=")
        .with("value", value))
}

/// write (unit, format, advance='no') items: a write ends its line unless
/// it says advance='no'. A format given by the label of a format statement
/// prints its text.
fn fortran_write(p: &mut Parser) -> Parsed {
    p.expect("(")?;
    if let Some(diagnostic) = read_diagnostic_write(p)? {
        return Ok(diagnostic);
    }
    let mut position = 0;
    let mut label = None;
    let mut advance = true;
    while !p.accept(")") {
        if p.is("advance") && p.is_at("=", 1) {
            p.position += 2;
            advance = !p.next()?.value.eq_ignore_ascii_case("no");
        } else if position == 1 && p.kind(0) == TokenType::Number {
            label = Some(p.next()?.value);
        } else {
            skip_control_item(p)?;
        }
        if p.accept(",") {
            position += 1;
        }
    }
    let callee = if advance { "print" } else { "write" };
    let Some(label) = label else {
        return output(p, callee, true);
    };
    let line = p.current().line;
    let Some(value) = p.state::<Result_>().formats.get(&label).cloned() else {
        return Err(GrammarError::syntax(
            format!("No format statement labelled {label}"),
            line,
        ));
    };
    if !matches!(p.kind(0), TokenType::Newline | TokenType::End) {
        return Err(GrammarError::syntax(
            "Items written with a format statement",
            line,
        ));
    }
    Ok(Node::new("Evaluate").with(
        "expression",
        Node::new("Call")
            .with("callee", callee)
            .with("arguments", vec![text(value)]),
    ))
}

fn read_diagnostic_write(p: &mut Parser) -> Parsed<Option<Node>> {
    let unit_offset = if p.is("unit") && p.is_at("=", 1) {
        2
    } else {
        0
    };
    let unit = p.peek(unit_offset).clone();
    if unit.kind != TokenType::Name
        || !p
            .state::<Result_>()
            .text_scope
            .error_aliases
            .contains(&unit.value.to_ascii_lowercase())
    {
        return Ok(None);
    }
    p.position += unit_offset + 1;
    p.expect(",")?;
    if p.accept("fmt") {
        p.expect("=")?;
    }
    let format = p.next()?;
    if format.kind != TokenType::Text || !format.value.eq_ignore_ascii_case("(A)") {
        return Err(GrammarError::syntax(
            "Fortran standard error requires the (A) text format",
            format.line,
        ));
    }
    let newline = if p.accept(",") {
        p.expect("advance")?;
        p.expect("=")?;
        let advance = p.next()?;
        match (advance.kind, advance.value.to_ascii_lowercase().as_str()) {
            (TokenType::Text, "yes") => true,
            (TokenType::Text, "no") => false,
            _ => {
                return Err(GrammarError::syntax(
                    "Fortran standard error requires explicit advance mode",
                    advance.line,
                ));
            }
        }
    } else {
        true
    };
    p.expect(")")?;
    let literal = p.next()?;
    if literal.kind != TokenType::Text
        || !matches!(
            p.kind(0),
            TokenType::Newline | TokenType::Comment | TokenType::End
        )
    {
        return Err(GrammarError::syntax(
            "Fortran standard error requires one literal text item",
            literal.line,
        ));
    }
    Ok(Some(
        Node::new("PrintError")
            .with("value", text(literal.value))
            .with("newline", newline),
    ))
}

/// One item of a control list, up to the next "," or ")" outside
/// parentheses.
fn skip_control_item(p: &mut Parser) -> Parsed<()> {
    let mut depth = 0;
    while depth > 0 || (!p.is(",") && !p.is(")")) {
        let token = p.next()?;
        if token.value == "(" {
            depth += 1;
        } else if token.value == ")" {
            depth -= 1;
        }
    }
    Ok(())
}

/// A statement label (`100 format (...)`, `10 continue`) is read and
/// dropped; format statements were read with the program. A stop that is
/// the last statement of the main program ends it as its end does.
fn statements_until(
    p: &mut Parser,
    done: &dyn Fn(&Parser) -> bool,
    main: bool,
) -> Parsed<Vec<Node>> {
    let mut statements = Vec::new();
    p.skip_lines();
    while !done(p) && p.kind(0) != TokenType::End {
        if p.kind(0) == TokenType::Number {
            p.position += 1;
        }
        if p.kind(0) == TokenType::Comment {
            let comment = p.next()?;
            statements.push(comment_node(p, &comment));
        } else if p.is("format") || (p.is("stop") && is_last_statement(p)) {
            p.skip_line();
        } else {
            let statement = p.statement()?;
            if statement.is("Statements") {
                if !main {
                    return Err(GrammarError::syntax(
                        "Explicit Fortran DO step requires a top-level main-program loop",
                        p.current().line,
                    ));
                }
                statements.extend(statement.node_list("statements"));
            } else {
                statements.push(statement);
            }
        }
        p.skip_lines_keeping(&mut statements);
    }
    Ok(statements)
}

/// Whether only comments, labelled format statements and the end of the
/// main program follow this line.
fn is_last_statement(p: &mut Parser) -> bool {
    let mut offset = 1;
    while p.kind(offset) != TokenType::End {
        match p.kind(offset) {
            TokenType::Newline | TokenType::Comment => offset += 1,
            TokenType::Number if p.is_at("format", offset + 1) => {
                while !matches!(p.kind(offset), TokenType::Newline | TokenType::End) {
                    offset += 1;
                }
            }
            _ => {
                return p.is_at("end", offset)
                    && !p.is_at("if", offset + 1)
                    && !p.is_at("do", offset + 1)
                    && p.state::<Result_>().name.is_none();
            }
        }
    }
    false
}

/// The text of each labelled format statement, by label: its quoted texts,
/// with a line end for each "/" (fixed-form programs write
/// `100 format (' Hello World! ' /)`).
fn format_statements(p: &Parser) -> Parsed<HashMap<String, String>> {
    let mut formats = HashMap::new();
    let tokens = &p.tokens;
    for (index, token) in tokens.iter().enumerate() {
        let after_line = index == 0 || tokens[index - 1].kind == TokenType::Newline;
        let is_format = tokens.get(index + 1).is_some_and(|word| {
            word.kind == TokenType::Name && word.value.eq_ignore_ascii_case("format")
        });
        if token.kind != TokenType::Number || !after_line || !is_format {
            continue;
        }
        let mut value = String::new();
        let mut depth = 1;
        for item in tokens.iter().skip(index + 3) {
            match (item.kind, item.value.as_str()) {
                (TokenType::Text, _) => value.push_str(&item.value),
                (_, "/" | "//") => value.push_str(&"\n".repeat(item.value.len())),
                (_, "(") => depth += 1,
                (_, ")") => {
                    depth -= 1;
                    if depth == 0 {
                        break;
                    }
                }
                (_, ",") => {}
                _ => {
                    return Err(GrammarError::syntax(
                        format!("Edit descriptor \"{}\" in a format statement", item.value),
                        item.line,
                    ));
                }
            }
        }
        formats.insert(token.value.clone(), value);
    }
    Ok(formats)
}

/// print '(*(g0))', a, b and write (...) a, b print their items one after
/// another.
fn output(p: &mut Parser, callee: &str, after_control_list: bool) -> Parsed {
    let mut values = Vec::new();
    if after_control_list && p.kind(0) != TokenType::Newline {
        values.push(p.expression()?);
    }
    while p.accept(",") {
        values.push(p.expression()?);
    }
    Ok(Node::new("Evaluate").with(
        "expression",
        Node::new("Call")
            .with("callee", callee)
            .with("arguments", values),
    ))
}

/// A literal stepped DO keeps its loop variable after the loop.
fn fortran_do(p: &mut Parser) -> Parsed {
    if p.accept("while") {
        let condition = p.expression()?;
        return Ok(Node::new("While")
            .with("condition", condition)
            .with("body", until(p, "do")?));
    }
    let variable = p.expect_name()?;
    p.expect("=")?;
    let start = p.expression()?;
    p.expect(",")?;
    let last = p.expression()?;
    let binding = variable.to_ascii_lowercase();
    if p.accept(",") {
        return stepped_do(p, variable, binding, start, last);
    }
    let scope = &mut p.state::<Result_>().text_scope;
    if scope.stepped_do.contains(&binding) {
        return Err(GrammarError::syntax(
            "Fortran DO variable is shared by ordinary and explicit-step loops",
            p.current().line,
        ));
    }
    scope.ordinary_do.insert(binding);
    let body = until(p, "do")?;
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", add(last, number(1.0)))
        .with("body", body))
}

fn default_integer_literal(control: &Node) -> Option<i32> {
    let value = control.number("value")?;
    (control.is("Number")
        && control.str("type") != Some("real")
        && value.fract() == 0.0
        && (-f64::from(i32::MAX)..=f64::from(i32::MAX)).contains(&value))
    .then_some(value as i32)
}

/// Fortran establishes the iteration count in the kind of the DO variable.
fn exact_do_step(start: &Node, last: &Node, step: &Node) -> Option<i32> {
    let start = default_integer_literal(start)?;
    let last = default_integer_literal(last)?;
    let step = default_integer_literal(step)?;
    let count = last
        .checked_sub(start)?
        .checked_add(step)?
        .checked_div(step)?
        .max(0);
    let cursor = i64::from(start) + i64::from(count) * i64::from(step);
    i32::try_from(cursor).ok().map(|_| step)
}

fn stepped_do(
    p: &mut Parser,
    variable: String,
    binding: String,
    start: Node,
    last: Node,
) -> Parsed {
    let step = p.expression()?;
    let line = p.current().line;
    let scope = &p.state::<Result_>().text_scope;
    if scope.ordinary_do.contains(&binding) {
        return Err(GrammarError::syntax(
            "Fortran DO variable is shared by ordinary and explicit-step loops",
            line,
        ));
    }
    let first = !scope.stepped_do.contains(&binding);
    let Some(stride) =
        exact_do_step(&start, &last, &step).filter(|_| scope.default_integers.contains(&binding))
    else {
        return Err(GrammarError::syntax(
            "Explicit Fortran DO step requires exact, nonzero default-integer literal controls",
            line,
        ));
    };
    if first
        && p.tokens.iter().any(|token| {
            token.kind == TokenType::Name
                && token.value != variable
                && token.value.eq_ignore_ascii_case(&variable)
        })
    {
        return Err(GrammarError::syntax(
            "Explicit Fortran DO variable requires consistent spelling",
            line,
        ));
    }
    p.state::<Result_>().text_scope.stepped_do.insert(binding);
    let mut body = until(p, "do")?;
    let assign = |value| {
        Node::new("Assignment")
            .with("name", variable.clone())
            .with("operator", "=")
            .with("value", value)
    };
    let advance = assign(add(name(&variable), step));
    update_before_continue(&mut body, &advance);
    if let Some(Value::List(statements)) = body.fields.get_mut("statements") {
        statements.push(Value::Node(advance));
    }
    let operator = if stride > 0 {
        "lessOrEqual"
    } else {
        "greaterOrEqual"
    };
    Ok(Node::new("Statements").with(
        "statements",
        vec![
            assign(start),
            Node::new("While")
                .with(
                    "condition",
                    Node::new("Binary")
                        .with("operator", operator)
                        .with("left", name(&variable))
                        .with("right", last),
                )
                .with("body", body),
        ],
    ))
}

/// The statements of a block up to `end do` or `end if`.
fn until(p: &mut Parser, word: &str) -> Parsed {
    let statements = statements_until(p, &|p| p.is("end"), false)?;
    p.expect("end")?;
    p.expect(word)?;
    Ok(block(statements))
}

/// A logical IF guards one action. A block IF chain shares one END IF.
fn fortran_if(p: &mut Parser, requires_then: bool) -> Parsed {
    p.expect("(")?;
    let condition = p.expression()?;
    p.expect(")")?;
    if !requires_then && (!p.is("then") || p.is_at("=", 1) || p.is_at("(", 1)) {
        return Ok(Node::new("If")
            .with("condition", condition)
            .with("then", block(vec![action_statement(p, true)?])));
    }
    p.expect("then")?;
    let then = block(statements_until(
        p,
        &|p| p.is("else") || p.is("end"),
        false,
    )?);
    let found = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if !p.accept("else") {
        p.expect("end")?;
        p.expect("if")?;
        return Ok(found);
    }
    if p.accept("if") {
        return Ok(found.with("otherwise", fortran_if(p, true)?));
    }
    Ok(found.with("otherwise", until(p, "if")?))
}

/// use, implicit none and declarations, which the first assignments declare
/// again; the types of dummy arguments are returned.
/// recursive integer(8) function name(a, b) result(name_result) or
/// recursive subroutine name(a, b), up to end function or end subroutine.
fn procedure(p: &mut Parser) -> Parsed {
    let mut return_type = "nothing";
    while !p.is("function") && !p.is("subroutine") {
        let word = p.next()?.value;
        return_type = type_word(&word).unwrap_or(return_type);
    }
    let kind = p.next()?.value.to_ascii_lowercase();
    let name = p.expect_name()?;
    let mut names = Vec::new();
    if p.accept("(") {
        while !p.accept(")") {
            names.push(p.expect_name()?);
            p.accept(",");
        }
    }
    let mut result = name.clone();
    if p.accept("result") {
        p.expect("(")?;
        result = p.expect_name()?;
        p.expect(")")?;
    }
    p.state::<Result_>().name = Some(result.clone());
    let types = specification(p, &mut Vec::new())?;
    let scope = &mut p.state::<Result_>().text_scope;
    for local in names.iter().chain(std::iter::once(&result)) {
        let binding = local.to_ascii_lowercase();
        scope.character_aliases.remove(&binding);
        scope.error_aliases.remove(&binding);
    }
    let body = statements_until(p, &|p| p.is("end"), false)?;
    p.expect("end")?;
    p.expect(&kind)?;
    p.skip_line();
    p.state::<Result_>().name = None;
    let parameters: Vec<Node> = names
        .into_iter()
        .map(|parameter| {
            let kind = types
                .get(&parameter.to_ascii_lowercase())
                .copied()
                .unwrap_or("integer");
            Node::new("Parameter")
                .with("name", parameter)
                .with("type", kind)
        })
        .collect();
    let returns = types
        .get(&result.to_ascii_lowercase())
        .copied()
        .unwrap_or(return_type);
    Ok(Node::new("Function")
        .with("name", name)
        .with("parameters", parameters)
        .with("returnType", returns)
        .with("body", block(body)))
}

// ---- writing ----

/// Declared types: deferred-length text is allocated by its assignment.
fn declared_type(kind: &str) -> &'static str {
    match kind {
        "boolean" => "logical",
        "real" => "real(8)",
        "text" => "character(len=:), allocatable",
        // An array is allocated by its first assignment.
        "array" => "integer(8), allocatable, dimension(:)",
        "array<real>" => "real(8), allocatable, dimension(:)",
        "array<ut-key>" => "type(ut_key), allocatable, dimension(:)",
        "array<text>" => "character(len=:), allocatable, dimension(:)",
        _ => "integer(8)",
    }
}

// Keep free-form Fortran 2018 statements within 132 columns. Spaces
// between tokens are safe break points. A doubled quote inside a literal
// toggles the quote state twice without exposing an internal space.
fn wrap_fortran(line: &str) -> Vec<String> {
    if line.len() <= 132 || line.trim_start().starts_with(['!', '#']) {
        return vec![line.to_owned()];
    }
    let mut parts = Vec::new();
    let mut start = 0;
    let mut prefix = "";
    let mut last_space = 0;
    let mut quote = None;
    for (i, ch) in line.bytes().enumerate() {
        // A continued literal needs adjacent ampersands without added spaces.
        // Leave room for the rest of a UTF-8 scalar or a doubled quote.
        if quote.is_some()
            && last_space <= start
            && prefix.len() + i - start >= 126
            && line.is_char_boundary(i)
        {
            parts.push(format!("{prefix}{}&", &line[start..i]));
            start = i;
            prefix = "    &";
        }
        if let Some(delimiter) = quote {
            if ch == delimiter {
                quote = None;
            }
        } else {
            match ch {
                b'\'' | b'"' => quote = Some(ch),
                b'!' => break,
                b' ' if i > start && line.as_bytes()[i - 1] != b' ' => last_space = i,
                _ => {}
            }
        }
        let limit = if quote.is_some() { 126 } else { 130 };
        if prefix.len() + i - start >= limit && last_space > start {
            parts.push(format!("{prefix}{} &", &line[start..last_space]));
            start = last_space + 1;
            prefix = "    & ";
        }
    }
    parts.push(format!("{prefix}{}", &line[start..]));
    parts
}

impl EmitterDialect for Fortran {
    fn terminator(&self, _: &Emitter) -> &'static str {
        ""
    }

    /// A line end and a null character must be assembled outside a literal.
    fn quote(&self, e: &Emitter, value: &str) -> String {
        let state = e.current_state::<Result_>();
        let mut pieces = Vec::new();
        let mut start = 0;
        for (end, special) in value.match_indices(['\n', '\0', '\r', '\t']) {
            if end > start {
                pieces.push(format!("'{}'", value[start..end].replace('\'', "''")));
            }
            pieces.push(if special == "\n" {
                "new_line('a')".to_owned()
            } else {
                state
                    .and_then(|s| s.output_control_aliases.get(special))
                    .cloned()
                    .unwrap_or_else(|| format!("achar({})", special.as_bytes()[0]))
            });
            start = end + special.len();
        }
        if start < value.len() || value.is_empty() {
            pieces.push(format!("'{}'", value[start..].replace('\'', "''")));
        }
        pieces.join(" // ")
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut values = Vec::new();
        if parts.len() < 2 {
            values.push("''".to_owned());
        }
        for part in parts {
            let kind = part.str("type");
            let value = if part.is("Text") || kind == Some("text") {
                e.expression_in(part, 6.0)?
            } else if kind == Some("real") {
                printed(e, part, 0.0)?
            } else {
                let value = argument(e, part)?;
                if kind == Some("boolean") {
                    format!("trim(merge('true ', 'false', {value}))")
                } else {
                    e.uses.insert("text-building");
                    format!("{}({value})", e.text_builder)
                }
            };
            values.push(value);
        }
        let joined = values.join(" // ");
        if joined.len() <= 88 {
            Ok(format!("({joined})"))
        } else {
            let continuation = format!(" // &\n{}& ", e.unit.repeat(e.depth + 1));
            Ok(format!("({})", values.join(&continuation)))
        }
    }

    fn unary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.str("operator") != Some("not") {
            return e.base_unary(expression, parent);
        }
        let operand = e.expression_in(field(expression, "operand")?, 7.0)?;
        let result = format!(".not. {operand}");
        Ok(if parent > 7.0 {
            format!("({result})")
        } else {
            result
        })
    }

    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let operator = expression.str("operator");
        let left = field(expression, "left")?;
        if matches!(operator, Some("equal" | "notEqual")) && left.str("type") == Some("boolean") {
            let spelled = if operator == Some("equal") {
                ".eqv."
            } else {
                ".neqv."
            };
            return Ok(format!(
                "({} {spelled} {})",
                e.expression(left)?,
                e.expression(field(expression, "right")?)?
            ));
        }
        if operator == Some("divide") {
            let right = field(expression, "right")?;
            if needs_remainder(left, right) == Some(true) {
                let a = e.expression_in(left, 7.0)?;
                let b = e.expression_in(right, 7.0)?;
                return Ok(format!("(({a} - mod({a}, {b})) / {b})"));
            }
        }
        if expression.str("operator") != Some("remainder") {
            return e.base_binary(expression, parent);
        }
        let left = argument(e, field(expression, "left")?)?;
        let right = argument(e, field(expression, "right")?)?;
        Ok(format!("mod({left}, {right})"))
    }

    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.is("ArrayLiteral")
            && expression.str("type") == Some("array")
            && expression.nodes("elements").is_empty()
        {
            return Ok("[integer(8) ::]".into());
        }
        if expression.is("Call") && expression.str("callee") == Some("$integerAppend") {
            let items = expression
                .nodes("arguments")
                .into_iter()
                .map(|item| e.expression(item))
                .collect::<Result<Vec<_>>>()?;
            return Ok(format!("[integer(8) :: {}]", items.join(", ")));
        }
        if expression.is("ArrayLiteral")
            && expression.str("type") == Some("array<text>")
            && e.state::<Result_>().box_text_arrays
        {
            let keys = expression
                .nodes("elements")
                .into_iter()
                .map(|item| e.expression(item).map(|s| format!("ut_key({s})")))
                .collect::<Result<Vec<_>>>()?;
            return Ok(if keys.is_empty() {
                "[ut_key ::]".into()
            } else {
                format!("[{}]", keys.join(", "))
            });
        }
        if (expression.is("Index") || expression.is("Length"))
            && expression.node("array").is_some_and(|a| {
                a.is("ProcessArguments") || a.is("ReadFileLines") || a.is("TextCharacters")
            })
        {
            return Err(GrammarError::new(
                "Fortran requires a named text array before indexing or iteration",
            ));
        }
        if !expression.is("Call") && !expression.is("CollectionCall") {
            return e.base_expression_in(expression, parent);
        }
        let values = expression
            .nodes("arguments")
            .into_iter()
            .map(|value| argument(e, value))
            .collect::<Result<Vec<_>>>()?;
        Ok(format!(
            "{}({})",
            expression.str("callee").unwrap_or_default(),
            values.join(", ")
        ))
    }

    /// print and write print their items one after another.
    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        // Evaluate the function before opening the output record. Writing
        // recursively to the same Fortran unit can deadlock.
        if e.state::<Result_>().separate_output
            && value.is("Call")
            && matches!(value.str("type"), Some("text" | "integer"))
        {
            let sub = if statement.flag("newline") == Some(true) {
                "print_line"
            } else if value.str("type") == Some("integer") {
                "write_integer"
            } else {
                "write_text"
            };
            return Ok(format!("call {sub}({})", e.expression(value)?));
        }
        let parts = if value.is("Interpolation") {
            value.node_list("parts")
        } else {
            vec![value.clone()]
        };
        let items = parts
            .iter()
            .map(|part| printed(e, part, 0.0))
            .collect::<Result<Vec<_>>>()?
            .join(", ");
        Ok(if statement.flag("newline") == Some(true) {
            format!("print {FORMAT}, {items}")
        } else {
            format!("write (*, {FORMAT}, advance='no') {items}")
        })
    }

    fn print_error(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let text = value
            .str("value")
            .filter(|text| value.is("Text") && !text.contains(['\0', '\n', '\r']))
            .ok_or_else(|| {
                GrammarError::new(
                    "Fortran standard error requires a single-line text literal without NUL",
                )
            })?;
        let alias = e
            .current_state::<Result_>()
            .and_then(|state| state.output_error_alias.as_deref())
            .ok_or_else(|| GrammarError::new("Missing Fortran standard error import"))?;
        let advance = if statement.flag("newline") == Some(true) {
            ""
        } else {
            ", advance='no'"
        };
        Ok(format!(
            "write ({alias}, '(A)'{advance}) {}",
            self.quote(e, text)
        ))
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if guards::emit(e, statement)? || arguments::emit(e, statement)? {
            return Ok(());
        }
        if statement.is("Evaluate") {
            let call = e.expression(field(statement, "expression")?)?;
            e.line(&format!("call {call}"));
            return Ok(());
        }
        e.base_statement(statement)
    }

    /// A function returns by setting its result variable.
    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        if let Some(value) = statement.node("value") {
            // Quiet termination sets the process status without a diagnostic.
            if e.state::<Result_>().name.is_none()
                && value.is("Number")
                && let Some(status) = value.number("value")
                && status.fract() == 0.0
                && (0.0..=255.0).contains(&status)
            {
                return Ok(format!("stop {status}, quiet=.true."));
            }
            let value = e.expression(value)?;
            let result = e.state::<Result_>().name.clone().unwrap_or_default();
            e.line(&format!("{result} = {value}"));
        }
        Ok("return".to_owned())
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let value = match statement.node("value") {
            Some(value) => e.expression(value)?,
            None => e.expression(&number(0.0))?,
        };
        Ok(format!("{name} = {value}"))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("if ({condition}) then"));
        let mut current = statement;
        indented(e, field(current, "then")?)?;
        while let Some(chained) = current.node("otherwise").filter(|node| node.is("If")) {
            current = chained;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("else if ({condition}) then"));
            indented(e, field(current, "then")?)?;
        }
        if let Some(otherwise) = current.node("otherwise") {
            e.line("else");
            indented(e, otherwise)?;
        }
        e.line("end if");
        Ok(())
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("do while ({condition})"));
        indented(e, field(statement, "body")?)?;
        e.line("end do");
        Ok(())
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        let end = field(statement, "end")?.clone();
        let last = e.expression(&add(end, number(-1.0)))?;
        let start = e.expression(field(statement, "start")?)?;
        e.line(&format!("do {variable} = {start}, {last}"));
        indented(e, field(statement, "body")?)?;
        e.line("end do");
        Ok(())
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let name = item.str("name").unwrap_or_default();
        let parameters = item.nodes("parameters");
        let names: Vec<String> = parameters
            .iter()
            .map(|parameter| parameter.str("name").unwrap_or_default().to_owned())
            .collect();
        let returns = item.str("returnType").unwrap_or_default();
        let subroutine = returns == "nothing";
        let kind = if subroutine { "subroutine" } else { "function" };
        // Allocatable results need a separate declaration with their attributes.
        let declare_result = returns == "text" || returns.starts_with("array");
        let boxed = e.state::<Result_>().box_text_arrays;
        let prefix = if subroutine || declare_result {
            String::new()
        } else {
            format!("{} ", declared_type(returns))
        };
        let result_name = format!("{name}_result");
        e.state::<Result_>().name = Some(result_name.clone());
        let result = if subroutine {
            String::new()
        } else {
            format!(" result({result_name})")
        };
        e.line(&format!(
            "recursive {prefix}{kind} {name}({}){result}",
            names.join(", ")
        ));
        e.depth += 1;
        for parameter in &parameters {
            let parameter_name = parameter.str("name").unwrap_or_default();
            let parameter_kind = match parameter.str("type").unwrap_or_default() {
                "text" => "character(len=*), intent(in)".into(),
                "array" => "integer(8), dimension(:)".into(),
                "array<real>" => "real(8), dimension(:)".into(),
                "array<text>" if boxed => "type(ut_key), dimension(:)".into(),
                "array<text>" => "character(len=*), dimension(:)".into(),
                kind => format!("{}, value", declared_type(kind)),
            };
            e.line(&format!("{parameter_kind} :: {parameter_name}"));
        }
        if declare_result {
            let returns = if boxed && returns == "array<text>" {
                "array<ut-key>"
            } else {
                returns
            };
            e.line(&format!("{} :: {result_name}", declared_type(returns)));
        }
        if parameters.len() + variables(e, field(item, "body")?, &names) > 0 {
            e.line("");
        }
        e.body(field(item, "body")?)?;
        e.depth -= 1;
        e.line(&format!("end {kind} {name}"));
        Ok(())
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let comments = program.texts("comments");
        e.comments(program, "comments");
        if !comments.is_empty() {
            e.line("");
        }
        e.line("program main");
        e.depth += 1;
        for (character, base, constant) in CONTROL_CHARACTERS {
            if let Some(alias) = output_alias(program, base, |item| {
                item.is("Text")
                    && item
                        .str("value")
                        .is_some_and(|text| text.contains(character))
            }) {
                e.line(&format!(
                    "use, intrinsic :: iso_c_binding, only: {alias} => {constant}"
                ));
                e.state::<Result_>()
                    .output_control_aliases
                    .insert(character, alias);
            }
        }
        if let Some(alias) = output_alias(program, "ut_error_unit", |item| item.is("PrintError")) {
            e.line(&format!(
                "use, intrinsic :: iso_fortran_env, only: {alias} => error_unit"
            ));
            e.state::<Result_>().output_error_alias = Some(alias);
        }
        let boxed = program.flag("boxTextArrays") == Some(true);
        let mut prints = false;
        for function in program.nodes("functions") {
            walk(function, |item| prints |= item.is("Print"));
        }
        let mut prints_call = false;
        if prints {
            walk(program, |item| {
                prints_call |= item.is("Print")
                    && item.node("value").is_some_and(|v| {
                        v.is("Call") && matches!(v.str("type"), Some("text" | "integer"))
                    });
            });
        }
        e.state::<Result_>().box_text_arrays = boxed;
        e.state::<Result_>().separate_output = prints_call;
        if (boxed
            || prints_call
            || e.runtime_operations
                .iter()
                .any(|(k, _)| *k == "TextCharacters"))
            && !program
                .texts("libraryImports")
                .iter()
                .any(|v| v == "use common_library")
        {
            e.line("use common_library");
        }
        for text in program.texts("libraryImports") {
            e.line(&text);
        }
        e.line("implicit none");
        variables(e, field(program, "main")?, &[]);
        e.line("");
        e.comments(program, "mainComments");
        e.body(field(program, "main")?)?;
        let functions = program.nodes("functions");
        let mut unicode_routines = super::super::runtime_operations::definitions(e);
        if !unicode_routines.is_empty() {
            unicode_routines.pop();
        }
        // The routine that writes a real is the last internal procedure: a
        // function may be the first to print one.
        if !functions.is_empty()
            || e.uses.contains("text-building")
            || !routine_lines(e).is_empty()
            || !unicode_routines.is_empty()
        {
            e.depth -= 1;
            e.line("");
            e.line("contains");
            e.depth += 1;
            for (index, item) in functions.iter().enumerate() {
                if index == 0 || spaced_after(&functions, index - 1) {
                    e.line("");
                }
                e.function_definition(item)?;
            }
            if e.uses.contains("text-building") {
                e.line("");
                for line in super::super::text_building::runtime_lines(e) {
                    e.line(&line);
                }
            }
            if !unicode_routines.is_empty() {
                e.line("");
                for line in &unicode_routines {
                    if line.starts_with('#') {
                        e.lines.push(line.clone());
                    } else {
                        e.line(line);
                    }
                }
            }
            let routine = routine_lines(e);
            if !routine.is_empty() {
                e.line("");
                for line in &routine {
                    e.line(line);
                }
            }
        }
        e.depth -= 1;
        e.line("end program main");
        Ok(e.lines
            .flat_map_text(|line| line.split('\n').flat_map(wrap_fortran).collect())
            .render(e.syntax.id))
    }
}

fn output_alias(program: &Node, base: &str, is_needed: impl Fn(&Node) -> bool) -> Option<String> {
    let mut names = HashSet::new();
    let mut needed = false;
    walk(program, |item| {
        needed |= is_needed(item);
        for field in ["name", "callee", "variable"] {
            if let Some(binding) = item.str(field) {
                names.insert(binding.to_ascii_lowercase());
            }
        }
    });
    if !needed {
        return None;
    }
    let mut alias = base.to_owned();
    let mut index = 2;
    while names.contains(&alias) {
        alias = format!("{base}{index}");
        index += 1;
    }
    Some(alias)
}

/// A constant expression such as 0 - 100 needs the same kind as a bare
/// literal. Let the ordinary expression writer handle precedence.
fn argument(e: &mut Emitter, value: &Node) -> Result<String> {
    e.expression(&argument_kinds(value)?)
}

fn argument_kinds(value: &Node) -> Result<Node> {
    if value.is("Number")
        && value.str("type") != Some("real")
        && (value.str("value").is_some()
            || value
                .number("value")
                .is_some_and(|number| number.fract() == 0.0))
    {
        Ok(value
            .clone()
            .with("value", format!("{}_8", number_text(value))))
    } else if value.is("Unary") {
        Ok(value
            .clone()
            .with("operand", argument_kinds(field(value, "operand")?)?))
    } else if value.is("ArrayLiteral") && value.str("type") == Some("array") {
        // Direct array constructors, e.g. in conditions, need the same kind
        // as scalar arguments and the procedure's array parameters.
        let elements = value
            .nodes("elements")
            .into_iter()
            .map(argument_kinds)
            .collect::<Result<Vec<_>>>()?;
        Ok(value.clone().with("elements", elements))
    } else if value.is("Binary") && value.str("operator") != Some("remainder") {
        // MOD emits its operands as separate arguments.
        Ok(value
            .clone()
            .with("left", argument_kinds(field(value, "left")?)?)
            .with("right", argument_kinds(field(value, "right")?)?))
    } else {
        Ok(value.clone())
    }
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    e.body(body)?;
    e.depth -= 1;
    Ok(())
}

/// integer(8) :: name, one declaration per variable.
fn variables(e: &mut Emitter, body: &Node, known: &[String]) -> usize {
    let lines: Vec<String> = declared_variables(body, true)
        .into_iter()
        .filter(|(variable, _)| !known.contains(variable))
        .map(|(variable, kind)| format!("{} :: {variable}", declared_type(&kind)))
        .collect();
    for line in &lines {
        e.line(line);
    }
    lines.len()
}
