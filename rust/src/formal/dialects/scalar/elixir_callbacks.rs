//! Resolve captures against simple module headers, including later definitions.
use super::{GrammarError, Node, Parsed, Parser};
use crate::formal::lexer::TokenType;

fn captures(p: &Parser, name: &str, arity: usize) -> bool {
    let ts = &p.tokens;
    ts.iter().enumerate().any(|(i, t)| {
        if t.kind != TokenType::Name
            || t.value != "def"
            || !ts.get(i + 1).is_some_and(|v| v.value == name)
            || !ts.get(i + 2).is_some_and(|v| v.value == "(")
        {
            return false;
        }
        let mut j = i + 3;
        for n in 0..arity {
            if n > 0 {
                if !ts.get(j).is_some_and(|v| v.value == ",") {
                    return false;
                }
                j += 1;
            }
            if !ts.get(j).is_some_and(|v| v.kind == TokenType::Name) {
                return false;
            }
            j += 1;
        }
        ts.get(j).is_some_and(|v| v.value == ")")
    })
}

pub(super) fn primary(p: &mut Parser) -> Parsed {
    if p.accept("&") {
        let name = p.expect_name()?;
        p.expect("/")?;
        let arity = p.current();
        if arity.kind != TokenType::Number
            || !arity
                .value
                .parse::<usize>()
                .is_ok_and(|n| captures(p, &name, n))
        {
            return Err(GrammarError::syntax(
                format!("Unknown Elixir capture {name}/{}", arity.value),
                arity.line,
            ));
        }
        p.position += 1;
        return Ok(Node::new("FunctionReference").with("name", name));
    }
    if !p.accept("fn") {
        return p.base_primary();
    }
    let mut parameters = Vec::new();
    if !p.is("->") {
        loop {
            let param = p.expect_name()?;
            if parameters.contains(&param) {
                return Err(GrammarError::syntax(
                    "Repeated Elixir parameter",
                    p.current().line,
                ));
            }
            parameters.push(param);
            if !p.accept(",") {
                break;
            }
        }
    }
    p.expect("->")?;
    let body = p.expression()?;
    p.expect("end")?;
    Ok(Node::new("Lambda")
        .with("parameters", parameters)
        .with("body", body))
}

pub(super) fn invocation(p: &mut Parser, mut target: Node) -> Parsed {
    while p.is(".") && p.is_at("(", 1) {
        p.position += 2;
        target = Node::new("Invoke")
            .with("target", target)
            .with("arguments", p.element_list(")")?);
    }
    Ok(target)
}
