//! Encode scalar tests on constant rectangular text tables as integer reads.
//! Preserve the original table for length reads and whole-word output.
use super::{Node, binary, block, name, number, rewrite, walk};
use std::collections::{BTreeMap, BTreeSet};

fn at(key: &str, index: Node) -> Node {
    Node::new("Index")
        .with("array", name(key))
        .with("index", index)
}

fn vector(key: &str, values: Vec<Node>) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", "array")
        .with("mutable", false)
        .with("value", Node::new("ArrayLiteral").with("elements", values))
}

fn compare(v: &Node, key: &str, width: usize, cells: &str, columns: &str) -> Option<Node> {
    let test = v.node("left")?.nodes("arguments");
    let [item, literal] = test.as_slice() else {
        return None;
    };
    if !v.is("Binary")
        || !matches!(v.str("operator"), Some("equal" | "notEqual"))
        || !v.node("left")?.is("TextCompare")
        || !v.node("right")?.is("Number")
        || v.node("right")?.number("value")? != 0.0
        || !item.is("TextItem")
        || !literal.is("Text")
    {
        return None;
    }
    let mut chars = literal.str("value")?.chars();
    let scalar = chars.next()?;
    let args = item.nodes("arguments");
    let [row, column] = args.as_slice() else {
        return None;
    };
    if chars.next().is_some() || !row.is("Index") || row.node("array")?.str("name")? != key {
        return None;
    }
    // Check the column separately to prevent aliasing a neighboring row.
    let offset = binary("multiply", row.node("index")?.clone(), number(width as f64));
    let index = binary("add", offset, at(columns, (*column).clone()));
    Some(
        v.clone()
            .with("left", at(cells, index))
            .with("right", number(scalar as u32 as f64)),
    )
}

fn words(item: &Node) -> Option<Vec<&str>> {
    let array = item.node("value")?;
    if !item.is("Declaration") || !array.is("ArrayLiteral") {
        return None;
    }
    let values = array.nodes("elements");
    if values.is_empty() {
        return None;
    }
    values
        .into_iter()
        .map(|v| {
            v.is("Text")
                .then(|| v.str("value"))
                .flatten()
                .filter(|s| !s.is_empty())
        })
        .collect()
}

pub(super) fn text_tables(mut body: Node) -> (Node, BTreeSet<String>) {
    let mut nonempty = BTreeSet::new();
    let mut reserved = BTreeSet::new();
    let mut changed = BTreeSet::new();
    walk(&body, |v| {
        if let Some(id) = v.str("name").or_else(|| v.str("variable")) {
            if v.is("Assignment")
                || v.is("IndexAssignment")
                || (v.is("Declaration") && reserved.contains(id))
            {
                changed.insert(id.to_owned());
            }
            reserved.insert(id.to_owned());
        }
    });
    let mut extra = BTreeMap::new();
    for item in body.node_list("statements") {
        let (Some(key), Some(rows)) = (item.str("name"), words(&item)) else {
            continue;
        };
        if changed.contains(key) {
            continue;
        }
        nonempty.insert(key.to_owned());
        let width = rows[0].chars().count();
        let cells = format!("utcells{}", extra.len());
        let columns = format!("utcolumns{}", extra.len());
        if width * rows.len() > 100
            || rows.iter().any(|r| r.chars().count() != width)
            || reserved.contains(&cells)
            || reserved.contains(&columns)
        {
            continue;
        }
        let mut used = false;
        body = rewrite(body, |v| {
            if let Some(result) = compare(&v, key, width, &cells, &columns) {
                used = true;
                return result;
            }
            v
        });
        if used {
            extra.insert(
                key.to_owned(),
                [
                    vector(
                        &cells,
                        rows.into_iter()
                            .flat_map(str::chars)
                            .map(|c| number(c as u32 as f64))
                            .collect(),
                    ),
                    vector(&columns, (0..width).map(|i| number(i as f64)).collect()),
                ],
            );
        }
    }
    if extra.is_empty() {
        return (body, nonempty);
    }
    let mut items = vec![];
    for item in body.node_list("statements") {
        let tables = item.str("name").and_then(|id| extra.remove(id));
        items.push(item);
        if let Some(tables) = tables {
            items.extend(tables);
        }
    }
    (block(items), nonempty)
}
