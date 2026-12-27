//! Preserve C++ character and integer stream overloads.
use super::rules::parts_to_value;
use crate::meta::{Node, number, rewrite, text};
use crate::source_origins::inherit;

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
                _ => return None,
            }
        }
        _ => return None,
    };
    (n.abs() <= 32767).then_some(n)
}

fn field(part: &Node) -> Option<Node> {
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

pub(super) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp"
        || !program
            .texts("imports")
            .iter()
            .any(|s| s == "#include <iostream>")
    {
        return program;
    }
    rewrite(program, |item| printed(&item).unwrap_or(item))
}
