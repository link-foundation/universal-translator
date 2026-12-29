use super::{GrammarError, Node, identifier, invalid, types::character_text};
use crate::formal::parser::Parser;

// Keep destructuring distinct from runtime calls and expression operators.
fn pattern_list(
    p: &mut Parser,
    depth: usize,
    mode: &str,
    close: &str,
    name: Option<String>,
) -> Result<Node, GrammarError> {
    let mut patterns = Vec::new();
    let mut comma = false;
    p.skip_newlines();
    while !p.is(close) {
        if mode == "record" && p.kind(0) == crate::formal::lexer::TokenType::Name && p.is_at(":", 1)
        {
            let name = p.expect_name()?;
            p.expect(":")?;
            patterns.push(
                Node::new("RattlePattern")
                    .with("mode", "field")
                    .with("name", name)
                    .with("patterns", vec![read_pattern(p, depth + 1)?]),
            );
        } else {
            patterns.push(read_pattern(p, depth + 1)?);
        }
        p.skip_newlines();
        comma = p.accept(",");
        if !comma {
            break;
        }
        p.skip_newlines();
    }
    p.expect(close)?;
    let mode = if mode == "tuple" && patterns.len() == 1 && !comma {
        "group"
    } else {
        mode
    };
    Ok(Node::new("RattlePattern")
        .with("mode", mode)
        .with_opt("name", name)
        .with("patterns", patterns))
}

fn integer_pattern(name: &str) -> Result<&str, GrammarError> {
    if name.is_empty() || !name.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid("expected integer pattern"));
    }
    Ok(name)
}

fn simple_pattern(p: &mut Parser, depth: usize) -> Result<Node, GrammarError> {
    if p.accept("[") {
        return pattern_list(p, depth, "slice", "]", None);
    }
    if p.accept("(") {
        return pattern_list(p, depth, "tuple", ")", None);
    }
    if p.kind(0) == crate::formal::lexer::TokenType::Bytes {
        return Ok(Node::new("RattlePattern").with("mode", "byte").with(
            "value",
            crate::formal::dialects::rust::byte_value(&p.next()?),
        ));
    }
    if p.kind(0) == crate::formal::lexer::TokenType::Text {
        let token = p.next()?;
        let mode = if token.quote == Some('\'') {
            "character"
        } else {
            "text"
        };
        return Ok(Node::new("RattlePattern")
            .with("mode", mode)
            .with("name", token.value));
    }
    if p.kind(0) == crate::formal::lexer::TokenType::Number {
        let name = p.next_value()?;
        integer_pattern(&name)?;
        return Ok(Node::new("RattlePattern")
            .with("mode", "number")
            .with("name", name));
    }
    let mut name = p.expect_name()?;
    while p.accept("::") {
        name.push_str("::");
        name.push_str(&p.expect_name()?);
    }
    if p.accept("(") {
        return pattern_list(p, depth, "variant", ")", Some(name));
    }
    if p.accept("{") {
        return pattern_list(p, depth, "record", "}", Some(name));
    }
    Ok(Node::new("RattlePattern")
        .with("mode", "name")
        .with("name", name))
}

fn range_bound(bound: &Node) -> Result<(), GrammarError> {
    match bound.str("mode") {
        Some("name" | "number" | "character") => Ok(()),
        Some("byte") if bound.node("value").and_then(|b| b.flag("single")) == Some(true) => Ok(()),
        _ => Err(invalid("expected range bound")),
    }
}

fn range_pattern(p: &mut Parser, depth: usize) -> Result<Node, GrammarError> {
    use crate::formal::lexer::TokenType;
    let operator =
        |p: &Parser| p.kind(0) == TokenType::Symbol && matches!(p.value(0), ".." | "..=");
    let lower = if operator(p) {
        None
    } else {
        let item = simple_pattern(p, depth)?;
        if !operator(p) {
            return Ok(item);
        }
        range_bound(&item)?;
        Some(item)
    };
    let op = p.next_value()?;
    p.skip_newlines();
    let open = op == ".."
        && !matches!(p.kind(0), TokenType::Text | TokenType::Bytes)
        && matches!(p.value(0), "," | "]" | "}" | ")" | "|" | "=>" | "if" | "@");
    if open {
        let Some(mut item) = lower else {
            return Ok(Node::new("RattlePattern").with("mode", "rest"));
        };
        if item.str("mode") == Some("number") {
            item.set("mode", "from");
            return Ok(item);
        }
        return Ok(Node::new("RattlePattern")
            .with("mode", "range")
            .with("operator", op)
            .with("lower", item));
    }
    let upper = simple_pattern(p, depth)?;
    range_bound(&upper)?;
    Ok(Node::new("RattlePattern")
        .with("mode", "range")
        .with("operator", op)
        .with_opt("lower", lower)
        .with("upper", upper))
}

