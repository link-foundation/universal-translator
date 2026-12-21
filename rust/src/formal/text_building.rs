//! Runtime text construction and the reading rules for its native spellings.
use std::collections::HashMap;
use std::sync::LazyLock;

use super::emitter::{Emitter, Format, Result};
use super::languages::Syntax;
use super::numbers::is_real;
use super::objpak_reader::LibrarySource;
use super::real_printing::{find_runtime, names_of};
use super::rules::{parts_to_value, read_percent_format};
use super::versions::split_version;
use crate::meta::{Node, Settings, rewrite, text, walk};

static ROUTINES: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/text-building.json"))
        .expect("text building runtime data")
});

fn runtime_id(id: &str) -> &str {
    if id == "objc" { "c" } else { id }
}

fn base_name(id: &str) -> &'static str {
    if id == "zig" { "utText" } else { "ut_text" }
}

// Keep quotes and backslashes in nested expressions out of Python f-strings.
// Text segments outside replacement fields can still be escaped normally.
pub(super) fn requires_concatenation(syntax: &Syntax, parts: &[Node]) -> bool {
    syntax.text_join_concatenation
        || (syntax.id == "python"
            && parts.iter().filter(|part| !part.is("Text")).any(|part| {
                let mut nested = false;
                walk(part, |item| {
                    nested |= item.is("Text") || item.is("Interpolation");
                });
                nested
            }))
}

pub(super) fn prepare_emitter(e: &mut Emitter, program: &Node) {
    if matches!(e.id(), "pascal" | "ada" | "zig") {
        let (mut interpolations, mut printed) = (0, 0);
        let mut ada_text_storage = false;
        let ada = e.id() == "ada";
        walk(program, |current| {
            if current.is("Interpolation") {
                interpolations += 1;
            }
            if current.is("Print") && current.node("value").is_some_and(|v| v.is("Interpolation")) {
                printed += 1;
            }
            if ada
                && ((current.is("Declaration") && current.str("type") == Some("text"))
                    || current.str("type") == Some("array<text>"))
            {
                ada_text_storage = true;
            }
        });
        e.built_text = interpolations > printed || ada_text_storage;
    }
    if !ROUTINES.contains_key(runtime_id(e.id())) {
        return;
    }
    let base = base_name(e.id());
    let plain = |value: &str| value.to_ascii_lowercase().replace('_', "");
    let names = names_of(program, plain);
    let mut candidate = base.to_owned();
    for suffix in 2.. {
        if !names
            .iter()
            .any(|name| name.starts_with(&plain(&candidate)))
        {
            break;
        }
        candidate = format!("{base}{suffix}");
    }
    e.text_builder = candidate;
}

pub(super) fn runtime_lines(e: &Emitter) -> Vec<String> {
    ROUTINES[runtime_id(e.id())]
        .replace("$TEXT$", &e.text_builder)
        .lines()
        .map(str::to_owned)
        .collect()
}

pub(crate) fn prepare_source(source: &str, syntax: &Syntax) -> LibrarySource {
    find_runtime(
        source,
        syntax,
        ROUTINES.get(runtime_id(syntax.id)),
        Some(base_name(syntax.id)),
    )
}

pub(super) fn c_prelude(e: &Emitter, lines: &mut Vec<String>) {
    if matches!(e.id(), "c" | "objc") && e.uses.contains("text-building") {
        let slice = e
            .runtime_operations
            .iter()
            .any(|(kind, _)| *kind == "TextSlice");
        for header in ["stdarg.h", "stdint.h", "stdio.h", "stdlib.h"]
            .into_iter()
            .chain(slice.then_some("limits.h"))
        {
            let line = format!("#include <{header}>");
            if !lines.contains(&line) {
                lines.push(line);
            }
        }
        lines.push(String::new());
        lines.extend(runtime_lines(e));
    }
}

