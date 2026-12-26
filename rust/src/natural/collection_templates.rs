//! Quoted operation labels compose with every controlled language's expression syntax.
use super::catalog::Language;
use crate::meta::collections::{OPERATIONS as COLLECTIONS, Operation};
use crate::meta::io::OPERATIONS;
use crate::meta::{Node, number};

const KEYS: [&str; 23] = [
    "object-self",
    "object-get",
    "object-new",
    "object-new-without-arguments",
    "object-call",
    "object-call-without-arguments",
    "function-reference",
    "invoke",
    "invoke-without-arguments",
    "lambda",
    "lambda-without-parameters",
    "format-text",
    "process-arguments",
    "objpak-string-set",
    "set-insert",
    "prefix-update",
    "postfix-update",
    "sql-null",
    "sql-binary",
    "sql-between",
    "sql-in",
    "sql-unary",
    "sql-truth",
];

pub(super) fn keys() -> impl Iterator<Item = &'static str> {
    KEYS.into_iter()
        .chain(OPERATIONS.values().map(|op| op.name.as_str()))
        .chain(COLLECTIONS.keys().map(String::as_str))
}

pub(super) fn roles(op: &Operation) -> impl Iterator<Item = &'static str> {
    ["collection", "key", "value"]
        .into_iter()
        .filter(move |name| *name != "key" || op.key)
        .take(op.arity)
}

pub(super) fn derive(language: &mut Language) {
    for (key, slots) in [
        ("function-reference", vec!["name"]),
        ("invoke", vec!["target", "arguments"]),
        ("invoke-without-arguments", vec!["target"]),
        ("lambda", vec!["parameters", "body"]),
        ("lambda-without-parameters", vec!["body"]),
        ("format-text", vec!["value"]),
        ("process-arguments", vec!["includeProgram"]),
        ("objpak-string-set", vec![]),
        ("set-insert", vec!["collection", "value"]),
        ("prefix-update", vec!["operand", "delta"]),
        ("postfix-update", vec!["operand", "delta"]),
        ("sql-null", vec![]),
        ("sql-binary", vec!["operator", "left", "right"]),
        ("sql-between", vec!["value", "lower", "upper"]),
        ("sql-in", vec!["value", "choices"]),
        ("sql-unary", vec!["operator", "operand"]),
        ("sql-truth", vec!["operand"]),
    ]
    .into_iter()
    .chain(super::schema::object_templates())
    .chain(
        COLLECTIONS
            .iter()
            .map(|(key, op)| (key.as_str(), roles(op).collect())),
    )
    .chain(OPERATIONS.values().map(|op| {
        (
            op.name.as_str(),
            op.parameters.iter().map(String::as_str).collect(),
        )
    })) {
        if language.templates.get(key).is_some() {
            continue;
        }
        language.templates.insert(
            key,
            vec![super::schema::technical(
                (&language.quotes.0, &language.quotes.1),
                key,
                &slots,
            )],
        );
    }
}

type Phrase = (&'static str, Vec<(&'static str, Node)>);

pub(super) fn phrase(expression: &Node) -> Result<Option<Phrase>, String> {
    if expression.is("CollectionCall") {
        let key = expression.str("operation").unwrap_or_default();
        let (name, op) = COLLECTIONS
            .get_key_value(key)
            .ok_or_else(|| format!("Unknown collection operation {key}"))?;
        let arguments = expression.node_list("arguments");
        if arguments.len() != op.arity {
            return Err(format!("Wrong number of arguments for {key}"));
        }
        return Ok(Some((name, roles(op).zip(arguments).collect())));
    }
    if let Some(operation) = OPERATIONS.get(&expression.kind) {
        let arguments = expression.node_list("arguments");
        if arguments.len() != operation.parameters.len() {
            return Err(format!("Wrong number of arguments for {}", operation.name));
        }
        return Ok(Some((
            &operation.name,
            operation
                .parameters
                .iter()
                .map(String::as_str)
                .zip(arguments)
                .collect(),
        )));
    }
    let child = |key: &str| {
        expression
            .node(key)
            .cloned()
            .ok_or_else(|| format!("A {} without {key}", expression.kind))
    };
    Ok(Some(match expression.kind.as_str() {
        "Null" => ("sql-null", vec![]),
        "SqlTruth" => ("sql-truth", vec![("operand", child("operand")?)]),
        "SqlBetween" => (
            "sql-between",
            vec![
                ("value", child("value")?),
                ("lower", child("lower")?),
                ("upper", child("upper")?),
            ],
        ),
        "SqlIn" => (
            "sql-in",
            vec![("value", child("value")?), ("choices", child("choices")?)],
        ),
        "SqlUnary" => (
            "sql-unary",
            vec![
                (
                    "operator",
                    crate::meta::text(expression.str("operator").unwrap_or_default()),
                ),
                ("operand", child("operand")?),
            ],
        ),
        "SqlBinary" => (
            "sql-binary",
            vec![
                (
                    "operator",
                    crate::meta::text(expression.str("operator").unwrap_or_default()),
                ),
                ("left", child("left")?),
                ("right", child("right")?),
            ],
        ),
        "ProcessArguments" => (
            "process-arguments",
            vec![(
                "includeProgram",
                Node::new("Boolean")
                    .with("value", expression.flag("includeProgram").unwrap_or(false)),
            )],
        ),
        "SetLiteral" => {
            if expression.str("order") != Some("objpak-string")
                || !expression.nodes("elements").is_empty()
            {
                return Err("Only an empty Objpak string set has this phrase".into());
            }
            ("objpak-string-set", vec![])
        }
        "SetInsert" => (
            "set-insert",
            vec![
                ("collection", child("collection")?),
                ("value", child("value")?),
            ],
        ),
        "Update" => (
            if expression.flag("prefix").unwrap_or(false) {
                "prefix-update"
            } else {
                "postfix-update"
            },
            vec![
                ("operand", child("operand")?),
                (
                    "delta",
                    number(expression.number("delta").unwrap_or_default()),
                ),
            ],
        ),
        _ => return Ok(None),
    }))
}
