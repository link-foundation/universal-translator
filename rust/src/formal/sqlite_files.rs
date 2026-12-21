//! SQLite CLI fileio extension. Materialize reads and consume writefile's
//! byte count without printing it. NOT NULL propagates failed reads/writes.
use super::{
    lexer::TokenType,
    parser::{Parsed, Parser},
    sqlite_recurrence::SqliteQueries,
};
use crate::meta::{GrammarError, Node, name, number, sqlite_files, text};

fn scalar(value: &Node) -> String {
    if let Some(key) = value.str("name") {
        format!("(SELECT value FROM v_{key})")
    } else {
        format!("'{}'", value.str("value").unwrap().replace('\'', "''"))
    }
}

fn bytes(value: &Node) -> String {
    if value.is("ReadFileBytes") {
        format!("readfile({})", scalar(value.nodes("arguments")[0]))
    } else {
        scalar(value)
    }
}

pub(super) fn write(items: &[&Node], fragment: &str, line: &str) -> String {
    let mut lines = vec!["CREATE TEMP TABLE ut_io(status INTEGER NOT NULL);".to_owned()];
    for item in items {
        let key = item.str("name").unwrap_or_default();
        match item.kind.as_str() {
            "Declaration" => {
                let ty = if item.str("type") == Some("array") {
                    "BLOB"
                } else {
                    "TEXT"
                };
                lines.push(format!("CREATE TEMP TABLE v_{key}(value {ty} NOT NULL);"));
                lines.push(format!(
                    "INSERT INTO v_{key} VALUES({});",
                    bytes(item.node("value").unwrap())
                ));
            }
            "Assignment" => lines.push(format!(
                "UPDATE v_{key} SET value = {};",
                bytes(item.node("value").unwrap())
            )),
            "Print" => {
                let query = format!(
                    "SELECT {};",
                    item.node("value").unwrap().number("value").unwrap() as i64
                );
                lines.push(if item.flag("newline") == Some(false) {
                    format!("{fragment}\n{query}\n{line}")
                } else {
                    query
                });
            }
            _ => {
                let args = item.node("expression").unwrap().nodes("arguments");
                lines.push(format!(
                    "INSERT INTO ut_io VALUES(writefile({}, {}));",
                    scalar(args[0]),
                    bytes(args[1])
                ));
            }
        }
    }
    lines.join("\n")
}

fn invalid() -> GrammarError {
    GrammarError::syntax("Invalid SQLite file operations", 1)
}

fn consume(p: &mut Parser, tokens: &str) -> Parsed<()> {
    for word in tokens.split_whitespace() {
        p.skip_newlines();
        p.expect(word)?;
    }
    Ok(())
}

fn binding(p: &mut Parser) -> Parsed<String> {
    p.expect_name()?
        .to_ascii_lowercase()
        .strip_prefix("v_")
        .map(str::to_owned)
        .ok_or_else(invalid)
}

fn read_scalar(p: &mut Parser) -> Parsed {
    if p.kind(0) == TokenType::Text {
        return Ok(text(p.next_value()?));
    }
    consume(p, "( select value from")?;
    let key = binding(p)?;
    p.expect(")")?;
    Ok(name(key))
}

fn read_value(p: &mut Parser) -> Parsed {
    if !p.accept("readfile") {
        return read_scalar(p);
    }
    p.expect("(")?;
    let path = read_scalar(p)?;
    p.expect(")")?;
    Ok(Node::new("ReadFileBytes").with("arguments", vec![path]))
}

fn statement(p: &mut Parser, fragment: &str, line: &str) -> Parsed {
    if p.accept("create") {
        consume(p, "temp table")?;
        let key = binding(p)?;
        consume(p, "( value")?;
        let ty = if p.accept("blob") {
            "array"
        } else {
            p.expect("text")?;
            "text"
        };
        consume(p, &format!("not null ) ; insert into v_{key} values ("))?;
        let value = read_value(p)?;
        consume(p, ") ;")?;
        return Ok(Node::new("Declaration")
            .with("name", key)
            .with("type", ty)
            .with("value", value)
            .with("mutable", true));
    }
    if p.accept("update") {
        let key = binding(p)?;
        consume(p, "set value =")?;
        let value = read_value(p)?;
        p.expect(";")?;
        return Ok(Node::new("Assignment")
            .with("name", key)
            .with("operator", "=")
            .with("value", value));
    }
    if p.accept("insert") {
        consume(p, "into ut_io values ( writefile (")?;
        let path = read_scalar(p)?;
        p.expect(",")?;
        let data = read_value(p)?;
        consume(p, ") ) ;")?;
        let call = Node::new("WriteFileBytes").with("arguments", vec![path, data]);
        return Ok(Node::new("Evaluate").with("expression", call));
    }
    let newline = p.kind(0) != TokenType::Directive;
    if !newline && p.next_value()? != fragment {
        return Err(invalid());
    }
    consume(p, "select")?;
    if p.kind(0) != TokenType::Number || !p.value(0).bytes().all(|c| c.is_ascii_digit()) {
        return Err(invalid());
    }
    let value = p.next_value()?.parse::<f64>().map_err(|_| invalid())?;
    p.expect(";")?;
    if !newline
        && (p.kind(0) != TokenType::Newline || {
            p.next()?;
            p.kind(0) != TokenType::Directive || p.next_value()? != line
        })
    {
        return Err(invalid());
    }
    Ok(Node::new("Print")
        .with("value", number(value))
        .with("newline", newline))
}

pub(super) fn read(p: &mut Parser, fragment: &str, line: &str) -> Parsed {
    consume(p, "create temp table ut_io ( status integer not null ) ;")?;
    let mut items = Vec::new();
    p.skip_separators();
    while p.kind(0) != TokenType::End {
        items.push(statement(p, fragment, line)?);
        p.skip_separators();
    }
    if !sqlite_files::valid(&items) {
        return Err(invalid());
    }
    p.state::<SqliteQueries>().file_items = Some(items.len());
    Ok(Node::new("Statements").with("statements", items))
}
