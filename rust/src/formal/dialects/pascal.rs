//! Pascal (Free Pascal): a program heading, procedures and functions with
//! their own var sections, and a main block between begin and end.

use super::shared::{declared_variables, default_value, read_callback_type};
use super::{EmitterDialect, ParserDialect};
use crate::formal::emitter::{Emitter, Result, field};
use crate::formal::lexer::{Token, TokenType};
use crate::formal::parser::{Parsed, Parser};
use crate::formal::real_printing::printed;
use crate::formal::stepped_range::{DESCENDING_RANGE_ERROR, literal_range_bound};
use crate::meta::names::neutral_name;
use crate::meta::{GrammarError, Node, add, block, name, number, rewrite, text, walk};
use std::collections::{HashMap, HashSet};

pub(crate) struct Pascal;

#[derive(Default)]
struct PascalScope {
    loop_overrides: HashMap<String, String>,
    has_imports: bool,
    type_aliases: HashMap<String, String>,
    real_arrays: HashSet<String>,
}

/// Pascal binds "and" like "*" and "or" like "+", above the comparisons, so
/// a comparison inside a logical operation keeps its parentheses.
fn level(operator: &str) -> f64 {
    match operator {
        "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual" => 1.0,
        "or" | "add" | "subtract" => 2.0,
        "and" | "multiply" | "divide" | "realDivide" | "remainder" => 3.0,
        _ => f64::NAN,
    }
}

fn spelling(operator: &str) -> &str {
    match operator {
        "equal" => "=",
        "notEqual" => "<>",
        "less" => "<",
        "lessOrEqual" => "<=",
        "greater" => ">",
        "greaterOrEqual" => ">=",
        "add" => "+",
        "subtract" => "-",
        "multiply" => "*",
        "divide" => "div",
        "realDivide" => "/",
        "remainder" => "mod",
        other => other,
    }
}

// ---- reading ----

impl ParserDialect for Pascal {
    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.accept("@") {
            return Ok(Node::new("FunctionReference").with("name", p.expect_name()?));
        }
        if let Some(literal) = read_utf8_literal(p)? {
            return Ok(text(literal));
        }
        p.base_primary()
    }

    fn program(&self, p: &mut Parser) -> Parsed {
        let mut items = Vec::new();
        p.gather_comments(&mut items);
        p.expect("program")?;
        p.skip_line();
        p.skip_lines();
        while p.kind(0) != TokenType::End {
            p.gather_comments(&mut items);
            p.skip_lines();
            if p.accept("uses") {
                loop {
                    let unit = p.expect_name()?;
                    p.state::<PascalScope>().has_imports |= !unit.eq_ignore_ascii_case("system");
                    items.push(Node::new("Import").with("text", format!("uses {unit}")));
                    if !p.accept(",") {
                        break;
                    }
                }
                p.accept(";");
            } else if p.accept("type") {
                let alias = p.expect_name()?.to_ascii_lowercase();
                p.expect("=")?;
                let kind = if p.accept("array") {
                    read_array_element(p)?.to_owned()
                } else {
                    read_callback_type(p, ":")?
                };
                p.expect(";")?;
                p.state::<PascalScope>().type_aliases.insert(alias, kind);
            } else if p.is("function") || p.is("procedure") {
                if let Some(routine) = routine(p)? {
                    items.push(routine);
                }
            } else if p.is("var") {
                skip_variables(p);
            } else if p.accept("begin") {
                items.extend(p.statements_until(&|p| p.is("end"))?);
                p.expect("end")?;
                p.expect(".")?;
                break;
            } else if p.kind(0) != TokenType::End {
                p.statement()?;
            }
        }
        Ok(Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items))
    }

    /// Statements: if, while, for, loop transfers, Exit, assignments and calls.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.accept("if") {
            return pascal_if(p);
        }
        if p.accept("while") {
            let condition = p.expression()?;
            p.expect("do")?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", branch(p)?));
        }
        if p.accept("for") {
            return pascal_for(p);
        }
        if p.accept("exit") {
            let mut value = None;
            if p.accept("(") {
                if !p.is(")") {
                    value = Some(p.expression()?);
                }
                p.expect(")")?;
            }
            return Ok(Node::new("Return").with_opt("value", value));
        }
        if let Some(close) = p.is_element_assignment() {
            return p.element_assignment(close);
        }
        // Only fold a reset immediately paired with SetLength on the same variable.
        if matches_prefix(
            p,
            &[
                p.value(0),
                ":=",
                "nil",
                ";",
                "setlength",
                "(",
                p.value(0),
                ",",
            ],
        ) {
            p.position += 4;
        } else if p.kind(0) == TokenType::Name && p.is_at(":=", 1) {
            let name = p.next()?.value;
            p.position += 1;
            return Ok(Node::new("Assignment")
                .with("name", name)
                .with("operator", "=")
                .with("value", p.expression()?));
        }
        if let Some(transfer) = loop_transfer(p) {
            return Ok(transfer);
        }
        if let Some(output) = read_diagnostic_output(p)? {
            return Ok(output);
        }
        let mut expression = Parser::called(p.expression()?);
        if expression
            .str("callee")
            .is_some_and(|id| id.eq_ignore_ascii_case("setlength"))
        {
            let mut args = expression.node_list("arguments");
            if let Some(array) = args.first_mut()
                && array.is("Name")
                && let Some(id) = array.str("name")
                && p.state::<PascalScope>()
                    .real_arrays
                    .contains(&id.to_lowercase())
            {
                array.set("type", "array<real>");
                expression.set("arguments", args);
            }
        }
        if let Some(spelling) = expression.str("callee").and_then(|callee| {
            p.state::<PascalScope>()
                .loop_overrides
                .get(&callee.to_ascii_lowercase())
        }) {
            expression.set("callee", spelling.as_str());
        }
        Ok(Node::new("Evaluate").with("expression", expression))
    }
}

