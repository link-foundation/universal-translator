//! SQL token patterns are shared with the JavaScript frontend. Each repeated
//! slot must match, even inside subqueries of a DELETE statement.
use super::{
    lexer::TokenType,
    parser::{Parsed, Parser},
    sqlite_recurrence::SqliteQueries,
};
use crate::meta::{GrammarError, Node, Value, block, name, number, sqlite_actions, text};
use std::{collections::BTreeMap, sync::LazyLock};

static PATTERNS: LazyLock<BTreeMap<String, String>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/sqlite-actions.json"))
        .expect("SQLite action patterns")
});

fn tables(plan: &[Node]) -> Vec<String> {
    plan.iter()
        .filter_map(|row| {
            let prefix = match row.kind.as_str() {
                "true" | "false" | "text" | "integer" | "real" | "array" => "v",
                "ReadFile" | "ReadFilePrint" | "ReadFileLines" | "ReadFileLinesReverse" => "file",
                other => other.strip_suffix("-create")?,
            };
            Some(format!("{prefix}_{}", row.str("c")?))
        })
        .collect()
}
fn render(v: &Value) -> String {
    match v {
        Value::Text(s) => s.clone(),
        Value::List(items) => {
            let sep = if items
                .iter()
                .all(|v| matches!(v,Value::Node(n) if n.is("Number")))
            {
                " , "
            } else {
                " || "
            };
            items.iter().map(render).collect::<Vec<_>>().join(sep)
        }
        Value::Node(n) if n.is("CollectionCall") => {
            let ty = n.str("operation").unwrap().split_once('-').unwrap().0;
            format!(
                "( SELECT count ( * ) FROM {ty}_{} )",
                n.nodes("arguments")[0].str("name").unwrap()
            )
        }
        Value::Node(n) if n.is("Name") => {
            format!("( SELECT value FROM v_{} )", n.str("name").unwrap())
        }
        Value::Node(n) if n.is("Boolean") => n.flag("value").unwrap().to_string().to_uppercase(),
        Value::Node(n) if n.is("Number") && n.str("type") == Some("real") => {
            super::numbers::real_text(n.number("value").unwrap())
        }
        Value::Node(n) if n.is("Number") => (n.number("value").unwrap() as i64).to_string(),
        Value::Node(n) => format!("'{}'", n.str("value").unwrap().replace('\'', "''")),
        _ => unreachable!("validated action slot"),
    }
}

