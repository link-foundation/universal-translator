//! Go conditional initializers and expressionless switches.

use super::ParserDialect;
use super::shared::default_value;
use crate::formal::lexer::TokenType;
use crate::formal::loop_control::reject_switch_break;
use crate::formal::names::{avoid_reserved, neutral_name};
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, binary, block, walk};
use std::collections::HashSet;

pub(crate) struct Go;

impl ParserDialect for Go {
    fn statement(&self, p: &mut Parser) -> Parsed {
        if p.is("var")
            && let Some(declaration) = zero_variables(p)?
        {
            return Ok(declaration);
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
fn zero_variable_type(p: &Parser) -> Option<&'static str> {
    let mut offset = 2;
    while p.is_at(",", offset) {
        offset += 2;
    }
    if p.kind(offset) != TokenType::Name {
        return None;
    }
    let kind = match p.value(offset) {
        "int" => "integer",
        "float64" => "real",
        "string" => "text",
        "bool" => "boolean",
        _ => return None,
    };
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

fn zero_variables(p: &mut Parser) -> Parsed<Option<Node>> {
    let Some(kind) = zero_variable_type(p) else {
        return Ok(None);
    };
    p.expect("var")?;
    let mut seen = HashSet::new();
    let mut statements = Vec::new();
    loop {
        let line = p.current().line;
        let variable = p.expect_name()?;
        let target = neutral_name(&variable).replace('-', "");
        if target.is_empty()
            || !seen.insert(target)
            || avoid_reserved(variable.clone(), "go") != variable
        {
            return Err(GrammarError::syntax(
                "Expected distinct Go variable names",
                line,
            ));
        }
        let value = if kind == "real" {
            default_value(kind).with("type", kind)
        } else {
            default_value(kind)
        };
        statements.push(
            Node::new("Declaration")
                .with("name", variable)
                .with("type", kind)
                .with("value", value)
                .with("mutable", true),
        );
        if !p.accept(",") {
            break;
        }
    }
    p.expect_name()?;
    p.end_statement()?;
    Ok(Some(if statements.len() == 1 {
        statements.remove(0)
    } else {
        Node::new("Statements").with("statements", statements)
    }))
}

fn switch_statement(p: &mut Parser) -> Parsed {
    let token = p.next()?;
    if !p.accept("{") {
        return Err(GrammarError::syntax(
            "Go switch expressions and initializers are unsupported",
            token.line,
        ));
    }
    let mut leading = Vec::new();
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
            let condition = switch_condition(p)?;
            cases.push((condition, switch_body(p)?));
        }
    }
    Ok(switch_branches(cases, fallback, leading))
}

fn switch_condition(p: &mut Parser) -> Parsed {
    let mut condition = p.expression()?;
    while p.accept(",") {
        p.skip_newlines();
        condition = binary("or", condition, p.expression()?);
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
