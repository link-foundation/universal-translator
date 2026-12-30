//! Preserve C++ character and integer stream overloads.
use super::rules::parts_to_value;
use crate::meta::{Node, number, rewrite, runtime_operations::operation, text, walk};
use crate::source_origins::inherit;
use std::collections::HashMap;

// Do not assume signedness of plain char or treat a multicharacter
// literal as a Unicode scalar.
pub(super) fn character_code(raw: &str) -> Option<u8> {
    let code = match raw.as_bytes() {
        [byte] if *byte != b'\\' => *byte,
        [b'\\', value @ (b'\\' | b'\'' | b'"' | b'?')] => *value,
        b"\\a" => 7,
        b"\\b" => 8,
        b"\\t" => 9,
        b"\\n" => 10,
        b"\\v" => 11,
        b"\\f" => 12,
        b"\\r" => 13,
        [b'\\', b'x', digits @ ..] if digits.iter().all(u8::is_ascii_hexdigit) => {
            u8::from_str_radix(&raw[2..], 16).ok()?
        }
        [b'\\', digits @ ..]
            if digits.len() <= 3 && digits.iter().all(|c| matches!(*c, b'0'..=b'7')) =>
        {
            u8::from_str_radix(&raw[1..], 8).ok()?
        }
        _ => return None,
    };
    code.is_ascii().then_some(code)
}

fn constant(item: &Node) -> Option<i32> {
    let n = match item.kind.as_str() {
        "CppCharacter" => i32::from(character_code(item.str("raw")?)?),
        "Number" if item.str("type") == Some("integer") => {
            item.number("value")
                .filter(|v| v.fract() == 0.0 && v.abs() <= 32767.0)? as i32
        }
        "CppIntegralCast" => {
            let value = constant(item.node("operand")?)?;
            match item.str("castType")? {
                "int" => value,
                "char" if (0..128).contains(&value) => value,
                _ => return None,
            }
        }
        "Binary" => {
            let a = constant(item.node("left")?)?;
            let b = constant(item.node("right")?)?;
            match item.str("operator")? {
                "add" => a + b,
                "subtract" => a - b,
                "multiply" => a * b,
                // No signed width assumption or negative shifts.
                "rightShift" if a >= 0 && (0..16).contains(&b) => a >> b,
                "leftShift" if a >= 0 && (0..16).contains(&b) => a << b,
                _ => return None,
            }
        }
        _ => return None,
    };
    (n.abs() <= 32767).then_some(n)
}

fn field(part: &Node) -> Option<Node> {
    if part.is("Binary") && matches!(part.str("operator"), Some("rightShift" | "leftShift")) {
        return Some(number(f64::from(constant(part)?)).with("type", "integer"));
    }
    if part.is("SizeOf") {
        let operand = part.node("operand")?;
        if (operand.is("Name") && operand.str("name") == Some("char"))
            || (operand.is("CppCharacter") && character_code(operand.str("raw")?).is_some())
        {
            return Some(number(1.0).with("type", "integer"));
        }
    }
    if !part.is("CppCharacter") && !part.is("CppIntegralCast") {
        return None;
    }
    let value = constant(part)?;
    Some(if part.str("castType") == Some("int") {
        number(f64::from(value)).with("type", "integer")
    } else {
        text(char::from(value as u8).to_string())
    })
}

fn printed(item: &Node) -> Option<Node> {
    if !item.is("Print") {
        return None;
    }
    let original = item.node("value")?;
    let source = if original.is("Interpolation") {
        original.nodes("parts")
    } else {
        vec![original]
    };
    let mut changed = false;
    let mut parts: Vec<_> = source
        .into_iter()
        .map(|part| {
            if let Some(value) = field(part) {
                changed = true;
                inherit(value, part)
            } else {
                part.clone()
            }
        })
        .collect();
    if !changed {
        return None;
    }
    let mut newline = item.flag("newline")?;
    if !newline
        && let Some(last) = parts.last_mut()
        && last.is("Text")
        && let Some(value) = last.str("value")?.strip_suffix('\n')
    {
        newline = true;
        *last = inherit(text(value), last);
    }
    let mut result = parts_to_value(parts);
    if result.is("Text") || result.is("Interpolation") {
        result = result.with("type", "text");
    }
    Some(
        item.clone()
            .with("value", inherit(result, original))
            .with("newline", newline),
    )
}

