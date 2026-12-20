//! Go declarations, conditional initializers and switches.

use super::ParserDialect;
use super::shared::default_value;
use crate::formal::lexer::TokenType;
use crate::formal::loop_control::reject_switch_break;
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::formal::parser::{Parsed, Parser, source_type};
use crate::meta::{GrammarError, Node, binary, block, name, number, text, walk};
use std::collections::HashSet;

pub(crate) struct Go;

impl ParserDialect for Go {
    fn statement(&self, p: &mut Parser) -> Parsed {
        if fixed_array_start(p) {
            return fixed_array(p);
        }
        if p.is("var") && variable_specs_start(p) {
            return variable_specs(p);
        }
        if p.is("if") && p.is_at(":=", 2) {
            return initialized_if(p);
        }
        if p.is("switch") {
            return switch_statement(p);
        }
        let current = p.current();
        if current.kind == TokenType::Name && current.value == "fallthrough" {
            return Err(GrammarError::syntax(
                format!("Unsupported Go statement \"{}\"", current.value),
                current.line,
            ));
        }
        p.base_statement()
    }
}

// Hoisting an if initializer requires a fresh binding confined to this if.
fn check_initializer(
    p: &Parser,
    start: usize,
    condition_start: usize,
    variable: &str,
    branch: &Node,
) -> Parsed<()> {
    let key = |word: &str| neutral_name(word).replace('-', "");
    let target = key(variable);
    let reject = || GrammarError::syntax("Expected a local Go if binding", p.tokens[start].line);
    if target.is_empty() || avoid_reserved(variable.to_owned(), "go") != variable {
        return Err(reject());
    }
    for (i, token) in p.tokens.iter().enumerate() {
        if i != start
            && token.kind == TokenType::Name
            && key(&token.value) == target
            && (i < condition_start || i >= p.position || token.value != variable)
        {
            return Err(reject());
        }
    }
    let mut used = false;
    let mut shadowed = false;
    walk(branch, |item| {
        let read = if item.is("Name") {
            item.str("name")
        } else {
            item.str("callee")
        };
        used |= read.and_then(|name| name.split('.').next()) == Some(variable);
        shadowed |= (item.is("Declaration") && item.str("name") == Some(variable))
            || item.str("variable") == Some(variable);
    });
    if shadowed || !used {
        return Err(reject());
    }
    Ok(())
}

fn initialized_if(p: &mut Parser) -> Parsed {
    p.expect("if")?;
    let start = p.position;
    let variable = p.expect_name()?;
    p.expect(":=")?;
    let value = p.expression()?;
    if value.is_name("nil") {
        return Err(GrammarError::syntax(
            "Expected a typed Go initializer",
            p.tokens[start].line,
        ));
    }
    p.expect(";")?;
    let condition_start = p.position;
    let condition = p.condition()?;
    let then = p.block()?;
    let otherwise = if p.accept("else") {
        let next = if p.is("if") {
            p.statement()?
        } else {
            p.block()?
        };
        Some(if next.is("Statements") {
            block(next.node_list("statements"))
        } else {
            next
        })
    } else {
        None
    };
    let branch = Node::new("If")
        .with("condition", condition)
        .with("then", then)
        .with_opt("otherwise", otherwise);
    check_initializer(p, start, condition_start, &variable, &branch)?;
    let initial = Node::new("Declaration")
        .with("name", variable)
        .with("value", value)
        .with("mutable", true);
    Ok(Node::new("Statements").with("statements", vec![initial, branch]))
}

// Recognize a complete zero-valued VarSpec. Leave explicit initializers
// and compound types to the ordinary declaration reader.
fn zero_variable_type(p: &Parser, offset: usize) -> Option<&'static str> {
    if p.kind(offset) != TokenType::Name {
        return None;
    }
    let kind = scalar_kind(p.value(offset))?;
    let after = offset + 1;
    if !p.is_at(";", after)
        && !p.is_at("}", after)
        && !matches!(p.kind(after), TokenType::Newline | TokenType::End)
        && p.peek(after).trailing.is_none()
    {
        return None;
    }
    // Existing numeric declarations already get their zero from the writer.
    if offset == 2
        && (!matches!(kind, "text" | "boolean")
            || neutral_name(p.value(1)).is_empty()
            || avoid_reserved(p.value(1).to_owned(), "go") != p.value(1))
    {
        return None;
    }
    Some(kind)
}

