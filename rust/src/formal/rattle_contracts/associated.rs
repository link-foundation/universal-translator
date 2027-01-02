//! Trait declarations and implementations with associated ghost definitions.
use super::places::{Permissions, integer, local_permissions, permissions, writable_place};
use super::types::{method_types, read_bounds, read_where, write_bounds, write_where};
use super::{
    GrammarError, Node, Token, after_attributes, attach_leading, borrow_mode, borrow_prefix,
    braced_term, conditions, expect, identifier, invalid, proposition, qualified_name, read_type,
    token, top_level, type_parameters, type_text, write_conditions, write_indented_comments,
    write_parameters,
};
use std::collections::{HashMap, HashSet};
use std::fmt::Write;

fn initializers(code: &str, scope: &HashSet<&str>) -> Result<Vec<Node>, GrammarError> {
    let tokens = top_level(code, false)?;
    let mut fields = Vec::new();
    let mut names = HashSet::new();
    let mut pos = 0;
    while pos < tokens.len() {
        let name = identifier(tokens[pos].word)?;
        if !names.insert(name) {
            return Err(invalid("duplicate initializer"));
        }
        pos += 1;
        let mut field = Node::new("RattleInitializer").with("name", name);
        attach_leading(&mut field, &tokens[pos - 1]);
        if token(&tokens, pos) != ":" {
            if !scope.contains(name) {
                return Err(invalid("unknown shorthand initializer"));
            }
            field.set("shorthand", true);
            field.set("value", name);
        } else {
            pos += 1;
            let start = pos;
            let expression = method_value(&tokens, &mut pos, scope, 0)?;
            let value = token(&tokens, start);
            if pos == start + 1 && (scope.contains(value) || integer(value)) {
                field.set("value", value);
            } else {
                field.set("expression", expression);
            }
        }
        fields.push(field);
        if pos < tokens.len() {
            expect(&tokens, &mut pos, ",")?;
        }
    }
    Ok(fields)
}

fn register_parameter(names: &mut HashSet<String>, pattern: &Node) -> Result<(), GrammarError> {
    if pattern.str("mode") == Some("name") {
        let name = pattern.str("name").unwrap_or_default();
        if name == "self" || (name != "_" && !names.insert(name.to_owned())) {
            return Err(invalid("invalid method parameter"));
        }
    }
    for child in pattern.nodes("patterns") {
        register_parameter(names, child)?;
    }
    Ok(())
}

fn method_inputs(
    code: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    method: &mut Node,
) -> Result<(), GrammarError> {
    let receiver = match token(tokens, *pos) {
        mode @ ("mut" | "pin") if token(tokens, *pos + 1) == "self" => {
            *pos += 2;
            format!("{mode} self")
        }
        "self" => {
            *pos += 1;
            "self".to_owned()
        }
        "&" => {
            let ty = read_type(tokens, pos, 0)?;
            if !ty.node("element").is_some_and(|inner| {
                inner.is("RattleNamedType")
                    && inner.str("name") == Some("self")
                    && inner.nodes("arguments").is_empty()
            }) {
                return Err(invalid("expected self"));
            }
            type_text(&ty)?
        }
        _ => String::new(),
    };
    if matches!(receiver.as_str(), "self" | "mut self") && token(tokens, *pos) == ":" {
        *pos += 1;
        method.set("receiverType", read_type(tokens, pos, 0)?);
    }
    let mut parameters = Vec::new();
    let mut names = HashSet::new();
    while token(tokens, *pos) != ")" {
        if !receiver.is_empty() || !parameters.is_empty() {
            expect(tokens, pos, ",")?;
            if token(tokens, *pos) == ")" {
                break;
            }
        }
        let attrs = super::member_attributes(code, tokens, pos)?;
        let mutable = token(tokens, *pos) == "mut";
        if mutable {
            *pos += 1;
        }
        let pattern = super::types::closure_pattern(tokens, pos, 0)?;
        register_parameter(&mut names, &pattern)?;
        expect(tokens, pos, ":")?;
        let mut parameter =
            Node::new("RattleParameter").with("fieldType", read_type(tokens, pos, 0)?);
        if pattern.str("mode") == Some("name") {
            parameter.set("name", pattern.str("name").unwrap_or_default());
        } else {
            parameter.set("pattern", pattern);
        }
        if mutable {
            parameter.set("mutable", true);
        }
        parameters.push(super::with_attributes(parameter, attrs));
    }
    method.set("receiver", receiver);
    method.set("parameters", parameters);
    Ok(())
}

