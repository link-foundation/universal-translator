//! Read and write the closed indexed recurrence from its executable SQL.
use super::lexer::{TokenType, tokenize};
use super::parser::{Parsed, Parser};
use crate::meta::Node;
use crate::meta::sqlite_indexed_array::{BINDING_SLOTS, IndexedArray, slot_name};
use crate::meta::sqlite_recurrence::Diagnostic;
use std::sync::LazyLock;

static TEMPLATE: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/sqlite-indexed-array.json"))
        .expect("valid SQLite indexed array query template")
});
const MARKER: &str = "ut_template_";

#[derive(Default)]
pub(crate) struct IndexedArrayRead(pub(crate) bool);

pub(super) fn expand(template: &str, mut substitution: impl FnMut(&str) -> String) -> String {
    let mut output = String::new();
    let mut rest = template;
    while let Some((before, after)) = rest.split_once('@') {
        output.push_str(before);
        let length = after.bytes().take_while(u8::is_ascii_lowercase).count();
        output.push_str(&substitution(&after[..length]));
        rest = &after[length..];
    }
    output.push_str(rest);
    output
}

pub(super) fn layout(kind: TokenType) -> bool {
    matches!(kind, TokenType::Newline | TokenType::Comment)
}

fn read_slot(
    parser: &mut Parser,
    plan: &mut IndexedArray,
    slot: &'static str,
    fail: Diagnostic,
) -> Parsed<()> {
    if BINDING_SLOTS.contains(&slot) {
        let value = parser.expect_name()?;
        if plan
            .bindings
            .get(slot)
            .is_some_and(|previous| !previous.eq_ignore_ascii_case(&value))
        {
            return Err(fail(&format!(
                "inconsistent indexed recurrence column {slot}"
            )));
        }
        plan.bindings.entry(slot).or_insert(value);
    } else {
        let part = parser.expression()?;
        let part = plan
            .expression(slot, &part, true)
            .ok_or_else(|| fail(&format!("invalid indexed recurrence expression {slot}")))?;
        if plan
            .expressions
            .get(slot)
            .is_some_and(|previous| previous != &part)
        {
            return Err(fail(&format!(
                "inconsistent indexed recurrence expression {slot}"
            )));
        }
        plan.expressions.entry(slot).or_insert(part);
    }
    Ok(())
}

pub(super) fn read(parser: &mut Parser, array: String, fail: Diagnostic) -> Parsed {
    // The caller has consumed WITH RECURSIVE and the first relation header.
    let syntax = expand(&TEMPLATE[1..].join("\n"), |slot| format!("{MARKER}{slot}"));
    let mut plan = IndexedArray::default();
    plan.bindings.insert("array", array);
    for token in tokenize(&syntax, &parser.syntax)? {
        if layout(token.kind) || token.kind == TokenType::End || token.value == ";" {
            continue;
        }
        while layout(parser.current().kind) {
            parser.next()?;
        }
        if token.kind == TokenType::Name
            && let Some(slot) = token.value.strip_prefix(MARKER).and_then(slot_name)
        {
            read_slot(parser, &mut plan, slot, fail)?;
            continue;
        }
        let actual = parser.next()?;
        let matches = if token.kind == TokenType::Name {
            actual.value.eq_ignore_ascii_case(&token.value)
        } else {
            actual.value == token.value
        };
        if actual.kind != token.kind || actual.quote != token.quote || !matches {
            return Err(fail(&format!(
                "expected {} in the indexed recurrence",
                token.value
            )));
        }
    }
    parser.end_statement()?;
    if !plan.distinct_bindings() || plan.bounded().is_none() {
        return Err(fail(
            "expected a bounded indexed recurrence over distinct integer state",
        ));
    }
    Ok(plan.lift())
}

fn expression(part: &Node, identifier: fn(&str) -> String) -> String {
    let sub = |key| {
        expression(
            part.node(key).expect("validated recurrence operand"),
            identifier,
        )
    };
    match part.kind.as_str() {
        "Number" => part.number("value").expect("validated integer").to_string(),
        "Name" => identifier(part.str("name").expect("validated column name")),
        "Index" => format!(
            "json_extract({}, printf('$[%d]', {}))",
            sub("array"),
            sub("index")
        ),
        "Unary" => format!("-({})", sub("operand")),
        _ => {
            let operator = match part.str("operator").expect("validated operator") {
                "add" => "+",
                "subtract" => "-",
                "multiply" => "*",
                "remainder" => "%",
                "equal" => "=",
                "notEqual" => "<>",
                "less" => "<",
                "lessOrEqual" => "<=",
                "greater" => ">",
                "greaterOrEqual" => ">=",
                _ => unreachable!("invalid indexed recurrence operator"),
            };
            format!("({} {operator} {})", sub("left"), sub("right"))
        }
    }
}

pub(super) fn write(plan: &IndexedArray, identifier: fn(&str) -> String) -> String {
    let query = expand(&TEMPLATE.join("\n  "), |slot| {
        match plan.bindings.get(slot) {
            Some(binding) => identifier(binding),
            None => expression(&plan.expressions[slot], identifier),
        }
    });
    format!("WITH RECURSIVE\n  {query}")
}
