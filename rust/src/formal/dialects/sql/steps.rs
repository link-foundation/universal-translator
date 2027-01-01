//! Each update of tick dispatches just one instruction. The triggers only
//! change pc, so loop bounds do not depend on SQLite's trigger stack.
use super::{Node, frame, read_sql_scalar, scalar_fragment, simple_identifier};
use crate::meta::block;

pub(super) const START: &str = r#"CREATE TEMP TABLE "ut_run" ("pc" TEXT, "tick" INTEGER);"#;
const CURSOR: &str =
    r#"CREATE TEMP TABLE "ut_cursor" ("id" TEXT PRIMARY KEY, "items", "i" INTEGER);"#;
const GO: &str = r#"UPDATE "ut_run" SET "pc" = "#;
const UPDATE: &str = r#"UPDATE "ut_frame" SET ""#;
const DECLARE: &str = r#"UPDATE "ut_frame" AS "ut_declare" SET ""#;
const MUTABLE: &str = r#"UPDATE OR FAIL "ut_frame" SET ""#;
const CONSTANT: &str = r#"UPDATE OR ABORT "ut_frame" SET ""#;
const BARE: &str = r#"INSERT INTO "ut_return" DEFAULT VALUES;"#;
const EXIT: &str = r#"INSERT INTO "ut_return" VALUES (NULL);"#;
const EACH: &str = r#"INSERT OR REPLACE INTO "ut_cursor" SELECT "#;
const INVOCATION: &str = r#"CREATE TEMP TABLE "ut_fn_"#;
const ON: &str = r#" AFTER UPDATE OF "tick" ON "ut_run" WHEN NEW."pc" = "#;
const LIMIT: usize = 128;