fn call_arguments(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Vec<Node>, GrammarError> {
    expect(tokens, pos, "(")?;
    method_values(tokens, pos, scope, depth, ")")
}

fn method_values(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
    end: &str,
) -> Result<Vec<Node>, GrammarError> {
    let mut args = Vec::new();
    while token(tokens, *pos) != end {
        args.push(method_value(tokens, pos, scope, depth)?);
        if token(tokens, *pos) != end {
            expect(tokens, pos, ",")?;
        }
    }
    *pos += 1;
    Ok(args)
}

// Parse postfix operations in execution order. Keep integer text lossless.
type Operation = (usize, &'static str, &'static str);

fn operations() -> impl Iterator<Item = Operation> {
    use crate::formal::numbers::{BINARY_LEVELS, RUST_BIT_LEVELS};
    BINARY_LEVELS[..4]
        .iter()
        .chain(&RUST_BIT_LEVELS)
        .chain(&BINARY_LEVELS[4..])
        .enumerate()
        .flat_map(|(level, ops)| {
            ops.iter()
                .map(move |&(name, symbols)| (if level == 3 { 2 } else { level }, name, symbols[0]))
        })
}

// A shift assignment must stay intact when parsing the left-hand place.
fn shift_assignment(tokens: &[Token<'_>], pos: usize) -> bool {
    matches!(tokens.get(pos..pos + 3), Some([first, second, last])
        if matches!(first.word, "<" | ">")
            && first.word == second.word
            && first.end == second.start
            && last.word == "="
            && second.end == last.start)
}

fn infix(tokens: &[Token<'_>], pos: usize) -> Option<Operation> {
    if shift_assignment(tokens, pos) {
        return None;
    }
    let current = tokens.get(pos)?;
    if let Some(next) = tokens.get(pos + 1)
        && current.end == next.start
    {
        if let Some(op) =
            operations().find(|(_, _, symbol)| symbol.strip_prefix(current.word) == Some(next.word))
        {
            return Some(op);
        }
        if next.word == "=" {
            return None;
        }
    }
    operations().find(|(_, _, symbol)| *symbol == current.word)
}

fn add_bindings<'a>(scope: &mut HashSet<&'a str>, binding: &'a Node) {
    if !matches!(binding.str("mode"), Some("record" | "variant"))
        && let Some(name) = binding.str("name").filter(|name| *name != "_")
    {
        scope.insert(name);
    }
    for child in binding.nodes("patterns") {
        add_bindings(scope, child);
    }
}

pub(super) fn method_value(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Node, GrammarError> {
    if matches!(token(tokens, *pos), "|" | "move") {
        if depth > 64 {
            return Err(invalid("method nesting limit"));
        }
        let capture = token(tokens, *pos) == "move";
        *pos += usize::from(capture);
        expect(tokens, pos, "|")?;
        let start = *pos;
        while *pos < tokens.len() && token(tokens, *pos) != "|" {
            *pos += 1;
        }
        let parameters = super::types::closure_inputs(&tokens[start..*pos])?;
        expect(tokens, pos, "|")?;
        let mut nested = scope.clone();
        for param in &parameters {
            add_bindings(&mut nested, param.node("pattern").unwrap_or(param));
        }
        let body = method_value(tokens, pos, &nested, depth + 1)?;
        return Ok(Node::new("RattleClosure")
            .with("move", capture)
            .with("parameters", parameters)
            .with("body", body));
    }
    let mut range = Node::new("RattleRange");
    if !range_start(tokens, *pos) {
        let start = binary(tokens, pos, scope, depth, 0)?;
        if !range_start(tokens, *pos) {
            return Ok(start);
        }
        range.set("start", start);
    }
    *pos += 2;
    let inclusive = token(tokens, *pos) == "=";
    if inclusive {
        *pos += 1;
        range.set("inclusive", true);
    }
    if inclusive || !matches!(token(tokens, *pos), "]" | ")" | "}" | "," | ";") {
        range.set("end", binary(tokens, pos, scope, depth, 0)?);
    }
    Ok(range)
}

fn binary(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    mut depth: usize,
    min: usize,
) -> Result<Node, GrammarError> {
    let mut left = operand(tokens, pos, scope, depth)?;
    while token(tokens, *pos) == "as" {
        depth += 1;
        if depth > 64 {
            return Err(invalid("method nesting limit"));
        }
        let target = token(tokens, *pos + 1);
        if target == "_" {
            *pos += 2;
            left = Node::new("RattleInferredCast").with("operand", left);
            continue;
        }
        if let Some(kind) = super::cast_kind(target, token(tokens, *pos + 2), true) {
            *pos += 1;
            left = Node::new(kind)
                .with("operand", left)
                .with("annotation", read_type(tokens, pos, 0)?);
            continue;
        }
        let ty = super::cast_type(target).ok_or_else(|| invalid("unknown cast type"))?;
        *pos += 2;
        left = Node::new("RattleNumericCast")
            .with("castType", target)
            .with("operand", left)
            .with("type", ty);
    }
    let mut previous = None;
    while let Some((rank, operator, symbol)) = infix(tokens, *pos) {
        if rank < min {
            break;
        }
        if rank == 2 && previous == Some(2) {
            return Err(invalid("chained comparison"));
        }
        let notes = &tokens[*pos].leading;
        *pos += symbol.len();
        depth += 1;
        let right = binary(tokens, pos, scope, depth, rank + 1)?;
        left = Node::new("Binary")
            .with("operator", operator)
            .with("left", left)
            .with("right", right);
        if !notes.is_empty() {
            left.set("operatorComments", super::comment_nodes(notes));
        }
        previous = Some(rank);
    }
    Ok(left)
}

fn choice(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Node, GrammarError> {
    *pos += 1;
    let test = method_value(tokens, pos, scope, depth)?;
    let branch = |i: &mut usize| -> Result<Node, GrammarError> {
        if token(tokens, *i + 1) == "let" {
            return value_block(tokens, i, scope, depth + 1);
        }
        expect(tokens, i, "{")?;
        let first = *i;
        let mut value = method_value(tokens, i, scope, depth)?;
        attach_leading(&mut value, &tokens[first]);
        expect(tokens, i, "}")?;
        Ok(value)
    };
    let yes = branch(pos)?;
    expect(tokens, pos, "else")?;
    let no = if token(tokens, *pos) == "if" {
        choice(tokens, pos, scope, depth + 1)?
    } else {
        branch(pos)?
    };
    Ok(Node::new("RattleChoice")
        .with("test", test)
        .with("then", yes)
        .with("otherwise", no))
}

fn range_start(tokens: &[Token<'_>], pos: usize) -> bool {
    token(tokens, pos) == "." && token(tokens, pos + 1) == "."
}

fn generic_item(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
    target: Node,
    types: Vec<Node>,
) -> Result<Node, GrammarError> {
    let mut item = Node::new("RattleGenericCall")
        .with("target", target)
        .with("typeArguments", types);
    let mut members = Vec::new();
    while token(tokens, *pos) == ":" && token(tokens, *pos + 1) == ":" {
        *pos += 2;
        members.push(identifier(token(tokens, *pos))?.to_owned());
        *pos += 1;
    }
    if !members.is_empty() {
        item.set("members", members);
    }
    if token(tokens, *pos) == "(" {
        item.set("arguments", call_arguments(tokens, pos, scope, depth)?);
    }
    Ok(item)
}

fn method_array(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Node, GrammarError> {
    let growable = token(tokens, *pos) == "vec";
    *pos += if growable { 3 } else { 1 };
    let flag = if growable { "growable" } else { "rattleFixed" };
    let mut elements = Vec::new();
    while token(tokens, *pos) != "]" {
        let start = *pos;
        let mut item = method_value(tokens, pos, scope, depth)?;
        attach_leading(&mut item, &tokens[start]);
        if elements.is_empty() && token(tokens, *pos) == ";" {
            *pos += 1;
            let length = method_value(tokens, pos, scope, depth)?;
            expect(tokens, pos, "]")?;
            return Ok(Node::new("NewArray")
                .with("fill", item)
                .with("length", length)
                .with(flag, true));
        }
        elements.push(item);
        if token(tokens, *pos) != "," {
            break;
        }
        *pos += 1;
    }
    expect(tokens, pos, "]")?;
    let mut array = Node::new("ArrayLiteral")
        .with("elements", elements)
        .with(flag, true);
    let closing = &tokens[*pos - 1].leading;
    if !closing.is_empty() {
        array.set("closingComments", super::comment_nodes(closing));
    }
    Ok(array)
}

pub(super) fn value_block(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Node, GrammarError> {
    if depth > 64 {
        return Err(invalid("method nesting limit"));
    }
    let mut block = Node::new("RattleBlock");
    if token(tokens, *pos) == "unsafe" {
        *pos += 1;
        block.set("unsafe", true);
    }
    expect(tokens, pos, "{")?;
    let mut inner = scope.clone();
    let mut writable = HashMap::new();
    let mut statements = Vec::new();
    while token(tokens, *pos) != "}" {
        if token(tokens, *pos) == "let" {
            statements.push(method_local(
                tokens,
                pos,
                &mut inner,
                &mut writable,
                "",
                depth + 1,
            )?);
            continue;
        }
        let expression = method_value(tokens, pos, &inner, depth + 1)?;
        let kind = if token(tokens, *pos) == "}" {
            "RattleYield"
        } else {
            expect(tokens, pos, ";")?;
            "Evaluate"
        };
        statements.push(Node::new(kind).with("expression", expression));
    }
    *pos += 1;
    Ok(block.with("body", Node::new("Block").with("statements", statements)))
}

fn operand(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    depth: usize,
) -> Result<Node, GrammarError> {
    let word = token(tokens, *pos);
    if depth > 64 {
        return Err(invalid("method nesting limit"));
    }
    if matches!(word, "-" | "!") {
        *pos += 1;
        return Ok(Node::new("Unary")
            .with("operator", if word == "-" { "negate" } else { "not" })
            .with("operand", operand(tokens, pos, scope, depth + 1)?));
    }
    if word == "*" {
        *pos += 1;
        return Ok(
            Node::new("RattleDeref").with("operand", operand(tokens, pos, scope, depth + 1)?)
        );
    }
    if word == "&" {
        let mode = borrow_mode(tokens, pos)?;
        let target = operand(tokens, pos, scope, depth + 1)?;
        return Ok(Node::new("RattleBorrow")
            .with("mode", mode)
            .with("target", target));
    }
    let node = if word == "(" {
        *pos += 1;
        let mut elements = method_values(tokens, pos, scope, depth + 1, ")")?;
        match elements.len() {
            0 => Node::new("RattleUnitLiteral"),
            1 if token(tokens, *pos - 2) != "," => elements.remove(0),
            _ => Node::new("RattleTuple").with("elements", elements),
        }
    } else if matches!(word, "unsafe" | "{") {
        value_block(tokens, pos, scope, depth)?
    } else if word == "if" {
        choice(tokens, pos, scope, depth + 1)?
    } else if word == "["
        || (word == "vec" && token(tokens, *pos + 1) == "!" && token(tokens, *pos + 2) == "[")
    {
        method_array(tokens, pos, scope, depth + 1)?
    } else if let Some(value) = super::types::byte_constant(tokens, pos)? {
        value
    } else if let Some(value) = super::types::read_float(tokens, pos) {
        Node::new("RattleFloat").with("value", value)
    } else if matches!(token(tokens, *pos + 1), "(" | ":")
        || (token(tokens, *pos + 1) == "!" && token(tokens, *pos + 2) == "(")
    {
        if depth >= 64 {
            return Err(invalid("method nesting limit"));
        }
        let name = qualified_name(tokens, pos)?;
        if let Some(types) = method_types(tokens, pos)? {
            generic_item(
                tokens,
                pos,
                scope,
                depth + 1,
                Node::new("Name").with("name", name),
                types,
            )?
        } else if name == "cfg" && token(tokens, *pos) == "!" {
            *pos += 1;
            expect(tokens, pos, "(")?;
            let predicate = super::types::attribute_value(tokens, pos, 0)?;
            *pos += usize::from(token(tokens, *pos) == ",");
            expect(tokens, pos, ")")?;
            Node::new("RattleConfiguration").with("predicate", predicate)
        } else if !matches!(token(tokens, *pos), "!" | "(") {
            Node::new("Name").with("name", name)
        } else {
            let macro_call = token(tokens, *pos) == "!";
            *pos += usize::from(macro_call);
            Node::new("RattleInvocation")
                .with_opt("macro", macro_call.then_some(true))
                .with("name", name)
                .with("arguments", call_arguments(tokens, pos, scope, depth + 1)?)
        }
    } else {
        *pos += 1;
        if super::types::integer_literal(word) {
            Node::new("RattleInteger").with("value", word)
        } else if matches!(word, "true" | "false") {
            Node::new("Boolean").with("value", word == "true")
        } else if let Some(raw) = word.strip_prefix('"').and_then(|w| w.strip_suffix('"')) {
            crate::meta::text(
                crate::formal::lexer::rust_string(raw)
                    .ok_or_else(|| invalid("invalid text escape"))?,
            )
        } else if let Some(raw) = word.strip_prefix('\'').and_then(|w| w.strip_suffix('\'')) {
            let ch = crate::formal::lexer::rust_character(raw)
                .ok_or_else(|| invalid("invalid character literal"))?;
            crate::meta::text(ch.to_string()).with("rustCharacter", true)
        } else if word.starts_with(|ch: char| ch.is_ascii_uppercase()) || scope.contains(word) {
            Node::new("Name").with("name", word)
        } else {
            return Err(invalid("unknown method value"));
        }
    };
    postfix(tokens, pos, scope, depth, node)
}

fn postfix(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    mut depth: usize,
    mut node: Node,
) -> Result<Node, GrammarError> {
    while !range_start(tokens, *pos) && matches!(token(tokens, *pos), "." | "[" | "(" | "?") {
        depth += 1;
        if depth > 64 {
            return Err(invalid("method nesting limit"));
        }
        if token(tokens, *pos) == "?" {
            *pos += 1;
            node = Node::new("RattleTry").with("operand", node);
            continue;
        }
        if token(tokens, *pos) == "(" {
            node = Node::new("Invoke")
                .with("target", node)
                .with("arguments", call_arguments(tokens, pos, scope, depth)?);
            continue;
        }
        *pos += 1;
        if token(tokens, *pos - 1) == "[" {
            let mut index = method_value(tokens, pos, scope, depth)?;
            node = if index.is("RattleRange") {
                index.kind = "RattleSlice".into();
                index.with("array", node)
            } else {
                Node::new("Index").with("array", node).with("index", index)
            };
            expect(tokens, pos, "]")?;
            continue;
        }
        let name = token(tokens, *pos);
        *pos += 1;
        if let Some(types) = method_types(tokens, pos)? {
            let method = Node::new("Method")
                .with("receiver", node)
                .with("name", identifier(name)?);
            node = generic_item(tokens, pos, scope, depth, method, types)?;
        } else if token(tokens, *pos) == "(" {
            node = Node::new("RattleInvocation")
                .with("object", node)
                .with("name", identifier(name)?)
                .with("arguments", call_arguments(tokens, pos, scope, depth)?);
        } else {
            if !integer(name) || (name.len() > 1 && name.starts_with('0')) {
                identifier(name)?;
            }
            let mut projection = Node::new("RattleProjection").with("name", name);
            if !node.is_name("self") {
                projection.set("object", node);
            }
            node = projection;
        }
    }
    Ok(node)
}

fn method_statement(
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
    receiver: &str,
    writable: &HashMap<&str, Permissions>,
    target: Node,
) -> Result<Node, GrammarError> {
    if token(tokens, *pos) == ";"
        && (matches!(
            target.kind.as_str(),
            "RattleInvocation" | "RattleGenericCall" | "Invoke" | "RattleBlock"
        ) || (target.is("RattleProjection") && target.str("name") == Some("await")))
    {
        *pos += 1;
        return Ok(Node::new("Evaluate").with("expression", target));
    }
    if !writable_place(&target, writable, receiver, token(tokens, *pos) == "=") {
        return Err(invalid("field update requires a mutable receiver place"));
    }
    let op = token(tokens, *pos);
    *pos += 1;
    let operator = match op {
        "<" | ">" if shift_assignment(tokens, *pos - 1) => {
            *pos += 2;
            format!("{op}{op}=")
        }
        "+" | "-" | "*" | "/" | "%" | "&" | "|" | "^" => {
            expect(tokens, pos, "=")?;
            format!("{op}=")
        }
        "=" => op.to_owned(),
        _ => return Err(invalid("expected assignment")),
    };
    let value = method_value(tokens, pos, scope, 0)?;
    // A trailing assignment evaluates to unit even without a semicolon.
    if *pos < tokens.len() && token(tokens, *pos) != "}" {
        expect(tokens, pos, ";")?;
    }
    Ok(Node::new("RattleUpdate")
        .with("target", target)
        .with("operator", operator)
        .with("value", value))
}

fn method_local<'a>(
    tokens: &[Token<'a>],
    pos: &mut usize,
    scope: &mut HashSet<&'a str>,
    writable: &mut HashMap<&'a str, Permissions>,
    receiver: &str,
    depth: usize,
) -> Result<Node, GrammarError> {
    expect(tokens, pos, "let")?;
    let mutable = token(tokens, *pos) == "mut";
    if mutable {
        *pos += 1;
    }
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    let mut local = Node::new("RattleLocal")
        .with("name", name)
        .with("mutable", mutable);
    if token(tokens, *pos) == ":" {
        *pos += 1;
        local.set("annotation", read_type(tokens, pos, depth)?);
    }
    expect(tokens, pos, "=")?;
    local.set("value", method_value(tokens, pos, scope, depth)?);
    expect(tokens, pos, ";")?;
    if name != "_" {
        scope.insert(name);
        writable.insert(name, local_permissions(&local, writable, receiver));
    }
    Ok(local)
}

fn guard(tokens: &[Token<'_>], pos: usize) -> bool {
    let mut braces = 0;
    for (i, part) in tokens.iter().enumerate().skip(pos) {
        match part.word {
            "{" => braces += 1,
            "}" => {
                braces -= 1;
                if braces == 0 {
                    return token(tokens, i + 1) != "else"
                        || matches!(token(tokens, i - 1), "{" | ";");
                }
            }
            _ => {}
        }
    }
    false
}

fn method_step<'a>(
    tokens: &[Token<'a>],
    pos: &mut usize,
    scope: &mut HashSet<&'a str>,
    writable: &mut HashMap<&'a str, Permissions>,
    receiver: &str,
    depth: usize,
) -> Result<Option<Node>, GrammarError> {
    let word = token(tokens, *pos);
    let kind = match word {
        "let" => return method_local(tokens, pos, scope, writable, receiver, depth).map(Some),
        "return" => {
            *pos += 1;
            if token(tokens, *pos) == ";" {
                *pos += 1;
                return Ok(Some(Node::new("Return")));
            }
            let value = method_value(tokens, pos, scope, 0)?;
            expect(tokens, pos, ";")?;
            return Ok(Some(Node::new("Return").with("value", value)));
        }
        "loop" => "RattleLoop",
        "while" => "While",
        "if" if guard(tokens, *pos) => "If",
        _ => return Ok(None),
    };
    if depth >= 64 {
        return Err(invalid("method nesting limit"));
    }
    *pos += 1;
    let mut step = Node::new(kind);
    if word != "loop" {
        step.set("condition", method_value(tokens, pos, scope, 0)?);
    }
    let block = method_block(tokens, pos, scope, writable, receiver, depth + 1)?;
    step.set(if word == "if" { "then" } else { "body" }, block);
    if word == "if" && token(tokens, *pos) == "else" {
        *pos += 1;
        let other = if token(tokens, *pos) == "if" {
            method_step(tokens, pos, scope, writable, receiver, depth + 1)?
                .ok_or_else(|| invalid("expected else statement block"))?
        } else {
            method_block(tokens, pos, scope, writable, receiver, depth + 1)?
        };
        step.set("otherwise", other);
    }
    Ok(Some(step))
}

fn method_block<'a>(
    tokens: &[Token<'a>],
    pos: &mut usize,
    scope: &HashSet<&'a str>,
    writable: &HashMap<&'a str, Permissions>,
    receiver: &str,
    depth: usize,
) -> Result<Node, GrammarError> {
    expect(tokens, pos, "{")?;
    let mut inner = scope.clone();
    let mut mutable = writable.clone();
    let mut statements = Vec::new();
    while token(tokens, *pos) != "}" {
        let start = *pos;
        let mut next = if let Some(next) =
            method_step(tokens, pos, &mut inner, &mut mutable, receiver, depth)?
        {
            next
        } else {
            let expr = method_value(tokens, pos, &inner, 0)?;
            if token(tokens, *pos) == "}" && unit_value(&expr) {
                Node::new("RattleYield").with("expression", expr)
            } else {
                method_statement(tokens, pos, &inner, receiver, &mutable, expr)?
            }
        };
        attach_leading(&mut next, &tokens[start]);
        statements.push(next);
    }
    *pos += 1;
    Ok(Node::new("Block").with("statements", statements))
}

fn result_value(
    source: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    scope: &HashSet<&str>,
) -> Result<Node, GrammarError> {
    let start = *pos;
    let borrow = if token(tokens, start) == "&" {
        Some(borrow_mode(tokens, pos)?)
    } else {
        None
    };
    if let Some(fields) = tokens.get(*pos + 1)
        && fields.word == "{"
        && fields.end > fields.start + 1
    {
        let name = identifier(tokens[*pos].word)?;
        let node = Node::new("RattleConstruction").with("name", name).with(
            "fields",
            initializers(&source[fields.start + 1..fields.end - 1], scope)?,
        );
        *pos += 2;
        let target = postfix(tokens, pos, scope, 0, node)?;
        return Ok(if let Some(mode) = borrow {
            Node::new("RattleBorrow")
                .with("mode", mode)
                .with("target", target)
        } else {
            target
        });
    }
    *pos = start;
    method_value(tokens, pos, scope, 0)
}

// Share the statement parser with free functions for pattern bindings, loops
// and match arms. Receiver updates still use the contract checks below.
fn native_method_block(code: &str) -> Result<Node, GrammarError> {
    native_expression(code, &["RattleBlock"])?
        .node("body")
        .cloned()
        .ok_or_else(|| invalid("missing method block"))
}

// Full branches can execute calls and nested guards before yielding a value.
fn branch_statements(tokens: &[Token<'_>]) -> bool {
    if !tokens.iter().any(|t| t.word == "else") {
        return false;
    }
    let mut depth = 0;
    for (i, t) in tokens.iter().enumerate() {
        match t.word {
            "{" => depth += 1,
            "}" => depth -= 1,
            ";" if depth > 0
                && token(tokens, i + 1) != "}"
                && (token(tokens, i - 1) == ")" || token(tokens, i + 1) == "if") =>
            {
                return true;
            }
            _ => (),
        }
    }
    false
}

fn native_expression(code: &str, kinds: &[&str]) -> Result<Node, GrammarError> {
    use crate::formal::{
        languages::language_syntax,
        lexer::{TokenType, tokenize},
        parser::Parser,
        scalar::reader::normalize,
    };
    let mut syntax = language_syntax("rattle")?;
    syntax.preserve_borrows = true;
    let tokens = normalize(tokenize(code, &syntax)?, syntax.id)?;
    let mut parser = Parser::new(tokens, syntax);
    parser.rattle_native = true;
    let value = parser.expression()?;
    parser.skip_newlines();
    if !kinds.contains(&value.kind.as_str()) || parser.kind(0) != TokenType::End {
        return Err(invalid("expected a complete native expression"));
    }
    Ok(value)
}

// A semicolon in an array repeat does not terminate its declaration.
fn native_initializer(
    source: &str,
    tokens: &[Token<'_>],
    start: usize,
    storage: bool,
) -> Result<Option<usize>, GrammarError> {
    let first = token(tokens, start);
    if first != "[" && !storage {
        return Ok(None);
    }
    let mut depth = 0;
    let mut native = matches!(first, "|" | "move" | "match" | "if" | "<");
    for (i, t) in tokens.iter().enumerate().skip(start) {
        match t.word {
            "[" | "(" => depth += 1,
            "]" | ")" => {
                depth -= 1;
                if depth == 0 && first == "[" {
                    return Ok(native.then_some(i + 1));
                }
            }
            ";" if depth == 0 => return Ok(native.then_some(i)),
            "&" if token(tokens, i + 1) == "|" => native = true,
            "<" if i > start && matches!(token(tokens, i - 1), "+" | "-" | "*" | "/" | "%") => {
                native = true
            }
            "offset_of" if super::macros::native(tokens, i) => native = true,
            "{" if depth > 0
                || (matches!(first, "&" | "unsafe" | "const") && i == start + 1)
                || (i >= start + 3 && tokens[i - 2].word == ":" && tokens[i - 3].word == ":")
                || (i > start && nested_record(source, &tokens[i - 1..=i])) =>
            {
                native = true
            }
            _ => (),
        }
    }
    Err(invalid("unterminated initializer"))
}

const NATIVE_KINDS: &[&str] = &[
    "RattleTuple",
    "ArrayLiteral",
    "NewArray",
    "RustBorrow",
    "Call",
    "Invoke",
    "RattleGenericCall",
    "RattleRecord",
    "RattleBlock",
    "RattleClosure",
    "RattleRepeat",
    "RattleMatch",
    "RattleIfValue",
    "RattleInvocation",
    "RattleQualifiedValue",
    "RattleMethodCall",
    "Binary",
];

pub(super) fn constant_value(
    source: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    allow_constructor: bool,
) -> Result<Node, GrammarError> {
    if let Some(block) = tokens.get(*pos).filter(|t| t.word == "{") {
        *pos += 1;
        let body = native_method_block(&source[block.start..block.end])?;
        return Ok(Node::new("RattleBlock").with("body", body));
    }
    if let Some(end) = native_initializer(source, tokens, *pos, allow_constructor)? {
        let code = &source[tokens[*pos].start..tokens[end - 1].end];
        *pos = end;
        return Ok(native_expression(code, NATIVE_KINDS)?.with("rattleNative", true));
    }
    if allow_constructor {
        result_value(source, tokens, pos, &module_names(tokens)?)
    } else {
        method_value(tokens, pos, &HashSet::new(), 0)
    }
}

pub(super) fn write_constant(
    value: &Node,
    depth: usize,
    output: &mut String,
) -> Result<(), GrammarError> {
    if (value.is("RattleBlock") && value.flag("unsafe") != Some(true))
        || (value.flag("rattleNative") == Some(true) && NATIVE_KINDS.contains(&value.kind.as_str()))
    {
        use crate::formal::{emitter::Emitter, languages::language_syntax};
        let mut syntax = language_syntax("rattle")?;
        syntax.preserve_borrows = true;
        let mut emitter = Emitter::new(syntax);
        emitter.depth = depth;
        output.push_str(&emitter.expression(value)?);
        Ok(())
    } else {
        write_body(value, output)
    }
}

// The record expression grammar handles fields with their own blocks
// and constructors whose braces were expanded for control flow.
fn nested_record(code: &str, pair: &[Token<'_>]) -> bool {
    let body = &pair[1];
    body.word == "{" && pair[0].word.starts_with(|c: char| c.is_ascii_uppercase()) && {
        let fields = &code[body.start + 1..body.end];
        body.end == body.start + 1
            || (fields.contains('{')
                && top_level(&code[body.start..body.end], true)
                    .is_ok_and(|inner| inner.iter().skip(1).any(|token| token.word == "{")))
            || fields.contains("..")
            || fields.contains("::<")
            || (fields.contains('!')
                && top_level(&code[body.start..body.end], true)
                    .is_ok_and(|inner| (0..inner.len()).any(|i| super::macros::native(&inner, i))))
    }
}

// Keep the compact contract representation of a single unsafe value.
fn unsafe_statements(tokens: &[Token<'_>]) -> bool {
    if token(tokens, 0) == "unsafe" && tokens.last().is_some_and(|t| t.word == "}") {
        return tokens
            .iter()
            .any(|t| matches!(t.word, "=" | ";" | "if" | "while" | "loop"));
    }
    tokens.iter().any(|t| t.word == "unsafe")
}

fn unit_value(value: &Node) -> bool {
    match value.kind.as_str() {
        "RattleProjection" => value.str("name") == Some("await"),
        "RattleChoice" => {
            value.node("then").is_some_and(unit_value)
                && value.node("otherwise").is_some_and(unit_value)
        }
        "RattleInvocation" | "RattleGenericCall" | "Invoke" | "RattleUnitLiteral"
        | "RattleBlock" => true,
        _ => false,
    }
}

fn binding_permissions<'a>(
    writable: &mut HashMap<&'a str, Permissions>,
    binding: &'a Node,
    ty: Option<&Node>,
    mutable: bool,
) {
    let mode = binding.str("mode");
    if !matches!(mode, Some("record" | "variant"))
        && let Some(name) = binding.str("name").filter(|name| *name != "_")
    {
        writable.insert(name, permissions(mutable, ty));
    }
    let elements = ty.map(|t| t.nodes("elements")).unwrap_or_default();
    for (index, child) in binding.nodes("patterns").into_iter().enumerate() {
        let element = match mode {
            Some("tuple") => elements.get(index).copied(),
            Some("slice" | "&") => ty.and_then(|t| t.node("element")),
            _ => ty,
        };
        binding_permissions(writable, child, element, mutable || mode == Some("mut"));
    }
}

// Function pointers in storage and in methods can refer to later functions
// and to the final names (including aliases) of grouped use paths.
fn module_names<'a>(tokens: &[Token<'a>]) -> Result<HashSet<&'a str>, GrammarError> {
    let mut names = HashSet::new();
    let mut importing = false;
    for (i, t) in tokens.iter().enumerate() {
        match t.word {
            "use" => importing = true,
            ";" => importing = false,
            "{" if (i > 0 && tokens[i - 1].word == "extern")
                || (i > 1 && tokens[i - 2].word == "extern") =>
            {
                if let Some(group) = t.group {
                    for pair in top_level(group, true)?.windows(2) {
                        if pair[0].word == "fn" {
                            names.insert(pair[1].word);
                        }
                    }
                }
            }
            "{" if importing => {
                if let Some(group) = t.group {
                    for pair in top_level(group, true)?.windows(2) {
                        if matches!(pair[1].word, "," | "}")
                            && pair[0]
                                .word
                                .starts_with(|c: char| c.is_ascii_lowercase() || c == '_')
                        {
                            names.insert(pair[0].word);
                        }
                    }
                }
            }
            _ if (i > 0 && tokens[i - 1].word == "fn")
                || (importing && token(tokens, i + 1) == ";") =>
            {
                names.insert(t.word);
            }
            _ => {}
        }
    }
    Ok(names)
}

fn method_body(
    source: &str,
    body: Option<&Token<'_>>,
    method: &mut Node,
    module_tokens: &[Token<'_>],
    owner: Option<&Node>,
) -> Result<(), GrammarError> {
    let body = body
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected method body"))?;
    let code = &source[body.start + 1..body.end - 1];
    let mut tokens = top_level(code, false)?;
    if tokens
        .iter()
        .any(|t| matches!(t.word, "if" | "unsafe" | "while" | "loop"))
    {
        tokens = top_level(code, true)?;
    }
    if std::env::var("UT_RATTLE_TRACE").as_deref() == Ok("1") {
        eprintln!(
            "Rattle method {:?} {:?}",
            method.str("name"),
            tokens.iter().take(24).map(|t| t.word).collect::<Vec<_>>()
        );
    }
    if tokens
        .iter()
        .any(|token| matches!(token.word, "for" | "match" | "fn" | "continue" | "break"))
        || tokens.iter().enumerate().any(|(i, t)| {
            (t.word == "static" && (token(&tokens, i + 1) == "mut" || token(&tokens, i + 2) == ":"))
                || (t.word == "const" && token(&tokens, i + 2) == ":")
                || (t.word == "_"
                    && token(&tokens, i + 1) == "="
                    && (i == 0 || tokens[i - 1].word != "let"))
                || (super::macros::native(&tokens, i)
                    && t.word != "cfg"
                    && (t.word == "matches"
                        || (token(&tokens, i + 3) != ")" && token(&tokens, i + 4) != ")")))
                || t.word == "'"
                    && token(&tokens, i + 2) == ":"
                    && matches!(token(&tokens, i + 3), "while" | "loop" | "{")
                || t.word == "let"
                    && (token(&tokens, i + 1).starts_with(|c: char| c.is_ascii_uppercase())
                        && token(&tokens, i + 2) == "="
                        || matches!(token(&tokens, i + 1), "(" | "[" | "&" | "ref")
                        || (token(&tokens, i + 1) == "pin" && token(&tokens, i + 2) == "mut")
                        || matches!(token(&tokens, i + 2), "(" | "{" | "@")
                        || (token(&tokens, i + 2) == ":" && token(&tokens, i + 3) == ":"))
        })
        || tokens.windows(2).any(|p| {
            matches!(
                (p[0].word, p[1].word),
                ("|" | "=" | "+" | "-" | "*" | "/" | "%" | "&" | "^", "{")
                    | ("?", ";")
                    | ("const", "{")
                    | ("<", "dyn")
                    | ("(", "if")
                    | ("&", "raw" | "|")
                    | ("async", "move" | "{")
                    | ("move", "|")
            ) || (matches!(p[0].word, "|" | "async") && super::CLAUSES.contains(&p[1].word))
        })
        || tokens.windows(3).enumerate().any(|(i, p)| {
            (matches!(p[0].word, "(" | "=" | "," | "&" | "|")
                || (p[0].word == "mut" && i > 0 && tokens[i - 1].word == "&")
                || (p[0].word == ":" && i > 0 && tokens[i - 1].word == ":"))
                && p[1].word.starts_with(|c: char| c.is_ascii_uppercase())
                && p[2].word == "{"
        })
        || tokens.windows(3).any(|p| {
            matches!(
                (p[0].word, p[1].word, p[2].word),
                ("|", "-", ">")
                    | (">", ":", ":")
                    | ("&", "mut", "|")
                    | ("}", "}", "else")
                    | ("&", "&", "if")
                    | ("|", "|", "if")
            )
        })
        || tokens.windows(2).any(|pair| nested_record(code, pair))
        || unsafe_statements(&tokens)
        || branch_statements(&tokens)
        || super::native_sequence(code, &tokens)
    {
        let block = native_method_block(&source[body.start..body.end])?;
        if super::places::shared_receiver(method, owner)
            && super::places::writes_receiver(&block, method.str("receiver") == Some("mut self"))
        {
            return Err(invalid("field update requires a mutable receiver place"));
        }
        method.set("body", block);
        return Ok(());
    }
    let mut scope = HashSet::new();
    let pinned = method.node("receiverType").is_some_and(|ty| {
        ty.str("name") == Some("Pin")
            && ty
                .nodes("arguments")
                .first()
                .is_some_and(|arg| arg.str("mode") == Some("&mut"))
    });
    let receiver = if pinned {
        "&mut self"
    } else {
        method.str("receiver").unwrap_or_default()
    };
    if !receiver.is_empty() {
        scope.insert("self");
    }
    scope.extend(module_names(module_tokens)?);
    let mut pos = 0;
    let mut updates: Vec<Node> = Vec::new();
    let mut writable = HashMap::new();
    // Moving a reference permits rebinding and writes through it independently.
    if matches!(receiver, "self" | "mut self")
        && let Some(ty) = method.node("receiverType").or(owner)
        && ty.is("RattleReferenceType")
    {
        writable.insert("self", permissions(receiver == "mut self", Some(ty)));
    }
    for p in method.nodes("parameters") {
        let binding = p.node("pattern").unwrap_or(p);
        add_bindings(&mut scope, binding);
        binding_permissions(
            &mut writable,
            binding,
            p.node("fieldType"),
            p.flag("mutable") == Some(true),
        );
    }
    let value = loop {
        if pos == tokens.len() {
            if method.node("result").is_some()
                && !updates
                    .last()
                    .is_some_and(|last| last.is("Return") || last.is("RattleLoop"))
            {
                return Err(invalid("missing method result"));
            }
            break Node::new("RattleUnit");
        }
        let first = &tokens[pos];
        if let Some(mut step) =
            method_step(&tokens, &mut pos, &mut scope, &mut writable, receiver, 0)?
        {
            attach_leading(&mut step, first);
            updates.push(step);
            continue;
        }
        let mut expr = result_value(code, &tokens, &mut pos, &scope)?;
        if pos == tokens.len() {
            if method.node("result").is_none() && !unit_value(&expr) {
                return Err(invalid("expected unit method body"));
            }
            attach_leading(&mut expr, first);
            break expr;
        }
        let mut step = method_statement(&tokens, &mut pos, &scope, receiver, &writable, expr)?;
        attach_leading(&mut step, first);
        updates.push(step);
    };
    method.set("updates", updates);
    method.set("body", value);
    Ok(())
}

pub(super) fn method(
    code: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    is_trait: bool,
    module_tokens: &[Token<'_>],
    owner: Option<&Node>,
) -> Result<Node, GrammarError> {
    let start = tokens[*pos].start;
    *pos = after_attributes(tokens, *pos)?;
    expect(tokens, pos, "fn")?;
    let attrs = code[start..tokens[*pos - 1].start].trim();
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    let generics = type_parameters(code, tokens, pos)?;
    expect(tokens, pos, "(")?;
    let mut node = Node::new("RattleMethod")
        .with("attributes", attrs)
        .with("name", name);
    method_inputs(code, tokens, pos, &mut node)?;
    expect(tokens, pos, ")")?;
    if !generics.is_empty() {
        node.set("typeParameters", generics);
    }
    if token(tokens, *pos) == "-" {
        *pos += 1;
        expect(tokens, pos, ">")?;
        node.set("result", read_type(tokens, pos, 0)?);
    }
    read_where(tokens, pos, &mut node)?;
    node.set("conditions", conditions(code, tokens, pos)?);
    if token(tokens, *pos) != ";" {
        method_body(code, tokens.get(*pos), &mut node, module_tokens, owner)?;
    } else if !is_trait {
        node.set("declared", true);
    }
    *pos += 1;
    Ok(node)
}

fn members(
    owner: &mut Node,
    code: &str,
    is_trait: bool,
    module_tokens: &[Token<'_>],
) -> Result<Vec<Node>, GrammarError> {
    let tokens = top_level(code, false)?;
    super::closing_comments(code, &tokens, owner);
    let mut items = Vec::new();
    let mut names = HashSet::new();
    let mut pos = 0;
    while pos < tokens.len() {
        let first = &tokens[pos];
        let keyword = after_attributes(&tokens, pos)?;
        let mut node = if token(&tokens, keyword) == "const" {
            pos = keyword;
            read_storage(code, &tokens, &mut pos, first.start, is_trait)?
        } else if first.word == "type" {
            let name = identifier(token(&tokens, pos + 1))?;
            pos += 2;
            let mut item = Node::new("RattleAssociatedType").with("name", name);
            let parameters = type_parameters(code, &tokens, &mut pos)?;
            if !parameters.is_empty() {
                item.set("parameters", parameters);
            }
            if is_trait {
                read_bounds(&tokens, &mut pos, &mut item)?;
            } else {
                expect(&tokens, &mut pos, "=")?;
                item.set("value", read_type(&tokens, &mut pos, 0)?);
            }
            read_where(&tokens, &mut pos, &mut item)?;
            expect(&tokens, &mut pos, ";")?;
            item
        } else if first.word == "ghost" && token(&tokens, pos + 1) == "{" {
            let term = proposition(code, tokens.get(pos + 1))?;
            pos += 2;
            expect(&tokens, &mut pos, ";")?;
            Node::new("RattleImport").with("term", term)
        } else if first.word == "ghost" {
            let name = identifier(token(&tokens, pos + 1))?;
            pos += 2;
            let typed = is_trait || token(&tokens, pos) == ":";
            expect(&tokens, &mut pos, if typed { ":" } else { "=" })?;
            let term = proposition(code, tokens.get(pos))?;
            pos += 1;
            let mut ghost = Node::new("RattleAssociatedGhost")
                .with("name", name)
                .with("term", term);
            if typed && !is_trait {
                ghost.set("typed", true);
            }
            if typed && token(&tokens, pos) == "=" {
                ghost.set("defaultTerm", proposition(code, tokens.get(pos + 1))?);
                pos += 2;
            }
            expect(&tokens, &mut pos, ";")?;
            ghost
        } else {
            if let Some((mut item, end)) = super::macros::read(code, &tokens, keyword, first.start)?
                && item.is("RattleMacroItem")
            {
                // Expansion names need not match the macro name.
                attach_leading(&mut item, first);
                items.push(item);
                pos = end + 1;
                continue;
            }
            method(
                code,
                &tokens,
                &mut pos,
                is_trait,
                module_tokens,
                owner.node("owner"),
            )?
        };
        attach_leading(&mut node, first);
        if !node.is("RattleImport")
            && !names.insert((
                node.is("RattleAssociatedGhost"),
                node.str("name").unwrap_or_default().to_owned(),
            ))
        {
            return Err(invalid("duplicate associated member"));
        }
        items.push(node);
    }
    Ok(items)
}

pub(super) fn foreign(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<(Node, usize), GrammarError> {
    let mut node =
        Node::new("RattleExtern").with("attributes", source[start..tokens[pos].start].trim());
    let mut index = pos + 1;
    let abi = token(tokens, index);
    if abi.starts_with('"') {
        node.set("abi", abi);
        index += 1;
    }
    let block = tokens
        .get(index)
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected foreign declarations"))?;
    let code = &source[block.start + 1..block.end - 1];
    let items = top_level(code, false)?;
    let mut declarations = Vec::new();
    let mut cursor = 0;
    while let Some(first) = items.get(cursor) {
        let keyword = after_attributes(&items, cursor)?;
        let mut member = match token(&items, keyword) {
            "type" => {
                let name = identifier(token(&items, keyword + 1))?;
                cursor = keyword + 2;
                let mut ty = Node::new("RattleForeignType")
                    .with("attributes", code[first.start..items[keyword].start].trim())
                    .with("name", name);
                read_bounds(&items, &mut cursor, &mut ty)?;
                expect(&items, &mut cursor, ";")?;
                ty
            }
            "static" => {
                cursor = keyword;
                read_storage(code, &items, &mut cursor, first.start, true)?
            }
            _ => method(code, &items, &mut cursor, true, tokens, None)?,
        };
        validate_foreign(&member)?;
        attach_leading(&mut member, first);
        declarations.push(member);
    }
    super::closing_comments(code, &items, &mut node);
    node.set("members", declarations);
    Ok((node, index))
}

fn validate_foreign(member: &Node) -> Result<(), GrammarError> {
    match member.kind.as_str() {
        "RattleForeignType" => Ok(()),
        "RattleMethod"
            if member.node("body").is_none()
                && member.str("receiver").unwrap_or_default().is_empty() =>
        {
            Ok(())
        }
        "RattleStorage"
            if member.str("mode") != Some("const") && member.node("value").is_none() =>
        {
            Ok(())
        }
        _ => Err(invalid(
            "expected foreign declaration without a body, receiver or initializer",
        )),
    }
}

fn write_foreign(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    output.push_str("extern");
    if let Some(abi) = node.str("abi") {
        write!(output, " {abi}").unwrap();
    }
    output.push_str(" {\n");
    for item in node.nodes("members") {
        validate_foreign(item)?;
        write_indented_comments(item, output, "    ");
        if item.is("RattleForeignType") {
            output.push_str("    ");
            if let Some(attrs) = item.str("attributes").filter(|s| !s.is_empty()) {
                write!(output, "{attrs} ").unwrap();
            }
            writeln!(
                output,
                "type {}{};",
                identifier(item.str("name").unwrap_or_default())?,
                write_bounds(item)?
            )
            .unwrap();
        } else {
            write_member(item, item.is("RattleMethod"), output)?;
        }
    }
    super::write_comments(node.nodes("closingComments"), output, "    ");
    output.push_str("}\n");
    Ok(())
}

pub(super) fn read(
    source: &str,
    tokens: &[Token<'_>],
    pos: usize,
    start: usize,
) -> Result<(Node, usize), GrammarError> {
    let is_trait = tokens[pos].word == "trait";
    let mut index = pos + 1;
    let mut node = if is_trait {
        let name = identifier(token(tokens, index))?;
        index += 1;
        Node::new("RattleTrait").with("name", name)
    } else {
        Node::new("RattleImpl")
    };
    node.set("attributes", source[start..tokens[pos].start].trim());
    node.set("parameters", type_parameters(source, tokens, &mut index)?);
    if is_trait {
        read_bounds(tokens, &mut index, &mut node)?;
    } else {
        let next = token(tokens, index + 1);
        let negative = token(tokens, index) == "!"
            && !matches!(next, "where" | "as" | "for")
            && identifier(next).is_ok();
        if negative {
            index += 1;
            node.set("negative", true);
        }
        let mut owner = read_type(tokens, &mut index, 0)?;
        if token(tokens, index) == "for" {
            node.set("traitType", owner);
            index += 1;
            owner = read_type(tokens, &mut index, 0)?;
        }
        if negative && node.node("traitType").is_none() {
            return Err(invalid("negative implementation requires a trait"));
        }
        node.set("owner", owner);
        if token(tokens, index) == "as" {
            index += 1;
            node.set("alias", identifier(token(tokens, index))?);
            index += 1;
        }
    }
    read_where(tokens, &mut index, &mut node)?;
    let body = tokens
        .get(index)
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected associated members"))?;
    let members = members(
        &mut node,
        &source[body.start + 1..body.end - 1],
        is_trait,
        tokens,
    )?;
    if node.flag("negative") == Some(true) && !members.is_empty() {
        return Err(invalid("negative implementation cannot declare members"));
    }
    node.set("members", members);
    Ok((node, index))
}

fn child<'a>(node: &'a Node, key: &str) -> Result<&'a Node, GrammarError> {
    node.node(key)
        .ok_or_else(|| invalid(&format!("missing method {key}")))
}

fn operation(body: &Node) -> Result<Operation, GrammarError> {
    operations()
        .find(|(_, op, _)| Some(*op) == body.str("operator"))
        .ok_or_else(|| invalid("unknown binary operator"))
}

fn write_child(body: &Node, output: &mut String, min: usize) -> Result<(), GrammarError> {
    let rank = match body.kind.as_str() {
        "Binary" => operation(body)?.0,
        "RattleRange" | "RattleClosure" => 0,
        "RattleInferredCast" | "RattleNumericCast" | "RattleNamedCast" | "RattlePointerCast"
        | "RattleArrayCast" | "RattleFunctionCast" => 10,
        "RattleDeref" | "RattleBorrow" | "Unary" => 11,
        _ => 12,
    };
    if rank < min {
        output.push('(');
    }
    write_body(body, output)?;
    if rank < min {
        output.push(')');
    }
    Ok(())
}

pub(super) fn write_body(body: &Node, output: &mut String) -> Result<(), GrammarError> {
    let name = body.str("name").unwrap_or_default();
    match body.kind.as_str() {
        "RattleBytes" => output.push_str(&crate::formal::dialects::rust::byte_literal(body)?),
        "Binary" => {
            let (rank, _, symbol) = operation(body)?;
            let left = child(body, "left")?;
            let mut last = left;
            while last.is("Binary") {
                last = child(last, "right")?;
            }
            // Match the statement emitter when a grouped condition switches readers.
            let inner = if symbol == "||" { 2 } else { rank };
            let min = if symbol.starts_with('<')
                && (last.is("RattleInferredCast")
                    || last.is("RattleNumericCast")
                    || last.is("RattlePointerCast")
                    || last.is("RattleArrayCast")
                    || last.is("RattleNamedCast")
                    || last.is("RattleFunctionCast"))
            {
                11
            } else if rank == 2 {
                3
            } else {
                inner
            };
            write_child(left, output, min)?;
            output.push(' ');
            super::write_comments(body.nodes("operatorComments"), output, "");
            write!(output, "{symbol} ").unwrap();
            write_child(child(body, "right")?, output, inner.max(rank + 1))?;
        }
        "RattleChoice" => {
            output.push_str("if ");
            write_body(child(body, "test")?, output)?;
            for (separator, key) in [(" ", "then"), (" else ", "otherwise")] {
                output.push_str(separator);
                let arm = child(body, key)?;
                let braces = !arm.is("RattleBlock") || arm.flag("unsafe") == Some(true);
                if braces {
                    output.push_str("{ ");
                    write_indented_comments(arm, output, "");
                }
                write_body(arm, output)?;
                if braces {
                    output.push_str(" }");
                }
            }
        }
        "Name" => output.push_str(name),
        "RattleBlock" => {
            if body.flag("unsafe") == Some(true) {
                output.push_str("unsafe ");
            }
            output.push_str("{ ");
            for statement in child(body, "body")?.nodes("statements") {
                if statement.is("RattleYield") {
                    write_body(child(statement, "expression")?, output)?;
                } else {
                    write_step(statement, output, 0)?;
                }
                output.push(' ');
            }
            output.push('}');
        }
        "RattleTry" => {
            write_child(child(body, "operand")?, output, 12)?;
            output.push('?');
        }
        "RattleArrayCast" | "RattleNamedCast" | "RattlePointerCast" | "RattleFunctionCast" => {
            write_child(child(body, "operand")?, output, 10)?;
            write!(output, " as {}", type_text(child(body, "annotation")?)?).unwrap();
        }
        "RattleInferredCast" => {
            write_child(child(body, "operand")?, output, 10)?;
            output.push_str(" as _");
        }
        "RattleNumericCast" => {
            write_child(child(body, "operand")?, output, 10)?;
            write!(output, " as {}", body.str("castType").unwrap_or_default()).unwrap();
        }
        "RattleDeref" => {
            output.push('*');
            write_child(child(body, "operand")?, output, 11)?;
        }
        "Unary" => {
            output.push(match body.str("operator") {
                Some("negate") => '-',
                Some("not") => '!',
                _ => return Err(invalid("unknown unary operator")),
            });
            write_child(child(body, "operand")?, output, 11)?;
        }
        "RattleUnitLiteral" => output.push_str("()"),
        "NewArray" => {
            if body.flag("growable") == Some(true) {
                output.push_str("vec!");
            }
            output.push('[');
            write_body(child(body, "fill")?, output)?;
            output.push_str("; ");
            write_body(child(body, "length")?, output)?;
            output.push(']');
        }
        "RattleTuple" | "ArrayLiteral" => super::write_elements(body, output)?,
        "RattleBorrow" => {
            output.push_str(borrow_prefix(body.str("mode").unwrap_or_default())?);
            write_child(child(body, "target")?, output, 11)?;
        }
        "Boolean" => output.push_str(if body.flag("value") == Some(true) {
            "true"
        } else {
            "false"
        }),
        "Text" if body.flag("rustCharacter") == Some(true) => {
            let value = body.str("value").unwrap_or_default();
            output.push_str(&super::types::character_text(value)?);
        }
        "Text" => {
            output.push('"');
            output.push_str(&crate::formal::quotes::escape_quoted(
                body.str("value").unwrap_or_default(),
                "rust",
            ));
            output.push('"');
        }
        "RattleConfiguration" => write!(
            output,
            "cfg!({})",
            body.str("predicate").unwrap_or_default()
        )
        .unwrap(),
        "RattleFloat" | "RattleInteger" => output.push_str(body.str("value").unwrap_or_default()),
        "Index" | "RattleSlice" | "RattleRange" => {
            if !body.is("RattleRange") {
                write_child(child(body, "array")?, output, 12)?;
                output.push('[');
            }
            if body.is("Index") {
                write_body(child(body, "index")?, output)?;
            } else {
                if let Some(start) = body.node("start") {
                    write_body(start, output)?;
                }
                output.push_str(if body.flag("inclusive") == Some(true) {
                    "..="
                } else {
                    ".."
                });
                if let Some(end) = body.node("end") {
                    write_body(end, output)?;
                }
            }
            if !body.is("RattleRange") {
                output.push(']');
            }
        }
        "RattleProjection" => {
            if let Some(base) = body.node("object") {
                write_child(base, output, 12)?;
            } else {
                output.push_str("self");
            }
            write!(output, ".{name}").unwrap();
        }
        "RattleClosure" => {
            output.push_str(&super::closure_signature(body)?);
            output.push(' ');
            write_body(child(body, "body")?, output)?;
        }
        "RattleInvocation" | "RattleGenericCall" | "Invoke" => {
            if body.is("RattleGenericCall") {
                let target = child(body, "target")?;
                if target.is("Method") {
                    write_child(child(target, "receiver")?, output, 12)?;
                    output.push('.');
                }
                let types = body
                    .nodes("typeArguments")
                    .into_iter()
                    .map(type_text)
                    .collect::<Result<Vec<_>, _>>()?;
                write!(
                    output,
                    "{}::<{}>",
                    target.str("name").unwrap_or_default(),
                    types.join(", ")
                )
                .unwrap();
                for member in body.texts("members") {
                    write!(output, "::{}", identifier(&member)?).unwrap();
                }
                if body.get("arguments").is_none() {
                    return Ok(());
                }
            } else if body.is("Invoke") {
                output.push('(');
                write_body(child(body, "target")?, output)?;
                output.push(')');
            } else if let Some(object) = body.node("object") {
                write_child(object, output, 12)?;
                output.push('.');
            }
            let bang = if body.flag("macro") == Some(true) {
                "!"
            } else {
                ""
            };
            write!(output, "{name}{bang}(").unwrap();
            for (i, arg) in body.nodes("arguments").into_iter().enumerate() {
                if i > 0 {
                    output.push_str(", ");
                }
                write_body(arg, output)?;
            }
            output.push(')');
        }
        "RattleConstruction" => {
            write!(output, "{name} {{ ").unwrap();
            for (i, field) in body.nodes("fields").into_iter().enumerate() {
                if i > 0 {
                    output.push_str(", ");
                }
                super::write_leading(field, output);
                let key = field.str("name").unwrap_or_default();
                output.push_str(key);
                if let Some(expression) = field.node("expression") {
                    output.push_str(": ");
                    write_body(expression, output)?;
                } else {
                    let value = field.str("value").unwrap_or_default();
                    if field.flag("shorthand") != Some(true) || key != value {
                        write!(output, ": {value}").unwrap();
                    }
                }
            }
            output.push_str(" }");
        }
        _ => return Err(invalid("unexpected associated expression")),
    }
    Ok(())
}

fn write_statement_block(
    block: &Node,
    output: &mut String,
    indent: usize,
) -> Result<(), GrammarError> {
    output.push_str(" {");
    for step in block.nodes("statements") {
        output.push('\n');
        let pad = " ".repeat(indent + 4);
        write_indented_comments(step, output, &pad);
        output.push_str(&pad);
        write_step(step, output, indent + 4)?;
    }
    write!(output, "\n{:indent$}}}", "").unwrap();
    Ok(())
}

fn write_step(update: &Node, output: &mut String, indent: usize) -> Result<(), GrammarError> {
    match update.kind.as_str() {
        "RattleLoop" | "While" | "If" => {
            if update.is("RattleLoop") {
                output.push_str("loop");
            } else {
                output.push_str(if update.is("If") { "if " } else { "while " });
                write_body(child(update, "condition")?, output)?;
            }
            let block = child(update, if update.is("If") { "then" } else { "body" })?;
            write_statement_block(block, output, indent)?;
            if let Some(other) = update.node("otherwise") {
                output.push_str(" else");
                if other.is("If") {
                    output.push(' ');
                    write_step(other, output, indent)?;
                } else {
                    write_statement_block(other, output, indent)?;
                }
            }
            return Ok(());
        }
        "Return" => {
            output.push_str("return");
            if let Some(value) = update.node("value") {
                output.push(' ');
                write_body(value, output)?;
            }
            output.push(';');
            return Ok(());
        }
        _ => {}
    }
    if update.is("RattleLocal") {
        output.push_str("let ");
        if update.flag("mutable") == Some(true) {
            output.push_str("mut ");
        }
        output.push_str(identifier(update.str("name").unwrap_or_default())?);
        if let Some(annotation) = update.node("annotation") {
            write!(output, ": {}", type_text(annotation)?).unwrap();
        }
        output.push_str(" = ");
        write_body(child(update, "value")?, output)?;
    } else if update.is("RattleYield") {
        return write_body(child(update, "expression")?, output);
    } else if update.is("Evaluate") {
        write_body(child(update, "expression")?, output)?;
    } else {
        write_body(child(update, "target")?, output)?;
        write!(output, " {} ", update.str("operator").unwrap_or_default()).unwrap();
        write_body(child(update, "value")?, output)?;
    }
    output.push(';');

    Ok(())
}

pub(super) fn write_member(
    node: &Node,
    is_trait: bool,
    output: &mut String,
) -> Result<(), GrammarError> {
    let name = node.str("name").unwrap_or_default();
    if node.is("RattleMacroItem") {
        output.push_str("    ");
        return super::macros::write(node, output);
    }
    if node.is("RattleStorage") {
        output.push_str("    ");
        return write_storage(node, is_trait, output);
    }
    if node.is("RattleAssociatedType") {
        let suffix = match (is_trait, node.node("value")) {
            (true, None) => write_bounds(node)?,
            (false, Some(ty)) if node.nodes("bounds").is_empty() => {
                format!(" = {}", type_text(ty)?)
            }
            _ => return Err(invalid("unexpected associated type definition")),
        };
        write!(output, "    type {name}").unwrap();
        write_parameters(node, output)?;
        output.push_str(&suffix);
        write_where(node, "    ", true, output)?;
        output.push_str(";\n");
        return Ok(());
    }
    if node.is("RattleImport") {
        let term = braced_term(node.str("term").unwrap_or_default());
        writeln!(output, "    ghost {term};").unwrap();
        return Ok(());
    }
    if node.is("RattleAssociatedGhost") {
        let op = if is_trait || node.flag("typed") == Some(true) {
            ":"
        } else {
            " ="
        };
        write!(
            output,
            "    ghost {name}{op} {}",
            braced_term(node.str("term").unwrap_or_default())
        )
        .unwrap();
        if let Some(initial) = node.str("defaultTerm") {
            write!(output, " = {}", braced_term(initial)).unwrap();
        }
        output.push_str(";\n");
        return Ok(());
    }
    if !node.is("RattleMethod") {
        return Err(invalid("unexpected associated member"));
    }
    output.push_str("    ");
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    let mut inputs = Vec::new();
    if let Some(receiver) = node.str("receiver").filter(|v| !v.is_empty()) {
        inputs.push(if let Some(ty) = node.node("receiverType") {
            format!("{receiver}: {}", type_text(ty)?)
        } else {
            receiver.to_owned()
        });
    }
    for p in node.nodes("parameters") {
        let mut attrs = String::new();
        super::write_attributes(p, &mut attrs);
        inputs.push(format!(
            "{attrs}{}{}: {}",
            if p.flag("mutable") == Some(true) {
                "mut "
            } else {
                ""
            },
            if let Some(pattern) = p.node("pattern") {
                super::pattern_text(pattern)?
            } else {
                p.str("name").unwrap_or_default().to_owned()
            },
            type_text(child(p, "fieldType")?)?
        ));
    }
    write!(output, "fn {name}").unwrap();
    write_parameters(node, output)?;
    write!(output, "({})", inputs.join(", ")).unwrap();
    if let Some(result) = node.node("result") {
        write!(output, " -> {}", type_text(result)?).unwrap();
    }
    let clauses = node.nodes("conditions");
    write_where(
        node,
        "    ",
        node.node("body").is_none() && clauses.is_empty(),
        output,
    )?;
    write_conditions(&clauses, "\n        ", output);
    if let Some(body) = node.node("body") {
        output.push_str(
            if clauses.is_empty() && node.nodes("predicates").is_empty() {
                " "
            } else {
                "\n    "
            },
        );
        if body.is("Block") {
            let block = Node::new("RattleBlock").with("body", body.clone());
            write_constant(&block, 1, output)?;
            output.push('\n');
            return Ok(());
        }
        output.push('{');
        for update in node.nodes("updates") {
            output.push('\n');
            write_indented_comments(update, output, "        ");
            output.push_str("        ");
            write_step(update, output, 8)?;
        }
        if !body.is("RattleUnit") {
            output.push('\n');
            write_indented_comments(body, output, "        ");
            output.push_str("        ");
            write_body(body, output)?;
        }
        output.push_str("\n    }\n");
    } else if is_trait || node.flag("declared") == Some(true) {
        output.push_str(";\n");
    } else {
        return Err(invalid("missing method body"));
    }
    Ok(())
}

pub(super) fn write(node: &Node, output: &mut String) -> Result<(), GrammarError> {
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    if node.is("RattleExtern") {
        return write_foreign(node, output);
    }
    let is_trait = node.is("RattleTrait");
    if is_trait {
        write!(output, "trait {}", node.str("name").unwrap_or_default()).unwrap();
        write_parameters(node, output)?;
        output.push_str(&write_bounds(node)?);
    } else if node.is("RattleImpl") {
        output.push_str("impl");
        write_parameters(node, output)?;
        if let Some(target) = node.node("traitType") {
            let sign = if node.flag("negative") == Some(true) {
                "!"
            } else {
                ""
            };
            write!(output, " {sign}{} for", type_text(target)?).unwrap();
        }
        let owner = node.node("owner").ok_or_else(|| invalid("missing owner"))?;
        write!(output, " {}", type_text(owner)?).unwrap();
        if let Some(alias) = node.str("alias") {
            write!(output, " as {}", identifier(alias)?).unwrap();
        }
    } else {
        return Err(invalid("unexpected declaration"));
    }
    write_where(node, "", false, output)?;
    output.push_str(if node.nodes("predicates").is_empty() {
        " {\n"
    } else {
        "\n{\n"
    });
    for member in node.nodes("members") {
        write_indented_comments(member, output, "    ");
        write_member(member, is_trait, output)?;
    }
    super::write_comments(node.nodes("closingComments"), output, "    ");
    output.push_str("}\n");
    Ok(())
}

pub(super) fn read_storage(
    source: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    start: usize,
    is_trait: bool,
) -> Result<Node, GrammarError> {
    let keyword = &tokens[*pos];
    let attrs = source[start..keyword.start].trim();
    *pos += 1;
    let mode = if keyword.word == "static" && token(tokens, *pos) == "mut" {
        *pos += 1;
        "static mut"
    } else {
        keyword.word
    };
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    expect(tokens, pos, ":")?;
    let mut item = Node::new("RattleStorage")
        .with("attributes", attrs)
        .with("mode", mode)
        .with("name", name)
        .with("fieldType", read_type(tokens, pos, 0)?);
    if (!is_trait && mode == "const") || token(tokens, *pos) == "=" {
        expect(tokens, pos, "=")?;
        let function = item
            .node("fieldType")
            .is_some_and(|ty| ty.is("RattleCallableType") && ty.str("name") == Some("fn"));
        let value = if function && token(tokens, *pos + 1) == ";" {
            let name = identifier(token(tokens, *pos))?;
            *pos += 1;
            Node::new("Name").with("name", name)
        } else {
            constant_value(source, tokens, pos, true)?
        };
        item.set("value", value);
    }
    expect(tokens, pos, ";")?;
    Ok(item)
}

pub(super) fn write_storage(
    node: &Node,
    is_trait: bool,
    output: &mut String,
) -> Result<(), GrammarError> {
    let mode = node.str("mode").unwrap_or_default();
    if !matches!(mode, "const" | "static" | "static mut")
        || (is_trait && mode != "const")
        || (!is_trait && mode == "const" && node.node("value").is_none())
    {
        return Err(invalid("invalid storage declaration"));
    }
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    let name = node.str("name").unwrap_or_default();
    write!(
        output,
        "{mode} {name}: {}",
        type_text(child(node, "fieldType")?)?
    )
    .unwrap();
    if let Some(value) = node.node("value") {
        output.push_str(" = ");
        write_constant(value, 0, output)?;
    }
    output.push_str(";\n");
    Ok(())
}
