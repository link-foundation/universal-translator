//! A one-argument predicate as a parameterized SQLite query. Recover a
//! predicate only when the entire query matches the generated expression.
use super::regex_pattern::{RegexPattern, parse_regex_pattern};
use crate::meta::{Node, block, name};

const PREFIX: &str = "-- Regex predicate ";

struct Predicate<'a> {
    function: &'a str,
    parameter: &'a str,
    raw: &'a str,
    pattern: RegexPattern,
}

fn identifier(text: &str) -> bool {
    let mut bytes = text.bytes();
    bytes
        .next()
        .is_some_and(|b| b == b'_' || b.is_ascii_alphabetic())
        && bytes.all(|b| b == b'_' || b.is_ascii_alphanumeric())
}

fn declaration(item: &Node) -> Option<(&str, &str)> {
    if !item.is("Declaration") {
        return None;
    }
    let literal = item.node("value").filter(|v| v.is("RegexLiteral"))?;
    Some((item.str("name")?, literal.str("value")?))
}

fn plan(program: &Node) -> Option<Predicate<'_>> {
    if !program.is("Program")
        || ["imports", "definitions", "comments"].iter().any(|key| {
            program
                .get(key)
                .and_then(|v| v.as_list())
                .is_some_and(|list| !list.is_empty())
        })
    {
        return None;
    }
    let main = program.node("main")?.nodes("statements");
    let functions = program.nodes("functions");
    let (function, parameter, raw) = match functions.as_slice() {
        [] => {
            let [item] = main.as_slice() else { return None };
            let (id, literal) = declaration(item)?;
            (id, "subject", literal)
        }
        [function] => {
            let parameters = function.nodes("parameters");
            let [parameter] = parameters.as_slice() else {
                return None;
            };
            let parameter = parameter.str("name")?;
            let body = function.node("body")?.nodes("statements");
            let (binding, result) = match (main.as_slice(), body.as_slice()) {
                ([], [result]) => (None, result),
                ([], [item, result]) | ([item], [result]) => (Some(declaration(item)?), result),
                _ => return None,
            };
            if !result.is("Return") {
                return None;
            }
            let test = result.node("value").filter(|v| v.is("RegexTest"))?;
            let arguments = test.nodes("arguments");
            let [receiver, subject] = arguments.as_slice() else {
                return None;
            };
            if !subject.is_name(parameter) {
                return None;
            }
            let literal = match binding {
                Some((id, raw)) if receiver.is_name(id) => raw,
                Some((_, raw))
                    if receiver.is("RegexLiteral") && receiver.str("value") == Some(raw) =>
                {
                    raw
                }
                None if receiver.is("RegexLiteral") => receiver.str("value")?,
                _ => return None,
            };
            (function.str("name")?, parameter, literal)
        }
        _ => return None,
    };
    if !identifier(function) || !identifier(parameter) {
        return None;
    }
    Some(Predicate {
        function,
        parameter,
        raw,
        pattern: parse_regex_pattern(raw).ok()?,
    })
}

pub(crate) fn supports(program: &Node) -> bool {
    plan(program).is_some()
}

pub(super) fn write(program: &Node) -> Option<String> {
    Some(query(&plan(program)?))
}

// Use hex bytes so length and substr cannot stop at an embedded NUL.
// Each non-ASCII UTF-8 byte breaks the run of matching ASCII bytes.
fn query(predicate: &Predicate<'_>) -> String {
    let Predicate {
        function,
        parameter,
        raw,
        pattern,
    } = predicate;
    let byte = "substr(bytes, pos * 2 + 1, 2)";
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
        conditions.push_str(" AND pos * 2 = length(bytes)");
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
  input(bytes) AS (VALUES (hex(CAST(:{parameter} AS BLOB)))),
  scan(pos, run) AS (
    SELECT 0, 0
    UNION ALL
    SELECT pos + 1, CASE WHEN {tests} THEN run + 1 ELSE 0 END
    FROM scan, input WHERE pos * 2 < length(bytes)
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