fn range_pattern_text(pattern: &Node) -> Result<String, GrammarError> {
    let op = pattern.str("operator").unwrap_or_default();
    let lower = pattern.node("lower");
    let upper = pattern.node("upper");
    if !matches!(op, ".." | "..=") || upper.is_none() && (lower.is_none() || op == "..=") {
        return Err(invalid("invalid range pattern"));
    }
    let text = |bound: &Node| {
        range_bound(bound)?;
        pattern_text(bound)
    };
    let start = lower.map(text).transpose()?.unwrap_or_default();
    let end = upper.map(text).transpose()?.unwrap_or_default();
    Ok(format!("{start}{op}{end}"))
}

fn single_pattern(p: &mut Parser, depth: usize) -> Result<Node, GrammarError> {
    if depth >= 64 {
        return Err(invalid("pattern nesting limit"));
    }
    if p.is("ref") || p.is("mut") || p.is("&") {
        return Ok(Node::new("RattlePattern")
            .with("mode", p.next_value()?)
            .with("patterns", vec![single_pattern(p, depth + 1)?]));
    }
    let first = range_pattern(p, depth)?;
    if !p.accept("@") {
        return Ok(first);
    }
    if first.str("mode") != Some("name") {
        return Err(invalid("expected pattern binding"));
    }
    Ok(Node::new("RattlePattern")
        .with("mode", "bind")
        .with("name", first.str("name").unwrap_or_default())
        .with("patterns", vec![single_pattern(p, depth + 1)?]))
}

pub(crate) fn read_pattern(p: &mut Parser, depth: usize) -> Result<Node, GrammarError> {
    let first = single_pattern(p, depth)?;
    p.skip_newlines();
    if !p.is("|") {
        return Ok(first);
    }
    let mut patterns = vec![first];
    while p.accept("|") {
        p.skip_newlines();
        patterns.push(single_pattern(p, depth)?);
        p.skip_newlines();
    }
    Ok(Node::new("RattlePattern")
        .with("mode", "or")
        .with("patterns", patterns))
}

fn pattern_name(name: &str) -> Result<&str, GrammarError> {
    for segment in name.split("::") {
        identifier(segment)?;
    }
    Ok(name)
}

pub(crate) fn pattern_text(pattern: &Node) -> Result<String, GrammarError> {
    if !pattern.is("RattlePattern") {
        return Err(invalid("expected pattern"));
    }
    let mode = pattern.str("mode").unwrap_or_default();
    let name = pattern.str("name").unwrap_or_default();
    let children = pattern
        .nodes("patterns")
        .into_iter()
        .map(pattern_text)
        .collect::<Result<Vec<_>, _>>()?;
    let items = children.join(", ");
    Ok(match mode {
        "or" => children.join(" | "),
        "rest" => "..".to_owned(),
        "range" => range_pattern_text(pattern)?,
        "byte" => crate::formal::dialects::rust::byte_literal(
            pattern
                .node("value")
                .ok_or_else(|| invalid("expected byte pattern"))?,
        )?,
        "slice" => format!("[{items}]"),
        "tuple" if children.len() == 1 => format!("({items},)"),
        "tuple" | "group" => format!("({items})"),
        "variant" => format!("{}({items})", pattern_name(name)?),
        "record" => format!("{} {{ {items} }}", pattern_name(name)?),
        "field" => format!("{}: {items}", pattern_name(name)?),
        "name" => pattern_name(name)?.to_owned(),
        "character" => character_text(name)?,
        "text" => format!("\"{}\"", crate::formal::quotes::escape_quoted(name, "rust")),
        "number" => integer_pattern(name)?.to_owned(),
        "from" => format!("{}..", integer_pattern(name)?),
        "bind" => format!("{} @ {items}", pattern_name(name)?),
        "&" => format!("&{items}"),
        "ref" | "mut" => format!("{mode} {items}"),
        _ => return Err(invalid("unknown pattern")),
    })
}