pub(super) fn write(plan: &[Node]) -> String {
    let mut lines = vec!["SAVEPOINT ut_script;".to_owned()];
    for row in plan {
        lines.push(
            PATTERNS[&row.kind]
                .split_whitespace()
                .map(|word| match word.split_once('@') {
                    Some((prefix, key)) => format!("{prefix}{}", render(row.get(key).unwrap())),
                    None => word.to_owned(),
                })
                .collect::<Vec<_>>()
                .join(" "),
        );
    }
    lines.extend(tables(plan).into_iter().map(|t| format!("DROP TABLE {t};")));
    lines.push("RELEASE ut_script;".to_owned());
    lines.join("\n")
}
fn binding(p: &Parser, i: &mut usize, prefix: &str) -> Option<String> {
    let value = p.value(*i).to_ascii_lowercase();
    if !p.is_at(&value, *i) {
        return None;
    }
    *i += 1;
    Some(value.strip_prefix(prefix)?.to_owned())
}
fn signed(p: &Parser, i: &mut usize) -> Option<Node> {
    let negative = p.is_at("-", *i);
    *i += usize::from(negative);
    if p.kind(*i) != TokenType::Number || !p.value(*i).bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let value = p.value(*i).parse::<f64>().ok()?;
    *i += 1;
    Some(number(if negative { -value } else { value }))
}
fn parts(p: &Parser, i: &mut usize) -> Option<Value> {
    let mut result = Vec::new();
    loop {
        if result.len() >= 32 {
            return None;
        }
        if p.kind(*i) == TokenType::Text {
            result.push(text(p.value(*i)));
            *i += 1;
        } else if p.is_at("value", *i + 2) {
            let Value::Node(part) = slot(p, i, "", "v")? else {
                return None;
            };
            result.push(part);
        } else {
            for word in ["(", "select", "count", "(", "*", ")", "from"] {
                if !p.is_at(word, *i) {
                    return None;
                }
                *i += 1;
            }
            let table = p.value(*i).to_ascii_lowercase();
            let (ty, _) = table.split_once('_')?;
            if !matches!(ty, "stack" | "queue" | "map") {
                return None;
            }
            let c = binding(p, i, &format!("{ty}_"))?;
            if !p.is_at(")", *i) {
                return None;
            }
            *i += 1;
            result.push(call(&format!("{ty}-size"), vec![name(c)], "integer"));
        }
        if !p.is_at("||", *i) {
            break;
        }
        *i += 1;
    }
    Some(result.into())
}
fn scalar_slot(p: &Parser, i: &mut usize, key: &str) -> Option<Value> {
    if key != "f" && (p.is_at("true", *i) || p.is_at("false", *i)) {
        let value = p.is_at("true", *i);
        *i += 1;
        return Some(Node::new("Boolean").with("value", value).into());
    }
    let negative = p.is_at("-", *i);
    let j = *i + usize::from(negative);
    if p.kind(j) != TokenType::Number {
        return None;
    }
    let x = p.value(j).parse::<f64>().ok()?;
    if super::numbers::real_text(x) == p.value(j) {
        *i = j + 1;
        return Some(
            number(if negative { -x } else { x })
                .with("type", "real")
                .into(),
        );
    }
    if key == "f" {
        return None;
    }
    Some(signed(p, i)?.into())
}
fn slot(p: &Parser, i: &mut usize, prefix: &str, key: &str) -> Option<Value> {
    if key == "f"
        || (matches!(key, "l" | "r") && !p.is_at("(", *i) && p.kind(*i) != TokenType::Text)
    {
        return scalar_slot(p, i, key);
    }
    if !prefix.is_empty() {
        return Some(binding(p, i, prefix)?.into());
    }
    if matches!(key, "n" | "m") {
        return Some(signed(p, i)?.into());
    }
    if key == "p" {
        return parts(p, i);
    }
    if key == "a" {
        let mut items = Vec::new();
        loop {
            items.push(signed(p, i)?);
            if items.len() > 64 {
                return None;
            }
            if !p.is_at(",", *i) {
                break;
            }
            *i += 1;
        }
        return Some(items.into());
    }
    if key != "k" && key != "j" && p.is_at("(", *i) {
        for word in ["(", "select", "value", "from"] {
            if !p.is_at(word, *i) {
                return None;
            }
            *i += 1;
        }
        let id = binding(p, i, "v_")?;
        if !p.is_at(")", *i) {
            return None;
        }
        *i += 1;
        return Some(name(id).into());
    }
    if p.kind(*i) != TokenType::Text {
        return None;
    }
    let value = text(p.value(*i));
    *i += 1;
    Some(value.into())
}
fn matches_pattern(p: &Parser, op: &str, pattern: &str) -> Option<(Node, usize)> {
    let mut row = Node::new(op);
    let mut i = 0;
    for word in pattern.split_whitespace() {
        if let Some((prefix, key)) = word.split_once('@') {
            let value = slot(p, &mut i, prefix, key)?;
            if row.get(key).is_some_and(|prior| prior != &value) {
                return None;
            }
            row.set(key, value);
            continue;
        }
        let ok = if word.starts_with('\'') {
            p.kind(i) == TokenType::Text && p.value(i) == word.trim_matches('\'')
        } else if word.bytes().all(|b| b.is_ascii_digit()) {
            p.kind(i) == TokenType::Number && p.value(i) == word
        } else {
            p.is_at(word, i)
        };
        if !ok {
            return None;
        }
        i += 1;
    }
    Some((row, i))
}
fn declare(id: &str, ty: &str, value: Node) -> Node {
    Node::new("Declaration")
        .with("name", id)
        .with("type", ty)
        .with("value", value)
        .with("mutable", false)
}
fn print(value: Node) -> Node {
    Node::new("Print")
        .with("value", value)
        .with("newline", true)
}
fn call(op: &str, args: Vec<Node>, ty: &str) -> Node {
    Node::new("CollectionCall")
        .with("operation", op)
        .with("arguments", args)
        .with("type", ty)
}
fn lift(row: &Node) -> Option<Vec<Node>> {
    let op = row.kind.as_str();
    let args = |keys: &[&str]| {
        keys.iter()
            .filter_map(|key| row.node(key).cloned())
            .collect::<Vec<_>>()
    };
    if let Some(operator) = op
        .strip_prefix("scalar-")
        .or_else(|| op.strip_prefix("whole-"))
    {
        let l = row.node("l")?.clone();
        let value = if operator == "negate" {
            Node::new("Unary")
                .with("operator", operator)
                .with("operand", l)
        } else {
            crate::meta::binary(operator, l, row.node("r")?.clone())
        };
        return Some(vec![print(value)]);
    }
    if op == "Interpolation" {
        return Some(vec![print(Node::new(op).with("parts", row.node_list("p")))]);
    }
    if op == "TextCharacters" {
        let (c, x, y) = (row.str("c")?, row.str("x")?, row.str("y")?);
        let value = Node::new("Interpolation").with("parts", vec![name(y), name(c)]);
        let update = Node::new("Assignment")
            .with("name", c)
            .with("operator", "=")
            .with("value", value);
        return Some(vec![
            declare(
                x,
                "array<text>",
                Node::new(op).with("arguments", args(&["v"])),
            ),
            Node::new("ForEach")
                .with("variable", y)
                .with("array", name(x))
                .with("body", block(vec![update])),
            print(name(c)),
        ]);
    }
    if let Some(v) = row.node("v") {
        let value = if op == "not" {
            Node::new("Unary")
                .with("operator", "not")
                .with("operand", v.clone())
        } else if op == "Length" {
            Node::new(op).with("array", v.clone())
        } else {
            Node::new(op).with("arguments", args(&["v", "w", "n", "m"]))
        };
        return Some(vec![print(value)]);
    }
    let c = row.str("c")?;
    let item = match op {
        "true" | "false" => declare(
            c,
            "boolean",
            Node::new("Boolean").with("value", op == "true"),
        ),
        "map-missing-output" => {
            let has = call("map-has", vec![name(c), row.node("k")?.clone()], "boolean");
            let condition = Node::new("Unary")
                .with("operator", "not")
                .with("operand", has);
            let output = print(Node::new("Interpolation").with("parts", row.node_list("p")));
            Node::new("If")
                .with("condition", condition)
                .with("then", block(vec![output]))
        }
        "stack-push-at-size" => {
            let size = call("stack-size", vec![name(c)], "integer");
            let condition = crate::meta::binary("equal", size, row.node("n")?.clone());
            let push = call(
                "stack-push",
                vec![name(c), row.node("k")?.clone()],
                "nothing",
            );
            Node::new("If").with("condition", condition).with(
                "then",
                block(vec![Node::new("Evaluate").with("expression", push)]),
            )
        }
        "stack-pop-text" => print(call("stack-pop", vec![name(c)], "text")),
        "ReadFilePrint" => {
            return Some(vec![
                declare(
                    c,
                    "text",
                    Node::new("ReadFile").with("arguments", args(&["k"])),
                ),
                print(name(c)),
            ]);
        }
        "ReadFile" => {
            let write =
                Node::new("WriteFile").with("arguments", vec![row.node("j")?.clone(), name(c)]);
            return Some(vec![
                declare(c, "text", Node::new(op).with("arguments", args(&["k"]))),
                Node::new("Evaluate").with("expression", write),
            ]);
        }
        "ReadFileLinesReverse" => {
            let y = row.str("y")?;
            let update = Node::new("Assignment")
                .with("name", y)
                .with("operator", "=")
                .with(
                    "value",
                    crate::meta::binary("subtract", name(y), number(1.0)),
                );
            let access = Node::new("Index")
                .with("array", name(c))
                .with("index", name(y));
            return Some(vec![
                declare(
                    c,
                    "array<text>",
                    Node::new("ReadFileLines").with("arguments", args(&["k"])),
                ),
                declare(y, "integer", Node::new("Length").with("array", name(c)))
                    .with("mutable", true),
                Node::new("While")
                    .with(
                        "condition",
                        crate::meta::binary("greater", name(y), number(0.0)),
                    )
                    .with("body", block(vec![update, print(access)])),
            ]);
        }
        "ReadFileLines" => {
            let y = row.str("y")?;
            return Some(vec![
                declare(
                    c,
                    "array<text>",
                    Node::new(op).with("arguments", args(&["k"])),
                ),
                Node::new("ForEach")
                    .with("variable", y)
                    .with("array", name(c))
                    .with("body", block(vec![print(name(y))])),
            ]);
        }
        "array" => declare(
            c,
            op,
            Node::new("ArrayLiteral").with("elements", row.node_list("a")),
        ),
        "real" => declare(c, op, row.node("f")?.clone()),
        "text" | "integer" => declare(c, op, row.node("k").or_else(|| row.node("n"))?.clone()),
        "map-keys" => {
            let x = row.str("x")?;
            let y = row.str("y")?;
            let parts = vec![
                name(y),
                row.node("k")?.clone(),
                call("map-get", vec![name(c), name(y)], "integer"),
            ];
            let output = print(Node::new("Interpolation").with("parts", parts));
            return Some(vec![
                declare(x, "array<text>", call(op, vec![name(c)], "array<text>")),
                Node::new("ForEach")
                    .with("variable", y)
                    .with("array", name(x))
                    .with("body", block(vec![output])),
            ]);
        }
        _ if op.ends_with("-create") => {
            let ty = op.strip_suffix("-create")?;
            declare(c, ty, call(op, vec![], ty))
        }
        _ => {
            let mut values = vec![name(c)];
            values.extend(args(&["k", "n"]));
            if row.node("n").is_some() {
                Node::new("Evaluate").with("expression", call(op, values, "nothing"))
            } else {
                print(call(op, values, "integer"))
            }
        }
    };
    Some(vec![item])
}
fn invalid() -> GrammarError {
    GrammarError::syntax("Invalid SQLite action script", 1)
}
pub(super) fn read(p: &mut Parser) -> Parsed {
    p.expect("savepoint")?;
    p.expect("ut_script")?;
    p.expect(";")?;
    let mut items = Vec::new();
    let mut operations = vec![];
    p.skip_separators();
    while !p.is("drop") && !p.is("release") {
        if items.len() >= 256 {
            return Err(invalid());
        }
        let (row, count) = PATTERNS
            .iter()
            .find_map(|(op, pattern)| matches_pattern(p, op, pattern))
            .ok_or_else(invalid)?;
        for _ in 0..count {
            p.next()?;
        }
        items.extend(lift(&row).ok_or_else(invalid)?);
        operations.push(row.kind);
        p.skip_separators();
    }
    let plan = sqlite_actions::actions(&items.iter().collect::<Vec<_>>()).ok_or_else(invalid)?;
    if !plan.iter().map(|row| &row.kind).eq(&operations) {
        return Err(invalid());
    }
    for table in tables(&plan) {
        p.expect("drop")?;
        p.expect("table")?;
        p.expect(&table)?;
        p.expect(";")?;
        p.skip_separators();
    }
    p.expect("release")?;
    p.expect("ut_script")?;
    p.expect(";")?;
    p.skip_separators();
    if p.kind(0) != TokenType::End {
        return Err(invalid());
    }
    p.state::<SqliteQueries>().file_items = Some(items.len());
    Ok(Node::new("Statements").with("statements", items))
}