fn scalar_kind(spelling: &str) -> Option<&'static str> {
    match spelling {
        "int" => Some("integer"),
        "float64" => Some("real"),
        "string" => Some("text"),
        "bool" => Some("boolean"),
        _ => None,
    }
}

fn zero_value(kind: &str) -> Node {
    if kind == "real" {
        default_value(kind).with("type", kind)
    } else {
        default_value(kind)
    }
}

// Read zero-filled fixed arrays before the ordinary declaration reader
// can mistake the element type for a scalar default.
fn variable_specs_start(p: &Parser) -> bool {
    let mut offset = 2;
    while p.is_at(",", offset) {
        offset += 2;
    }
    p.is_at("(", 1)
        || zero_variable_type(p, offset).is_some()
        || (offset > 2 && (p.is_at("=", offset) || p.is_at("=", offset + 1)))
        || (p.is_at("[", offset) && !p.is_at("]", offset + 1))
}

fn variable_specs(p: &mut Parser) -> Parsed {
    p.expect("var")?;
    let grouped = p.accept("(");
    let mut statements = Vec::new();
    let mut seen = HashSet::new();
    while !grouped || !p.accept(")") {
        if grouped && p.kind(0) == TokenType::Comment {
            statements.push(p.item()?);
            continue;
        }
        let line = p.current().line;
        let reject = || GrammarError::syntax("Expected a Go variable specification", line);
        let mut names = Vec::new();
        loop {
            let start = p.position;
            let variable = p.expect_name()?;
            let id = neutral_name(&variable).replace('-', "");
            if id.is_empty()
                || !seen.insert(id)
                || avoid_reserved(variable.clone(), "go") != variable
                || p.go_specification_end()
            {
                return Err(reject());
            }
            names.push((start, variable));
            if !p.accept(",") {
                break;
            }
        }
        if p.accept("[") {
            let token = p.next()?;
            let bound = token
                .value
                .parse::<i32>()
                .ok()
                .filter(|n| {
                    token.kind == TokenType::Number && *n >= 0 && n.to_string() == token.value
                })
                .ok_or_else(reject)?;
            p.expect("]")?;
            if p.go_specification_end() {
                return Err(reject());
            }
            let element = p.expect_name()?;
            if !matches!(element.as_str(), "int" | "float64" | "string") {
                return Err(reject());
            }
            for (start, variable) in names {
                check_array_uses(p, start, true)?;
                statements.push(array_declaration(
                    &variable,
                    &element,
                    bound as usize,
                    Vec::new(),
                ));
            }
        } else {
            let spelling = if p.is("=") {
                String::new()
            } else {
                p.expect_name()?
            };
            let initialized = !p.go_specification_end() && p.accept("=");
            // A literal list has no cross-initializer dependencies.
            for (i, (_, variable)) in names.into_iter().enumerate() {
                let (kind, value) = if initialized {
                    if i != 0 && (p.go_specification_end() || !p.accept(",")) {
                        return Err(reject());
                    }
                    p.go_literal_initializer(&spelling)?
                } else {
                    let kind = scalar_kind(&spelling).ok_or_else(reject)?;
                    (kind, zero_value(kind))
                };
                statements.push(
                    Node::new("Declaration")
                        .with("name", variable)
                        .with("type", kind)
                        .with("value", value)
                        .with("mutable", true),
                );
            }
        }
        if !grouped {
            if p.is(",") {
                return Err(reject());
            }
            break;
        }
        if !p.go_specification_end() {
            return Err(reject());
        }
        p.accept(";");
    }
    p.end_statement()?;
    if statements.len() == 1 {
        Ok(statements.remove(0))
    } else {
        Ok(Node::new("Statements").with("statements", statements))
    }
}

fn fixed_array_start(p: &Parser) -> bool {
    let offset = usize::from(p.is("var"));
    p.kind(offset) == TokenType::Name
        && p.is_at(if offset == 1 { "=" } else { ":=" }, offset + 1)
        && p.is_at("[", offset + 2)
        && p.is_at("]", offset + 4)
        && p.is_at("{", offset + 6)
}

