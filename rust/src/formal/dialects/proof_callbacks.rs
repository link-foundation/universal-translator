//! Lean and Rocq group callback signatures and apply functions by juxtaposition.
use crate::formal::lexer::TokenType;
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{Node, callables::function_type};

fn signature(words: &[String], arrow: &str, scalar: fn(&str) -> String) -> String {
    let [first, inner @ .., last] = words else {
        return scalar(&words.join(" "));
    };
    if first != "(" || last != ")" {
        return scalar(&words.join(" "));
    }
    let mut parts = Vec::new();
    let mut depth = 0;
    let mut start = 0;
    for (i, word) in inner.iter().enumerate() {
        if word == arrow && depth == 0 {
            parts.push(signature(&inner[start..i], arrow, scalar));
            start = i + 1;
        }
        match word.as_str() {
            "(" => depth += 1,
            ")" => depth -= 1,
            _ => {}
        }
    }
    let result = signature(&inner[start..], arrow, scalar);
    if parts.is_empty() {
        return result;
    }
    if parts == ["nothing"] {
        parts.clear();
    }
    function_type(&parts, &result)
}

pub(super) fn proof_type(
    p: &mut Parser,
    stop: &str,
    arrow: &str,
    scalar: fn(&str) -> String,
) -> Parsed<String> {
    let mut words = Vec::new();
    let mut depth = 0;
    while (depth != 0 || !p.is(stop)) && p.kind(0) != TokenType::End {
        let word = p.next_value()?;
        match word.as_str() {
            "(" => depth += 1,
            ")" => depth -= 1,
            _ => {}
        }
        words.push(word);
    }
    Ok(signature(&words, arrow, scalar))
}

pub(super) fn proof_lambda(
    p: &mut Parser,
    read_type: fn(&mut Parser, &str) -> Parsed<String>,
) -> Parsed {
    let mut parameters = Vec::new();
    let mut types = Vec::new();
    if !p.is("(") {
        parameters.push(p.expect_name()?);
    }
    while p.accept("(") {
        let id = p.expect_name()?;
        p.expect(":")?;
        let ty = read_type(p, ")")?;
        p.expect(")")?;
        if id != "_" || ty != "nothing" {
            parameters.push(id);
            types.push(ty);
        }
    }
    p.expect("=>")?;
    Ok(Node::new("Lambda")
        .with("parameters", parameters)
        .with("parameterTypes", types)
        .with("body", p.expression()?))
}