fn jump(id: &str) -> String {
    format!("{GO}'{id}';")
}
fn choose(condition: &str, yes: &str, no: &str) -> String {
    format!(r#"{GO}(SELECT iif({condition}, '{yes}', '{no}') FROM "ut_frame");"#)
}

fn entry(item: &Node) -> Option<Vec<String>> {
    let name = item.str("name").filter(|id| simple_identifier(id))?;
    let params = item.nodes("parameters");
    if params.is_empty()
        || !item.texts("comments").is_empty()
        || !item.nodes("annotations").is_empty()
    {
        return None;
    }
    let mut columns = Vec::new();
    let mut bindings = Vec::new();
    for p in params {
        if !p.nodes("annotations").is_empty() {
            return None;
        }
        let id = p.str("name").filter(|id| simple_identifier(id))?;
        columns.push(format!(r#""{id}""#));
        bindings.push(format!(r#""{id}" = NEW."{id}""#));
    }
    Some(vec![
        format!(r#"{INVOCATION}{name}" ({});"#, columns.join(", ")),
        format!(r#"CREATE TEMP TRIGGER "ut_enter" AFTER INSERT ON "ut_fn_{name}" BEGIN"#),
        format!(r#"UPDATE "ut_frame" SET {};"#, bindings.join(", ")),
        jump("1"),
        "END;".to_owned(),
    ])
}

struct Writer {
    javascript: bool,
    lines: Vec<String>,
    count: usize,
    cursor: bool,
}

impl Writer {
    fn emit<const N: usize>(&mut self, kind: &str, id: &str, commands: [String; N]) {
        self.lines.push(format!(
            r#"CREATE TEMP TRIGGER "ut_{kind}_{id}"{ON}'{id}' BEGIN"#
        ));
        self.lines.extend(commands);
        self.lines.push("END;".to_owned());
    }

    fn value(&self, part: &Node, key: &str) -> Option<String> {
        let sql = scalar_fragment(part.node(key)?, self.javascript)?.ok()?;
        (!sql.contains(['\r', '\n'])).then_some(sql)
    }

    fn action(&self, item: &Node) -> Option<String> {
        let sql = frame::write(item, |expression| {
            scalar_fragment(expression, self.javascript)
        })?
        .ok()?;
        if sql.contains(['\r', '\n']) {
            return None;
        }
        if item.is("Evaluate") {
            return Some(format!(r#"SELECT {sql} FROM "ut_frame";"#));
        }
        if sql == BARE {
            return Some(EXIT.to_owned());
        }
        if item.is("Declaration") {
            let op = if item.flag("mutable") == Some(true) {
                MUTABLE
            } else {
                CONSTANT
            };
            return Some(format!("{op}{}", sql.strip_prefix(DECLARE)?));
        }
        Some(sql)
    }

    fn sequence(&mut self, body: &Node, path: &str, next: &str, depth: usize) -> Option<()> {
        let items = body.nodes("statements");
        if items.is_empty() {
            return None;
        }
        for (i, part) in items.iter().enumerate() {
            let sibling = format!("{path}{}", i + 2);
            let after = if i + 1 == items.len() { next } else { &sibling };
            self.step(part, &format!("{path}{}", i + 1), after, depth + 1)?;
        }
        Some(())
    }

    fn step(&mut self, part: &Node, id: &str, next: &str, depth: usize) -> Option<()> {
        self.count += 1;
        if self.count > LIMIT || depth > 16 {
            return None;
        }
        let body = format!("{id}_b");
        let first = format!("{body}1");
        match part.kind.as_str() {
            "While" => {
                let test = self.value(part, "condition")?;
                self.emit("while", id, [choose(&test, &first, next)]);
                self.sequence(part.node("body")?, &body, id, depth)?;
            }
            "If" => {
                let test = self.value(part, "condition")?;
                let alt = part.node("otherwise");
                let nested = alt.is_some_and(|p| p.is("If"));
                let kind = if nested {
                    "elif"
                } else if alt.is_some() {
                    "else"
                } else {
                    "if"
                };
                let other = format!("{id}_e");
                let target = format!("{other}1");
                self.emit(
                    kind,
                    id,
                    [choose(
                        &test,
                        &first,
                        if alt.is_some() { &target } else { next },
                    )],
                );
                self.sequence(part.node("then")?, &body, next, depth)?;
                if let Some(branch) = alt {
                    if nested {
                        self.step(branch, &target, next, depth + 1)?
                    } else {
                        self.sequence(branch, &other, next, depth)?
                    }
                }
            }
            "CountingLoop" | "ForEach" => {
                let name = part.str("variable").filter(|id| simple_identifier(id))?;
                if part.get("step").is_some() {
                    return None;
                }
                let test = format!("{id}_test");
                let advance = format!("{id}_next");
                if part.is("ForEach") {
                    let array = self.value(part, "array")?;
                    self.cursor = true;
                    let row = format!(r#"FROM "ut_cursor" WHERE "id" = '{id}'"#);
                    self.emit(
                        "each",
                        id,
                        [
                            format!(r#"{EACH}'{id}', {array}, 0 FROM "ut_frame";"#),
                            jump(&test),
                        ],
                    );
                    self.emit("test",&test,[format!(r#"{GO}(SELECT iif("i" < json_array_length("items"), '{id}_load', '{next}') {row});"#)]);
                    self.emit("load",&format!("{id}_load"),[format!(r#"{UPDATE}{name}" = (SELECT json_extract("items", printf('$[%d]', "i")) {row});"#),jump(&first)]);
                    self.emit(
                        "next",
                        &advance,
                        [
                            format!(r#"UPDATE "ut_cursor" SET "i" = "i" + 1 WHERE "id" = '{id}';"#),
                            jump(&test),
                        ],
                    );
                } else {
                    let initial = self.value(part, "start")?;
                    let end = self.value(part, "end")?;
                    self.emit(
                        "for",
                        id,
                        [format!(r#"{UPDATE}{name}" = {initial};"#), jump(&test)],
                    );
                    self.emit(
                        "test",
                        &test,
                        [choose(&format!(r#""{name}" < {end}"#), &first, next)],
                    );
                    self.emit(
                        "next",
                        &advance,
                        [format!(r#"{UPDATE}{name}" = "{name}" + 1;"#), jump(&test)],
                    );
                }
                self.sequence(part.node("body")?, &body, &advance, depth)?;
            }
            _ => {
                let sql = self.action(part)?;
                self.emit(
                    "do",
                    id,
                    [sql, jump(if part.is("Return") { "" } else { next })],
                );
            }
        }
        Some(())
    }
}

pub(super) fn write(item: &Node, javascript: bool) -> Option<String> {
    let mut writer = Writer {
        javascript,
        lines: Vec::new(),
        count: 0,
        cursor: false,
    };
    let function = item.is("Function");
    let pc = if function {
        writer.sequence(item.node("body")?, "", "", 0)?;
        ""
    } else {
        if !matches!(
            item.kind.as_str(),
            "If" | "While" | "CountingLoop" | "ForEach"
        ) {
            return None;
        }
        writer.step(item, "1", "", 1)?;
        "1"
    };
    let mut lines = vec![
        START.to_owned(),
        format!(r#"INSERT INTO "ut_run" VALUES ('{pc}', 0);"#),
    ];
    if writer.cursor {
        lines.push(CURSOR.to_owned());
    }
    if function {
        lines.extend(entry(item)?);
    }
    lines.extend(writer.lines);
    Some(lines.join("\n"))
}

fn read_action(line: &str) -> Option<Node> {
    if line == EXIT {
        return Some(Node::new("Return"));
    }
    for op in [CONSTANT, MUTABLE] {
        if let Some(rest) = line.strip_prefix(op) {
            let part = frame::read_sql_fragment(&format!("{DECLARE}{rest}"))?;
            return part
                .is("Declaration")
                .then(|| part.with("mutable", op == MUTABLE));
        }
    }
    if let Some(expression) = line
        .strip_prefix("SELECT ")
        .and_then(|s| s.strip_suffix(r#" FROM "ut_frame";"#))
    {
        return Some(Node::new("Evaluate").with("expression", read_sql_scalar(expression, None)?));
    }
    frame::read_sql_fragment(line)
}

fn condition(line: &str) -> Option<&str> {
    let (tail, _) = line
        .strip_prefix(GO)?
        .strip_prefix("(SELECT iif(")?
        .rsplit_once(", '")?;
    Some(tail.rsplit_once(", '")?.0)
}

struct Reader<'a> {
    lines: Vec<&'a str>,
    i: usize,
}
impl<'a> Reader<'a> {
    fn at(&self, n: usize) -> Option<&'a str> {
        self.lines.get(self.i + n).copied()
    }
    fn sequence(&mut self, path: &str, depth: usize) -> Option<Node> {
        let mut items = Vec::new();
        while items.len() < LIMIT {
            let id = format!("{path}{}", items.len() + 1);
            let Some(line) = self
                .at(0)
                .filter(|line| line.ends_with(&format!("{ON}'{id}' BEGIN")))
            else {
                break;
            };
            items.push(self.step(line.split('_').nth(1)?, &id, depth + 1)?);
        }
        (!items.is_empty()).then(|| block(items))
    }
    fn step(&mut self, kind: &str, id: &str, depth: usize) -> Option<Node> {
        if depth > 16 {
            return None;
        }
        let line = self.at(1)?;
        let path = format!("{id}_b");
        match kind {
            "do" => {
                self.i += 4;
                read_action(line)
            }
            "if" | "else" | "elif" | "while" => {
                let test = read_sql_scalar(condition(line)?, None)?;
                self.i += 3;
                let body = self.sequence(&path, depth)?;
                if kind == "while" {
                    return Some(
                        Node::new("While")
                            .with("condition", test)
                            .with("body", body),
                    );
                }
                let mut result = Node::new("If").with("condition", test).with("then", body);
                if kind != "if" {
                    let other = self.sequence(&format!("{id}_e"), depth)?;
                    let alt = if kind == "elif" {
                        other.node_list("statements").into_iter().next()?
                    } else {
                        other
                    };
                    result.set("otherwise", alt);
                }
                Some(result)
            }
            "for" => {
                let (name, initial) = line
                    .strip_prefix(UPDATE)?
                    .strip_suffix(';')?
                    .split_once("\" = ")?;
                let end = condition(self.at(5)?)?.strip_prefix(&format!(r#""{name}" < "#))?;
                self.i += 11;
                Some(
                    Node::new("CountingLoop")
                        .with("variable", name)
                        .with("start", read_sql_scalar(initial, None)?)
                        .with("end", read_sql_scalar(end, None)?)
                        .with("body", self.sequence(&path, depth)?),
                )
            }
            "each" => {
                let array = line
                    .strip_prefix(EACH)?
                    .strip_prefix(&format!("'{id}', "))?
                    .strip_suffix(r#", 0 FROM "ut_frame";"#)?;
                let variable = self.at(8)?.strip_prefix(UPDATE)?.split_once('"')?.0;
                self.i += 15;
                Some(
                    Node::new("ForEach")
                        .with("variable", variable)
                        .with("array", read_sql_scalar(array, None)?)
                        .with("body", self.sequence(&path, depth)?),
                )
            }
            _ => None,
        }
    }
}

// Recompilation validates every destination, cursor and side effect, even
// when a change to the SQL would leave the block structure intact.
pub(super) fn read(sql: &str) -> Option<Node> {
    let lines: Vec<_> = sql.split('\n').take(LIMIT * 16 + 11).collect();
    if lines.len() > LIMIT * 16 + 10 {
        return None;
    }
    let i = if lines.get(2) == Some(&CURSOR) { 3 } else { 2 };
    let mut reader = Reader { lines, i };
    let function = if let Some(line) = reader.at(0)?.strip_prefix(INVOCATION) {
        let (name, columns) = line.strip_suffix(r#"");"#)?.split_once(r#"" (""#)?;
        let params = columns
            .split(r#"", ""#)
            .map(|name| {
                Node::new("Parameter")
                    .with("name", name)
                    .with("type", "integer")
            })
            .collect::<Vec<_>>();
        reader.i += 5;
        Some(
            Node::new("Function")
                .with("name", name)
                .with("parameters", params)
                .with("comments", Vec::<String>::new()),
        )
    } else {
        None
    };
    let body = reader.sequence("", 0)?;
    if reader.i != reader.lines.len() {
        return None;
    }
    let item = if let Some(f) = function {
        f.with("body", body)
    } else {
        body.node_list("statements").into_iter().next()?
    };
    (write(&item, false)? == sql).then_some(item)
}
