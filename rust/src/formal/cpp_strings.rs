//! Resolve the count-and-character overload for portable counts and ASCII.
use super::cpp_characters::character_code;
use crate::meta::{Node, rewrite, text};
use crate::source_origins::inherit;

fn fill(value: &Node) -> Option<Node> {
    if !value.is("Call") || value.str("callee") != Some("std::string") {
        return None;
    }
    let args = value.nodes("arguments");
    let [count, character] = args.as_slice() else {
        return None;
    };
    if !count.is("Number") || count.str("type") != Some("integer") || !character.is("CppCharacter")
    {
        return None;
    }
    let count = count
        .number("value")
        .filter(|n| n.fract() == 0.0 && (0.0..=32767.0).contains(n))?;
    let byte = character_code(character.str("raw")?)?;
    Some(inherit(
        text(char::from(byte).to_string().repeat(count as usize)).with("type", "text"),
        value,
    ))
}

pub(crate) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp"
        || !program
            .texts("imports")
            .iter()
            .any(|line| line == "#include <string>")
    {
        return program;
    }
    rewrite(program, |mut item| {
        if item.is("Declaration")
            && item.str("type") == Some("text")
            && let Some(value) = item.node("value").and_then(fill)
        {
            item.set("value", value);
        }
        item
    })
}