// Go copies fixed arrays on assignment, calls and return. Only lower a
// fresh local whose uses cannot observe a switch to reference semantics.
fn check_array_uses(p: &Parser, start: usize, declared: bool) -> Parsed<()> {
    let key = |word: &str| neutral_name(word).replace('-', "");
    let variable = &p.tokens[start].value;
    let target = key(variable);
    let reject =
        || GrammarError::syntax("Expected an unaliased local Go array", p.tokens[start].line);
    if target.is_empty() || avoid_reserved(variable.clone(), "go") != *variable {
        return Err(reject());
    }
    let end = array_scope_end(p, declared);
    let mut uses = HashSet::new();
    for (i, token) in p.tokens.iter().enumerate() {
        if i == start || token.kind != TokenType::Name || key(&token.value) != target {
            continue;
        }
        if i >= end || i < p.position || token.value != *variable {
            return Err(reject());
        }
        uses.insert(array_use(p, i).ok_or_else(reject)?);
    }
    // Range takes a snapshot. Restrict it to arrays with no indexed writes.
    if uses.is_empty() || uses.contains("index") && uses.contains("range") {
        return Err(reject());
    }
    Ok(())
}

fn array_scope_end(p: &Parser, declared: bool) -> usize {
    let mut depth = 0;
    for (i, token) in p.tokens.iter().enumerate().skip(p.position) {
        match (token.kind, token.value.as_str()) {
            // Package variables become locals of main.
            (TokenType::Name, "func") if declared && p.tokens[i + 1].value == "main" => continue,
            (TokenType::Name, "func") => return i,
            (TokenType::Symbol, "{") => depth += 1,
            (TokenType::Symbol, "}") if depth == 0 => return i,
            (TokenType::Symbol, "}") => depth -= 1,
            _ => {}
        }
    }
    p.tokens.len()
}

fn array_use(p: &Parser, i: usize) -> Option<&'static str> {
    // Any use follows a declaration of at least six tokens.
    let at = |i: usize| p.tokens[i].value.as_str();
    if at(i + 1) == "[" {
        Some("index")
    } else if at(i - 2) == "len" && at(i - 1) == "(" && at(i + 1) == ")" && at(i - 3) != "." {
        Some("length")
    } else if at(i - 1) == "range"
        && at(i - 2) == ":="
        && at(i - 4) == ","
        && at(i - 5) == "_"
        && at(i - 6) == "for"
    {
        Some("range")
    } else {
        None
    }
}

fn fixed_array_element(p: &mut Parser, element: &str) -> Parsed {
    let token = p.peek(usize::from(p.is("-"))).clone();
    let value = p.expression()?;
    if element == "string" && value.is("Text") {
        return Ok(value);
    }
    if token.kind == TokenType::Number
        && !(token.value.starts_with('0')
            && token
                .value
                .as_bytes()
                .get(1)
                .is_some_and(u8::is_ascii_digit))
        && value.is("Number")
        && let Some(n) = value.number("value").filter(|n| n.is_finite())
    {
        if element == "int"
            && value.str("type") != Some("real")
            && (i32::MIN as f64..=i32::MAX as f64).contains(&n)
        {
            return Ok(value);
        }
        if element == "float64" {
            return Ok(value.with("type", "real"));
        }
    }
    Err(GrammarError::syntax(
        "Expected a matching Go array literal element",
        token.line,
    ))
}

fn fixed_array(p: &mut Parser) -> Parsed {
    let declared = p.accept("var");
    let start = p.position;
    let variable = p.expect_name()?;
    p.expect(if declared { "=" } else { ":=" })?;
    p.expect("[")?;
    let line = p.current().line;
    let bound = if p.accept("...") {
        None
    } else {
        let token = p.next()?;
        let n =
            token.value.parse::<i32>().ok().filter(|n| {
                token.kind == TokenType::Number && *n >= 0 && n.to_string() == token.value
            });
        Some(n.ok_or_else(|| GrammarError::syntax("Expected a Go array bound", line))? as usize)
    };
    p.expect("]")?;
    let element = p.expect_name()?;
    if !matches!(element.as_str(), "int" | "float64" | "string") {
        return Err(GrammarError::syntax(
            "Unsupported Go array element type",
            line,
        ));
    }
    p.expect("{")?;
    p.skip_newlines();
    let mut elements = Vec::new();
    while !p.is("}") {
        elements.push(fixed_array_element(p, &element)?);
        if !p.accept(",") {
            break;
        }
        p.skip_newlines();
    }
    p.expect("}")?;
    p.end_statement()?;
    check_array_uses(p, start, declared)?;
    let length = bound.unwrap_or(elements.len());
    if elements.len() > length {
        return Err(GrammarError::syntax(
            "Too many elements in Go array literal",
            line,
        ));
    }
    Ok(array_declaration(&variable, &element, length, elements))
}