pub(super) fn c_interpolation(e: &mut Emitter, parts: &[Node]) -> Result<String> {
    e.uses.insert("text-building");
    let mut format = String::new();
    let mut values = Vec::new();
    for part in parts {
        if part.is("Text") {
            format.push_str(&e.escape(part.str("value").unwrap_or_default(), Format::Percent));
            continue;
        }
        let kind = part.str("type");
        format.push_str(
            if is_real(part) || matches!(kind, Some("text" | "boolean")) {
                "%s"
            } else if super::wide_accumulators::wide_argument(&e.syntax, part)
                || part.flag("wideAccumulator") == Some(true)
            {
                "%lld"
            } else {
                "%d"
            },
        );
        let value = super::real_printing::printed(e, part, 0.0)?;
        values.push(if kind == Some("boolean") {
            format!("{}_bool({value})", e.text_builder)
        } else {
            super::wide_accumulators::variadic_value(&e.syntax, part, value)
        });
    }
    values.insert(0, format!("\"{format}\""));
    Ok(format!("{}({})", e.text_builder, values.join(", ")))
}

pub(super) fn constructed_text(parts: Vec<Node>) -> Node {
    let parts = parts.into_iter().flat_map(|part| {
        if part.is("Interpolation") {
            part.node_list("parts")
        } else {
            vec![part]
        }
    });
    let value = parts_to_value(parts.collect());
    if value.is("Text") || value.is("Interpolation") {
        value
    } else {
        Node::new("Interpolation").with("parts", vec![value])
    }
}

fn text_part(value: &Node) -> Node {
    Node::new("BuiltTextPart").with("value", value.clone())
}

fn unwrap_part(value: &Node) -> Node {
    if value.is("BuiltTextPart") {
        value.node("value").expect("converted text part").clone()
    } else {
        value.clone()
    }
}

fn zig_parts(mut format: &str, values: &[&Node]) -> Option<Vec<Node>> {
    let mut values = values.iter();
    let mut literal = String::new();
    let mut parts = Vec::new();
    while let Some(index) = format.find(['{', '}']) {
        literal.push_str(&format[..index]);
        let rest = &format[index..];
        if rest.starts_with("{{") || rest.starts_with("}}") {
            literal.push_str(&rest[..1]);
            format = &rest[2..];
            continue;
        }
        let placeholder = ["{}", "{s}", "{d}", "{any}"]
            .into_iter()
            .find(|pattern| rest.starts_with(pattern))?;
        if !literal.is_empty() {
            parts.push(text(std::mem::take(&mut literal)));
        }
        parts.push((**values.next()?).clone());
        format = &rest[placeholder.len()..];
    }
    literal.push_str(format);
    if !literal.is_empty() {
        parts.push(text(literal));
    }
    values.next().is_none().then_some(parts)
}

pub(super) fn recognize_calls(program: Node, settings: &Settings) -> Node {
    recognize_runtime_calls(program, split_version(&settings.from).0)
}

pub(super) fn recognize_runtime_calls(mut program: Node, id: &str) -> Node {
    let bindings = program.texts("textBuildingBindings");
    if bindings.is_empty() {
        return program;
    }
    program.remove("textBuildingBindings");
    rewrite(program, |current| {
        let callee = current.str("callee").unwrap_or_default();
        let arguments = current.nodes("arguments");
        let matches = |name| bindings.iter().any(|binding| binding == name);
        let (binding, boolean) = if let Some(base) = callee.strip_suffix("_bool") {
            (base, true)
        } else {
            (callee, false)
        };
        if !current.is("Call") || !matches(binding) {
            return current;
        }
        match arguments.as_slice() {
            [value] if id == "fortran" || boolean => return text_part(value),
            [format, tuple] if id == "zig" && format.is("Text") && tuple.is("ArrayLiteral") => {
                if let Some(parts) = zig_parts(
                    format.str("value").unwrap_or_default(),
                    &tuple.nodes("elements"),
                ) {
                    return constructed_text(parts);
                }
            }
            [format, values @ ..]
                if matches!(id, "c" | "objc") && !boolean && format.is("Text") =>
            {
                let values = values
                    .iter()
                    .map(|value| unwrap_part(value))
                    .collect::<Vec<_>>();
                if let Some(parts) =
                    read_percent_format(format.str("value").unwrap_or_default(), &values)
                {
                    return constructed_text(parts);
                }
            }
            _ => {}
        }
        current
    })
}

