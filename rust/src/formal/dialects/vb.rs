//! Visual Basic .NET: a module whose functions and subs end with End
//! Function and End Sub, and whose Sub Main is the entry point.

use super::shared::default_value;
use super::{EmitterDialect, ParserDialect};
use crate::formal::arrays::offset;
use crate::formal::emitter::{Emitter, Result, field, spaced_after};
use crate::formal::lexer::{InterpolationStyle, TokenType};
use crate::formal::parser::{Parsed, Parser};
use crate::formal::stepped_range::literal_range_bound;
use crate::meta::{GrammarError, Node, add, block, callables::function_type, number, text};

pub(crate) struct VisualBasic;

/// Words before a procedure that do not change what it means.
const MODIFIERS: [&str; 4] = ["private", "public", "shared", "friend"];

// Func places its result last. Action has no result and permits zero inputs.
fn delegate_type(p: &mut Parser) -> Parsed<String> {
    p.expect("system")?;
    p.expect(".")?;
    let action = p.accept("action");
    if !action {
        p.expect("func")?;
    } else if !p.is("(") {
        return Ok(function_type(&[], "nothing"));
    }
    p.expect("(")?;
    p.expect("of")?;
    let mut args = Vec::new();
    loop {
        let spelling = p.expect_name()?;
        let kind = if spelling.eq_ignore_ascii_case("double") {
            Some("real")
        } else {
            p.type_of(&spelling)
        };
        let Some(scalar @ ("integer" | "text" | "real" | "boolean")) = kind else {
            return Err(GrammarError::syntax(
                "Expected a scalar delegate type",
                p.current().line,
            ));
        };
        args.push(scalar.to_owned());
        if !p.accept(",") {
            break;
        }
    }
    p.expect(")")?;
    let result = if action {
        "nothing".to_owned()
    } else {
        args.pop().unwrap()
    };
    Ok(function_type(&args, &result))
}

fn declared_type(p: &mut Parser, array_after_name: bool) -> Parsed<Option<String>> {
    if !array_after_name && p.is("system") && p.is_at(".", 1) {
        return delegate_type(p).map(Some);
    }
    Ok(read_type(p, array_after_name)?.map(str::to_owned))
}

fn read_type(p: &mut Parser, array_after_name: bool) -> Parsed<Option<&'static str>> {
    let spelling = p.expect_name()?;
    let real = spelling.eq_ignore_ascii_case("double");
    let suffix = p.accept("(");
    if suffix {
        p.expect(")")?;
    }
    Ok(if array_after_name || suffix {
        Some(if spelling.eq_ignore_ascii_case("string") {
            "array<text>"
        } else if real {
            "array<real>"
        } else {
            "array"
        })
    } else if real {
        Some("real")
    } else {
        p.type_of(&spelling)
    })
}

/// The operators Visual Basic binds at different levels: * and / above \,
/// and \ above Mod.
fn multiplicative(operator: Option<&str>) -> bool {
    matches!(
        operator,
        Some("multiply" | "divide" | "realDivide" | "remainder")
    )
}

// ---- reading ----

impl ParserDialect for VisualBasic {
    // The writer joins literal lines with the built-in vbLf. A local
    // declaration or a parameter can hide that case-insensitive name.
    fn primary(&self, p: &mut Parser) -> Parsed {
        if p.is("ctype") && p.is_at("(", 1) && p.is_at("addressof", 2) {
            let line = p.current().line;
            p.position += 3;
            let name = p.expect_name()?;
            p.expect(",")?;
            let kind = delegate_type(p)?;
            p.expect(")")?;
            p.state::<Reading>()
                .references
                .push((name.clone(), kind.clone(), line));
            return Ok(Node::new("FunctionReference")
                .with("name", name)
                .with("type", kind));
        }
        if (p.is("function") || p.is("sub")) && p.is_at("(", 1) {
            let kind = p.next()?.value.to_ascii_lowercase();
            let (parameters, result) = signature(p, &kind)?;
            return Ok(Parser::lambda_body(&parameters, until(p, &kind)?, result));
        }
        if p.kind(0) != TokenType::Text
            || p.peek(0).style != InterpolationStyle::Plain
            || !p.is_at("&", 1)
        {
            return p.base_primary();
        }
        let shadowed = match p.state::<Reading>().lf_shadowed {
            Some(value) => value,
            None => {
                let value = p.tokens.windows(3).any(|window| {
                    window[1].kind == TokenType::Name
                        && window[1].value.eq_ignore_ascii_case("vblf")
                        && (window[0].value != "&" || window[2].value != "&")
                });
                p.state::<Reading>().lf_shadowed = Some(value);
                value
            }
        };
        if shadowed {
            return p.base_primary();
        }
        let mut value = p.next()?.value;
        while p.is("&")
            && p.is_at("vblf", 1)
            && p.is_at("&", 2)
            && p.kind(3) == TokenType::Text
            && p.peek(3).style == InterpolationStyle::Plain
        {
            p.expect("&")?;
            p.expect("vblf")?;
            p.expect("&")?;
            value.push('\n');
            value.push_str(&p.next()?.value);
        }
        Ok(text(value))
    }

