//! Encode scalar tests on constant rectangular text tables as integer reads.
//! Preserve the original table for length reads and whole-word output.
use super::{Node, binary, block, name, number, rewrite, text, walk};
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

// Adjacent offsets define one token. The shorter token vector checks both
// i and i + 1 through the flow planner's existing index validation.
fn token_slice(v: &Node, literals: &BTreeMap<String, Node>) -> Option<(Vec<Node>, Node)> {
    if !v.is("TextSlice") {
        return None;
    }
    let [input, start, end]: [&Node; 3] = v.nodes("arguments").try_into().ok()?;
    let index = start.node("index")?;
    let next = end.node("index")?;
    let array = start.node("array")?;
    if !input.is("Name")
        || !start.is("Index")
        || !end.is("Index")
        || !array.is("Name")
        || !end.node("array")?.is("Name")
        || array.str("name")? != end.node("array")?.str("name")?
        || !index.is("Name")
        || !next.is("Binary")
        || next.str("operator")? != "add"
        || !next.node("left")?.is("Name")
        || next.node("left")?.str("name")? != index.str("name")?
        || !next.node("right")?.is("Number")
        || next.node("right")?.number("value")? != 1.0
    {
        return None;
    }
    let source = literals.get(input.str("name")?)?;
    let bounds = literals.get(array.str("name")?)?;
    let offsets = bounds.nodes("elements");
    if !source.is("Text") || !bounds.is("ArrayLiteral") || !(2..=100).contains(&offsets.len()) {
        return None;
    }
    let chars: Vec<char> = source.str("value")?.chars().collect();
    let mut elements = vec![];
    let mut previous: Option<usize> = None;
    for offset in offsets {
        let value = offset.number("value")?;
        if !offset.is("Number")
            || value.fract() != 0.0
            || !(0.0..=chars.len() as f64).contains(&value)
        {
            return None;
        }
        let i = value as usize;
        if let Some(begin) = previous {
            elements.push(text(chars.get(begin..i)?.iter().collect::<String>()));
        }
        previous = Some(i);
    }
    Some((elements, index.clone()))
}

fn token_tables(body: Node, reserved: &BTreeSet<String>, changed: &BTreeSet<String>) -> Node {
    let mut literals = BTreeMap::new();
    let mut tables = vec![];
    let mut items = vec![];
    for item in body.node_list("statements") {
        let lowered = rewrite(item, |v| {
            let Some((values, index)) = token_slice(&v, &literals) else {
                return v;
            };
            let key = format!("uttokens{}", tables.len());
            if reserved.contains(&key) {
                return v;
            }
            tables.push(vector(&key, values).with("type", "array<text>"));
            at(&key, index)
        });
        if lowered.is("Declaration")
            && let Some(key) = lowered.str("name")
            && !changed.contains(key)
            && let Some(value) = lowered.node("value")
        {
            literals.insert(key.to_owned(), value.clone());
        }
        items.push(lowered);
    }
    tables.extend(items);
    block(tables)
}

pub(super) fn text_tables(mut body: Node) -> (Node, BTreeSet<String>) {
    let mut nonempty = BTreeSet::new();
    let mut reserved = BTreeSet::new();
    let mut changed = BTreeSet::new();
    let mut slices = false;
    walk(&body, |v| {
        slices |= v.is("TextSlice");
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
    if slices {
        body = token_tables(body, &reserved, &changed);
    }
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

// Delay large read-only tables until first use, then release the table
// and the call's local text buffers before the next recursive iteration.
pub(super) fn scope_tables(bindings: &mut Vec<Node>, statements: &mut Vec<Node>) {
    use super::sqlite_helper::set;
    let mut releases = Vec::new();
    bindings.retain(|binding| {
        if binding.str("type") != Some("array<text>")
            || binding
                .node("value")
                .is_none_or(|v| v.nodes("elements").len() <= 64)
        {
            return true;
        }
        let Some(key) = binding.str("name") else {
            return true;
        };
        let Some(index) = statements.iter().position(|item| {
            let mut used = false;
            walk(item, |v| used |= v.str("name") == Some(key));
            used
        }) else {
            return true;
        };
        statements.insert(index, binding.clone().with("mutable", true));
        releases.push(set(
            key,
            Node::new("ArrayLiteral").with("elements", vec![text("")]),
        ));
        false
    });
    if !releases.is_empty() {
        for item in statements.iter() {
            if item.is("Declaration")
                && item.str("type") == Some("text")
                && item.flag("mutable") == Some(true)
                && let Some(key) = item.str("name")
            {
                releases.push(set(key, text("")));
            }
        }
        statements.extend(releases);
    }
}
