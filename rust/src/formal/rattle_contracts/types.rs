//! Shared types for fields, generic routines, traits and implementations.
use super::{GrammarError, Node, Token, identifier, invalid, token};
use std::collections::HashSet;
use std::fmt::Write;

fn type_list(
    tokens: &[Token<'_>],
    pos: &mut usize,
    mut read: impl FnMut(&mut usize) -> Result<Node, GrammarError>,
) -> Result<Vec<Node>, GrammarError> {
    let mut items = Vec::new();
    if token(tokens, *pos) != "<" {
        return Ok(items);
    }
    *pos += 1;
    loop {
        items.push(read(pos)?);
        let delimiter = token(tokens, *pos);
        *pos += 1;
        match delimiter {
            ">" => return Ok(items),
            "," if token(tokens, *pos) == ">" => {
                *pos += 1;
                return Ok(items);
            }
            "," => (),
            _ => return Err(invalid("expected comma or closing angle bracket")),
        }
    }
}

// Keep pinning distinct from mutability for types, receivers and borrows.
pub(super) fn borrow_mode(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<&'static str, GrammarError> {
    *pos += 1; // &
    read_mode(tokens, pos)
}

fn read_mode(tokens: &[Token<'_>], pos: &mut usize) -> Result<&'static str, GrammarError> {
    match token(tokens, *pos) {
        "pin" => {
            *pos += 2;
            match token(tokens, *pos - 1) {
                "mut" => Ok("&pin mut"),
                "const" => Ok("&pin const"),
                _ => Err(invalid("expected pin mut or pin const")),
            }
        }
        "mut" => {
            *pos += 1;
            Ok("&mut")
        }
        _ => Ok("&"),
    }
}

pub(super) fn borrow_prefix(mode: &str) -> Result<&'static str, GrammarError> {
    match mode {
        "&" => Ok("&"),
        "&mut" => Ok("&mut "),
        "&pin mut" => Ok("&pin mut "),
        "&pin const" => Ok("&pin const "),
        _ => Err(invalid("unknown borrow mode")),
    }
}

fn lifetime(tokens: &[Token<'_>], pos: &mut usize) -> Result<Node, GrammarError> {
    let name = identifier(token(tokens, *pos + 1))?;
    *pos += 2;
    Ok(Node::new("RattleLifetime").with("name", name))
}

fn tuple_type(tokens: &[Token<'_>], pos: &mut usize, depth: usize) -> Result<Node, GrammarError> {
    *pos += 1;
    let mut elements = Vec::new();
    while token(tokens, *pos) != ")" {
        let element = read_type(tokens, pos, depth + 1)?;
        if token(tokens, *pos) == ")" && elements.is_empty() {
            *pos += 1;
            return Ok(element);
        }
        elements.push(element);
        match token(tokens, *pos) {
            ")" => break,
            "," => *pos += 1,
            _ => return Err(invalid("expected comma in tuple type")),
        }
    }
    *pos += 1;
    Ok(Node::new("RattleTupleType").with("elements", elements))
}

fn callable_name(name: &str) -> bool {
    name == "fn" || matches!(name.rsplit("::").next(), Some("Fn" | "FnMut" | "FnOnce"))
}

fn callable_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    name: String,
    depth: usize,
) -> Result<Node, GrammarError> {
    *pos += 1;
    let mut args = Vec::new();
    while token(tokens, *pos) != ")" {
        args.push(read_type(tokens, pos, depth)?);
        if token(tokens, *pos) != ")" {
            super::expect(tokens, pos, ",")?;
        }
    }
    *pos += 1;
    let mut ty = Node::new("RattleCallableType")
        .with("name", name)
        .with("arguments", args);
    if token(tokens, *pos) == "-" {
        *pos += 1;
        super::expect(tokens, pos, ">")?;
        ty.set("result", read_type(tokens, pos, depth)?);
    }
    Ok(ty)
}

fn projected_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    *pos += 1;
    let receiver = read_type(tokens, pos, depth)?;
    let trait_type = if token(tokens, *pos) == "as" {
        *pos += 1;
        let ty = read_type(tokens, pos, depth)?;
        if !ty.is("RattleNamedType") {
            return Err(invalid("expected trait name"));
        }
        Some(ty)
    } else {
        None
    };
    for word in [">", ":", ":"] {
        super::expect(tokens, pos, word)?;
    }
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    Ok(Node::new("RattleProjectedType")
        .with("receiver", receiver)
        .with_opt("traitType", trait_type)
        .with("name", name))
}

pub(super) fn read_type(
    tokens: &[Token<'_>],
    pos: &mut usize,
    depth: usize,
) -> Result<Node, GrammarError> {
    if depth >= 64 {
        return Err(invalid("type nesting limit"));
    }
    if token(tokens, *pos) == "<" {
        return projected_type(tokens, pos, depth + 1);
    }
    if token(tokens, *pos) == "&" {
        *pos += 1;
        let region = if token(tokens, *pos) == "'" {
            Some(lifetime(tokens, pos)?)
        } else {
            None
        };
        let mode = read_mode(tokens, pos)?;
        return Ok(Node::new("RattleReferenceType")
            .with_opt("lifetime", region)
            .with("mode", mode)
            .with("element", read_type(tokens, pos, depth + 1)?));
    }
    if token(tokens, *pos) == "(" {
        return tuple_type(tokens, pos, depth);
    }
    if token(tokens, *pos) == "[" {
        *pos += 1;
        let element = read_type(tokens, pos, depth + 1)?;
        if token(tokens, *pos) == "]" {
            *pos += 1;
            return Ok(Node::new("RattleSliceType").with("element", element));
        }
        let size = token(tokens, *pos + 1);
        if token(tokens, *pos) != ";"
            || size.is_empty()
            || !size.bytes().all(|b| b.is_ascii_digit())
            || token(tokens, *pos + 2) != "]"
        {
            return Err(invalid("expected fixed array length"));
        }
        *pos += 3;
        return Ok(Node::new("RattleArrayType")
            .with("element", element)
            .with("size", size));
    }
    let mode = token(tokens, *pos);
    if matches!(mode, "dyn" | "impl") {
        *pos += 1;
        return Ok(Node::new("RattleBoundedType")
            .with("mode", mode)
            .with("bounds", bound_list(tokens, pos, depth + 1)?));
    }
    let name = qualified_name(tokens, pos)?;
    if callable_name(&name) && token(tokens, *pos) == "(" {
        return callable_type(tokens, pos, name, depth + 1);
    }
    if name == "fn" {
        return Err(invalid("expected function parameter list"));
    }
    let arguments = type_list(tokens, pos, |i| {
        if token(tokens, *i) == "'" {
            return lifetime(tokens, i);
        }
        if token(tokens, *i + 1) == ":" && token(tokens, *i + 2) != ":" {
            let name = identifier(token(tokens, *i))?;
            *i += 2;
            return Ok(Node::new("RattleTypeConstraint")
                .with("name", name)
                .with("bounds", bound_list(tokens, i, depth + 1)?));
        }
        if token(tokens, *i + 1) != "=" {
            return read_type(tokens, i, depth + 1);
        }
        let name = identifier(token(tokens, *i))?;
        *i += 2;
        Ok(Node::new("RattleTypeBinding")
            .with("name", name)
            .with("value", read_type(tokens, i, depth + 1)?))
    })?;
    Ok(Node::new("RattleNamedType")
        .with("name", name)
        .with("arguments", arguments))
}

pub(super) fn qualified_name(
    tokens: &[Token<'_>],
    pos: &mut usize,
) -> Result<String, GrammarError> {
    let mut name = identifier(token(tokens, *pos))?.to_owned();
    *pos += 1;
    while token(tokens, *pos) == ":" && token(tokens, *pos + 1) == ":" {
        name.push_str("::");
        name.push_str(identifier(token(tokens, *pos + 2))?);
        *pos += 3;
    }
    Ok(name)
}

fn lifetime_text(node: &Node) -> Result<String, GrammarError> {
    if !node.is("RattleLifetime") {
        return Err(invalid("expected lifetime"));
    }
    Ok(format!(
        "'{}",
        identifier(node.str("name").unwrap_or_default())?
    ))
}

pub(crate) fn type_text(node: &Node) -> Result<String, GrammarError> {
    match node.kind.as_str() {
        "RattleLifetime" => lifetime_text(node),
        "RattleCallableType" => {
            let name = node
                .str("name")
                .filter(|s| callable_name(s))
                .ok_or_else(|| invalid("expected callable type"))?;
            let arguments = node
                .nodes("arguments")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?
                .join(", ");
            let mut output = format!("{name}({arguments})");
            if let Some(result) = node.node("result") {
                output.push_str(" -> ");
                output.push_str(&type_text(result)?);
            }
            Ok(output)
        }
        "RattleBoundedType" => {
            let mode = node.str("mode").unwrap_or_default();
            let bounds = bound_texts(node)?;
            if !matches!(mode, "dyn" | "impl") || bounds.is_empty() {
                return Err(invalid("expected type bounds"));
            }
            Ok(format!("{mode} {}", bounds.join(" + ")))
        }
        "RattleTupleType" => {
            let elements = node
                .nodes("elements")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?;
            let comma = if elements.len() == 1 { "," } else { "" };
            Ok(format!("({}{comma})", elements.join(", ")))
        }
        "RattleArrayType" | "RattleSliceType" | "RattleReferenceType" => {
            let element = type_text(
                node.node("element")
                    .ok_or_else(|| invalid("missing element type"))?,
            )?;
            Ok(match node.kind.as_str() {
                "RattleReferenceType" => {
                    let prefix = borrow_prefix(node.str("mode").unwrap_or_default())?;
                    if let Some(region) = node.node("lifetime") {
                        format!("&{} {}{element}", lifetime_text(region)?, &prefix[1..])
                    } else {
                        format!("{prefix}{element}")
                    }
                }
                "RattleSliceType" => format!("[{element}]"),
                _ => format!("[{element}; {}]", node.str("size").unwrap_or_default()),
            })
        }
        "RattleTypeConstraint" => {
            let name = identifier(node.str("name").unwrap_or_default())?;
            Ok(format!("{name}{}", write_bounds(node)?))
        }
        "RattleProjectedType" => {
            let name = identifier(node.str("name").unwrap_or_default())?;
            let receiver = type_text(
                node.node("receiver")
                    .ok_or_else(|| invalid("missing projected type"))?,
            )?;
            let qualifier = match node.node("traitType") {
                Some(ty) => format!(" as {}", type_text(ty)?),
                None => String::new(),
            };
            Ok(format!("<{receiver}{qualifier}>::{name}"))
        }
        "RattleTypeBinding" => {
            let name = node
                .str("name")
                .ok_or_else(|| invalid("missing associated type"))?;
            let value = type_text(
                node.node("value")
                    .ok_or_else(|| invalid("missing associated type value"))?,
            )?;
            Ok(format!("{name} = {value}"))
        }
        "RattleNamedType" => {
            let args = node
                .nodes("arguments")
                .into_iter()
                .map(type_text)
                .collect::<Result<Vec<_>, _>>()?;
            let name = node.str("name").unwrap_or_default();
            Ok(if args.is_empty() {
                name.to_owned()
            } else {
                format!("{name}<{}>", args.join(", "))
            })
        }
        _ => Err(invalid("unexpected field type")),
    }
}

pub(super) fn read_bounds(
    tokens: &[Token<'_>],
    i: &mut usize,
    parameter: &mut Node,
) -> Result<(), GrammarError> {
    if token(tokens, *i) == ":" {
        *i += 1;
        parameter.set("bounds", bound_list(tokens, i, 0)?);
    }
    Ok(())
}

fn is_trait(ty: &Node) -> bool {
    ty.is("RattleNamedType") || ty.is("RattleCallableType") && ty.str("name") != Some("fn")
}

fn bound_list(
    tokens: &[Token<'_>],
    i: &mut usize,
    depth: usize,
) -> Result<Vec<Node>, GrammarError> {
    let mut bounds = Vec::new();
    loop {
        if token(tokens, *i) == "'" {
            bounds.push(lifetime(tokens, i)?);
        } else {
            let mode = if token(tokens, *i) == "?" {
                *i += 1;
                "relaxed"
            } else {
                "required"
            };
            let lifetimes = if token(tokens, *i) == "for" {
                *i += 1;
                let regions = type_list(tokens, i, |pos| lifetime(tokens, pos))?;
                if regions.is_empty() {
                    return Err(invalid("expected lifetime parameters"));
                }
                Some(regions)
            } else {
                None
            };
            let ty = read_type(tokens, i, depth)?;
            if !is_trait(&ty) {
                return Err(invalid("expected trait name"));
            }
            bounds.push(
                Node::new("RattleTraitBound")
                    .with("mode", mode)
                    .with_opt("lifetimes", lifetimes)
                    .with("traitType", ty),
            );
        }
        if token(tokens, *i) != "+" {
            break;
        }
        *i += 1;
    }
    Ok(bounds)
}

pub(super) fn type_parameters(
    tokens: &[Token<'_>],
    index: &mut usize,
) -> Result<Vec<Node>, GrammarError> {
    let mut seen = HashSet::new();
    type_list(tokens, index, |i| {
        let region = token(tokens, *i) == "'";
        let mut parameter = if region {
            lifetime(tokens, i)?
        } else {
            let name = identifier(token(tokens, *i))?;
            *i += 1;
            Node::new("RattleTypeParameter").with("name", name)
        };
        if !seen.insert((region, token(tokens, *i - 1))) {
            return Err(invalid("duplicate type parameter"));
        }
        read_bounds(tokens, i, &mut parameter)?;
        if !region && token(tokens, *i) == "=" {
            *i += 1;
            parameter.set("defaultType", read_type(tokens, i, 0)?);
        }
        Ok(parameter)
    })
}

fn write_bound(bound: &Node) -> Result<String, GrammarError> {
    if bound.is("RattleLifetime") {
        return lifetime_text(bound);
    }
    let ty = bound
        .node("traitType")
        .filter(|t| is_trait(t))
        .ok_or_else(|| invalid("expected trait bound"))?;
    let prefix = match (bound.kind.as_str(), bound.str("mode")) {
        ("RattleTraitBound", Some("relaxed")) => "?",
        ("RattleTraitBound", Some("required")) => "",
        _ => return Err(invalid("expected trait bound")),
    };
    let regions = bound
        .nodes("lifetimes")
        .into_iter()
        .map(lifetime_text)
        .collect::<Result<Vec<_>, _>>()?;
    let binder = if regions.is_empty() {
        String::new()
    } else {
        format!("for<{}> ", regions.join(", "))
    };
    Ok(format!("{prefix}{binder}{}", type_text(ty)?))
}

fn bound_texts(node: &Node) -> Result<Vec<String>, GrammarError> {
    node.nodes("bounds").into_iter().map(write_bound).collect()
}

pub(super) fn write_bounds(node: &Node) -> Result<String, GrammarError> {
    let bounds = bound_texts(node)?;
    Ok(if bounds.is_empty() {
        String::new()
    } else {
        format!(": {}", bounds.join(" + "))
    })
}

pub(super) fn read_where(
    tokens: &[Token<'_>],
    pos: &mut usize,
    node: &mut Node,
) -> Result<(), GrammarError> {
    if token(tokens, *pos) != "where" {
        return Ok(());
    }
    *pos += 1;
    let mut predicates = Vec::new();
    loop {
        let subject = if token(tokens, *pos) == "'" {
            lifetime(tokens, pos)?
        } else {
            read_type(tokens, pos, 0)?
        };
        super::expect(tokens, pos, ":")?;
        predicates.push(
            Node::new("RattlePredicate")
                .with("subject", subject)
                .with("bounds", bound_list(tokens, pos, 0)?),
        );
        if token(tokens, *pos) != "," {
            break;
        }
        *pos += 1;
        if matches!(token(tokens, *pos), "{" | ";") || super::is_clause(tokens, *pos) {
            break;
        }
    }
    node.set("predicates", predicates);
    Ok(())
}

pub(super) fn write_where(
    node: &Node,
    indent: &str,
    terminated: bool,
    output: &mut String,
) -> Result<(), GrammarError> {
    let predicates = node.nodes("predicates");
    if !predicates.is_empty() {
        write!(output, "\n{indent}where").unwrap();
        for (index, predicate) in predicates.iter().enumerate() {
            if !predicate.is("RattlePredicate") || predicate.nodes("bounds").is_empty() {
                return Err(invalid("expected where predicate"));
            }
            let subject = predicate
                .node("subject")
                .ok_or_else(|| invalid("missing where subject"))?;
            write!(
                output,
                "\n{indent}    {}{}",
                type_text(subject)?,
                write_bounds(predicate)?
            )
            .unwrap();
            if !terminated || index + 1 < predicates.len() {
                output.push(',');
            }
        }
    }
    Ok(())
}

pub(super) fn write_parameters(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    let key = if node.is("RattleMethod") || node.is("RattleRoutine") {
        "typeParameters"
    } else {
        "parameters"
    };
    let mut params = Vec::new();
    for param in node.nodes(key) {
        let name = if param.is("RattleLifetime") {
            lifetime_text(param)?
        } else {
            param.str("name").unwrap_or_default().to_owned()
        };
        let mut output = format!("{name}{}", write_bounds(param)?);
        if let Some(default) = param.node("defaultType") {
            write!(output, " = {}", type_text(default)?).unwrap();
        }
        params.push(output);
    }
    if !params.is_empty() {
        write!(output, "<{}>", params.join(", ")).unwrap();
    }
    Ok(())
}

// Interpret compound lexer symbols as type punctuation only between
// type delimiters in a turbofish or closure signature.
fn type_tokens<'a>(
    p: &'a crate::formal::parser::Parser,
    end: &str,
) -> Result<(Vec<Token<'a>>, usize), GrammarError> {
    use crate::formal::lexer::TokenType;
    let mut tokens = Vec::new();
    let mut width = 0;
    let mut depth = 0i32;
    while depth > 0
        || match end {
            ">" => tokens.is_empty(),
            "cast" => !matches!(
                p.peek(width).value.as_str(),
                ";" | "," | ")" | "]" | "}" | "{" | "as" | "==" | "!="
            ),
            _ => !p.is_at(end, width),
        }
    {
        let token = p.peek(width);
        width += 1;
        match token.kind {
            TokenType::Newline => continue,
            TokenType::Name | TokenType::Symbol | TokenType::Number => (),
            _ => return Err(invalid("expected type argument")),
        }
        let word = token.value.as_str();
        depth += match word {
            "<" | "(" | "[" => 1,
            ">" | ")" | "]" => -1,
            ">>" => -2,
            _ => 0,
        };
        let push = |word| Token {
            word,
            start: 0,
            end: 0,
            leading: Vec::new(),
        };
        if matches!(word, "::" | ">>" | "&&" | "->") {
            tokens.push(push(&word[..1]));
            tokens.push(push(&word[1..]));
        } else {
            tokens.push(push(word));
        }
    }
    Ok((tokens, width))
}

pub(crate) fn projected_value(p: &mut crate::formal::parser::Parser) -> Result<Node, GrammarError> {
    let (mut tokens, width) = type_tokens(p, "::")?;
    for word in [":", ":", p.peek(width + 1).value.as_str()] {
        tokens.push(Token {
            word,
            start: 0,
            end: 0,
            leading: Vec::new(),
        });
    }
    let mut pos = 0;
    let projection = read_type(&tokens, &mut pos, 0)?;
    if !projection.is("RattleProjectedType") || pos != tokens.len() {
        return Err(invalid("expected qualified value"));
    }
    p.position += width;
    p.expect("::")?;
    p.expect_name()?;
    let mut members = Vec::new();
    while p.accept("::") {
        members.push(p.expect_name()?);
    }
    let mut value = Node::new("RattleQualifiedValue")
        .with("projection", projection)
        .with("members", members);
    if p.accept("(") {
        value.set("arguments", p.element_list(")")?);
    }
    Ok(value)
}

pub(crate) fn call_types(p: &mut crate::formal::parser::Parser) -> Result<Vec<Node>, GrammarError> {
    p.expect("::")?;
    let (tokens, width) = type_tokens(p, ">")?;
    let mut pos = 0;
    let types = type_list(&tokens, &mut pos, |i| read_type(&tokens, i, 0))?;
    if types.is_empty() || pos != tokens.len() {
        return Err(invalid("expected call type arguments"));
    }
    p.position += width;
    Ok(types)
}

pub(crate) fn closure_write(word: &str) -> bool {
    matches!(
        word,
        "=" | "+=" | "-=" | "*=" | "/=" | "%=" | "&=" | "|=" | "^=" | "<<=" | ">>="
    )
}

pub(crate) fn closure_parameters(
    p: &mut crate::formal::parser::Parser,
) -> Result<Vec<Node>, GrammarError> {
    let mut parameters = Vec::new();
    if p.accept("||") {
        return Ok(parameters);
    }
    p.expect("|")?;
    let (tokens, width) = type_tokens(p, "|")?;
    let mut pos = 0;
    while pos < tokens.len() {
        let mutable = token(&tokens, pos) == "mut";
        pos += usize::from(mutable);
        let name = identifier(token(&tokens, pos))?;
        pos += 1;
        let mut parameter = Node::new("RattleClosureParameter")
            .with("name", name)
            .with("mutable", mutable);
        if token(&tokens, pos) == ":" {
            pos += 1;
            parameter.set("annotation", read_type(&tokens, &mut pos, 0)?);
        }
        parameters.push(parameter);
        if pos < tokens.len() {
            super::expect(&tokens, &mut pos, ",")?;
        }
    }
    p.position += width + 1;
    Ok(parameters)
}

pub(crate) fn type_annotation(
    p: &mut crate::formal::parser::Parser,
    end: &str,
) -> Result<Node, GrammarError> {
    let (tokens, width) = type_tokens(p, end)?;
    let mut pos = 0;
    let result = read_type(&tokens, &mut pos, 0)?;
    if pos != tokens.len() {
        return Err(invalid("expected a single type annotation"));
    }
    p.position += width;
    Ok(result)
}
