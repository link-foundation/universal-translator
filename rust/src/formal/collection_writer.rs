use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::{GrammarError, Node, collections::OPERATIONS};

pub(crate) fn supports(target: &str) -> bool {
    let (id, version) = split_version(target);
    matches!(id, "javascript" | "typescript" | "python" | "ruby" | "rust")
        && (id, version) != ("javascript", Some("es5"))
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
        && matches!(emitter.id(), "javascript" | "typescript")
    {
        match (operation, arguments.as_slice()) {
            ("map-create", []) => return Ok("new Map()".to_owned()),
            ("map-set", [receiver, key, value]) => {
                return Ok(format!(
                    "{}.set({}, {})",
                    emitter.expression_in(receiver, 9.0)?,
                    emitter.expression_in(key, 9.0)?,
                    emitter.expression_in(value, 9.0)?
                ));
            }
            _ => {}
        }
    }
    let Some((contract, callee)) = OPERATIONS
        .get(operation)
        .filter(|contract| arguments.len() == contract.arity)
        .zip(expression.str("callee"))
    else {
        return Err(GrammarError::new(format!(
            "Invalid common-library collection operation {operation}"
        )));
    };
    let rust = emitter.id() == "rust";
    let mut written = Vec::with_capacity(arguments.len());
    for (index, argument) in arguments.into_iter().enumerate() {
        let value = emitter.expression_in(argument, 9.0)?;
        let prefix = match (rust, index, contract.access.as_deref()) {
            (true, 0, Some("write")) => "&mut ",
            (true, 0, Some("read")) => "&",
            (true, 1, _) if contract.key && !argument.is("Text") => "&",
            _ => "",
        };
        written.push(format!("{prefix}{value}"));
    }
    Ok(format!("{callee}({})", written.join(", ")))
}