// Keep zero padding proportional to the source even for a large bound.
fn array_declaration(variable: &str, element: &str, length: usize, elements: Vec<Node>) -> Node {
    let kind = source_type(&format!("[]{element}")).expect("known Go scalar array type");
    let declaration = |value: Node| {
        Node::new("Declaration")
            .with("name", variable)
            .with("type", kind.as_str())
            .with("value", value)
            .with("mutable", true)
    };
    if elements.len() == length {
        return declaration(
            Node::new("ArrayLiteral")
                .with("elements", elements)
                .with("type", kind.as_str()),
        );
    }
    let fill = match element {
        "string" => text(""),
        "float64" => number(0.0).with("type", "real"),
        _ => number(0.0),
    };
    let initial = declaration(
        Node::new("NewArray")
            .with("length", number(length as f64))
            .with("fill", fill)
            .with("type", kind.as_str()),
    );
    if elements.is_empty() {
        return initial;
    }
    let mut statements = vec![initial];
    statements.extend(elements.into_iter().enumerate().map(|(i, value)| {
        Node::new("IndexAssignment")
            .with("name", variable)
            .with("index", number(i as f64))
            .with("value", value)
    }));
    Node::new("Statements").with("statements", statements)
}

fn switch_statement(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    let mut leading = Vec::new();
    let tag = if p.is("{") {
        None
    } else {
        let variable = p.private_binding_name("utSwitch", p.position);
        leading.push(
            Node::new("Declaration")
                .with("name", variable.clone())
                .with("value", p.expression()?)
                .with("mutable", false),
        );
        Some(variable)
    };
    p.expect("{")?;
    p.skip_separators();
    while p.kind(0) == TokenType::Comment {
        leading.push(p.item()?);
        p.skip_separators();
    }

    let mut cases = Vec::new();
    let mut fallback = None;
    while !p.accept("}") {
        let line = p.current().line;
        if p.accept("default") {
            if fallback.is_some() {
                return Err(GrammarError::syntax("Duplicate Go switch default", line));
            }
            fallback = Some(switch_body(p)?);
        } else {
            p.expect("case")?;
            let condition = switch_condition(p, tag.as_deref())?;
            cases.push((condition, switch_body(p)?));
        }
    }
    if tag.is_some() && cases.is_empty() {
        return Err(GrammarError::syntax(
            "Expected a tagged Go switch case",
            token.line,
        ));
    }
    Ok(switch_branches(cases, fallback, leading))
}

fn switch_condition(p: &mut Parser, tag: Option<&str>) -> Parsed {
    let compare = |value: Node| match tag {
        Some(variable) => binary("equal", name(variable), value),
        None => value,
    };
    let mut condition = compare(p.expression()?);
    while p.accept(",") {
        p.skip_newlines();
        condition = binary("or", condition, compare(p.expression()?));
    }
    Ok(condition)
}

fn switch_body(p: &mut Parser) -> Parsed {
    p.expect(":")?;
    let body = p.items(&|parser| {
        ["case", "default", "}"]
            .iter()
            .any(|label| parser.is(label))
    })?;
    reject_switch_break(&body)?;
    Ok(block(body))
}

fn switch_branches(
    cases: Vec<(Node, Node)>,
    fallback: Option<Node>,
    mut leading: Vec<Node>,
) -> Node {
    // The first match wins. A default is tested last wherever it appears.
    let statement = if cases.is_empty() {
        fallback.map(|body| {
            Node::new("If")
                .with("condition", Node::new("Boolean").with("value", true))
                .with("then", body)
        })
    } else {
        cases
            .into_iter()
            .rev()
            .fold(fallback, |otherwise, (condition, body)| {
                Some(
                    Node::new("If")
                        .with("condition", condition)
                        .with("then", body)
                        .with_opt("otherwise", otherwise),
                )
            })
    };
    if let Some(statement) = statement {
        if leading.is_empty() {
            return statement;
        }
        leading.push(statement);
    }
    Node::new("Statements").with("statements", leading)
}
