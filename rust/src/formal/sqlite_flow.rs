//! Read and emit ordered recursive SQLite transitions over integer columns.
use super::lexer::TokenType;
use super::parser::{Parsed, Parser};
use super::sqlite_recurrence::write_integer_value;
use crate::emission_map::{SourceLines, active};
use crate::meta::sqlite_flow::{
    FLOW_BINDING_LIMIT, FLOW_LIMIT, Flow, Step, flow_step_limit, guard as flow_guard, output,
};
use crate::meta::sqlite_recurrence::Diagnostic;
use crate::meta::{Node, sqlite_vector as vector};
use std::collections::BTreeMap;

const PROJECTION: &str = "SELECT ut_row FROM ut_run WHERE ut_row IS NOT NULL ORDER BY ut_tick";
const GROUP_END: &str = "FROM ut_run WHERE ut_row IS NOT NULL GROUP BY ut_line ORDER BY ut_line";
fn column(key: &str) -> String {
    format!("v_{}", key.replace('-', "_"))
}

pub(super) fn write(flow: &Flow, quote: impl Fn(&str) -> String) -> SourceLines {
    let part = |item: &Node| {
        if item.str("operator") == Some("realDivide") {
            format!(
                "printf('%.14g', ({} / 16.0))",
                write_integer_value(
                    item.node("left").expect("validated fixed-point output"),
                    column
                )
            )
        } else if vector::words(item) {
            let words = item
                .nodes("elements")
                .into_iter()
                .map(|n| quote(n.str("value").expect("checked SQLite text")))
                .collect::<Vec<_>>();
            format!("json_array({})", words.join(", "))
        } else if item.is("Text") {
            quote(item.str("value").expect("checked SQLite text"))
        } else {
            write_integer_value(item, column)
        }
    };
    let columns = flow
        .names
        .iter()
        .map(|n| column(n))
        .collect::<Vec<_>>()
        .join(", ");
    let separator = if columns.is_empty() { "" } else { ", " };
    let line_column = if flow.grouped { ", ut_line" } else { "" };
    let mut lines = SourceLines::from(vec![
        format!(
            "WITH RECURSIVE ut_run(ut_tick, ut_pc, ut_row{line_column}{separator}{columns}) AS ("
        ),
        format!(
            "  VALUES (0, 0, NULL{})",
            ", 0".repeat(flow.names.len() + usize::from(flow.grouped))
        ),
    ]);
    for (index, step) in flow.steps.iter().enumerate() {
        let next = if let Some(test) = &step.guard {
            format!(
                "CASE WHEN {} THEN {} ELSE {} END",
                if test.is("Boolean") {
                    u8::from(test.flag("value").expect("checked SQLite guard")).to_string()
                } else {
                    write_integer_value(test, column)
                },
                index + 1,
                step.next
            )
        } else {
            step.next.to_string()
        };
        let value = step
            .value
            .as_ref()
            .map(|e| {
                if e.is("Interpolation") {
                    let args = e.nodes("parts").into_iter().map(part).collect::<Vec<_>>();
                    format!("printf('{}', {})", "%s".repeat(args.len()), args.join(", "))
                } else {
                    part(e)
                }
            })
            .unwrap_or_else(|| "NULL".to_owned());
        let append = flow.grouped && step.value.as_ref().is_some_and(|v| v.is("Interpolation"));
        let line = if !flow.grouped {
            ""
        } else if step.value.as_ref().is_some_and(|v| v.is("Text")) {
            ", ut_line + 1"
        } else {
            ", ut_line"
        };
        let result = if !append && step.key.is_some() {
            "NULL"
        } else {
            value.as_str()
        };
        let updates = flow
            .names
            .iter()
            .map(|key| {
                if !append && Some(key) == step.key.as_ref() {
                    value.clone()
                } else {
                    column(key)
                }
            })
            .collect::<Vec<_>>()
            .join(", ");
        lines.push("  UNION ALL".to_owned());
        {
            let _origin = step.value.as_ref().or(step.guard.as_ref()).map(active);
            lines.push(format!(
                "  SELECT ut_tick + 1, {next}, {result}{line}{separator}{updates}"
            ));
        }
        lines.push(format!("  FROM ut_run WHERE ut_pc = {index}"));
    }
    lines.push(")".to_owned());
    lines.push(if flow.grouped {
        format!("SELECT group_concat(ut_row, '' ORDER BY ut_tick) {GROUP_END};")
    } else {
        format!("{PROJECTION};")
    });
    lines
}

fn consume(parser: &mut Parser, words: &str) -> Parsed<()> {
    for word in words.split_ascii_whitespace() {
        parser.skip_newlines();
        if parser.kind(0) == TokenType::Number && parser.value(0) == word {
            parser.next()?;
        } else {
            parser.expect(&word.to_ascii_lowercase())?;
        }
    }
    Ok(())
}