    /// Imports, then a module (or a class) of procedures; Sub Main is the
    /// entry point.
    fn program(&self, p: &mut Parser) -> Parsed {
        let mut items = Vec::new();
        p.gather_comments(&mut items);
        while p.is("imports") || p.is("option") {
            let console =
                p.is("imports") && p.is_at("system", 1) && p.is_at(".", 2) && p.is_at("console", 3);
            p.state::<Reading>().console_imported |= console;
            p.skip_line();
            p.gather_comments(&mut items);
        }
        let container = if p.is("class") { "class" } else { "module" };
        p.expect(container)?;
        p.skip_line();
        p.gather_comments(&mut items);
        while !p.is("end") {
            items.push(procedure(p)?);
            p.gather_comments(&mut items);
        }
        p.expect("end")?;
        p.expect(container)?;
        p.gather_comments(&mut items);
        for (name, kind, line) in &p.state::<Reading>().references {
            let found = items
                .iter()
                .find(|f| f.is("Function") && f.str("name") == Some(name.as_str()));
            if !found.is_some_and(|f| {
                let args = f
                    .nodes("parameters")
                    .iter()
                    .map(|arg| arg.str("type").unwrap_or_default().to_owned())
                    .collect::<Vec<_>>();
                function_type(&args, f.str("returnType").unwrap_or_default()) == *kind
            }) {
                return Err(GrammarError::syntax(
                    "Expected a matching Visual Basic delegate signature",
                    *line,
                ));
            }
        }
        Ok(Node::new("SourceProgram")
            .with("language", p.syntax.id)
            .with("items", items))
    }

    /// Statements: Dim, If, While, For, Return, assignments and calls.
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.accept("dim") {
            return dim(p);
        }
        if p.accept("if") {
            return vb_if(p);
        }
        if p.accept("while") {
            let condition = p.expression()?;
            let body = in_loop(p, "while", |p| until(p, "while"))?;
            return Ok(Node::new("While")
                .with("condition", condition)
                .with("body", body));
        }
        if p.accept("for") {
            return vb_for(p);
        }
        if p.is("continue") || p.is("exit") {
            return loop_transfer(p);
        }
        if p.accept("return") {
            let value = if matches!(p.kind(0), TokenType::Newline | TokenType::End) {
                None
            } else {
                Some(p.expression()?)
            };
            return Ok(Node::new("Return").with_opt("value", value));
        }
        if let Some(close) = p.is_element_assignment() {
            return p.element_assignment(close);
        }
        if p.kind(0) == TokenType::Name
            && let Some(assignment) = assignment(p)?
        {
            return Ok(assignment);
        }
        let called = Parser::called(p.expression()?);
        let expression = imported(p, called);
        Ok(Node::new("Evaluate").with("expression", expression))
    }
}

/// What the reader remembers: whether Imports System.Console came first.
#[derive(Default)]
struct Reading {
    references: Vec<(String, String, usize)>,
    console_imported: bool,
    lf_shadowed: Option<bool>,
    loop_kind: Option<&'static str>,
}

fn in_loop(p: &mut Parser, kind: &'static str, read: impl FnOnce(&mut Parser) -> Parsed) -> Parsed {
    let previous = p.state::<Reading>().loop_kind.replace(kind);
    let result = read(p);
    p.state::<Reading>().loop_kind = previous;
    result
}

fn loop_transfer(p: &mut Parser) -> Parsed {
    let verb = p.next()?;
    let action = if verb.value.eq_ignore_ascii_case("continue") {
        "continue"
    } else {
        "break"
    };
    let kind = p.state::<Reading>().loop_kind;
    if !kind.is_some_and(|kind| p.accept(kind)) {
        return Err(GrammarError::syntax(
            "Visual Basic loop transfer requires the innermost For or While",
            verb.line,
        ));
    }
    p.end_statement()?;
    Ok(Node::new("LoopControl").with("action", action))
}

