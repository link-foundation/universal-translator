use std::collections::HashMap;
use std::sync::LazyLock;

use super::lowering::{Instruction, LoweredProgram, Procedure};
use super::machine_shared::all_functions;

static NATIVE: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/native-real-printing.json"
    ))
    .expect("valid native real runtime")
});
static MANAGED: LazyLock<HashMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/managed-real-printing.json"
    ))
    .expect("valid managed real runtime")
});

pub(super) fn uses(program: &LoweredProgram, instruction: &Instruction) -> bool {
    all_functions(program).any(|item| item.code.contains(instruction))
}

pub(super) fn native_runtime(program: &LoweredProgram, language: &str) -> Vec<String> {
    if uses(program, &Instruction::PrintReal)
        || uses(program, &Instruction::RealArithmetic("remainder"))
    {
        ["".to_owned()]
            .into_iter()
            .chain(NATIVE[language].lines().map(str::to_owned))
            .chain(["".to_owned()])
            .collect()
    } else {
        Vec::new()
    }
}

pub(super) fn managed_runtime(language: &str) -> impl Iterator<Item = String> {
    MANAGED[language].lines().map(str::to_owned)
}

pub(super) fn real_bits(value: f64) -> String {
    format!("0x{:016X}", value.to_bits())
}

pub(super) fn real_literal(value: f64) -> String {
    let written = crate::meta::format_number(value);
    if value == 0.0 && value.is_sign_negative() {
        return "-0.0".to_owned();
    }
    let (mantissa, exponent) = written
        .split_once('e')
        .map_or((written.as_str(), ""), |(left, right)| (left, right));
    let decimal = if mantissa.contains('.') { "" } else { ".0" };
    if exponent.is_empty() {
        format!("{mantissa}{decimal}")
    } else {
        format!("{mantissa}{decimal}e{exponent}")
    }
}

pub(super) fn floating_operator(operator: &str) -> &'static str {
    match operator {
        "add" => "add",
        "subtract" => "sub",
        "multiply" => "mul",
        "divide" => "div",
        _ => "rem",
    }
}

pub(super) fn x86_jump(relation: &str, label: &str, when: bool, gas: bool) -> Vec<String> {
    let (yes, no, ordered) = match relation {
        "equal" => ("e", "ne", Some(true)),
        "notEqual" => ("ne", "e", Some(false)),
        "less" => ("b", "ae", Some(true)),
        "lessOrEqual" => ("be", "a", Some(true)),
        "greater" => ("a", "be", None),
        _ => ("ae", "b", None),
    };
    let (result, parity) = if gas { ("%al", "%cl") } else { ("al", "cl") };
    let mut lines = vec![format!("set{} {result}", if when { yes } else { no })];
    if let Some(ordered) = ordered {
        let reject = ordered == when;
        let registers = if gas {
            format!("{parity}, {result}")
        } else {
            format!("{result}, {parity}")
        };
        lines.push(format!("set{} {parity}", if reject { "np" } else { "p" }));
        lines.push(format!("{} {registers}", if reject { "and" } else { "or" }));
    }
    lines.push(format!("test {result}, {result}"));
    lines.push(format!("jnz {label}"));
    lines
}

pub(super) fn arm_condition(relation: &str, when: bool) -> &'static str {
    let (yes, no) = match relation {
        "equal" => ("eq", "ne"),
        "notEqual" => ("ne", "eq"),
        "less" => ("mi", "pl"),
        "lessOrEqual" => ("ls", "hi"),
        "greater" => ("gt", "le"),
        _ => ("ge", "lt"),
    };
    if when { yes } else { no }
}

pub(super) fn opposite(relation: &str) -> &'static str {
    match relation {
        "equal" => "notEqual",
        "notEqual" => "equal",
        "less" => "greaterOrEqual",
        "lessOrEqual" => "greater",
        "greater" => "lessOrEqual",
        _ => "less",
    }
}

/// Store types that the machine representation does not distinguish.
pub(super) fn type_comment(item: &Procedure, prefix: &str, managed: bool) -> Option<String> {
    let types = [&item.return_type]
        .into_iter()
        .chain(&item.slot_types)
        .enumerate()
        .map(|(index, kind)| match kind.as_str() {
            // A pointer parameter has no local allocation to reveal its array type.
            "array" if !managed && (1..=item.parameter_count).contains(&index) => "array",
            "boolean" if index > 0 => "boolean",
            "text" | "array<text>" => kind.as_str(),
            "real" | "array<real>" if !managed => kind.as_str(),
            _ => "_",
        })
        .collect::<Vec<_>>();
    types
        .iter()
        .any(|kind| *kind != "_")
        .then(|| format!("{prefix} @types {}", types.join(" ")))
}

pub(super) fn native_source<'a>(source: &'a str, language: &str) -> std::borrow::Cow<'a, str> {
    let runtime = &NATIVE[language];
    match source.find(runtime) {
        Some(start) => {
            std::borrow::Cow::Owned([&source[..start], &source[start + runtime.len()..]].concat())
        }
        None => std::borrow::Cow::Borrowed(source),
    }
}