fn read_utf8_literal(p: &mut Parser) -> Parsed<Option<String>> {
    let prefix = ["system", ".", "utf8string", "("];
    if !matches_prefix(p, &prefix) || p.peek(4).kind != TokenType::Text {
        return Ok(None);
    }
    p.position += prefix.len();
    let literal = p.next()?;
    p.expect(")")?;
    Ok(Some(literal.value))
}

fn read_diagnostic_output(p: &mut Parser) -> Parsed<Option<Node>> {
    let action = p.value(2).to_ascii_lowercase();
    let prefix = ["system", ".", &action, "(", "system", ".", "stderr", ","];
    if !matches!(action.as_str(), "write" | "writeln") || !matches_prefix(p, &prefix) {
        return Ok(None);
    }
    p.position += prefix.len();
    let mut output = String::new();
    loop {
        if let Some(literal) = read_utf8_literal(p)? {
            output.push_str(&literal);
        } else if matches_prefix(p, &["system", ".", "chr", "("]) {
            p.position += 4;
            let code = p.next()?;
            let character = match (code.kind, code.value.as_str()) {
                (TokenType::Number, "0") => '\0',
                (TokenType::Number, "10") => '\n',
                (TokenType::Number, "13") => '\r',
                _ => {
                    return Err(GrammarError::syntax(
                        "Unsupported Pascal standard error character",
                        code.line,
                    ));
                }
            };
            p.expect(")")?;
            output.push(character);
        } else {
            let token = p.next()?;
            if token.kind != TokenType::Text {
                return Err(GrammarError::syntax(
                    "Pascal standard error requires literal text",
                    token.line,
                ));
            }
            output.push_str(&token.value);
        }
        if !p.accept(",") {
            break;
        }
    }
    p.expect(")")?;
    Ok(Some(
        Node::new("PrintError")
            .with("value", text(output))
            .with("newline", action == "writeln"),
    ))
}

fn matches_prefix(p: &Parser, prefix: &[&str]) -> bool {
    prefix
        .iter()
        .enumerate()
        .all(|(offset, token)| p.is_at(token, offset))
}

fn loop_transfer(p: &mut Parser) -> Option<Node> {
    let qualified = p.is("system") && p.is_at(".", 1);
    let offset = if qualified { 2 } else { 0 };
    let action = p.peek(offset).value.to_ascii_lowercase();
    let after = offset + 1;
    if !matches!(action.as_str(), "break" | "continue")
        || !(matches!(
            p.kind(after),
            TokenType::Newline | TokenType::Comment | TokenType::End
        ) || [";", "else", "end"]
            .iter()
            .any(|token| p.is_at(token, after)))
    {
        return None;
    }
    let scope = p.state::<PascalScope>();
    if !qualified && (scope.has_imports || scope.loop_overrides.contains_key(&action)) {
        return None;
    }
    p.position += after;
    Some(Node::new("LoopControl").with("action", action))
}

