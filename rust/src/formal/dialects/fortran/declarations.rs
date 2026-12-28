//! Declarations and scoped imports for the Fortran reader.

use super::GrammarError;
use super::{Result_, TextScope};
use crate::formal::lexer::TokenType;
use crate::formal::parser::{Parsed, Parser};
use crate::meta::{Node, walk};
use std::collections::HashMap;

/// The meta type of a declaration's first word.
pub(super) fn type_word(word: &str) -> Option<&'static str> {
    match word.to_ascii_lowercase().as_str() {
        "integer" => Some("integer"),
        "real" => Some("real"),
        "logical" => Some("boolean"),
        "character" => Some("text"),
        _ => None,
    }
}

pub(super) fn specification(
    p: &mut Parser,
    items: &mut Vec<Node>,
) -> Parsed<HashMap<String, &'static str>> {
    let mut types = HashMap::new();
    let mut scope = TextScope {
        character_aliases: p.state::<Result_>().host_character_aliases.clone(),
        error_aliases: p.state::<Result_>().host_error_aliases.clone(),
        ..TextScope::default()
    };
    loop {
        p.skip_lines();
        if p.accept("use") {
            if !read_character_import(p, &mut scope) && !read_error_import(p, &mut scope) {
                let module = p.expect_name()?;
                p.state::<Result_>().common_library |=
                    module.eq_ignore_ascii_case("common_library");
                items.push(Node::new("Import").with("text", format!("use {module}")));
            }
        } else if p.is("implicit") {
            p.skip_line();
        } else if line_has(p, "::") {
            declaration(p, &mut types, &mut scope)?;
        } else {
            p.state::<Result_>().text_scope = scope;
            return Ok(types);
        }
    }
}

pub(super) const CONTROL_CHARACTERS: [(&str, &str, &str); 3] = [
    ("\0", "ut_text_nul", "c_null_char"),
    ("\r", "ut_text_cr", "c_carriage_return"),
    ("\t", "ut_text_tab", "c_horizontal_tab"),
];

fn read_character_import(p: &mut Parser, scope: &mut TextScope) -> bool {
    let prefix = [",", "intrinsic", "::", "iso_c_binding", ",", "only", ":"];
    let suffix = prefix.len() + 1;
    if !prefix
        .iter()
        .enumerate()
        .all(|(index, token)| p.is_at(token, index))
        || p.kind(prefix.len()) != TokenType::Name
        || !p.is_at("=>", suffix)
        || !matches!(p.kind(suffix + 2), TokenType::Newline | TokenType::Comment)
    {
        return false;
    }
    let Some((value, _, _)) = CONTROL_CHARACTERS
        .into_iter()
        .find(|(_, _, name)| p.is_at(name, suffix + 1))
    else {
        return false;
    };
    scope
        .character_aliases
        .insert(p.peek(prefix.len()).value.to_ascii_lowercase(), value);
    p.position += suffix + 2;
    true
}

fn read_error_import(p: &mut Parser, scope: &mut TextScope) -> bool {
    let module_offset = if p.is(",") {
        if !p.is_at("intrinsic", 1) || !p.is_at("::", 2) {
            return false;
        }
        3
    } else {
        usize::from(p.is("::"))
    };
    let prefix = ["iso_fortran_env", ",", "only", ":"];
    if !prefix
        .iter()
        .enumerate()
        .all(|(offset, token)| p.is_at(token, module_offset + offset))
    {
        return false;
    }
    let alias_offset = module_offset + prefix.len();
    let unit_offset = alias_offset
        + if p.is_at("=>", alias_offset + 1) {
            2
        } else {
            0
        };
    if p.kind(alias_offset) != TokenType::Name
        || !p.is_at("error_unit", unit_offset)
        || !matches!(
            p.kind(unit_offset + 1),
            TokenType::Newline | TokenType::Comment
        )
    {
        return false;
    }
    scope
        .error_aliases
        .insert(p.value(alias_offset).to_ascii_lowercase());
    p.position += unit_offset + 1;
    true
}

fn declaration(
    p: &mut Parser,
    types: &mut HashMap<String, &'static str>,
    scope: &mut TextScope,
) -> Parsed<()> {
    let head = p.next_value()?.to_ascii_lowercase();
    let kind = type_word(&head);
    let mut modifiers = String::new();
    while !p.accept("::") {
        modifiers.push_str(&p.next_value()?.to_ascii_lowercase());
    }
    let byte_character = head == "character"
        && matches!(
            modifiers.strip_suffix(",intent(in)").unwrap_or(&modifiers),
            "(*)" | "(len=*)"
        );
    let array_type = match kind {
        Some("integer") => Some("array"),
        Some("real") => Some("array<real>"),
        Some("text") => Some("array<text>"),
        _ if head == "type" && modifiers.starts_with("(ut_key)") => Some("array<text>"),
        _ => None,
    };
    loop {
        let binding = p.expect_name()?.to_ascii_lowercase();
        let shape_suffix = array_type.is_some() && p.is("(") && p.is_at(":", 1) && p.is_at(")", 2);
        if shape_suffix {
            p.position += 3;
        }
        let kind = if shape_suffix || modifiers.contains(",dimension(:)") {
            array_type.or(kind)
        } else {
            kind
        };
        scope.character_aliases.remove(&binding);
        scope.error_aliases.remove(&binding);
        if let Some(kind) = kind {
            types.insert(binding.clone(), kind);
            if head == "type" && kind == "array<text>" {
                scope.boxed_arrays.insert(binding.clone());
            }
            if kind == "array" {
                scope.integer_arrays.insert(binding.clone());
            }
            if kind.starts_with("array") {
                scope.arrays.insert(binding.clone());
            }
        }
        if kind == Some("integer") {
            scope.integer.insert(binding.clone());
            if modifiers.is_empty() {
                scope.default_integers.insert(binding.clone());
            }
        }
        if head == "intrinsic" {
            scope.intrinsics.insert(binding.clone());
        }
        if byte_character && kind == Some("text") {
            scope.byte_text.insert(binding);
        }
        if !p.accept(",") {
            return Ok(());
        }
    }
}

