//! File reads are materialized before the next write. A binding holds one
//! BLOB or path, so aliasing a read preserves its original contents.
use super::{Node, sqlite_recurrence::closed_main};
use std::collections::BTreeMap;

fn typed(value: &Node, ty: &str, scope: &BTreeMap<&str, &str>) -> bool {
    if value.is("Name") {
        return value.str("name").and_then(|key| scope.get(key)) == Some(&ty);
    }
    if ty == "text" {
        return value.is("Text")
            && value
                .str("value")
                .is_some_and(|s| !s.contains(['\0', '\n', '\r']));
    }
    value.is("ReadFileBytes")
        && matches!(value.nodes("arguments").as_slice(), [path] if typed(path, "text", scope))
}

pub(crate) fn valid<'a>(items: impl IntoIterator<Item = &'a Node>) -> bool {
    let mut scope = BTreeMap::new();
    let mut writes = false;
    for item in items {
        match item.kind.as_str() {
            "Declaration" => {
                let (Some(key), Some(ty @ ("array" | "text")), Some(value)) =
                    (item.str("name"), item.str("type"), item.node("value"))
                else {
                    return false;
                };
                if !key.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
                    || !key.split('_').all(|part| {
                        !part.is_empty()
                            && part
                                .bytes()
                                .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
                    })
                    || !typed(value, ty, &scope)
                    || scope.insert(key, ty).is_some()
                {
                    return false;
                }
            }
            "Assignment" => {
                let Some(ty) = item.str("name").and_then(|k| scope.get(k)) else {
                    return false;
                };
                if item.str("operator") != Some("=")
                    || !item.node("value").is_some_and(|v| typed(v, ty, &scope))
                {
                    return false;
                }
            }
            "Evaluate" => {
                let Some(call) = item.node("expression") else {
                    return false;
                };
                if !call.is("WriteFileBytes")
                    || !matches!(call.nodes("arguments").as_slice(), [path, data] if typed(path, "text", &scope) && typed(data, "array", &scope))
                {
                    return false;
                }
                writes = true;
            }
            "Print"
                if item.node("value").is_some_and(|v| {
                    v.is("Number")
                        && v.number("value").is_some_and(|n| {
                            (0.0..=9_007_199_254_740_991.0).contains(&n) && n.fract() == 0.0
                        })
                }) => {}
            _ => return false,
        }
    }
    writes
}

pub(crate) fn plan(program: &Node) -> Option<Vec<&Node>> {
    if program.texts("imports").iter().any(|item| {
        !matches!(
            item.as_str(),
            "import java.io.IOException"
                | "import java.nio.file.Files"
                | "import java.nio.file.Path"
                | "import java.nio.file.Paths"
        )
    }) {
        return None;
    }
    let items = closed_main(program)?
        .nodes("statements")
        .into_iter()
        .filter(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"))
        .collect::<Vec<_>>();
    valid(items.iter().copied()).then_some(items)
}