/// for I := First to Last do: the meta loop stops before its end.
fn pascal_for(p: &mut Parser) -> Parsed {
    let variable = p.expect_name()?;
    p.expect(":=")?;
    let start = p.expression()?;
    let descending = p.accept("downto");
    if !descending {
        p.expect("to")?;
    }
    let last = p.expression()?;
    p.expect("do")?;
    let step = descending.then(|| number(-1.0));
    let end = if let Some(step) = &step {
        number(
            literal_range_bound(&start, &last, step, 1)
                .ok_or_else(|| GrammarError::syntax(DESCENDING_RANGE_ERROR, p.current().line))?,
        )
    } else {
        add(last, number(1.0))
    };
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", end)
        .with_opt("step", step)
        .with("body", branch(p)?))
}

fn pascal_if(p: &mut Parser) -> Parsed {
    let condition = p.expression()?;
    p.expect("then")?;
    let then = branch(p)?;
    let mut offset = 0;
    while p.kind(offset) == TokenType::Newline {
        offset += 1;
    }
    let found = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if !p.is_at("else", offset) {
        return Ok(found);
    }
    p.position += offset + 1;
    let otherwise = if p.accept("if") {
        pascal_if(p)?
    } else {
        branch(p)?
    };
    Ok(found.with("otherwise", otherwise))
}

/// A compound statement between begin and end, or a single statement.
fn branch(p: &mut Parser) -> Parsed {
    p.skip_lines();
    if !p.accept("begin") {
        return Ok(block(vec![p.statement()?]));
    }
    let statements = p.statements_until(&|p| p.is("end"))?;
    p.expect("end")?;
    Ok(block(statements))
}

/// Variables are declared again by their first assignment.
fn skip_variables(p: &mut Parser) {
    p.position += 1;
    while !["begin", "function", "procedure", "var"]
        .iter()
        .any(|word| p.is(word))
        && p.kind(0) != TokenType::End
    {
        // SetLength does not carry the element type of its zero fill.
        if p.kind(0) == TokenType::Name && p.is_at(":", 1) {
            let kind = p.value(2).to_lowercase();
            if (p.is_at("array", 2) && p.is_at("of", 3) && p.is_at("double", 4))
                || p.state::<PascalScope>()
                    .type_aliases
                    .get(&kind)
                    .is_some_and(|t| t == "array<real>")
            {
                let id = p.value(0).to_lowercase();
                p.state::<PascalScope>().real_arrays.insert(id);
            }
        }
        p.position += 1;
    }
}

/// Assigning to the function name stores the result while execution continues.
fn function_body(body: Node, routine: &str, kind: Option<&str>, tokens: &[Token]) -> Node {
    let is_result = |current: &Node| {
        current
            .str("name")
            .is_some_and(|identifier| identifier.eq_ignore_ascii_case(routine))
    };
    let mut assigns_result = false;
    walk(&body, |current| {
        assigns_result |= current.is("Assignment") && is_result(current);
    });
    if !assigns_result {
        return body;
    }
    let used: HashSet<_> = tokens
        .iter()
        .filter(|token| token.kind == TokenType::Name)
        .map(|token| neutral_name(&token.value).replace('-', ""))
        .collect();
    let mut result = "pascal_result".to_owned();
    let mut suffix = 2;
    while used.contains(&result.replace('_', "")) {
        result = format!("pascal_result{suffix}");
        suffix += 1;
    }
    let value = name(result.clone());
    let mut statements = rewrite(body, |mut current| {
        if (current.is("Assignment") || current.is("Name")) && is_result(&current) {
            current.set("name", result.as_str());
        } else if current.is("Return") && current.get("value").is_none() {
            current.set("value", value.clone());
        }
        current
    })
    .node_list("statements");
    if !statements
        .iter()
        .rev()
        .find(|current| !current.is("Comment") && !current.is("Blank"))
        .is_some_and(|current| current.is("Return"))
    {
        statements.push(Node::new("Return").with("value", value));
    }
    statements.insert(
        0,
        Node::new("Declaration")
            .with("name", result)
            .with_opt("type", kind)
            .with("value", default_value(kind.unwrap_or("integer")))
            .with("mutable", true),
    );
    block(statements)
}

