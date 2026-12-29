//! Lower side-effect-free C++ tuple projections and unsigned comparisons.
use crate::meta::{Node, number, rewrite};

struct Standard<'a> {
    imports: &'a [String],
    functions: Vec<&'a Node>,
}

impl Standard<'_> {
    fn call(&self, expression: &Node, name: &str) -> bool {
        let Some(callee) = expression.str("callee") else {
            return false;
        };
        callee.strip_prefix("std::") == Some(name)
            || (callee == name
                && !self.functions.iter().any(|f| f.str("name") == Some(name))
                && self.imports.iter().any(|s| {
                    s == "using namespace std" || s.strip_prefix("using std::") == Some(name)
                }))
    }

    // Only comparisons may use the rank. Unsigned conversion of these
    // negative literals puts them above all nonnegative int literals in
    // this range regardless of the implementation's unsigned width.
    fn rank(&self, item: &Node) -> Option<f64> {
        if let Some(value) = literal(item) {
            return Some(if value < 0.0 { 65536.0 + value } else { value });
        }
        if !item.is("CppTemplateCall")
            || !matches!(item.str("typeArguments"), Some("unsigned" | "unsigned int"))
        {
            return None;
        }
        let args = item.nodes("arguments");
        let [a, b] = args.as_slice() else { return None };
        literal(a)?;
        literal(b)?;
        let x = self.rank(a)?;
        let y = self.rank(b)?;
        if self.call(item, "min") {
            Some(x.min(y))
        } else if self.call(item, "max") {
            Some(x.max(y))
        } else {
            None
        }
    }

    fn compare(&self, item: &Node) -> Option<Node> {
        if !item.is("Binary")
            || !matches!(
                item.str("operator"),
                Some("equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual")
            )
        {
            return None;
        }
        let left = item.node("left")?;
        let right = item.node("right")?;
        if !left.is("CppTemplateCall") && !right.is("CppTemplateCall") {
            return None;
        }
        let ordered = |value: &Node| -> Option<Node> {
            let mut result = number(self.rank(value)?).with("type", "integer");
            result.origin.clone_from(&value.origin);
            Some(result)
        };
        Some(
            item.clone()
                .with("left", ordered(left)?)
                .with("right", ordered(right)?),
        )
    }

    fn element(&self, item: &Node) -> Option<Node> {
        if !item.is("CppTemplateCall") || !self.call(item, "get") {
            return None;
        }
        let index = item.str("typeArguments")?;
        let position: usize = index.parse().ok()?;
        if position.to_string() != index {
            return None;
        }
        let args = item.nodes("arguments");
        let [tuple] = args.as_slice() else {
            return None;
        };
        if !tuple.is("Call") || !self.call(tuple, "make_tuple") {
            return None;
        }
        let elements = tuple.nodes("arguments");
        if elements.iter().any(|v| literal(v).is_none()) {
            return None;
        }
        elements.get(position).copied().cloned()
    }
}

pub(super) fn literal(item: &Node) -> Option<f64> {
    if !item.is("Number") || item.str("type") != Some("integer") {
        return None;
    }
    item.number("value")
        .filter(|n| n.fract() == 0.0 && n.abs() <= 32767.0)
}

pub(super) fn lower(program: Node, to: &str) -> Node {
    if to == "cpp" {
        return program;
    }
    let imports = program.texts("imports");
    let algorithm = imports.iter().any(|s| s == "#include <algorithm>");
    let tuple = imports.iter().any(|s| s == "#include <tuple>");
    if !algorithm && !tuple {
        return program;
    }
    let standard = Standard {
        imports: &imports,
        functions: program.nodes("functions"),
    };
    rewrite(program.clone(), |item| {
        if tuple && item.is("CppTemplateCall") {
            standard.element(&item).unwrap_or(item)
        } else if algorithm {
            standard.compare(&item).unwrap_or(item)
        } else {
            item
        }
    })
}
