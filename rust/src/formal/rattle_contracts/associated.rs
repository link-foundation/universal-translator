//! Trait declarations and implementations with associated ghost definitions.
use super::{
    GrammarError, Node, Token, after_attributes, conditions, identifier, invalid, proposition,
    read_type, token, top_level, type_parameters, type_text, write_conditions, write_parameters,
};
use regex::Regex;
use std::collections::HashSet;
use std::fmt::Write;
use std::sync::LazyLock;

// Leave ordinary generated impl blocks with the executable reader.
pub(super) fn has_obligations(source: &str) -> bool {
    static OBLIGATION: LazyLock<Regex> = LazyLock::new(|| {
        Regex::new(r#"\bfor\s+["']|#\s*\[\s*total\b|\b(?:ghost|requires|ensures|total_if|always|panics_only_if|canceled|spec)\b"#).unwrap()
    });
    OBLIGATION.is_match(source)
}

fn expect(tokens: &[Token<'_>], pos: &mut usize, word: &str) -> Result<(), GrammarError> {
    if token(tokens, *pos) != word {
        return Err(invalid(&format!("expected {word}")));
    }
    *pos += 1;
    Ok(())
}

fn initializers(code: &str) -> Result<Vec<Node>, GrammarError> {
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
        expect(&tokens, &mut pos, ":")?;
        let value = token(&tokens, pos);
        if value.is_empty() || !value.bytes().all(|b| b.is_ascii_digit()) {
            return Err(invalid("expected integer initializer"));
        }
        fields.push(
            Node::new("RattleInitializer")
                .with("name", name)
                .with("value", value),
        );
        pos += 1;
        if pos < tokens.len() {
            expect(&tokens, &mut pos, ",")?;
        }
    }
    Ok(fields)
}

fn method_body(
    source: &str,
    body: Option<&Token<'_>>,
    receiver: &str,
) -> Result<Node, GrammarError> {
    let body = body
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected method body"))?;
    let code = &source[body.start + 1..body.end - 1];
    let tokens = top_level(code, false)?;
    match tokens.as_slice() {
        [base, dot, field] if !receiver.is_empty() && base.word == "self" && dot.word == "." => {
            Ok(Node::new("RattleProjection").with("name", identifier(field.word)?))
        }
        [name, fields] if fields.word == "{" => Ok(Node::new("RattleConstruction")
            .with("name", identifier(name.word)?)
            .with(
                "fields",
                initializers(&code[fields.start + 1..fields.end - 1])?,
            )),
        _ => Err(invalid("unsupported associated expression")),
    }
}

fn method(
    code: &str,
    tokens: &[Token<'_>],
    pos: &mut usize,
    is_trait: bool,
) -> Result<Node, GrammarError> {
    let start = tokens[*pos].start;
    *pos = after_attributes(tokens, *pos)?;
    expect(tokens, pos, "fn")?;
    let attrs = code[start..tokens[*pos - 1].start].trim();
    let name = identifier(token(tokens, *pos))?;
    *pos += 1;
    expect(tokens, pos, "(")?;
    let receiver = if token(tokens, *pos) == "&" {
        *pos += 1;
        expect(tokens, pos, "self")?;
        "&self"
    } else {
        ""
    };
    for word in [")", "-", ">"] {
        expect(tokens, pos, word)?;
    }
    let result = read_type(tokens, pos, 0)?;
    let mut node = Node::new("RattleMethod")
        .with("attributes", attrs)
        .with("name", name)
        .with("receiver", receiver)
        .with("result", result)
        .with("conditions", conditions(code, tokens, pos)?);
    if !is_trait || token(tokens, *pos) != ";" {
        node.set("body", method_body(code, tokens.get(*pos), receiver)?);
    }
    *pos += 1;
    Ok(node)
}

fn members(code: &str, is_trait: bool) -> Result<Vec<Node>, GrammarError> {
    let tokens = top_level(code, false)?;
    let mut items = Vec::new();
    let mut names = HashSet::new();
    let mut pos = 0;
    while pos < tokens.len() {
        let node = if tokens[pos].word == "ghost" {
            let name = identifier(token(&tokens, pos + 1))?;
            pos += 2;
            expect(&tokens, &mut pos, if is_trait { ":" } else { "=" })?;
            let term = proposition(code, tokens.get(pos))?;
            pos += 1;
            expect(&tokens, &mut pos, ";")?;
            Node::new("RattleAssociatedGhost")
                .with("name", name)
                .with("term", term)
        } else {
            method(code, &tokens, &mut pos, is_trait)?
        };
        if !names.insert(node.str("name").unwrap_or_default().to_owned()) {
            return Err(invalid("duplicate associated member"));
        }
        items.push(node);
    }
    Ok(items)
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
    node.set("parameters", type_parameters(tokens, &mut index)?);
    if !is_trait {
        let mut owner = read_type(tokens, &mut index, 0)?;
        if token(tokens, index) == "for" {
            node.set("traitType", owner);
            index += 1;
            owner = read_type(tokens, &mut index, 0)?;
        }
        node.set("owner", owner);
    }
    let body = tokens
        .get(index)
        .filter(|t| t.word == "{")
        .ok_or_else(|| invalid("expected associated members"))?;
    node.set(
        "members",
        members(&source[body.start + 1..body.end - 1], is_trait)?,
    );
    Ok((node, index))
}

fn write_body(body: &Node, output: &mut String) -> Result<(), GrammarError> {
    let name = body.str("name").unwrap_or_default();
    match body.kind.as_str() {
        "RattleProjection" => write!(output, "self.{name}").unwrap(),
        "RattleConstruction" => {
            let fields = body
                .nodes("fields")
                .into_iter()
                .map(|field| {
                    format!(
                        "{}: {}",
                        field.str("name").unwrap_or_default(),
                        field.str("value").unwrap_or_default()
                    )
                })
                .collect::<Vec<_>>();
            write!(output, "{name} {{ {} }}", fields.join(", ")).unwrap();
        }
        _ => return Err(invalid("unexpected associated expression")),
    }
    Ok(())
}

fn write_member(node: &Node, is_trait: bool, output: &mut String) -> Result<(), GrammarError> {
    let name = node.str("name").unwrap_or_default();
    if node.is("RattleAssociatedGhost") {
        let op = if is_trait { ":" } else { " =" };
        writeln!(
            output,
            "    ghost {name}{op} {{ {} }};",
            node.str("term").unwrap_or_default()
        )
        .unwrap();
        return Ok(());
    }
    if !node.is("RattleMethod") {
        return Err(invalid("unexpected associated member"));
    }
    output.push_str("    ");
    if let Some(attrs) = node.str("attributes").filter(|s| !s.is_empty()) {
        write!(output, "{attrs} ").unwrap();
    }
    let result = type_text(
        node.node("result")
            .ok_or_else(|| invalid("missing method result"))?,
    )?;
    write!(
        output,
        "fn {name}({}) -> {result}",
        node.str("receiver").unwrap_or_default()
    )
    .unwrap();
    let clauses = node.nodes("conditions");
    write_conditions(&clauses, "        ", output);
    if let Some(body) = node.node("body") {
        output.push_str(if clauses.is_empty() { " " } else { "\n    " });
        output.push_str("{\n        ");
        write_body(body, output)?;
        output.push_str("\n    }\n");
    } else if is_trait {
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
    let is_trait = node.is("RattleTrait");
    if is_trait {
        write!(output, "trait {}", node.str("name").unwrap_or_default()).unwrap();
        write_parameters(node, output);
    } else if node.is("RattleImpl") {
        output.push_str("impl");
        write_parameters(node, output);
        if let Some(target) = node.node("traitType") {
            write!(output, " {} for", type_text(target)?).unwrap();
        }
        let owner = node.node("owner").ok_or_else(|| invalid("missing owner"))?;
        write!(output, " {}", type_text(owner)?).unwrap();
    } else {
        return Err(invalid("unexpected declaration"));
    }
    output.push_str(" {\n");
    for member in node.nodes("members") {
        write_member(member, is_trait, output)?;
    }
    output.push_str("}\n");
    Ok(())
}