fn read_routine_type(p: &mut Parser) -> Parsed<Option<String>> {
    let spelling = p.expect_name()?;
    Ok(if spelling.eq_ignore_ascii_case("double") {
        Some("real".into())
    } else {
        p.state::<PascalScope>()
            .type_aliases
            .get(&spelling.to_ascii_lowercase())
            .cloned()
            .or_else(|| p.type_of(&spelling).map(str::to_owned))
    })
}

fn read_parameter_type(p: &mut Parser, read_only: bool) -> Parsed<Option<String>> {
    if !p.is("array") {
        return read_routine_type(p);
    }
    let array = p.next()?;
    if !read_only {
        return Err(GrammarError::syntax(
            "Pascal open array parameters require const",
            array.line,
        ));
    }
    Ok(Some(read_array_element(p)?.to_owned()))
}

fn read_array_element(p: &mut Parser) -> Parsed<&'static str> {
    p.expect("of")?;
    let element = p.current().clone();
    match read_routine_type(p)?.as_deref() {
        Some("text") => Ok("array<text>"),
        Some("real") => Ok("array<real>"),
        Some("integer") => Ok("array"),
        _ => Err(GrammarError::syntax(
            format!(
                "Unsupported Pascal open array element type {}",
                element.value
            ),
            element.line,
        )),
    }
}

/// function Name(A, B: Int64; C: String): Int64; ... begin ... end;
/// A heading followed by `forward;` only announces a later definition.
fn routine(p: &mut Parser) -> Parsed<Option<Node>> {
    let is_function = p.next()?.value.eq_ignore_ascii_case("function");
    let name = p.expect_name()?;
    let binding = name.to_ascii_lowercase();
    if matches!(binding.as_str(), "break" | "continue") {
        p.state::<PascalScope>()
            .loop_overrides
            .insert(binding, name.clone());
    }
    let mut parameters = Vec::new();
    if p.accept("(") {
        while !p.is(")") {
            let read_only = p.accept("const");
            let mut names = vec![p.expect_name()?];
            while p.accept(",") {
                names.push(p.expect_name()?);
            }
            p.expect(":")?;
            let kind = read_parameter_type(p, read_only)?;
            for parameter in names {
                parameters.push(
                    Node::new("Parameter")
                        .with("name", parameter)
                        .with_opt("type", kind.as_deref()),
                );
            }
            if !p.accept(";") {
                break;
            }
        }
        p.expect(")")?;
    }
    let return_type = if is_function {
        p.expect(":")?;
        read_routine_type(p)?
    } else {
        Some("nothing".into())
    };
    p.expect(";")?;
    p.skip_lines();
    if p.accept("forward") {
        // Its separator is taken here: a comment may be the next line.
        p.accept(";");
        return Ok(None);
    }
    let outer = std::mem::take(&mut p.state::<PascalScope>().real_arrays);
    while p.is("var") {
        skip_variables(p);
    }
    p.expect("begin")?;
    let body = block(p.statements_until(&|p| p.is("end"))?);
    p.expect("end")?;
    p.accept(";");
    p.state::<PascalScope>().real_arrays = outer;
    let body = if is_function {
        function_body(body, &name, return_type.as_deref(), &p.tokens)
    } else {
        body
    };
    Ok(Some(
        Node::new("Function")
            .with("name", name)
            .with("parameters", parameters)
            .with_opt("returnType", return_type)
            .with("body", body),
    ))
}

// ---- writing ----

fn literal_parts(literal: &str) -> Vec<String> {
    let encode = |part: &str| {
        let literal = format!("'{}'", part.replace('\'', "''"));
        if part.is_ascii() {
            literal
        } else {
            format!("System.UTF8String({literal})")
        }
    };
    let mut parts = Vec::new();
    let mut start = 0;
    for (end, character) in literal.match_indices(['\0', '\n', '\r']) {
        parts.push(encode(&literal[start..end]));
        parts.push(format!("System.Chr({})", character.as_bytes()[0]));
        start = end + character.len();
    }
    parts.push(encode(&literal[start..]));
    parts
}