// Ada.Characters.Latin_1 names the ASCII controls in code point order.
pub(super) const ADA_CONTROLS: [&str; 33] = [
    "NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "HT", "LF", "VT", "FF", "CR",
    "SO", "SI", "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC",
    "FS", "GS", "RS", "US", "DEL",
];

pub(super) fn recognize_native(program: Node, id: &str) -> Node {
    if !matches!(id, "pascal" | "fortran" | "ada") {
        return program;
    }
    rewrite(program, |current| {
        if id == "ada" && current.is("Name") {
            let name = current.str("name").unwrap_or_default().to_ascii_uppercase();
            if let Some(index) = name
                .strip_prefix("ADA.CHARACTERS.LATIN_1.")
                .and_then(|code| ADA_CONTROLS.iter().position(|&item| item == code))
            {
                let byte = if index == 32 { 127 } else { index as u8 };
                return text(char::from(byte));
            }
        }
        if !current.is("Call") {
            return current;
        }
        let callee = current
            .str("callee")
            .unwrap_or_default()
            .to_ascii_lowercase();
        let arguments = current.nodes("arguments");
        let is_call = |value: &Node, callee: &str| {
            value.is("Call")
                && value
                    .str("callee")
                    .is_some_and(|written| written.eq_ignore_ascii_case(callee))
        };
        match (id, callee.as_str(), arguments.as_slice()) {
            ("pascal", "system.chr", [value]) if value.is("Number") => {
                match value.number("value") {
                    Some(0.0) => text("\0"),
                    Some(10.0) => text("\n"),
                    Some(13.0) => text("\r"),
                    _ => current,
                }
            }
            ("pascal", "system.concat", _) => {
                Node::new("BuiltTextJoin").with("parts", current.node_list("arguments"))
            }
            ("pascal", "sysutils.inttostr", [value]) => text_part(value),
            ("pascal", "sysutils.lowercase", [value]) if is_call(value, "sysutils.booltostr") => {
                match value.nodes("arguments").as_slice() {
                    [part, flag] if flag.flag("value") == Some(true) => text_part(part),
                    _ => current,
                }
            }
            ("fortran", "trim", [value]) if is_call(value, "merge") => {
                match value.nodes("arguments").as_slice() {
                    [yes, no, part]
                        if yes.is("Text")
                            && no.is("Text")
                            && yes.str("value") == Some("true ")
                            && no.str("value") == Some("false") =>
                    {
                        text_part(part)
                    }
                    _ => current,
                }
            }
            (
                "ada",
                "ada.strings.unbounded.to_string" | "ada.strings.unbounded.to_unbounded_string",
                [value],
            ) => (*value).clone(),
            ("ada", "ada.strings.fixed.trim", [value, side])
                if value.is("AdaTextImage")
                    && side
                        .str("name")
                        .is_some_and(|name| name.eq_ignore_ascii_case("ada.strings.left")) =>
            {
                text_part(value.node("value").expect("image operand"))
            }
            ("ada", "ada.characters.handling.to_lower", [value]) if value.is("AdaTextImage") => {
                text_part(value.node("value").expect("image operand"))
            }
            _ => current,
        }
    })
}

pub(super) fn finish_native(program: Node, settings: &Settings) -> Node {
    if !matches!(
        split_version(&settings.from).0,
        "pascal" | "fortran" | "ada"
    ) {
        return program;
    }
    rewrite(program, |current| {
        let parts = if current.is("BuiltTextPart") {
            current.node("value").into_iter().collect()
        } else if current.is("BuiltTextJoin") {
            current.nodes("parts")
        } else if current.is("Binary") && current.str("operator") == Some("concatenate") {
            [current.node("left"), current.node("right")]
                .into_iter()
                .flatten()
                .collect()
        } else {
            return current;
        };
        constructed_text(parts.into_iter().cloned().collect())
    })
}
