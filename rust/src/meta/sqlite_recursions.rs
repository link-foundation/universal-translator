//! Match the full typed recurrence, including each consumer. Every dynamic
//! value is bounded independently before query emission and again on readback.
use super::{
    Node, Value, json_node, same_meaning,
    sqlite_lookup::{Bindings, capture, lift_pattern},
};
use regex::Regex;
use serde_json::Value as Json;
use std::sync::LazyLock;
struct Rule {
    ranges: Json,
    query: String,
    repeat: bool,
    program: Node,
    capabilities: Vec<String>,
}
pub(crate) struct Script {
    pub(crate) program: Node,
    pub(crate) sql: String,
    pub(crate) capabilities: Vec<String>,
}
static RULES: LazyLock<Vec<Rule>> = LazyLock::new(|| {
    let rules: Vec<Json> =
        serde_json::from_str(include_str!("../../../data/runtime/sqlite-recursions.json"))
            .expect("SQLite recursion rules");
    let native: Vec<Json> =
        serde_json::from_str(include_str!("../../../data/runtime/sqlite-native.json"))
            .expect("SQLite native rules");
    rules
        .into_iter()
        .chain(native)
        .map(|r| Rule {
            ranges: r["ranges"].clone(),
            query: r["query"]
                .as_array()
                .unwrap()
                .iter()
                .map(|line| format!("{}\n", line.as_str().unwrap()))
                .collect(),
            repeat: r["repeat"].as_bool() == Some(true),
            program: json_node(&r["program"]),
            capabilities: serde_json::from_value(r["capabilities"].clone()).unwrap(),
        })
        .collect()
});
static SLOT: LazyLock<Regex> = LazyLock::new(|| Regex::new("@[a-z]+").unwrap());
static QUOTED: LazyLock<Regex> = LazyLock::new(|| Regex::new("^'(?:[^']|'')*'").unwrap());
impl Rule {
    fn valid(&self, values: &Bindings) -> bool {
        for (key, name) in values {
            if key.starts_with('$')
                && let Some((receiver, member)) = key.split_once('.')
                && !matches!((values.get(receiver),name), (Some(Value::Text(id)),Value::Text(callee)) if *callee == format!("{id}.{member}"))
            {
                return false;
            }
        }
        if let Some(Value::Number(count)) = values.get("@argc") {
            for index in ["@first", "@second"] {
                if !matches!(values.get(index),Some(Value::Number(n)) if n < count) {
                    return false;
                }
            }
        }
        if matches!((values.get("@position"),values.get("@message")), (Some(Value::Number(n)), Some(Value::Text(s))) if *n > s.len() as f64)
            || matches!((values.get("@index"),values.get("@count")), (Some(Value::Number(i)), Some(Value::Number(n))) if i >= n)
        {
            return false;
        }
        if self.ranges.get("@request").is_some() {
            for (text, width) in [("@request", "@received"), ("@response", "@replied")] {
                if !matches!((values.get(text),values.get(width)),(Some(Value::Text(s)),Some(Value::Number(n))) if s.len() as f64==*n)
                {
                    return false;
                }
            }
        }
        self.ranges
            .as_object()
            .unwrap()
            .iter()
            .all(|(key, range)| match values.get(key) {
                Some(Value::Text(s)) if range == "char" || range == "ascii" => {
                    !s.is_empty()
                        && s.bytes().all(|b| (32..=126).contains(&b) && b != b'\\')
                        && if range == "char" {
                            s.len() == 1 && s != "'"
                        } else {
                            s.len() <= 256 && !s.contains('"')
                        }
                }
                Some(Value::Text(s)) if range == "operation" => {
                    matches!(s.as_str(), "add" | "subtract" | "multiply")
                }
                Some(Value::Text(s)) => {
                    range == "text"
                        && s.encode_utf16().count() <= if self.repeat { 4096 } else { 256 }
                        && !s.chars().any(char::is_control)
                }
                Some(Value::Number(n)) => {
                    range.is_array()
                        && (*n != 0.0 || !n.is_sign_negative())
                        && n.fract() == 0.0
                        && *n >= range[0].as_f64().unwrap()
                        && *n <= range[1].as_f64().unwrap()
                }
                _ => false,
            })
    }
    fn render(&self, values: &Bindings) -> String {
        SLOT.replace_all(&self.query, |c: &regex::Captures<'_>| {
            match &values[&c[0]] {
                Value::Text(s) => format!("'{}'", s.replace('\'', "''")),
                Value::Number(n) => n.to_string(),
                _ => unreachable!("validated slots"),
            }
        })
        .into_owned()
    }
    fn assemble(&self, rows: &[Bindings]) -> Option<Script> {
        if rows.len() > 64 || (!self.repeat && rows.len() != 1) {
            return None;
        }
        let program = lift_pattern(&self.program, rows.first()?);
        let mut items = Vec::new();
        let mut sql = String::new();
        for row in rows {
            let mut part = lift_pattern(&self.program, row);
            items.extend(part.node("main")?.node_list("statements"));
            part.set("main", program.node("main")?.clone());
            if !same_meaning(&part, &program) {
                return None;
            }
            sql.push_str(&self.render(row));
        }
        if sql.encode_utf16().count() > 1000000 {
            return None;
        }
        let main = program.node("main")?.clone().with("statements", items);
        Some(Script {
            program: program.with("main", main),
            sql,
            capabilities: self.capabilities.clone(),
        })
    }
    fn match_row(&self, program: &Node) -> Option<Bindings> {
        let mut values = Bindings::new();
        if !capture(&self.program, program, &mut values)
            || !self.valid(&values)
            || !same_meaning(program, &lift_pattern(&self.program, &values))
        {
            return None;
        }
        values.retain(|key, _| key.starts_with('@'));
        Some(values)
    }
    fn plan(&self, program: &Node) -> Option<Script> {
        if program.nodes("functions").len() != self.program.nodes("functions").len() {
            return None;
        }
        if !self.repeat {
            let main = program.node("main")?;
            let statements = main
                .node_list("statements")
                .into_iter()
                .filter(|n| !n.is("Comment") && !n.is("Blank"))
                .collect::<Vec<_>>();
            return self.assemble(&[self.match_row(
                &program
                    .clone()
                    .with("main", main.clone().with("statements", statements)),
            )?]);
        }
        let main = program.node("main")?;
        let mut rows = vec![];
        let mut actual = program.clone();
        for item in main.nodes("statements") {
            if item.is("Comment") || item.is("Blank") {
                continue;
            }
            actual.set("main", main.clone().with("statements", vec![item.clone()]));
            rows.push(self.match_row(&actual)?);
        }
        self.assemble(&rows)
    }
    fn read_row<'a>(&self, mut source: &'a str) -> Option<(Bindings, &'a str)> {
        let mut values = Bindings::new();
        let mut start = 0;
        for token in SLOT.find_iter(&self.query) {
            source = source.strip_prefix(&self.query[start..token.start()])?;
            let key = token.as_str();
            let value = if self.ranges[key].is_string() {
                let literal = QUOTED.find(source)?.as_str();
                source = &source[literal.len()..];
                Value::Text(literal[1..literal.len() - 1].replace("''", "'"))
            } else {
                let sign = usize::from(source.starts_with('-'));
                let count = source[sign..]
                    .bytes()
                    .take_while(u8::is_ascii_digit)
                    .count();
                if !(1..=7).contains(&count) {
                    return None;
                }
                let count = count + sign;
                let n = source[..count].parse::<f64>().ok()?;
                source = &source[count..];
                Value::Number(n)
            };
            if let Some(previous) = values.insert(key.to_owned(), value.clone())
                && previous != value
            {
                return None;
            }
            start = token.end();
        }
        source = source.strip_prefix(&self.query[start..])?;
        self.valid(&values).then_some((values, source))
    }
}
pub(crate) fn plan(program: &Node) -> Option<Script> {
    if program.texts("imports").is_empty()
        && program.nodes("functions").is_empty()
        && !program
            .node("main")?
            .nodes("statements")
            .first()?
            .node("value")?
            .is("ProcessArguments")
    {
        return None;
    }
    if !program.nodes("imports").is_empty() || program.node("main")?.nodes("statements").len() > 64
    {
        return None;
    }
    RULES.iter().find_map(|rule| rule.plan(program))
}
pub(crate) fn read(source: &str) -> Option<Node> {
    if source.encode_utf16().count() > 1000000 {
        return None;
    }
    let rule = RULES
        .iter()
        .find(|rule| source.starts_with(rule.query.lines().next().unwrap()))?;
    let mut rows = vec![];
    let mut rest = source;
    while !rest.is_empty() && rows.len() < 64 {
        let (values, next) = rule.read_row(rest)?;
        rows.push(values);
        rest = next;
    }
    let result = rule.assemble(&rows)?;
    (source == result.sql).then_some(result.program)
}
