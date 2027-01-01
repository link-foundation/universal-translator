//! A host supplies one frame row. Return and output rows are separate so
//! even a bare return can be distinguished from a side effect.
use super::{Node, Result, array_index, read_sql_scalar, simple_identifier};
use crate::formal::languages::Convention;
use crate::formal::names::{neutral_name, spell_name};

const DECLARE: &str = r#"UPDATE "ut_frame" AS "ut_declare" SET ""#;
const ASSIGN: &str = r#"UPDATE "ut_frame" SET ""#;
const BARE: &str = r#"INSERT INTO "ut_return" DEFAULT VALUES;"#;
const RETURN: &str = r#"INSERT INTO "ut_return" ("value") SELECT "#;
const OUTPUT: &str = r#"INSERT INTO "ut_output" ("line") SELECT "#;
const FROM: &str = r#" FROM "ut_frame";"#;
const TRUTH: &str = ", 'true', 'false')";

fn boolean(value: &Node) -> bool {
    value.is("Boolean")
        || value.str("operation") == Some("map-has")
        || matches!(
            value.str("operator"),
            Some(
                "equal"
                    | "notEqual"
                    | "less"
                    | "lessOrEqual"
                    | "greater"
                    | "greaterOrEqual"
                    | "and"
                    | "or"
                    | "not"
            )
        )
}

fn line_value(sql: &str) -> Option<Node> {
    if let Some(condition) = sql.strip_prefix("iif(").and_then(|s| s.strip_suffix(TRUTH)) {
        return read_sql_scalar(condition, None).filter(boolean);
    }
    read_sql_scalar(sql, None).filter(|value| !boolean(value))
}

fn update(source: &str, declaration: bool) -> Option<Node> {
    let (name, expression) = source.strip_suffix(';')?.split_once("\" = ")?;
    if !simple_identifier(name) {
        return None;
    }
    let value = read_sql_scalar(expression, (!declaration).then_some(name))?;
    if value.is("IndexAssignment") {
        return Some(value);
    }
    if !declaration {
        return Some(
            Node::new("Assignment")
                .with("name", name)
                .with("operator", "=")
                .with("value", value),
        );
    }
    let binding = neutral_name(name);
    (spell_name(&binding, Convention::Camel) == name).then(|| {
        Node::new("Declaration")
            .with("name", binding)
            .with("mutable", false)
            .with("value", value)
    })
}

pub(crate) fn read_sql_fragment(source: &str) -> Option<Node> {
    let sql = source.trim();
    if sql == BARE {
        return Some(Node::new("Return"));
    }
    for prefix in [DECLARE, ASSIGN] {
        if let Some(rest) = sql.strip_prefix(prefix) {
            return update(rest, prefix == DECLARE);
        }
    }
    for prefix in [OUTPUT, RETURN] {
        if let Some(rest) = sql.strip_prefix(prefix) {
            let body = rest.strip_suffix(FROM)?;
            return Some(if prefix == RETURN {
                Node::new("Return").with("value", read_sql_scalar(body, None)?)
            } else {
                Node::new("Print")
                    .with("value", line_value(body)?)
                    .with("newline", true)
            });
        }
    }
    Some(Node::new("Evaluate").with("expression", read_sql_scalar(sql, None)?))
}

pub(super) fn write(
    item: &Node,
    write: impl Fn(&Node) -> Option<Result<String>>,
) -> Option<Result<String>> {
    if item.is("Evaluate") {
        return write(item.node("expression")?);
    }
    if item.is("Return") && item.node("value").is_none() {
        return Some(Ok(BARE.to_owned()));
    }
    let expression = item.node("value")?;
    let value = write(expression)?;
    match item.kind.as_str() {
        "Print" if item.flag("newline") == Some(true) => Some(value.map(|v| {
            let line = if boolean(expression) {
                format!("iif({v}{TRUTH}")
            } else {
                v
            };
            format!("{OUTPUT}{line}{FROM}")
        })),
        "Return" => Some(value.map(|v| format!("{RETURN}{v}{FROM}"))),
        "Declaration" => {
            let binding = neutral_name(item.str("name")?);
            let name = spell_name(&binding, Convention::Camel);
            (simple_identifier(&name) && neutral_name(&name) == binding)
                .then(|| value.map(|v| format!(r#"{DECLARE}{name}" = {v};"#)))
        }
        "Assignment" if item.str("operator") == Some("=") => {
            let name = item.str("name").filter(|name| simple_identifier(name))?;
            Some(value.map(|v| format!(r#"{ASSIGN}{name}" = {v};"#)))
        }
        "IndexAssignment" => {
            let name = item.str("name").filter(|name| simple_identifier(name))?;
            let index = write(item.node("index").filter(|v| array_index(v))?)?;
            Some(value.and_then(|v| {
                index.map(|i| {
                    format!(
                        r#"{ASSIGN}{name}" = json_replace("{name}", printf('$[%d]', {i}), {v});"#
                    )
                })
            }))
        }
        _ => None,
    }
}
