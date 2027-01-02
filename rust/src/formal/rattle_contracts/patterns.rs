use super::{
    GrammarError, Node, call_types, identifier, invalid, type_text, types::character_text,
};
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
        if mode == "record"
            && (p.kind(0) == crate::formal::lexer::TokenType::Name
                || (p.kind(0) == crate::formal::lexer::TokenType::Number
                    && super::tuple_index(p.value(0))))
            && p.is_at(":", 1)
        {
            let name = p.next_value()?;
            p.expect(":")?;
            p.skip_newlines();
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
    let digits = name.strip_prefix('-').unwrap_or(name);
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return Err(invalid("expected integer pattern"));
    }
    Ok(name)
}

fn simple_pattern(p: &mut Parser, depth: usize) -> Result<Node, GrammarError> {
    if p.kind(0) == crate::formal::lexer::TokenType::MacroTree {
        let invocation = super::macro_invocation(&p.next_value()?)?;
        return Ok(Node::new("RattlePattern")
            .with("mode", "macro")
            .with("value", invocation));
    }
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
    if p.kind(0) == crate::formal::lexer::TokenType::Number
        || (p.is("-") && p.kind(1) == crate::formal::lexer::TokenType::Number)
    {
        let sign = if p.accept("-") { "-" } else { "" };
        let name = format!("{sign}{}", p.next_value()?);
        integer_pattern(&name)?;
        return Ok(Node::new("RattlePattern")
            .with("mode", "number")
            .with("name", name));
    }
    let root = if p.accept("::") { "::" } else { "" };
    let mut name = format!("{root}{}", p.expect_name()?);
    while p.is("::") && p.kind(1) == crate::formal::lexer::TokenType::Name {
        p.position += 1;
        name.push_str("::");
        name.push_str(&p.expect_name()?);
    }
    let mut suffix: Vec<Node> = Vec::new();
    while p.is("::") {
        if p.is_at("<", 1) || p.is_at("<<", 1) {
            if suffix
                .last()
                .is_some_and(|item| item.is("RattlePatternTypes"))
            {
                return Err(invalid("expected pattern member"));
            }
            suffix.push(Node::new("RattlePatternTypes").with("types", call_types(p)?));
        } else {
            p.position += 1;
            suffix.push(Node::new("RattlePatternMember").with("name", p.expect_name()?));
        }
    }
    let mut result = if p.accept("(") {
        pattern_list(p, depth, "variant", ")", Some(name))?
    } else if p.accept("{") {
        pattern_list(p, depth, "record", "}", Some(name))?
    } else {
        Node::new("RattlePattern")
            .with("mode", if suffix.is_empty() { "name" } else { "path" })
            .with("name", name)
    };
    if !suffix.is_empty() {
        result.set("suffix", suffix);
    }
    Ok(result)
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
    if p.is("ref")
        || p.is("mut")
        || p.is("&")
        || (p.is("pin") && p.kind(1) == crate::formal::lexer::TokenType::Name)
    {
        let mut mode = p.next_value()?;
        if mode == "pin" && p.accept("const") {
            mode.push_str(" const");
        }
        return Ok(Node::new("RattlePattern")
            .with("mode", mode)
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
    for segment in name.strip_prefix("::").unwrap_or(name).split("::") {
        identifier(segment)?;
    }
    Ok(name)
}

fn pattern_path(pattern: &Node, name: &str) -> Result<String, GrammarError> {
    let mut path = pattern_name(name)?.to_owned();
    for segment in pattern.nodes("suffix") {
        path.push_str("::");
        if segment.is("RattlePatternTypes") {
            let types = segment
                .nodes("types")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?;
            path.push_str(&format!("<{}>", types.join(", ")));
        } else {
            path.push_str(pattern_name(segment.str("name").unwrap_or_default())?);
        }
    }
    Ok(path)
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
        "macro" => super::macro_text(
            pattern
                .node("value")
                .ok_or_else(|| invalid("expected macro pattern"))?,
        )?,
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
        "path" => pattern_path(pattern, name)?,
        "variant" => format!("{}({items})", pattern_path(pattern, name)?),
        "record" => format!("{} {{ {items} }}", pattern_path(pattern, name)?),
        "field" if super::tuple_index(name) => format!("{name}: {items}"),
        "field" => format!("{}: {items}", pattern_name(name)?),
        "name" => pattern_name(name)?.to_owned(),
        "character" => character_text(name)?,
        "text" => format!("\"{}\"", crate::formal::quotes::escape_quoted(name, "rust")),
        "number" => integer_pattern(name)?.to_owned(),
        "from" => format!("{}..", integer_pattern(name)?),
        "bind" => format!("{} @ {items}", pattern_name(name)?),
        "&" => format!("&{items}"),
        "ref" | "mut" | "pin" | "pin const" => format!("{mode} {items}"),
        _ => return Err(invalid("unknown pattern")),
    })
}
