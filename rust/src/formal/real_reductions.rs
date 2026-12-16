//! Closed real reductions written as a recursive SQLite query or an awk
//! calculation in Bash. Only the numeric input and reduction vary.
use super::parser::Parsed;
use crate::meta::real_reductions::{Reduction, lift, plan, valid};
use crate::meta::{GrammarError, Node, format_number};
use serde_json::Value;
use std::sync::LazyLock;

static TEMPLATES: LazyLock<Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/real-reductions.json"))
        .expect("real reduction scripts")
});

fn frame(target: &str, squared: bool, variant: usize) -> String {
    let template = &TEMPLATES[target];
    let value = template["value"].as_str().expect("coordinate spelling");
    let fold = template["fold"][variant]
        .as_str()
        .expect("reduction operation");
    let script = template["script"]
        .as_array()
        .expect("script lines")
        .iter()
        .map(|line| line.as_str().expect("line"))
        .collect::<Vec<_>>()
        .join("\n");
    let term = if squared {
        format!("{value} * {value}")
    } else {
        value.to_owned()
    };
    format!(
        "{}\n",
        script.replace("@fold", fold).replace("@term", &term)
    )
}

pub(crate) fn write(program: &Node, target: &str) -> Option<String> {
    if !matches!(target, "bash" | "sql") {
        return None;
    }
    let Reduction { squared, rows } = plan(program)?;
    let sql = target == "sql";
    let rows = rows
        .iter()
        .enumerate()
        .map(|(index, row)| {
            let cells = row
                .iter()
                .copied()
                .map(format_number)
                .collect::<Vec<_>>()
                .join(if sql { "," } else { " " });
            if sql {
                format!("    ({index}, '[{cells}]')")
            } else {
                cells
            }
        })
        .collect::<Vec<_>>()
        .join(if sql { ",\n" } else { "\n" });
    Some(frame(target, squared, 0).replace("@rows", &rows))
}

fn decimal(token: &str) -> Option<f64> {
    let unsigned = token.strip_prefix('-').unwrap_or(token);
    let whole = if let Some((n, fraction)) = unsigned.split_once('.') {
        if fraction.is_empty()
            || fraction.len() > 10
            || !fraction.bytes().all(|c| c.is_ascii_digit())
        {
            return None;
        }
        n
    } else {
        unsigned
    };
    if whole.is_empty()
        || whole.len() > 4
        || (whole.len() > 1 && whole.starts_with('0'))
        || !whole.bytes().all(|c| c.is_ascii_digit())
    {
        return None;
    }
    token.parse().ok()
}

fn read_rows(data: &str, sql: bool) -> Option<Vec<Vec<f64>>> {
    let lines = data
        .split(if sql { ",\n" } else { "\n" })
        .collect::<Vec<_>>();
    if lines.len() > 256 {
        return None;
    }
    let mut rows = vec![None; lines.len()];
    for (index, line) in lines.into_iter().enumerate() {
        let (key, cells) = if sql {
            let (id, values) = line
                .strip_prefix("    (")?
                .strip_suffix("]')")?
                .split_once(", '[")?;
            let key = id.parse::<usize>().ok()?;
            if key.to_string() != id {
                return None;
            }
            (key, values)
        } else {
            (index, line)
        };
        let row = if cells.is_empty() {
            vec![]
        } else {
            cells
                .split(if sql { ',' } else { ' ' })
                .map(decimal)
                .collect::<Option<Vec<_>>>()?
        };
        if rows.get_mut(key)?.replace(row).is_some() {
            return None;
        }
    }
    let rows = rows.into_iter().collect::<Option<Vec<_>>>()?;
    valid(&rows).then_some(rows)
}

pub(crate) fn read(source: &str, target: &str) -> Parsed<Option<Node>> {
    if !matches!(target, "bash" | "sql") || source.len() > 100_000 {
        return Ok(None);
    }
    // With exact additions the reverse traversal has the same result.
    let folds = TEMPLATES[target]["fold"]
        .as_array()
        .expect("reduction operations");
    for squared in [false, true] {
        for variant in 0..folds.len() {
            let template = frame(target, squared, variant);
            let (start, end) = template.split_once("@rows").expect("vector slot");
            if let Some(data) = source.strip_prefix(start).and_then(|s| s.strip_suffix(end)) {
                let rows = read_rows(data, target == "sql")
                    .ok_or_else(|| GrammarError::new("Invalid real vector input"))?;
                let program = lift(Reduction { squared, rows });
                let mut items = program.node_list("functions");
                items.extend(
                    program
                        .node("main")
                        .expect("reduction body")
                        .node_list("statements"),
                );
                return Ok(Some(
                    crate::source_syntax::source_tree(source, target, &program)
                        .with("items", items),
                ));
            }
        }
    }
    Ok(None)
}
