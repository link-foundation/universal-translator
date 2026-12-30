//! A single materialized draw per recursive step preserves the ordering
//! even when the query planner reorders or repeats the joins.
use crate::meta::sqlite_lookup::{Bindings, RULE, lift, plan, valid};
use crate::meta::{Node, Value, format_number};
use regex::Regex;
use std::sync::LazyLock;

static SLOT: LazyLock<Regex> = LazyLock::new(|| Regex::new(r"@[a-z]+").expect("slot"));
fn query(table: &str) -> String {
    [table, "samples"]
        .iter()
        .flat_map(|key| RULE[*key].as_array().expect("query lines"))
        .map(|line| format!("{}\n", line.as_str().expect("query line")))
        .collect()
}

pub(super) fn write(program: &Node) -> Option<String> {
    if let Some(script) = crate::meta::sqlite_recursions::plan(program) {
        return Some(script.sql);
    }
    let mut sql = query("stride");
    for (key, value) in plan(program)? {
        let Value::Number(n) = value else {
            return None;
        };
        sql = sql.replace(&key, &format_number(n));
    }
    Some(sql)
}

fn read_slots(mut source: &str, table: &str) -> Option<Bindings> {
    let pattern = query(table);
    let mut slots = Bindings::new();
    // For offset 1 the adjacent differences are 0,1,1,2,2,..., proving
    // the equivalent single-step recurrence with alternating increments.
    if table == "increments" {
        slots.insert("@offset".to_owned(), Value::Number(1.0));
    }
    let mut start = 0;
    for slot in SLOT.find_iter(&pattern) {
        source = source.strip_prefix(&pattern[start..slot.start()])?;
        let len = source.bytes().take_while(u8::is_ascii_digit).count();
        if !(1..=7).contains(&len) || (source.starts_with('0') && len > 1) {
            return None;
        }
        let n = source[..len].parse::<f64>().ok()?;
        if let Some(old) = slots.insert(slot.as_str().to_owned(), Value::Number(n))
            && old != Value::Number(n)
        {
            return None;
        }
        source = &source[len..];
        start = slot.end();
    }
    (source == &pattern[start..] && valid(&slots)).then_some(slots)
}

pub(super) fn read(source: &str) -> Option<Node> {
    if let Some(program) = crate::meta::sqlite_recursions::read(source) {
        return parsed(source, program);
    }
    if !source.starts_with("WITH RECURSIVE ut_table(") {
        return None;
    }
    let slots = read_slots(source, "stride").or_else(|| read_slots(source, "increments"))?;
    parsed(source, lift(&slots))
}
fn parsed(source: &str, program: Node) -> Option<Node> {
    let mut items = program.node_list("functions");
    items.extend(program.node("main")?.node_list("statements"));
    let mut tree = crate::source_syntax::source_tree(source, "sql", &program).with("items", items);
    if !program.texts("imports").is_empty() {
        tree.set("program", program.with("nativeByteText", true));
    }
    Some(tree)
}