// A byte offset and a Unicode scalar index agree when the prefix through
// the indexed character is ASCII. Reject escapes and implicit C-string
// truncation until the reader proves the bytes of the original literal.
fn plain_literal(item: &Node, required: usize) -> Option<bool> {
    let origin = item.origin.as_ref()?;
    let &(start, end) = origin.spans.first()?;
    let raw = origin.source.get(start..end)?;
    let value = item.str("value")?;
    Some(
        item.is("Text")
            && !raw.contains('\\')
            && !value.contains('\0')
            && value.get(..required)?.is_ascii(),
    )
}

type Required = HashMap<String, usize>;

fn callers_prove(program: &Node, function: &Node, required: &Required) -> bool {
    let name = function.str("name");
    let parameters = function.nodes("parameters");
    let mut ok = true;
    let mut calls = 0;
    walk(program, |item| {
        if item.is("Call") && item.str("callee") == name {
            calls += 1;
            let args = item.nodes("arguments");
            ok &= args.len() == parameters.len()
                && args.iter().zip(&parameters).all(|(arg, param)| {
                    param
                        .str("name")
                        .and_then(|id| required.get(id))
                        .is_some_and(|n| plain_literal(arg, *n) == Some(true))
                });
        } else if !item.is("Function") && item.str("name") == name {
            ok = false;
        }
    });
    ok && calls > 0
}

fn collect(item: &Node, required: &mut Required, parts: &mut Vec<Node>) -> Option<()> {
    let field = match item.kind.as_str() {
        "CppCharacterConcat" if item.str("operator") == Some("add") => {
            collect(item.node("left")?, required, parts)?;
            return collect(item.node("right")?, required, parts);
        }
        "Name" if required.contains_key(item.str("name")?) => item.clone().with("type", "text"),
        "CppCharacter" => {
            let code = character_code(item.str("raw")?)?;
            if code == 0 {
                return None;
            }
            text(char::from(code).to_string())
        }
        "Index" => {
            let receiver = item.node("array")?;
            let index = item.node("index")?;
            if !receiver.is("Name") || !index.is("Number") || index.str("type") != Some("integer") {
                return None;
            }
            let n = index.number("value")?;
            if n.fract() != 0.0 || !(0.0..=9_007_199_254_740_991.0).contains(&n) {
                return None;
            }
            let count = required.get_mut(receiver.str("name")?)?;
            *count = (*count).max((n as usize).checked_add(1)?);
            operation("TextItem")?
                .expression(vec![receiver.clone().with("type", "text"), index.clone()])?
        }
        _ => return None,
    };
    parts.push(inherit(field, item));
    Some(())
}

fn concat_function(program: &Node, function: &Node) -> Option<Node> {
    let body = function.node("body")?;
    let statements = body.nodes("statements");
    let [first] = statements.as_slice() else {
        return None;
    };
    let original = first.node("value")?;
    if function.str("returnType") != Some("text")
        || !first.is("Return")
        || !original.is("CppCharacterConcat")
    {
        return None;
    }
    let name = function.str("name")?;
    if program
        .nodes("functions")
        .iter()
        .filter(|f| f.str("name") == Some(name))
        .count()
        != 1
    {
        return None;
    }
    let mut required = Required::new();
    let mut parameters = Vec::new();
    for param in function.nodes("parameters") {
        if param.str("type") != Some("text")
            && param.str("cppType") != Some("source:const std :: string &")
        {
            return None;
        }
        let id = param.str("name")?;
        required.insert(id.to_owned(), 0);
        parameters.push(Node::new("Parameter").with("name", id).with("type", "text"));
    }
    let mut parts = Vec::new();
    collect(original, &mut required, &mut parts)?;
    if !callers_prove(program, function, &required) {
        return None;
    }
    let value = inherit(parts_to_value(parts).with("type", "text"), original);
    let result = (*first).clone().with("value", value);
    let updated = body.clone().with("statements", vec![result]);
    Some(
        function
            .clone()
            .with("parameters", parameters)
            .with("body", updated),
    )
}

pub(super) fn lower(mut program: Node, to: &str) -> Node {
    if to == "cpp" {
        return program;
    }
    if !program.nodes("functions").is_empty()
        && program
            .texts("imports")
            .iter()
            .any(|s| s == "#include <string>")
    {
        let functions: Vec<_> = program
            .nodes("functions")
            .into_iter()
            .map(|f| concat_function(&program, f).unwrap_or_else(|| f.clone()))
            .collect();
        program.set("functions", functions);
    }
    if !program
        .texts("imports")
        .iter()
        .any(|s| s == "#include <iostream>")
    {
        return program;
    }
    rewrite(program, |item| printed(&item).unwrap_or(item))
}
