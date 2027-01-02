use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::{GrammarError, Node, collections::OPERATIONS};
use std::collections::BTreeMap;
use std::sync::LazyLock;

#[derive(serde::Deserialize)]
struct Target {
    linked: Option<String>,
    declaration: Option<String>,
    #[serde(default)]
    typed: bool,
    #[serde(default, rename = "typedStores")]
    typed_stores: bool,
}

static TARGETS: LazyLock<BTreeMap<String, Target>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/collection-targets.json"))
        .expect("valid collection targets")
});

pub(super) fn declaration(id: &str, kind: &str) -> Option<&'static str> {
    if matches!(kind, "map" | "stack" | "queue") {
        return TARGETS.get(id)?.declaration.as_deref();
    }
    None
}

fn typed_element(id: &str, operation: &str, kind: &str, stores: bool) -> bool {
    (matches!(kind, "text" | "boolean" | "real")
        || (kind == "map"
            && matches!(id, "blood" | "kova" | "crystal")
            && (operation == "map-get" || (id != "crystal" && operation == "map-set"))))
        && OPERATIONS.get(operation).is_some_and(|contract| {
            contract.result == "element" || (stores && contract.stores.is_some())
        })
}

pub(super) fn name(id: &str, node: &Node) -> Option<String> {
    let target = TARGETS.get(id)?;
    let operation = node.str("operation")?;
    if id == "rust"
        && node
            .str("sourceMember")
            .is_some_and(|id| id.starts_with("object_map_"))
    {
        return Some(format!("object-{operation}"));
    }
    let kind = OPERATIONS
        .get(operation)
        .and_then(|contract| contract.stores)
        .filter(|_| target.typed_stores)
        .and_then(|index| node.nodes("arguments").get(index).copied())
        .and_then(|arg| arg.str("type"))
        .or_else(|| node.str("type"))
        .unwrap_or_default();
    let prefix = if target.linked.as_deref() == Some("ut") {
        "ut-"
    } else {
        ""
    };
    Some(
        if target.typed && typed_element(id, operation, kind, target.typed_stores) {
            format!("{prefix}{operation}-{kind}")
        } else {
            format!("{prefix}{operation}")
        },
    )
}

pub(super) fn linked(id: &str) -> bool {
    TARGETS.get(id).is_some_and(|t| t.linked.is_some())
}

pub(super) fn read_name<'a>(
    id: &str,
    callee: &str,
    operation: &'a str,
    imported: bool,
) -> Option<&'a str> {
    let target = TARGETS.get(id);
    if id == "rust" && imported && operation.starts_with("object-map-") {
        return operation.strip_prefix("object-");
    }
    let operation = match target.and_then(|target| target.linked.as_deref()) {
        Some(prefix) if !callee.starts_with(prefix) => return None,
        Some("ut") => operation.strip_prefix("ut-")?,
        None if !imported => return None,
        _ => operation,
    };
    if matches!(id, "c" | "objc" | "java")
        && let Some(base) = operation.strip_suffix("-wide")
        && OPERATIONS
            .get(base)
            .is_some_and(|op| op.result == "element")
    {
        return Some(base);
    }
    if target.is_some_and(|target| target.typed)
        && let Some((base, suffix)) = operation.rsplit_once('-')
        && typed_element(id, base, suffix, target.is_some_and(|t| t.typed_stores))
    {
        return Some(base);
    }
    Some(operation)
}

pub(crate) fn supports(target: &str) -> bool {
    let (id, _) = split_version(target);
    TARGETS.contains_key(id)
}

pub(super) fn empty_type(kind: &str) -> Option<&'static str> {
    match kind {
        "map" => Some(": std::collections::BTreeMap<String, i64>"),
        "stack" => Some(": Vec<i64>"),
        "queue" => Some(": std::collections::VecDeque<i64>"),
        _ => None,
    }
}

pub(super) fn write(emitter: &mut Emitter, expression: &Node) -> Result<String, GrammarError> {
    let operation = expression.str("operation").unwrap_or_default();
    let arguments = expression.nodes("arguments");
    if expression.flag("native") == Some(true)
        && matches!(emitter.id(), "javascript" | "typescript" | "rust")
    {
        let rust = emitter.id() == "rust";
        match (operation, arguments.as_slice()) {
            ("map-create", []) if rust => return Ok("std::collections::BTreeMap::new()".to_owned()),
            ("map-create", []) => return Ok("new Map()".to_owned()),
            ("map-set", [receiver, key, value]) => {
                return Ok(format!(
                    "{}.{}({}, {})",
                    emitter.expression_in(receiver, 9.0)?,
                    if rust { "insert" } else { "set" },
                    emitter.expression_in(key, 9.0)?,
                    emitter.expression_in(value, 9.0)?
                ));
            }
            _ => {}
        }
    }
    let inline = emitter
        .runtime_operations
        .iter()
        .find(|(kind, _)| *kind == "CollectionCall")
        .and_then(|(_, prefix)| {
            name(emitter.syntax.id, expression)
                .map(|id| format!("{prefix}_{}", id.replace('-', "_")))
        });
    let Some((contract, callee)) = OPERATIONS
        .get(operation)
        .filter(|contract| arguments.len() == contract.arity)
        .zip(inline.as_deref().or_else(|| expression.str("callee")))
    else {
        return Err(GrammarError::new(format!(
            "Invalid common-library collection operation {operation}"
        )));
    };
    // Rattle shares the Rust syntax family, but its inline helpers take
    // integer handles by value. Only Rust's library uses borrowed collections.
    let rust = emitter.syntax.id == "rust";
    let mut written = Vec::with_capacity(arguments.len());
    for (index, argument) in arguments.into_iter().enumerate() {
        let value = emitter.expression_in(argument, 9.0)?;
        let prefix = match (rust, index, contract.access.as_deref()) {
            (true, 0, Some("write")) if callee.starts_with("object_map_") => "&",
            (true, 0, Some("write")) => "&mut ",
            (true, 0, Some("read")) => "&",
            (true, 1, _) if contract.key && !argument.is("Text") => "&",
            _ => "",
        };
        written.push(format!("{prefix}{value}"));
    }
    if let Some(operator) = expression.str("receiverOperator") {
        let receiver = written.remove(0);
        return Ok(format!(
            "{receiver}{operator}{callee}({})",
            written.join(", ")
        ));
    }
    let suffix = if contract.result == "element" && expression.str("type") == Some("integer") {
        match (emitter.syntax.id, emitter.syntax.number_suffix) {
            ("java", Some("L")) | ("objc", Some("LL")) => "Wide",
            ("c", Some("LL")) => "_wide",
            _ => "",
        }
    } else {
        ""
    };
    Ok(format!("{callee}{suffix}({})", written.join(", ")))
}
