//! Read-only projections of constant C++ std::array aggregates.
use crate::meta::{Node, number, text};
use crate::source_origins::inherit;
use std::collections::HashMap;

struct Array<'a> {
    extents: Vec<usize>,
    numeric: bool,
    list: &'a Node,
    used: bool,
}

fn integer(v: &Node) -> Option<f64> {
    if !v.is("Number") || v.str("type") != Some("integer") {
        return None;
    }
    v.number("value")
        .filter(|n| n.fract() == 0.0 && n.abs() <= 9_007_199_254_740_991.0)
}

// An extra brace pair can enclose the aggregate's underlying C array.
fn values(list: &Node) -> Option<Vec<&Node>> {
    if !list.is("CppInitializerList") {
        return None;
    }
    let nodes = list.nodes("elements");
    if let [single] = nodes.as_slice()
        && single.is("CppInitializerList")
    {
        return Some(single.nodes("elements"));
    }
    Some(nodes)
}

impl<'a> Array<'a> {
    fn parse(item: &'a Node) -> Option<Self> {
        let normalized = item.str("type")?.strip_prefix("source:")?;
        let mut ty = normalized.strip_prefix("const ").unwrap_or(normalized);
        let mut extents = Vec::new();
        while let Some(inner) = ty.strip_prefix("std :: array < ") {
            let (base, count) = inner.strip_suffix(" >")?.rsplit_once(" , ")?;
            let n: usize = count.parse().ok()?;
            if n.to_string() != count || n as f64 > 9_007_199_254_740_991.0 {
                return None;
            }
            extents.push(n);
            ty = base;
        }
        if extents.is_empty() || !matches!(ty, "int" | "std :: string") {
            return None;
        }
        let result = Self {
            extents,
            numeric: ty == "int",
            list: item.node("value")?,
            used: false,
        };
        result.validate(result.list, 0)?;
        Some(result)
    }

    // Validate every initializer, including elements not selected by a read.
    fn validate(&self, value: &Node, depth: usize) -> Option<()> {
        if let Some(count) = self.extents.get(depth) {
            let items = values(value)?;
            if items.len() > *count {
                return None;
            }
            for v in items {
                self.validate(v, depth + 1)?;
            }
            Some(())
        } else if self.numeric {
            (integer(value)?.abs() <= 32767.0).then_some(())
        } else {
            (value.is("Text") && !value.str("value")?.contains('\0')).then_some(())
        }
    }

    // Missing elements are value-initialized. Never allocate a collection
    // whose size depends on a declared extent.
    fn project(&mut self, indices: &[usize], size: bool) -> Option<Node> {
        self.used = true;
        let mut element = Some(self.list);
        for (depth, index) in indices.iter().rev().enumerate() {
            if index >= self.extents.get(depth)? {
                return None;
            }
            if let Some(v) = element {
                element = values(v)?.get(*index).copied();
            }
        }
        if size {
            return Some(number(*self.extents.get(indices.len())? as f64));
        }
        if self.extents.len() != indices.len() {
            return None;
        }
        Some(
            element
                .cloned()
                .unwrap_or_else(|| if self.numeric { number(0.0) } else { text("") }),
        )
    }
}

type Arrays<'a> = HashMap<&'a str, Array<'a>>;

fn read(mut item: &Node, arrays: &mut Arrays<'_>) -> Option<Node> {
    if item.is("Text") || integer(item).is_some() {
        return Some(item.clone());
    }
    let size = item.is("Call") && item.str("callee") == Some(".size");
    if size {
        let args = item.nodes("arguments");
        let [receiver] = args.as_slice() else {
            return None;
        };
        item = receiver;
    }
    let mut indices = Vec::new();
    while !item.is("Name") {
        let (receiver, index) = if item.is("Index") {
            (item.node("array")?, item.node("index")?)
        } else if item.is("Call") && item.str("callee") == Some(".at") {
            let args = item.nodes("arguments");
            let [receiver, index] = args.as_slice() else {
                return None;
            };
            (*receiver, *index)
        } else {
            return None;
        };
        let n = integer(index)?;
        if n < 0.0 || n as usize as f64 != n {
            return None;
        }
        indices.push(n as usize);
        item = receiver;
    }
    arrays.get_mut(item.str("name")?)?.project(&indices, size)
}

fn output(value: &Node, arrays: &mut Arrays<'_>) -> Option<Node> {
    let inputs = if value.is("Interpolation") {
        value.nodes("parts")
    } else {
        vec![value]
    };
    let mut parts: Vec<Node> = Vec::new();
    for item in inputs {
        let mut result = read(item, arrays)?;
        result.origin.clone_from(&item.origin);
        if result.is("Text")
            && let Some(last) = parts.last_mut()
            && last.is("Text")
        {
            let merged = format!("{}{}", last.str("value")?, result.str("value")?);
            *last = inherit(text(merged), last);
        } else {
            let ty = if result.is("Text") { "text" } else { "integer" };
            parts.push(result.with("type", ty));
        }
    }
    let result = if parts.len() == 1 {
        parts.pop()?
    } else {
        value.clone().with("parts", parts)
    };
    Some(inherit(result, value))
}

// Require a closed sequence of projections. No references escape, and
// printing size_t directly avoids signed conversion and arithmetic.
fn lower_main(main: &Node) -> Option<Node> {
    let mut arrays = Arrays::new();
    let mut statements = Vec::new();
    for item in main.nodes("statements") {
        if item.is("Declaration")
            && item.flag("cppFixedArray") == Some(true)
            && item.get("cppFileOrder").is_none()
        {
            if arrays
                .insert(item.str("name")?, Array::parse(item)?)
                .is_some()
            {
                return None;
            }
        } else if item.is("Print") {
            let value = output(item.node("value")?, &mut arrays)?;
            statements.push(item.clone().with("value", value));
        } else if item.is("Blank") || item.is("Comment") {
            statements.push(item.clone());
        } else {
            return None;
        }
    }
    if arrays.is_empty() || arrays.values().any(|v| !v.used) {
        return None;
    }
    Some(main.clone().with("statements", statements))
}

pub(super) fn lower(program: Node, to: &str) -> Node {
    if to != "cpp"
        && program
            .texts("imports")
            .iter()
            .any(|s| s == "#include <array>")
        && let Some(main) = program.node("main").and_then(lower_main)
    {
        return program.with("main", main);
    }
    program
}