// Function results require a named type, even in forward declarations.
const RESULT_ARRAYS: [(&str, &str); 3] = [
    ("array", "UtIntegerArray"),
    ("array<real>", "UtRealArray"),
    ("array<text>", "UtTextArray"),
];

impl EmitterDialect for Pascal {
    fn terminator(&self, _: &Emitter) -> &'static str {
        ";"
    }

    fn quote(&self, _: &Emitter, value: &str) -> String {
        let mut parts = literal_parts(value);
        if parts.len() == 1 {
            parts.pop().unwrap_or_default()
        } else {
            format!("System.Concat({})", parts.join(", "))
        }
    }

    /// Operands of "or" are parenthesized like in the other languages, so
    /// `(A and B) or C` reads the same everywhere.
    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let operator = expression.str("operator").unwrap_or_default();
        // Exponentiation is a Math call, outside Pascal's infix grammar.
        if operator == "power" {
            return e.base_binary(expression, parent);
        }
        let level = level(operator);
        let inner = if operator == "or" {
            self::level("and") + 1.0
        } else {
            level
        };
        let left = e.expression_in(field(expression, "left")?, inner)?;
        let right = e.expression_in(field(expression, "right")?, inner.max(level + 1.0))?;
        let result = format!("{left} {} {right}", spelling(operator));
        Ok(if level < parent {
            format!("({result})")
        } else {
            result
        })
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut values = Vec::new();
        if parts.len() < 2 {
            values.push("''".to_owned());
        }
        for part in parts {
            let kind = part.str("type");
            let value = if part.is("Text") || kind == Some("text") {
                e.expression(part)?
            } else if kind == Some("real") {
                printed(e, part, 0.0)?
            } else {
                e.uses.insert("text-sysutils");
                let value = e.expression(part)?;
                if kind == Some("boolean") {
                    format!("SysUtils.LowerCase(SysUtils.BoolToStr({value}, True))")
                } else {
                    format!("SysUtils.IntToStr({value})")
                }
            };
            values.push(value);
        }
        Ok(format!("System.Concat({})", values.join(", ")))
    }

    fn prelude(&self, e: &mut Emitter, program: &Node) -> Vec<String> {
        let mut imports = program.texts("libraryImports");
        for (key, unit) in [("Math", "Math"), ("text-sysutils", "SysUtils")] {
            if !e.uses.contains(key) {
                continue;
            }
            if let Some(line) = imports.iter_mut().find(|line| line.starts_with("uses ")) {
                *line = format!("{}, {unit};", line.trim_end_matches(';'));
            } else {
                imports.push(format!("uses {unit};"));
            }
        }
        let mut lines = e.base_prelude(&program.clone().with("libraryImports", imports));
        for (kind, name) in RESULT_ARRAYS {
            if e.uses.contains(name)
                || program
                    .nodes("functions")
                    .iter()
                    .any(|item| item.str("returnType") == Some(kind))
            {
                lines.push(format!("type {name} = {};", e.type_name(kind)));
                lines.push(String::new());
            }
        }
        lines.extend(crate::formal::callable_writer::pascal_declarations(e));
        lines.extend(crate::formal::subprogram_closures::prelude(
            program, "pascal",
        ));
        lines
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let parts = if value.is("Interpolation") {
            value.node_list("parts")
        } else {
            vec![value.clone()]
        };
        let written = parts
            .iter()
            .map(|part| printed(e, part, 0.0))
            .collect::<Result<Vec<_>>>()?
            .join(", ");
        let call = if statement.flag("newline") == Some(true) {
            "WriteLn"
        } else {
            "Write"
        };
        Ok(format!("{call}({written});"))
    }

    fn print_error(&self, _: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let literal = value
            .str("value")
            .filter(|_| value.is("Text"))
            .ok_or_else(|| GrammarError::new("Pascal standard error requires literal text"))?;
        let parts = literal_parts(literal);
        let call = if statement.flag("newline") == Some(true) {
            "WriteLn"
        } else {
            "Write"
        };
        Ok(format!(
            "System.{call}(System.StdErr, {});",
            parts.join(", ")
        ))
    }

    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        Ok(match statement.node("value") {
            Some(value) => format!("Exit({});", e.expression(value)?),
            None => "Exit;".to_owned(),
        })
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let value = match statement.node("value") {
            Some(value) => e.expression(value)?,
            None => e.expression(&number(0.0))?,
        };
        Ok(format!("{name} := {value};"))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("if {condition} then"));
        let mut current = statement;
        while let Some(chained) = current.node("otherwise").filter(|node| node.is("If")) {
            compound(e, field(current, "then")?, "")?;
            current = chained;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("else if {condition} then"));
        }
        if let Some(otherwise) = current.node("otherwise") {
            compound(e, field(current, "then")?, "")?;
            e.line("else");
            compound(e, otherwise, ";")
        } else {
            compound(e, field(current, "then")?, ";")
        }
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("while {condition} do"));
        compound(e, field(statement, "body")?, ";")
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        let end = field(statement, "end")?.clone();
        let last = e.expression(&add(end, number(-1.0)))?;
        let start = e.expression(field(statement, "start")?)?;
        e.line(&format!("for {variable} := {start} to {last} do"));
        compound(e, field(statement, "body")?, ";")
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let heading = heading(e, item);
        e.line(&heading);
        variables(e, field(item, "body")?);
        compound(e, field(item, "body")?, ";")
    }

    fn forward_declaration(&self, e: &mut Emitter, item: &Node) -> String {
        format!("{} forward;", heading(e, item))
    }

    fn main(&self, e: &mut Emitter, program: &Node) -> Result<()> {
        variables(e, field(program, "main")?);
        if e.lines.last().is_some_and(|line| !line.is_empty()) {
            e.line("");
        }
        e.line("begin");
        e.depth += 1;
        e.comments(program, "mainComments");
        e.body(field(program, "main")?)?;
        e.depth -= 1;
        e.line("end.");
        Ok(())
    }
}

