//! A one-argument predicate as a parameterized SQLite query. Recover a
//! predicate only when the entire query matches the generated expression.
use crate::meta::regex_pattern::parse_regex_pattern;
use crate::meta::sqlite_regex::{Predicate, identifier, plan};
use crate::meta::{Node, block, name};

const PREFIX: &str = "-- Regex predicate ";

pub(super) fn write(program: &Node) -> Option<String> {
    Some(query(&plan(program)?))
}

// Use hex bytes so length and substr cannot stop at an embedded NUL.
// CAST to BLOB uses the database encoding. Locate the low byte of each
// code unit using 'A' and require a zero high byte for UTF-16 ASCII.
fn query(predicate: &Predicate<'_>) -> String {
    let Predicate {
        function,
        parameter,
        raw,
        pattern,
    } = predicate;
    let byte = "substr(bytes, pos * width + low, 2)";
    let tests = pattern
        .ranges
        .iter()
        .map(|(lo, hi)| {
            if lo == hi {
                format!("{byte} = '{lo:02X}'")
            } else {
                format!("{byte} BETWEEN '{lo:02X}' AND '{hi:02X}'")
            }
        })
        .collect::<Vec<_>>()
        .join(" OR ");
    let mut conditions = format!("run >= {}", pattern.min);
    if pattern.start {
        conditions.push_str(" AND run = pos");
    }
    if pattern.end {
        conditions.push_str(" AND pos * width = length(bytes)");
    }
    if pattern.start
        && pattern.end
        && let Some(max) = pattern.max
    {
        conditions.push_str(&format!(" AND run <= {max}"));
    }
    format!(
        r#"{PREFIX}{raw}
WITH RECURSIVE
  input(bytes, width, low) AS (SELECT hex(CAST(:{parameter} AS BLOB)),
    length(marker), CASE WHEN marker = '0041' THEN 3 ELSE 1 END
    FROM (SELECT hex(CAST('A' AS BLOB)) AS marker)),
  scan(pos, run) AS (
    SELECT 0, 0
    UNION ALL
    SELECT pos + 1, CASE WHEN
      (width = 2 OR substr(bytes, pos * width + 4 - low, 2) = '00')
      AND ({tests}) THEN run + 1 ELSE 0 END
    FROM scan, input WHERE pos * width < length(bytes)
  )
SELECT EXISTS (SELECT 1 FROM scan, input WHERE {conditions}) AS "{function}";
"#
    )
}

pub(super) fn read(source: &str) -> Option<Node> {
    let (raw, sql) = source.strip_prefix(PREFIX)?.split_once('\n')?;
    let parameter = sql.split_once("CAST(:")?.1.split_once(" AS BLOB)")?.0;
    let function = sql.trim_end().strip_suffix("\";")?.rsplit_once(" AS \"")?.1;
    if !identifier(parameter) || !identifier(function) {
        return None;
    }
    let pattern = parse_regex_pattern(raw).ok()?;
    let predicate = Predicate {
        function,
        parameter,
        raw,
        pattern,
    };
    if query(&predicate).trim_end() != source.trim_end() {
        return None;
    }
    let test = Node::new("RegexTest").with(
        "arguments",
        vec![
            Node::new("RegexLiteral").with("value", raw),
            name(parameter),
        ],
    );
    let function = Node::new("Function")
        .with("name", function)
        .with(
            "parameters",
            vec![
                Node::new("Parameter")
                    .with("name", parameter)
                    .with("type", "text"),
            ],
        )
        .with("returnType", "boolean")
        .with("comments", Vec::<String>::new())
        .with("body", block(vec![Node::new("Return").with("value", test)]));
    let program = Node::new("Program")
        .with("imports", Vec::<String>::new())
        .with("comments", Vec::<String>::new())
        .with("functions", vec![function.clone()])
        .with("main", block(vec![]));
    Some(crate::source_syntax::source_tree(source, "sql", &program).with("items", vec![function]))
}