/// After Imports System.Console, WriteLine and Write are the console's.
fn imported(p: &mut Parser, expression: Node) -> Node {
    if expression.kind != "Call" || !p.state::<Reading>().console_imported {
        return expression;
    }
    let callee = expression.str("callee").unwrap_or_default().to_lowercase();
    let name = match callee.as_str() {
        "writeline" => "WriteLine",
        "write" => "Write",
        _ => return expression,
    };
    expression.with("callee", format!("Console.{name}"))
}

/// name = value, name += value, and name \= value for integer division.
fn assignment(p: &mut Parser) -> Parsed<Option<Node>> {
    if p.is_at("\\", 1) && p.is_at("=", 2) {
        let name = p.next()?.value;
        p.position += 2;
        let right = p.expression()?;
        return Ok(Some(
            Node::new("Assignment")
                .with("name", name.clone())
                .with("operator", "=")
                .with(
                    "value",
                    Node::new("Binary")
                        .with("operator", "divide")
                        .with("left", Node::new("Name").with("name", name))
                        .with("right", right),
                ),
        ));
    }
    let Some(operator) = ["=", "+=", "-=", "*=", "/="]
        .into_iter()
        .find(|symbol| p.is_at(symbol, 1))
    else {
        return Ok(None);
    };
    let name = p.next()?.value;
    p.position += 1;
    Ok(Some(
        Node::new("Assignment")
            .with("name", name)
            .with("operator", operator)
            .with("value", p.expression()?),
    ))
}

/// Dim name As Type = value: the type is kept when the value is missing.
///
/// Dim name(last) As Long is an array of zeros up to the index last, and
/// Dim name As Long() = {...} an array of the values.
fn dim(p: &mut Parser) -> Parsed {
    let name = p.expect_name()?;
    if p.accept("(") {
        let last = p.expression()?;
        p.expect(")")?;
        p.expect("as")?;
        let kind = read_type(p, true)?.unwrap_or("array");
        let mut fill = number(0.0);
        if kind == "array<real>" {
            fill.set("type", "real");
        }
        return Ok(Node::new("Declaration")
            .with("name", name)
            .with("type", kind)
            .with(
                "value",
                Node::new("NewArray")
                    .with("length", offset(last, 1))
                    .with("fill", fill),
            )
            .with("mutable", true));
    }
    let declared = if p.accept("as") {
        declared_type(p, false)?
    } else {
        Some("integer".to_owned())
    };
    let kind = declared.as_deref();
    let value = if p.accept("=") {
        Some(p.expression()?)
    } else {
        kind.filter(|kind| !kind.starts_with("array"))
            .map(default_value)
    };
    Ok(Node::new("Declaration")
        .with("name", name)
        .with_opt(
            "type",
            kind.filter(|kind| matches!(*kind, "real" | "array<real>")),
        )
        .with_opt("value", value)
        .with("mutable", true))
}

/// For I As Long = First To Last ... Next: the meta loop stops before its
/// end.
fn vb_for(p: &mut Parser) -> Parsed {
    let variable = p.expect_name()?;
    let counter_type = p.accept("as").then(|| p.expect_name()).transpose()?;
    p.expect("=")?;
    let start = p.expression()?;
    p.expect("to")?;
    let last = p.expression()?;
    let step = p.accept("step").then(|| p.expression()).transpose()?;
    let end = if let Some(step) = &step {
        literal_range_bound(&start, &last, step, 1)
            .filter(|_| counter_type.is_some_and(|kind| kind.eq_ignore_ascii_case("long")))
            .map(number)
            .ok_or_else(|| GrammarError::syntax(
                "Visual Basic For Step requires an As Long counter, a safe literal range, and a nonzero literal integer stride",
                p.current().line,
            ))?
    } else {
        add(last, number(1.0))
    };
    let body = in_loop(p, "for", |p| {
        Ok(block(p.statements_until(&|p| p.is("next"))?))
    })?;
    p.expect("next")?;
    if p.kind(0) == TokenType::Name {
        p.position += 1;
    }
    Ok(Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", end)
        .with_opt("step", step)
        .with("body", body))
}

/// The statements of a block up to End While, End If, End Sub, ...
fn until(p: &mut Parser, word: &str) -> Parsed {
    let statements = p.statements_until(&|p| p.is("end"))?;
    p.expect("end")?;
    p.expect(word)?;
    Ok(block(statements))
}

