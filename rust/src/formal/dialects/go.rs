//! Expressionless Go switches evaluate their case expressions in order.

use super::ParserDialect;
use crate::formal::lexer::TokenType;
use crate::formal::loop_control::reject_switch_break;
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{GrammarError, Node, binary, block};

pub(crate) struct Go;

impl ParserDialect for Go {
    fn statement(&self, p: &mut Parser) -> Parsed {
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