/// begin ... end, with the text that follows end (";", "." or nothing).
fn compound(e: &mut Emitter, statements: &Node, after: &str) -> Result<()> {
    e.line("begin");
    e.depth += 1;
    e.body(statements)?;
    e.depth -= 1;
    e.line(&format!("end{after}"));
    Ok(())
}

/// var
///     Name: Int64;
fn variables(e: &mut Emitter, body: &Node) {
    let variables = declared_variables(body, true);
    if variables.is_empty() {
        return;
    }
    e.line("var");
    e.depth += 1;
    for (variable, kind) in variables {
        let written = e.type_name(&kind);
        e.line(&format!("{variable}: {written};"));
    }
    e.depth -= 1;
}

// Open arrays cannot be returned, assigned to locals or written through.
fn needs_dynamic_array(item: &Node, name: &str) -> bool {
    let mut needed = false;
    if let Some(body) = item.node("body") {
        walk(body, |current| {
            needed |= (current.is("IndexAssignment") && current.str("name") == Some(name))
                || (matches!(
                    current.kind.as_str(),
                    "Assignment" | "Declaration" | "Return"
                ) && current
                    .node("value")
                    .is_some_and(|value| value.is("Name") && value.str("name") == Some(name)));
        });
    }
    needed
}

fn heading(e: &mut Emitter, item: &Node) -> String {
    let name = item.str("name").unwrap_or_default();
    let parameters = item
        .nodes("parameters")
        .iter()
        .map(|parameter| {
            let spelling = parameter.str("type").unwrap_or_default();
            let name = parameter.str("name").unwrap_or_default();
            if let Some((_, alias)) = RESULT_ARRAYS
                .into_iter()
                .find(|(kind, _)| *kind == spelling)
                && needs_dynamic_array(item, name)
            {
                e.uses.insert(alias);
                return format!("{name}: {alias}");
            }
            let read_only = if matches!(spelling, "array" | "array<real>" | "array<text>") {
                "const "
            } else {
                ""
            };
            let kind = e.type_name(spelling);
            format!("{read_only}{name}: {kind}")
        })
        .collect::<Vec<_>>()
        .join("; ");
    let list = if parameters.is_empty() {
        String::new()
    } else {
        format!("({parameters})")
    };
    match item.str("returnType").unwrap_or_default() {
        "nothing" => format!("procedure {name}{list};"),
        returns => {
            let result = RESULT_ARRAYS
                .iter()
                .find(|(kind, _)| *kind == returns)
                .map_or_else(|| e.type_name(returns), |(_, name)| (*name).to_owned());
            format!("function {name}{list}: {result};")
        }
    }
}