/// If ... Then ... ElseIf ... Then ... Else ... End If
fn vb_if(p: &mut Parser) -> Parsed {
    let condition = p.expression()?;
    p.expect("then")?;
    let then = block(p.statements_until(&|p| p.is("elseif") || p.is("else") || p.is("end"))?);
    let found = Node::new("If")
        .with("condition", condition)
        .with("then", then);
    if p.accept("elseif") {
        return Ok(found.with("otherwise", vb_if(p)?));
    }
    if p.accept("else") {
        return Ok(found.with("otherwise", until(p, "if")?));
    }
    p.expect("end")?;
    p.expect("if")?;
    Ok(found)
}

/// Function Name(a As Long, b As Long) As Long ... End Function, or
/// Sub Name(...) ... End Sub.
fn procedure(p: &mut Parser) -> Parsed {
    while MODIFIERS.iter().any(|word| p.is(word)) {
        p.position += 1;
    }
    let kind = p.next()?.value.to_ascii_lowercase();
    let name = p.expect_name()?;
    let (parameters, return_type) = signature(p, &kind)?;
    Ok(Node::new("Function")
        .with("name", name)
        .with("parameters", parameters)
        .with_opt("returnType", return_type)
        .with("body", until(p, &kind)?))
}

fn signature(p: &mut Parser, kind: &str) -> Parsed<(Vec<Node>, Option<String>)> {
    let mut parameters = Vec::new();
    p.expect("(")?;
    while !p.accept(")") {
        p.accept("byval");
        let parameter = p.expect_name()?;
        let array_after_name = p.accept("(");
        if array_after_name {
            p.expect(")")?;
        }
        p.expect("as")?;
        parameters.push(
            Node::new("Parameter")
                .with("name", parameter)
                .with_opt("type", declared_type(p, array_after_name)?),
        );
        p.accept(",");
    }
    let return_type = if kind == "function" && p.accept("as") {
        declared_type(p, false)?
    } else {
        Some("nothing".to_owned())
    };
    Ok((parameters, return_type))
}

// ---- writing ----

#[derive(Default)]
struct Writing {
    loop_kind: Option<&'static str>,
}

