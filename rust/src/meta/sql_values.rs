//! Nullable SQL operations remain distinct from host-language operations.
use super::Node;

pub(crate) fn binary(operator: &str) -> bool {
    matches!(
        operator,
        "add"
            | "subtract"
            | "multiply"
            | "divide"
            | "realDivide"
            | "remainder"
            | "equal"
            | "notEqual"
            | "less"
            | "lessOrEqual"
            | "greater"
            | "greaterOrEqual"
            | "and"
            | "or"
            | "is"
            | "isNot"
    )
}
pub(crate) fn unary(operator: &str) -> bool {
    matches!(
        operator,
        "not" | "negate" | "isTrue" | "isFalse" | "isNotTrue" | "isNotFalse"
    )
}

// SQLite's headerless list mode writes a single text column followed by LF.
// The shell may escape ASCII controls other than tabs and line feeds.
pub(crate) fn printed_literal(statement: &Node) -> Option<&str> {
    if !statement.is("Print") || statement.flag("newline") != Some(true) {
        return None;
    }
    let node = statement.node("value").filter(|value| value.is("Text"))?;
    let value = node.str("value")?;
    (!value
        .bytes()
        .any(|byte| byte < 32 && !matches!(byte, b'\n' | b'\t')))
    .then_some(value)
}
