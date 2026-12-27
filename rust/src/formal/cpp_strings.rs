//! Resolve portable string fills, dead guards and private appends in C++ scopes.
use super::cpp_characters::character_code;
use crate::meta::{Node, rewrite, text};
use crate::source_origins::inherit;
use std::collections::{HashMap, HashSet};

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
        if item.is("Block")
            && let Some(statements) = resolve(&item)
        {
            item.set("statements", statements);
        }
        item
    })
}

#[derive(Default)]
struct Scope {
    locals: HashMap<String, Node>,
    read: HashSet<String>,
}

impl Scope {
    fn value(&self, name: &str) -> Option<&str> {
        self.locals.get(name)?.node("value")?.str("value")
    }

    fn bytes(&self, item: &Node) -> Option<&[u8]> {
        if !item.is("Name") {
            return None;
        }
        Some(self.value(item.str("name")?)?.as_bytes())
    }

    fn integer(&self, item: &Node) -> Option<usize> {
        match item.kind.as_str() {
            "Number" if item.str("type") == Some("integer") => item
                .number("value")
                .filter(|n| n.fract() == 0.0 && (0.0..=32767.0).contains(n))
                .map(|n| n as usize),
            "CppCharacter" => Some(character_code(item.str("raw")?)? as usize),
            "TextUtf8Length" => Some(self.bytes(item.nodes("arguments").first()?)?.len()),
            "Index" => {
                let index = self.integer(item.node("index")?)?;
                let byte = self.bytes(item.node("array")?)?.get(index)?;
                byte.is_ascii().then_some(usize::from(*byte))
            }
            _ => None,
        }
    }

    fn condition(&self, item: &Node) -> Option<bool> {
        if item.is("Call") && item.nodes("arguments").is_empty() {
            let name = item.str("callee")?.strip_suffix(".empty")?;
            return Some(self.value(name)?.is_empty());
        }
        if item.is("Unary") && item.str("operator") == Some("not") {
            return Some(!self.condition(item.node("operand")?)?);
        }
        if !item.is("Binary") {
            return None;
        }
        let left = item.node("left")?;
        let right = item.node("right")?;
        match item.str("operator")? {
            "and" => Some(self.condition(left)? && self.condition(right)?),
            "or" => Some(self.condition(left)? || self.condition(right)?),
            op @ ("equal" | "notEqual")
                if [left, right]
                    .iter()
                    .any(|n| n.is("Index") || n.is("TextUtf8Length")) =>
            {
                Some((self.integer(left)? == self.integer(right)?) == (op == "equal"))
            }
            _ => None,
        }
    }

    // Coalesce writes only until the first observable read of this local.
    fn append(&mut self, call: &Node) -> Option<()> {
        if !call.is("Call") {
            return None;
        }
        let name = call.str("callee")?.strip_suffix(".append")?;
        let args = call.nodes("arguments");
        let [arg] = args.as_slice() else { return None };
        if self.read.contains(name) || !arg.is("Text") || arg.str("value")?.contains('\0') {
            return None;
        }
        let local = self.locals.get_mut(name)?;
        let initial = local.node("value")?;
        let combined = format!("{}{}", initial.str("value")?, arg.str("value")?);
        let value = initial.clone().with("value", combined);
        local.set("value", value);
        local.remove("elementsAssigned");
        Some(())
    }

    fn observable(&mut self, item: &Node) -> bool {
        if item.is("Name")
            && let Some(name) = item.str("name")
            && self.locals.contains_key(name)
        {
            self.read.insert(name.to_owned());
            return true;
        }
        if item.is("Interpolation") {
            return item.nodes("parts").iter().all(|part| self.observable(part));
        }
        item.is("Number") || item.is("Text")
    }
}

// Any escape, other mutation, shadowing or unresolved control flow leaves the
// entire block untouched, including the original values of earlier locals.
fn resolve(block: &Node) -> Option<Vec<Node>> {
    let mut scope = Scope::default();
    let mut statements = Vec::new();
    let mut changed = false;
    for item in block.nodes("statements") {
        match item.kind.as_str() {
            "Declaration"
                if item.str("type") == Some("text")
                    && item.node("value")?.is("Text")
                    && item.number("cppFileOrder").is_none() =>
            {
                let name = item.str("name")?;
                if scope.locals.insert(name.to_owned(), item.clone()).is_some() {
                    return None;
                }
            }
            "If" if item.node("otherwise").is_none()
                && !scope.condition(item.node("condition")?)? =>
            {
                changed = true;
                continue;
            }
            "Evaluate" => {
                scope.append(item.node("expression")?)?;
                changed = true;
                continue;
            }
            "Print" if scope.observable(item.node("value")?) => {}
            "Return" if item.node("value")?.is("Number") => {}
            "Blank" | "Comment" => {}
            _ => return None,
        }
        statements.push(item);
    }
    changed.then(|| {
        statements
            .into_iter()
            .filter_map(|item| {
                if !item.is("Declaration") {
                    return Some(item.clone());
                }
                let name = item.str("name")?;
                if scope.read.contains(name) {
                    scope.locals.remove(name)
                } else {
                    None
                }
            })
            .collect()
    })
}
