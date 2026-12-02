use std::collections::HashSet;

use super::emitter::Emitter;
use super::versions::split_version;
use crate::meta::{GrammarError, Node, Settings, name, rewrite, walk};

fn method(target: &str) -> Option<&'static str> {
    match split_version(target).0 {
        "javascript" | "typescript" | "rust" | "ruby" => Some("push"),
        "python" | "swift" => Some("append"),
        "cpp" => Some("push_back"),
        "nim" => Some("add"),
        _ => None,
    }
}

pub(crate) fn supports(target: &str) -> bool {
    method(target).is_some()
}

fn empty_rust_vec(value: &Node) -> bool {
    value.is("Call")
        && value.str("callee") == Some("Vec::new")
        && value.nodes("arguments").is_empty()
}

pub(super) fn recognize(program: Node, settings: &Settings) -> Node {
    let language = split_version(&settings.from).0;
    let Some(method) = method(language) else {
        return program;
    };
    let mut non_arrays = HashSet::new();
    walk(&program, |current| {
        let is_non_array = match current.kind.as_str() {
            "Declaration" if language == "rust" => current
                .node("value")
                .is_none_or(|value| value.flag("growable") != Some(true) && !empty_rust_vec(value)),
            "Declaration" => {
                current
                    .node("value")
                    .is_none_or(|value| !matches!(value.kind.as_str(), "ArrayLiteral" | "NewArray"))
                    && current.str("type") != Some("array")
            }
            "Parameter" => current.str("type").is_some_and(|kind| kind != "array"),
            _ => false,
        };
        if is_non_array && let Some(binding) = current.str("name") {
            non_arrays.insert(binding.to_owned());
        }
    });
    rewrite(program, |mut current| {
        if language == "rust" && empty_rust_vec(&current) {
            return Node::new("ArrayLiteral").with("elements", Vec::<Node>::new());
        }
        current.remove("growable");
        let call = match current.kind.as_str() {
            "Evaluate" => current.node("expression"),
            "Return" if current.flag("implicit") == Some(true) => current.node("value"),
            _ => None,
        };
        let Some(call) = call.filter(|call| call.is("Call")) else {
            return current;
        };
        let Some((receiver, member)) = call
            .str("callee")
            .and_then(|callee| callee.rsplit_once('.'))
        else {
            return current;
        };
        let arguments = call.nodes("arguments");
        if member != method
            || arguments.len() != 1
            || non_arrays.contains(receiver)
            || !plain_name(receiver)
        {
            return current;
        }
        Node::new("ArrayAppend")
            .with("array", name(receiver))
            .with("value", arguments[0].clone())
    })
}

fn plain_name(receiver: &str) -> bool {
    let mut chars = receiver.chars();
    chars
        .next()
        .is_some_and(|first| first.is_alphabetic() || first == '_')
        && chars.all(|ch| ch.is_alphanumeric() || ch == '_')
}

pub(super) fn write(emitter: &mut Emitter, statement: &Node) -> Result<String, GrammarError> {
    let method =
        method(emitter.id()).ok_or_else(|| GrammarError::new("Missing array append writer"))?;
    let receiver = emitter.expression(super::emitter::field(statement, "array")?)?;
    let value = emitter.expression(super::emitter::field(statement, "value")?)?;
    Ok(format!(
        "{receiver}.{method}({value}){}",
        emitter.terminator()
    ))
}