impl EmitterDialect for VisualBasic {
    fn terminator(&self, _: &Emitter) -> &'static str {
        ""
    }

    /// Text has no escapes: a quote is doubled and a line end is joined in.
    fn quote(&self, _: &Emitter, value: &str) -> String {
        value
            .split('\n')
            .map(|line| format!("\"{}\"", line.replace('"', "\"\"")))
            .collect::<Vec<_>>()
            .join(" & vbLf & ")
    }

    fn interpolation(&self, e: &mut Emitter, parts: &[Node]) -> Result<String> {
        let mut pieces = String::new();
        for part in parts {
            if part.is("Text") {
                let value = part.str("value").unwrap_or_default();
                pieces.push_str(
                    &value
                        .replace('"', "\"\"")
                        .replace('{', "{{")
                        .replace('}', "}}"),
                );
            } else {
                pieces.push_str(&format!("{{{}}}", e.expression(part)?));
            }
        }
        Ok(format!("$\"{pieces}\""))
    }

    /// A multiplicative operand with another operator keeps its parentheses.
    fn binary(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        let operator = expression.str("operator");
        if !multiplicative(operator) {
            return e.base_binary(expression, parent);
        }
        let grouped = |side: &Node| {
            if side.is("Binary")
                && multiplicative(side.str("operator"))
                && side.str("operator") != operator
            {
                Node::new("Grouped").with("expression", side.clone())
            } else {
                side.clone()
            }
        };
        let mut regrouped = expression.clone();
        regrouped.set("left", grouped(field(expression, "left")?));
        regrouped.set("right", grouped(field(expression, "right")?));
        e.base_binary(&regrouped, parent)
    }

    fn expression_in(&self, e: &mut Emitter, expression: &Node, parent: f64) -> Result<String> {
        if expression.is("Grouped") {
            return Ok(format!(
                "({})",
                e.expression(field(expression, "expression")?)?
            ));
        }
        e.base_expression_in(expression, parent)
    }

    fn print(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let value = field(statement, "value")?;
        let newline = statement.flag("newline") == Some(true);
        let procedure = if newline {
            "Console.WriteLine"
        } else {
            "Console.Write"
        };
        let empty = value.is("Text") && value.str("value") == Some("") && newline;
        let written = if empty {
            String::new()
        } else {
            e.expression(value)?
        };
        Ok(format!("{procedure}({written})"))
    }

    fn return_statement(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        Ok(match statement.node("value") {
            Some(value) => format!("Return {}", e.expression(value)?),
            None => "Return".to_owned(),
        })
    }

    fn declaration(&self, e: &mut Emitter, statement: &Node) -> Result<String> {
        let name = statement.str("name").unwrap_or_default();
        let kind = statement.str("type").unwrap_or("integer");
        let initial = match statement.node("value") {
            Some(value) => e.initial_value(value, kind)?,
            None => e.initial_value(&default_value(kind), kind)?,
        };
        let written = if matches!(kind, "map" | "stack" | "queue") {
            "Object".to_owned()
        } else {
            e.type_name(kind)
        };
        Ok(format!("Dim {name} As {written} = {initial}"))
    }

    fn if_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("If {condition} Then"));
        let mut current = statement;
        indented(e, field(current, "then")?)?;
        while let Some(chained) = current.node("otherwise").filter(|node| node.is("If")) {
            current = chained;
            let condition = e.expression(field(current, "condition")?)?;
            e.line(&format!("ElseIf {condition} Then"));
            indented(e, field(current, "then")?)?;
        }
        if let Some(otherwise) = current.node("otherwise") {
            e.line("Else");
            indented(e, otherwise)?;
        }
        e.line("End If");
        Ok(())
    }

    fn while_statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let condition = e.expression(field(statement, "condition")?)?;
        e.line(&format!("While {condition}"));
        loop_body(e, "While", field(statement, "body")?)?;
        e.line("End While");
        Ok(())
    }

    fn counting_loop(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        let variable = statement.str("variable").unwrap_or_default();
        let end = field(statement, "end")?.clone();
        let last = e.expression(&add(end, number(-1.0)))?;
        let kind = e.type_name("integer");
        let start = e.expression(field(statement, "start")?)?;
        e.line(&format!("For {variable} As {kind} = {start} To {last}"));
        loop_body(e, "For", field(statement, "body")?)?;
        e.line("Next");
        Ok(())
    }

    fn statement(&self, e: &mut Emitter, statement: &Node) -> Result<()> {
        if statement.is("LoopControl")
            && let Some(kind) = e.state::<Writing>().loop_kind
        {
            let verb = match statement.str("action") {
                Some("continue") => "Continue",
                Some("break") => "Exit",
                _ => return e.base_statement(statement),
            };
            e.line(&format!("{verb} {kind}"));
            return Ok(());
        }
        e.base_statement(statement)
    }

    fn function_definition(&self, e: &mut Emitter, item: &Node) -> Result<()> {
        e.comments(item, "comments");
        let parameters = item
            .nodes("parameters")
            .iter()
            .map(|parameter| {
                let kind = e.type_name(parameter.str("type").unwrap_or_default());
                format!("{} As {kind}", parameter.str("name").unwrap_or_default())
            })
            .collect::<Vec<_>>()
            .join(", ");
        let returns = item.str("returnType").unwrap_or_default();
        let kind = if returns == "nothing" {
            "Sub"
        } else {
            "Function"
        };
        let returns = if kind == "Sub" {
            String::new()
        } else {
            format!(" As {}", e.type_name(returns))
        };
        let name = item.str("name").unwrap_or_default();
        e.line(&format!("{kind} {name}({parameters}){returns}"));
        indented(e, field(item, "body")?)?;
        e.line(&format!("End {kind}"));
        Ok(())
    }

    fn program(&self, e: &mut Emitter, program: &Node) -> Result<String> {
        let comments = program.texts("comments");
        e.comments(program, "comments");
        if !comments.is_empty() {
            e.line("");
        }
        e.line("Module Program");
        e.depth = 1;
        for line in super::super::runtime_operations::definitions(e) {
            e.line(&line);
        }
        let functions = program.nodes("functions");
        for (index, item) in functions.iter().enumerate() {
            e.function_definition(item)?;
            if spaced_after(&functions, index) {
                e.line("");
            }
        }
        e.comments(program, "mainComments");
        e.line("Sub Main()");
        indented(e, field(program, "main")?)?;
        e.line("End Sub");
        e.depth = 0;
        e.line("End Module");
        Ok(e.lines.render(e.syntax.id))
    }
}

fn indented(e: &mut Emitter, body: &Node) -> Result<()> {
    e.depth += 1;
    e.body(body)?;
    e.depth -= 1;
    Ok(())
}

fn loop_body(e: &mut Emitter, kind: &'static str, body: &Node) -> Result<()> {
    let previous = e.state::<Writing>().loop_kind.replace(kind);
    let result = indented(e, body);
    e.state::<Writing>().loop_kind = previous;
    result
}
