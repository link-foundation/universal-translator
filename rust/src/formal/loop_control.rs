//! Formal spellings and dialect-specific restrictions for loop transfers.
use crate::meta::loop_control::{current_loop_continue, current_loop_control, loop_control_error};
use crate::meta::{GrammarError, Node};

pub(super) fn word(id: &str, action: &str) -> Option<&'static str> {
    let uses_next = matches!(id, "r" | "ruby");
    let conventional = matches!(
        id,
        "blood"
            | "kova"
            | "c"
            | "cpp"
            | "csharp"
            | "d"
            | "dart"
            | "gml"
            | "go"
            | "groovy"
            | "java"
            | "javascript"
            | "julia"
            | "kotlin"
            | "lean"
            | "matlab"
            | "nim"
            | "objc"
            | "php"
            | "python"
            | "rust"
            | "swift"
            | "typescript"
            | "zig"
    );
    match action {
        "break" if id == "bash" => Some("builtin break"),
        "continue" if id == "bash" => Some("builtin continue"),
        "break" if id == "ada" => Some("exit"),
        "break" if id == "perl" => Some("last"),
        "continue" if id == "perl" => Some("next"),
        "break" if id == "fortran" => Some("exit"),
        "continue" if id == "fortran" => Some("cycle"),
        "break" if id == "pascal" => Some("System.Break"),
        "continue" if id == "pascal" => Some("System.Continue"),
        // Lua 5.1 requires break to be the last statement of its block.
        "break" if id == "lua" => Some("do break end"),
        "break" if uses_next || conventional => Some("break"),
        "continue" if uses_next => Some("next"),
        "continue" if conventional => Some("continue"),
        _ => None,
    }
}

pub(super) fn action(id: &str, surface: &str) -> Option<&'static str> {
    if id == "elixir" {
        return match surface {
            ":ut_break" => Some("break"),
            ":ut_continue" => Some("continue"),
            _ => None,
        };
    }
    if id == "lua" && surface == "break" {
        return Some("break");
    }
    ["break", "continue"]
        .into_iter()
        .find(|control| word(id, control) == Some(surface))
}

// Do not insert an update across a boundary such as a finally block.
pub(super) fn check_continue_before_update(node: &Node) -> Result<(), GrammarError> {
    if matches!(node.kind.as_str(), "Block" | "Statements") {
        for child in node.nodes("statements") {
            if !child.is("LoopControl") {
                check_continue_before_update(child)?;
            }
        }
        return Ok(());
    }
    if node.is("If") {
        for arm in ["then", "otherwise"] {
            if let Some(child) = node.node(arm) {
                check_continue_before_update(child)?;
            }
        }
        return Ok(());
    }
    if let Some(statement) = current_loop_continue(node) {
        return Err(loop_control_error(
            statement,
            "continue in a non-counting for loop requires a loop update",
        ));
    }
    Ok(())
}

pub(super) fn reject_switch_break(body: &[Node]) -> Result<(), GrammarError> {
    if let Some(statement) = body
        .iter()
        .find_map(|node| current_loop_control(node, "break"))
    {
        return Err(loop_control_error(
            statement,
            "Unsupported break from a Go switch",
        ));
    }
    Ok(())
}