fn transition(
    parser: &mut Parser,
    index: usize,
    scope: &BTreeMap<&str, &str>,
    fail: Diagnostic,
) -> Parsed<Step> {
    consume(parser, "ALL SELECT ut_tick + 1 ,")?;
    let guard = if parser.accept("case") {
        consume(parser, "WHEN")?;
        let expr = parser.expression()?;
        let test = if expr.is("Number")
            && expr.str("type") != Some("real")
            && let Some(n @ (0.0 | 1.0)) = expr.number("value")
        {
            Node::new("Boolean").with("value", n == 1.0)
        } else {
            vector::term(&expr, scope, fail, true, flow_guard)?
        };
        consume(parser, &format!("THEN {} ELSE", index + 1))?;
        Some(test)
    } else {
        None
    };
    let token = parser.next()?;
    let next = token
        .value
        .parse::<usize>()
        .ok()
        .filter(|n| {
            token.kind == TokenType::Number && *n <= FLOW_LIMIT && n.to_string() == token.value
        })
        .ok_or_else(|| fail("expected a bounded integer successor"))?;
    consume(parser, if guard.is_some() { "END ," } else { "," })?;
    let mut step = Step {
        next,
        guard,
        ..Step::default()
    };
    if !parser.accept("null") {
        step.value = Some(vector::term(
            &parser.expression()?,
            scope,
            fail,
            true,
            output,
        )?);
    }
    Ok(step)
}

pub(super) fn read(parser: &mut Parser, columns: &[String], fail: Diagnostic) -> Parsed {
    let invalid = || fail("invalid integer flow columns");
    let grouped = columns.get(3).is_some_and(|name| name == "ut_line");
    let header = 3 + usize::from(grouped);
    if !(header..=header + FLOW_BINDING_LIMIT).contains(&columns.len())
        || columns[..3] != ["ut_tick", "ut_pc", "ut_row"]
    {
        return Err(invalid());
    }
    let names = columns[header..]
        .iter()
        .map(|id| {
            id.strip_prefix("v_")
                .map(|key| key.replace('_', "-"))
                .ok_or_else(invalid)
        })
        .collect::<Parsed<Vec<_>>>()?;
    let scope = columns[header..]
        .iter()
        .zip(&names)
        .map(|(id, key)| (id.as_str(), key.as_str()))
        .collect::<BTreeMap<_, _>>();
    consume(
        parser,
        &format!(
            "VALUES ( 0 , 0 , NULL{} )",
            " , 0".repeat(names.len() + usize::from(grouped))
        ),
    )?;
    let mut steps = Vec::new();
    let limit = flow_step_limit(names.len());
    loop {
        parser.skip_newlines();
        if !parser.accept("union") {
            break;
        }
        let index = steps.len();
        if index == limit {
            return Err(fail("too many integer transitions"));
        }
        let mut step = transition(parser, index, &scope, fail)?;
        let mut start = false;
        if grouped {
            consume(parser, ", ut_line")?;
            start = parser.accept("+");
            if start {
                consume(parser, "1")?;
            }
            if let Some(value) = &step.value
                && value.is("Interpolation")
            {
                let key = value
                    .nodes("parts")
                    .into_iter()
                    .next()
                    .filter(|v| v.is("Name"))
                    .and_then(|v| v.str("name"))
                    .filter(|key| scope.contains_key(column(key).as_str()))
                    .ok_or_else(|| fail("expected a SQLite line accumulator"))?;
                step.key = Some(key.to_owned());
            }
        }
        for (id, key) in columns[header..].iter().zip(&names) {
            parser.expect(",")?;
            let term = parser.expression()?;
            if term.is("Name")
                && !term.fields.contains_key("parts")
                && term.str("name").is_some_and(|s| s.eq_ignore_ascii_case(id))
            {
                continue;
            }
            if step.value.is_some() {
                return Err(fail("multiple updates in one transition"));
            }
            step.key = Some(key.clone());
            let string = term.is("Text")
                || (term.is("Call")
                    && term
                        .str("callee")
                        .is_some_and(|s| s.eq_ignore_ascii_case("printf"))
                    && term.nodes("arguments").first().and_then(|n| n.str("value"))
                        != Some("[%s%d]")
                    && !term
                        .nodes("arguments")
                        .get(1)
                        .and_then(|arg| arg.str("callee"))
                        .is_some_and(|name| name.eq_ignore_ascii_case("rtrim")));
            step.value = Some(if string {
                vector::term(&term, &scope, fail, true, output)?
            } else {
                vector::update(&term, key, &scope, fail, true)
                    .ok_or_else(|| fail("invalid SQLite update"))?
            });
            if grouped && step.value.as_ref().is_some_and(|v| v.is("Interpolation")) {
                return Err(fail("unexpected stored SQLite fragment"));
            }
        }
        if grouped && start != step.value.as_ref().is_some_and(|v| v.is("Text")) {
            return Err(fail("expected line increment only at initialization"));
        }
        if step.guard.is_some() && step.value.is_some() {
            return Err(fail("unexpected write at a guard"));
        }
        consume(parser, &format!("FROM ut_run WHERE ut_pc = {index}"))?;
        steps.push(step);
    }
    if grouped {
        consume(parser, ") SELECT group_concat ( ut_row ,")?;
        let separator = parser.expression()?;
        if !separator.is("Text") || separator.str("value") != Some("") {
            return Err(fail("expected an empty fragment separator"));
        }
        consume(parser, &format!("ORDER BY ut_tick ) {GROUP_END}"))?;
    } else {
        consume(parser, &format!(") {PROJECTION}"))?;
    }
    parser.end_statement()?;
    Flow {
        names,
        steps,
        grouped,
    }
    .lift()
    .ok_or_else(|| fail("invalid or unbounded integer control flow"))
}
