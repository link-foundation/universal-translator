//! Read and write the executable SQLite bounded draw query.
use super::lexer::{TokenType, tokenize};
use super::parser::{Parsed, Parser};
use super::sqlite_indexed_array::{expand, layout};
use crate::meta::runtime_operations::is_random_bound;
use crate::meta::sqlite_draw_loop::{DrawLoop, stop_value};
use crate::meta::sqlite_recurrence::{Diagnostic, integer_literal};
use std::collections::BTreeMap;
use std::sync::LazyLock;

static TEMPLATE: LazyLock<Vec<String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/sqlite-draw-loop.json"))
        .expect("valid SQLite bounded draw query template")
});
const MARKER: &str = "ut_template_";

#[derive(Default)]
pub(crate) struct DrawLoopRead(pub(crate) bool);

fn read_slot<'a>(
    parser: &mut Parser,
    slot: &'a str,
    bindings: &BTreeMap<&str, &str>,
    values: &mut BTreeMap<&'a str, f64>,
    fail: Diagnostic,
) -> Parsed<()> {
    if let Some(bound) = bindings.get(slot) {
        let quoted = parser.current().quote.is_some();
        let name = parser.expect_name()?;
        let scalar_keyword = matches!(
            name.to_ascii_lowercase().as_str(),
            "null" | "true" | "false" | "current_date" | "current_time" | "current_timestamp"
        );
        if !name.eq_ignore_ascii_case(bound) || (!quoted && scalar_keyword) {
            return Err(fail(&format!(
                "inconsistent bounded draw loop column {slot}"
            )));
        }
        return Ok(());
    }
    let node = parser.expression()?;
    if slot != "stop" && !is_random_bound(&node) {
        return Err(fail(&format!("invalid bounded draw loop limit {slot}")));
    }
    let literal = integer_literal(&node)
        .ok_or_else(|| fail(&format!("invalid bounded draw loop literal {slot}")))?;
    if values
        .insert(slot, literal)
        .is_some_and(|previous| previous != literal)
    {
        return Err(fail(&format!("invalid bounded draw loop literal {slot}")));
    }
    Ok(())
}

pub(super) fn read(parser: &mut Parser, table: &str, names: &[String], fail: Diagnostic) -> Parsed {
    let [ordinal, phase, sample] = names else {
        return Err(fail("expected three bounded draw loop columns"));
    };
    let bindings = BTreeMap::from([
        ("rows", table),
        ("ordinal", ordinal.as_str()),
        ("phase", phase.as_str()),
        ("sample", sample.as_str()),
    ]);
    // The caller has consumed WITH RECURSIVE and the relation header.
    let syntax = expand(&TEMPLATE[1..].join("\n"), |slot| format!("{MARKER}{slot}"));
    let tokens = tokenize(&syntax, &parser.syntax)?;
    let mut values = BTreeMap::new();
    for token in &tokens {
        if layout(token.kind) || token.kind == TokenType::End || token.value == ";" {
            continue;
        }
        while layout(parser.current().kind) {
            parser.next()?;
        }
        if token.kind == TokenType::Name
            && let Some(slot) = token.value.strip_prefix(MARKER)
        {
            read_slot(parser, slot, &bindings, &mut values, fail)?;
            continue;
        }
        let actual = parser.next()?;
        if actual.kind != token.kind
            || actual.quote != token.quote
            || !actual.value.eq_ignore_ascii_case(&token.value)
        {
            return Err(fail(&format!(
                "expected {} in the bounded draw loop",
                token.value
            )));
        }
    }
    parser.end_statement()?;
    let first = values["first"] as u32;
    let stop = stop_value(values["stop"], first)
        .ok_or_else(|| fail("a bounded draw loop must have a reachable exit"))?;
    Ok(DrawLoop {
        sample: sample.clone(),
        first,
        second: values["second"] as u32,
        stop,
    }
    .lift())
}

pub(super) fn write(plan: &DrawLoop, identifier: fn(&str) -> String) -> String {
    expand(&TEMPLATE.join("\n"), |slot| match slot {
        "first" => plan.first.to_string(),
        "second" => plan.second.to_string(),
        "stop" => plan.stop.to_string(),
        "sample" => identifier(&plan.sample),
        _ => {
            let mut alias = format!("ut_draw_{slot}");
            if alias.eq_ignore_ascii_case(&plan.sample) {
                alias.push('_');
            }
            identifier(&alias)
        }
    })
}