fn line_has(p: &Parser, symbol: &str) -> bool {
    let mut offset = 0;
    while p.kind(offset) != TokenType::Newline {
        if p.kind(offset) == TokenType::End || p.is_at("[", offset) {
            return false;
        }
        if p.is_at(symbol, offset) {
            return true;
        }
        offset += 1;
    }
    false
}

pub(super) fn integer_constructor(p: &mut Parser) -> Parsed {
    p.position += 6;
    let elements = p.element_list("]")?;
    if elements.is_empty() {
        return Ok(Node::new("ArrayLiteral").with("elements", elements));
    }
    let scope = &p.state::<Result_>().text_scope;
    let declared = |v: &Node, ty: &str| {
        if v.is("Call") {
            return ty == "integer";
        }
        let names = if ty == "array" {
            &scope.integer_arrays
        } else {
            &scope.integer
        };
        v.is("Name")
            && v.str("name")
                .is_some_and(|id| names.contains(&id.to_ascii_lowercase()))
    };
    if let [array, value] = elements.as_slice()
        && declared(array, "array")
        && crate::formal::c_array_growth::integer_append_value(value, &declared)
    {
        let line = p.current().line;
        let calls = &mut p.state::<Result_>().append_calls;
        walk(value, |v| {
            if v.is("Call")
                && let Some(callee) = v.str("callee")
            {
                calls.push((
                    callee.to_ascii_lowercase(),
                    v.nodes("arguments").len(),
                    line,
                ));
            }
        });
        return Ok(Node::new("Call")
            .with("callee", "$fortranAppend")
            .with("arguments", elements)
            .with("type", "array"));
    }
    Err(GrammarError::syntax(
        "Expected an integer array and scalar",
        p.current().line,
    ))
}

// Procedures can follow the constructor in CONTAINS. Validate their argument
// and return types before treating the constructor as an owned append.
pub(super) fn check_append_calls(calls: &[(String, usize, usize)], items: &[Node]) -> Parsed<()> {
    if calls.is_empty() {
        return Ok(());
    }
    let mut arities = HashMap::new();
    for item in items.iter().filter(|item| item.is("Function")) {
        let key = item.str("name").unwrap_or_default().to_ascii_lowercase();
        let params = item.nodes("parameters");
        let valid = !arities.contains_key(&key)
            && item.str("returnType") == Some("integer")
            && params.iter().all(|p| p.str("type") == Some("integer"));
        arities.insert(key, valid.then_some(params.len()));
    }
    for (callee, count, line) in calls {
        if arities.get(callee) != Some(&Some(*count)) {
            return Err(GrammarError::syntax(
                "Expected an integer array and scalar",
                *line,
            ));
        }
    }
    Ok(())
}

pub(super) fn boxed_constructor(p: &mut Parser) -> Parsed {
    p.position += 3;
    if p.accept("]") {
        return Ok(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
    }
    let array = p.expect_name()?;
    if !p
        .state::<Result_>()
        .text_scope
        .boxed_arrays
        .contains(&array.to_ascii_lowercase())
    {
        return Err(GrammarError::syntax(
            "Expected a ut_key array",
            p.current().line,
        ));
    }
    p.expect(",")?;
    p.expect("ut_key")?;
    p.expect("(")?;
    let value = p.expression()?;
    p.expect(")")?;
    p.expect("]")?;
    Ok(Node::new("Call")
        .with("callee", "$fortranAppend")
        .with(
            "arguments",
            vec![Node::new("Name").with("name", array), value],
        )
        .with("type", "array<text>"))
}

pub(super) fn read_subroutine(p: &mut Parser, expression: Node) -> Parsed {
    let state = p.state::<Result_>();
    if !state.common_library
        || !expression
            .str("callee")
            .is_some_and(|id| id.eq_ignore_ascii_case("ut_append_text"))
    {
        return Ok(Node::new("Evaluate").with("expression", expression));
    }
    let arguments = expression.nodes("arguments");
    if let [array, value] = arguments.as_slice()
        && array.is("Name")
        && let Some(id) = array.str("name")
        && state
            .text_scope
            .boxed_arrays
            .contains(&id.to_ascii_lowercase())
    {
        let append = Node::new("Call")
            .with("callee", "$fortranAppend")
            .with("arguments", vec![(*array).clone(), (*value).clone()])
            .with("type", "array<text>");
        return Ok(Node::new("Assignment")
            .with("name", id)
            .with("operator", "=")
            .with("value", append));
    }
    Err(GrammarError::syntax(
        "Expected a ut_key array and text",
        p.current().line,
    ))
}
