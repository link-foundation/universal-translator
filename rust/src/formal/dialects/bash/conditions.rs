//! Lift text commands inside loop and elif tests, preserving short-circuit evaluation.
use super::{
    Emitter, GrammarError, Node, Parsed, Parser, Result, Script, arithmetic, field, join_replies,
    lift, read_condition, walk,
};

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
    let condition = if p.is("{") {
        let left = group(p)?;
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
    } else {
        let mut commands = p.statements_until(&|parser: &Parser| parser.is("("))?;
        commands.push(Node::new("While").with("condition", arithmetic(p)?));
        let restored = join_replies(commands);
        if restored.len() != 1 || !restored[0].is("While") {
            return Err(GrammarError::syntax(
                "Expected calls followed by a Bash test",
                p.current().line,
            ));
        }
        field(&restored[0], "condition")?.clone()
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
            || (term.is("Call") && term.str("type") == Some("text"));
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
        let lifted = lift(e, condition)?;
        let value = e.expression(&lifted)?;
        e.line(&format!("(( {value} ))"));
        e.state::<Script>().pending = None;
    }
    e.depth -= 1;
    Ok(())
}
