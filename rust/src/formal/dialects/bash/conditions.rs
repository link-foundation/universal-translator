//! Lift commands inside loop and elif tests, preserving short-circuit evaluation.
use super::{
    Emitter, GrammarError, Node, Parsed, Parser, Result, Script, arithmetic, field, join_replies,
    lift, read_condition, walk,
};

fn quoted_operand(p: &mut Parser) -> Parsed {
    if p.kind(0) != super::TokenType::Text
        || super::adjacent(&p.tokens[p.position - 1], p.current())
    {
        return Err(GrammarError::syntax(
            "Expected quoted Bash word",
            p.current().line,
        ));
    }
    super::word(p)
}

fn read_equality(p: &mut Parser) -> Parsed {
    p.expect("builtin")?;
    p.expect("test")?;
    let first = quoted_operand(p)?;
    if super::adjacent(&p.tokens[p.position - 1], p.current()) {
        return Err(GrammarError::syntax(
            "Expected a separate Bash test operator",
            p.current().line,
        ));
    }
    let operator = if p.accept("=") {
        "equal"
    } else {
        p.expect("!=")?;
        "notEqual"
    };
    let second = quoted_operand(p)?;
    Ok(Node::new("Binary")
        .with("operator", operator)
        .with(
            "left",
            Node::new("TextCompare").with("arguments", vec![first, second]),
        )
        .with("right", super::number(0.0)))
}

pub(super) fn read(p: &mut Parser) -> Parsed {
    if p.is("{") {
        group(p)
    } else {
        read_condition(p)
    }
}

fn group(p: &mut Parser) -> Parsed {
    p.expect("{")?;
    p.skip_lines();
    let left = if p.is("{") { Some(group(p)?) } else { None };
    let condition = match left {
        Some(left) if p.value(1) == "{" => {
            let operator = if p.accept("&&") {
                "and"
            } else {
                p.expect("||")?;
                "or"
            };
            Node::new("Binary")
                .with("operator", operator)
                .with("left", left)
                .with("right", group(p)?)
        }
        None if p.is("builtin")
            && p.is_at("test", 1)
            && !super::has_builtin_override(p, "builtin") =>
        {
            read_equality(p)?
        }
        pending => {
            // A logical argument can precede the call that consumes its REPLY.
            let mut commands = Vec::new();
            if let Some(expression) = pending {
                commands.push(logical_result(p, expression)?);
            }
            commands.extend(p.statements_until(&|parser: &Parser| parser.is("("))?);
            commands.push(Node::new("While").with("condition", arithmetic(p)?));
            let restored = join_replies(commands);
            if restored.len() != 1 || !restored[0].is("While") {
                return Err(GrammarError::syntax(
                    "Expected calls followed by a Bash test",
                    p.current().line,
                ));
            }
            field(&restored[0], "condition")?.clone()
        }
    };
    p.skip_lines();
    p.expect("}")?;
    Ok(condition)
}

pub(super) fn write(e: &mut Emitter, keyword: &str, condition: &Node, next: &str) -> Result<()> {
    let mut grouped = false;
    walk(condition, |term| {
        grouped |= term.is("TextItem")
            || term.is("TextSlice")
            || term.is("TextCompare")
            || term.is("Call")
            || crate::meta::real_reductions::bash_real_helper(term).is_some();
    });
    if grouped {
        e.line(&format!("{keyword} {{"));
        body(e, condition)?;
        e.line(&format!("}}; {next}"));
    } else {
        let value = e.expression(condition)?;
        e.line(&format!("{keyword} (( {value} )); {next}"));
    }
    Ok(())
}

// Quoted test arguments compare bytes without pattern matching. Keep
// commands and any ordering comparisons on the scalar helper path.
fn indexed_equality(e: &mut Emitter, condition: &Node) -> Result<Option<String>> {
    if !condition.is("Binary") {
        return Ok(None);
    }
    let operator = match condition.str("operator") {
        Some("equal") => "=",
        Some("notEqual") => "!=",
        _ => return Ok(None),
    };
    let left = field(condition, "left")?;
    let right = field(condition, "right")?;
    if !left.is("TextCompare") || !right.is("Number") || right.number("value") != Some(0.0) {
        return Ok(None);
    }
    let args = left.nodes("arguments");
    if args.len() != 2 || !args.iter().any(|arg| arg.is("Index")) {
        return Ok(None);
    }
    let mut pure = true;
    for arg in &args {
        walk(arg, |node| {
            pure &= matches!(
                node.kind.as_str(),
                "Name" | "Number" | "Text" | "Index" | "Binary"
            );
        });
    }
    if !pure {
        return Ok(None);
    }
    let a = super::word_of(e, args[0], false)?;
    let b = super::word_of(e, args[1], false)?;
    if !a.starts_with(['"', '\'']) || !b.starts_with(['"', '\'']) {
        return Ok(None);
    }
    Ok(Some(format!("builtin test {a} {operator} {b}")))
}

fn body(e: &mut Emitter, condition: &Node) -> Result<()> {
    e.depth += 1;
    if condition.is("Binary") && matches!(condition.str("operator"), Some("and" | "or")) {
        e.line("{");
        body(e, field(condition, "left")?)?;
        e.line(if condition.str("operator") == Some("and") {
            "} && {"
        } else {
            "} || {"
        });
        body(e, field(condition, "right")?)?;
        e.line("}");
    } else {
        e.state::<Script>().pending = None;
        if let Some(test) = indexed_equality(e, condition)? {
            e.line(&test);
        } else {
            let lifted = lift(e, condition)?;
            let value = e.expression(&lifted)?;
            e.line(&format!("(( {value} ))"));
        }
        e.state::<Script>().pending = None;
    }
    e.depth -= 1;
    Ok(())
}

/// Read only the exact conversion from group exit status to the numeric result.
pub(super) fn read_reply(p: &mut Parser) -> Parsed {
    let expression = group(p)?;
    logical_result(p, expression)
}

fn logical_result(p: &mut Parser, expression: Node) -> Parsed {
    for (operator, digit) in [("&&", "1"), ("||", "0")] {
        p.expect(operator)?;
        p.expect(super::REPLY)?;
        p.expect("=")?;
        if p.kind(0) != super::TokenType::Number || p.value(0) != digit {
            return Err(GrammarError::syntax(
                "Expected Bash logical result",
                p.current().line,
            ));
        }
        p.next()?;
    }
    if super::returns(p) {
        Ok(Node::new("Return").with("value", expression))
    } else {
        Ok(Node::new("Evaluate")
            .with("expression", expression)
            .with("bashLogical", true))
    }
}

pub(super) fn logical_reply(e: &mut Emitter, condition: &Node) -> Result<Node> {
    if e.state::<Script>().pending.is_some() {
        super::keep(e);
    }
    e.line("{");
    body(e, condition)?;
    e.line("} && REPLY=1 || REPLY=0");
    let state = e.state::<Script>();
    state.placeholders += 1;
    let placeholder = format!("{}{}", super::PLACEHOLDER, state.placeholders);
    state.pending = Some(placeholder.clone());
    state.pending_array = None;
    Ok(super::name(placeholder))
}
