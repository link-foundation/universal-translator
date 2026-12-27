//! Specialize closed text calls using checked SQLite vector operations.
//! Scalar ranks preserve Unicode order. Rank zero is the empty character
//! returned by indexing at the end of an input.
use super::sql_values::{text_value, writes_unescaped};
use super::{Node, Value, binary, block, name, number, rewrite, text, walk};
use std::collections::{BTreeMap, BTreeSet};

const CURSOR: &str = "utinputrow";
const ALPHABET: &str = "utinputchars";

fn at(key: &str, index: Node) -> Node {
    Node::new("Index")
        .with("array", name(key))
        .with("index", index)
}

fn counted(variable: &str, start: Node, end: Node, items: Vec<Node>) -> Node {
    Node::new("CountingLoop")
        .with("variable", variable)
        .with("start", start)
        .with("end", end)
        .with("body", block(items))
}

fn declare(key: &str, ty: &str, value: Node) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", ty)
        .with("value", value)
        .with("mutable", false)
}

fn vector(key: &str, ty: &str, elements: Vec<Node>) -> Node {
    declare(
        key,
        ty,
        Node::new("ArrayLiteral").with("elements", elements),
    )
}

fn format(parts: Vec<Node>) -> Node {
    Node::new("Interpolation")
        .with("parts", parts)
        .with("type", "text")
}

fn literal(v: &Node) -> Option<&str> {
    let s = text_value(v)?;
    (s.encode_utf16().count() <= 128 && writes_unescaped(s)).then_some(s)
}

fn arguments<'a>(item: &'a Node, function: &Node, count: usize) -> Option<Vec<&'a str>> {
    let call = item.node("value")?;
    let args = call.nodes("arguments");
    if !item.is("Print")
        || !item.flag("newline")?
        || !call.is("Call")
        || call.str("callee")? != function.str("name")?
        || args.len() != count
    {
        return None;
    }
    args.into_iter().map(literal).collect()
}

#[derive(Default)]
struct Info {
    letters: BTreeSet<String>,
    inputs: BTreeSet<String>,
    constants: Vec<String>,
    plain: BTreeSet<String>,
}

impl Info {
    fn inspect(body: &Node, params: &[&str]) -> Option<Self> {
        let mut names: BTreeSet<String> = params.iter().map(|p| p.to_string()).collect();
        if names.len() != params.len() {
            return None;
        }
        let mut info = Self::default();
        let mut valid = Some(());
        let mut count = 0;
        walk(body, |v| {
            count += 1;
            valid = valid.and_then(|()| {
                if count > 256 || matches!(v.kind.as_str(), "Call" | "LoopControl") {
                    return None;
                }
                match v.kind.as_str() {
                    "Declaration" | "CountingLoop" => {
                        let key = v.str("name").or_else(|| v.str("variable"))?;
                        if !names.insert(key.to_owned()) {
                            return None;
                        }
                        if v.is("Declaration") && v.node("value")?.is("TextItem") {
                            if v.flag("mutable") == Some(true) {
                                return None;
                            }
                            info.letters.insert(key.to_owned());
                        }
                    }
                    "Assignment" => {
                        let key = v.str("name")?;
                        if params.contains(&key) || info.letters.contains(key) {
                            return None;
                        }
                    }
                    "TextItem" | "TextLength" | "TextSlice" => {
                        let source = *v.nodes("arguments").first()?;
                        if source.is("Text") {
                            let s = literal(source)?;
                            if !info.constants.iter().any(|value| value == s) {
                                info.constants.push(s.to_owned());
                            }
                        } else {
                            let key = source.str("name")?;
                            if !source.is("Name") || !params.contains(&key) {
                                return None;
                            }
                            info.inputs.insert(key.to_owned());
                        }
                    }
                    "Name" if params.contains(&v.str("name")?) => {
                        info.plain.insert(v.str("name")?.to_owned());
                    }
                    _ => {}
                }
                Some(())
            });
        });
        valid?;
        if names.iter().any(|key| key.starts_with("utinput")) {
            return None;
        }
        info.plain.retain(|key| !info.inputs.contains(key));
        Some(info)
    }
}

struct Source {
    slot: String,
    size: Node,
}

#[derive(Default)]
struct Tables {
    outer: Vec<Node>,
    inner: Vec<Node>,
    inputs: BTreeMap<String, Source>,
    literals: BTreeMap<String, Source>,
    plain: BTreeMap<String, Node>,
    chars: Vec<String>,
    lookup: bool,
}

impl Tables {
    fn build(params: &[&str], rows: &[Vec<&str>], info: &Info) -> Option<Self> {
        let mut tables = Self::default();
        let mut characters = BTreeSet::new();
        for (i, &key) in params.iter().enumerate() {
            if info.inputs.contains(key) {
                for row in rows {
                    characters.extend(row[i].chars());
                }
            }
        }
        for s in &info.constants {
            characters.extend(s.chars());
        }
        if characters.len() >= 64 {
            return None;
        }
        tables.chars.push(String::new());
        tables
            .chars
            .extend(characters.into_iter().map(|ch| ch.to_string()));
        for (i, &param) in params.iter().enumerate() {
            let key = format!("utinput{i}");
            if info.inputs.contains(param) {
                tables.column(&key, param, rows, i)?;
            } else {
                if !info.plain.contains(param) {
                    return None;
                }
                let elements = rows.iter().map(|row| text(row[i])).collect();
                tables.outer.push(vector(&key, "array<text>", elements));
                tables
                    .plain
                    .insert(param.to_owned(), at(&key, name(CURSOR)));
            }
        }
        for (i, s) in info.constants.iter().enumerate() {
            let slot = format!("utinputliteral{i}");
            let mut data = tables.codes(s)?;
            if data.len() >= 64 {
                return None;
            }
            let size = number(data.len() as f64);
            data.push(number(0.0));
            tables.outer.push(vector(&slot, "array", data));
            tables.literals.insert(s.clone(), Source { slot, size });
        }
        Some(tables)
    }

    fn codes(&self, s: &str) -> Option<Vec<Node>> {
        s.chars().map(|ch| self.rank(&ch.to_string())).collect()
    }

    fn rank(&self, s: &str) -> Option<Node> {
        Some(number(self.chars.iter().position(|c| c == s)? as f64))
    }

    // Copy only this row's characters. Even the end sentinel must not
    // expose the next call's input through the shared backing vector.
    fn column(&mut self, key: &str, param: &str, rows: &[Vec<&str>], i: usize) -> Option<()> {
        let mut starts = vec![number(0.0)];
        let mut data = Vec::new();
        for row in rows {
            data.extend(self.codes(row[i])?);
            if data.len() > 64 {
                return None;
            }
            starts.push(number(data.len() as f64));
        }
        let pos = format!("{key}pos");
        let off = format!("{key}off");
        let size = format!("{key}size");
        let j = format!("{key}j");
        let slot = format!("{key}slot");
        self.outer.push(vector(key, "array", data));
        self.outer.push(vector(&pos, "array", starts));
        self.inner
            .push(declare(&off, "integer", at(&pos, name(CURSOR))));
        let end = at(&pos, binary("add", name(CURSOR), number(1.0)));
        self.inner.push(declare(
            &size,
            "integer",
            binary("subtract", end, name(&off)),
        ));
        let array = Node::new("NewArray")
            .with("length", binary("add", name(&size), number(1.0)))
            .with("fill", number(0.0));
        self.inner
            .push(declare(&slot, "array", array).with("elementsAssigned", true));
        let copy = Node::new("IndexAssignment")
            .with("name", slot.as_str())
            .with("index", name(&j))
            .with("value", at(key, binary("add", name(&off), name(&j))));
        self.inner
            .push(counted(&j, number(0.0), name(&size), vec![copy]));
        self.inputs.insert(
            param.to_owned(),
            Source {
                slot,
                size: name(size),
            },
        );
        Some(())
    }

    fn source(&self, v: &Node) -> Option<&Source> {
        if v.is("Text") {
            self.literals.get(v.str("value")?)
        } else {
            self.inputs.get(v.str("name")?)
        }
    }

    fn letter(&self, v: &Node) -> Option<Node> {
        match v.kind.as_str() {
            "Text" => self.rank(v.str("value")?),
            "ScalarRank" => v.node("value").cloned(),
            _ => None,
        }
    }

    fn project(&mut self, v: Node) -> Option<Node> {
        if !v.is("ScalarRank") {
            return Some(v);
        }
        self.lookup = true;
        Some(at(ALPHABET, v.node("value")?.clone()))
    }

    fn term(&mut self, v: Node, info: &Info) -> Option<Node> {
        match v.kind.as_str() {
            "Name" if info.letters.contains(v.str("name")?) => {
                Some(Node::new("ScalarRank").with("value", name(v.str("name")?)))
            }
            "Name" if info.plain.contains(v.str("name")?) => {
                self.plain.get(v.str("name")?).cloned()
            }
            "TextLength" => Some(self.source(v.nodes("arguments").first()?)?.size.clone()),
            "TextItem" => {
                let [source, index]: [&Node; 2] = v.nodes("arguments").try_into().ok()?;
                Some(
                    Node::new("ScalarRank")
                        .with("value", at(&self.source(source)?.slot, index.clone())),
                )
            }
            "Binary" if v.node("left")?.is("TextCompare") => {
                let op = v.str("operator")?;
                if !v.node("right")?.is_number(0.0)
                    || !matches!(
                        op,
                        "equal"
                            | "notEqual"
                            | "less"
                            | "lessOrEqual"
                            | "greater"
                            | "greaterOrEqual"
                    )
                {
                    return None;
                }
                let [left, right]: [&Node; 2] =
                    v.node("left")?.nodes("arguments").try_into().ok()?;
                Some(binary(op, self.letter(left)?, self.letter(right)?))
            }
            "Declaration" if info.letters.contains(v.str("name")?) => {
                let value = self.letter(v.node("value")?)?;
                Some(v.with("type", "integer").with("value", value))
            }
            "Declaration" if v.str("type") == Some("text") && v.node("value")?.is("Index") => {
                let value = format(vec![v.node("value")?.clone()]);
                Some(v.with("value", value))
            }
            "Interpolation" => {
                let parts = v
                    .node_list("parts")
                    .into_iter()
                    .map(|part| self.project(part))
                    .collect::<Option<_>>()?;
                Some(format(parts))
            }
            _ => Some(v),
        }
    }

    fn slice(&mut self, v: &Node) -> Option<Node> {
        let [source, start, end]: [&Node; 3] = v.nodes("arguments").try_into().ok()?;
        let key = "utinputout";
        let i = "utinputi";
        let rank = at(&self.source(source)?.slot, name(i));
        self.lookup = true;
        self.inner
            .push(declare(key, "text", text("")).with("mutable", true));
        let append = Node::new("Assignment")
            .with("name", key)
            .with("operator", "=")
            .with("value", format(vec![name(key), at(ALPHABET, rank)]));
        self.inner
            .push(counted(i, start.clone(), end.clone(), vec![append]));
        Some(name(key))
    }

    fn specialize(mut self, body: &Node, info: &Info, count: usize) -> Option<Vec<Node>> {
        let mut valid = true;
        let lowered = rewrite(body.clone(), |v| {
            self.term(v, info).unwrap_or_else(|| {
                valid = false;
                Node::new("Missing")
            })
        });
        if !valid {
            return None;
        }
        let mut items = lowered.node_list("statements");
        let last = items.pop()?;
        if !last.is("Return") {
            return None;
        }
        self.inner.extend(items);
        let mut value = self.project(last.node("value")?.clone())?;
        if value.is("TextSlice") {
            value = self.slice(&value)?;
        }
        self.inner.push(
            Node::new("Print")
                .with("value", value)
                .with("newline", true),
        );
        for item in &self.inner {
            walk(item, |v| {
                if matches!(
                    v.kind.as_str(),
                    "ScalarRank" | "TextCompare" | "TextSlice" | "Return"
                ) || (v.is("Name") && v.str("name").is_some_and(|key| info.inputs.contains(key)))
                {
                    valid = false;
                }
            });
        }
        if !valid {
            return None;
        }
        if self.lookup {
            let elements = self.chars.into_iter().map(text).collect();
            self.outer.push(vector(ALPHABET, "array<text>", elements));
        }
        self.outer.push(counted(
            CURSOR,
            number(0.0),
            number(count as f64),
            self.inner,
        ));
        Some(self.outer)
    }
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let [function]: [&Node; 1] = program.nodes("functions").try_into().ok()?;
    let main = program.node("main")?;
    let params = function.nodes("parameters");
    if !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
        || !function.is("Function")
        || !matches!(function.str("returnType")?, "text" | "integer")
        || !(1..=4).contains(&params.len())
        || function
            .get("comments")
            .and_then(Value::as_list)
            .is_some_and(|items| !items.is_empty())
        || params.iter().any(|p| p.str("type") != Some("text"))
        || function.fields.keys().any(|key| {
            !matches!(
                key.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
    {
        return None;
    }
    let params = params
        .into_iter()
        .map(|p| p.str("name"))
        .collect::<Option<Vec<_>>>()?;
    let calls = main
        .nodes("statements")
        .into_iter()
        .filter(|v| !matches!(v.kind.as_str(), "Blank" | "Comment"))
        .collect::<Vec<_>>();
    if !(1..=63).contains(&calls.len()) {
        return None;
    }
    let rows = calls
        .into_iter()
        .map(|item| arguments(item, function, params.len()))
        .collect::<Option<Vec<_>>>()?;
    let body = function.node("body")?;
    let info = Info::inspect(body, &params)?;
    Tables::build(&params, &rows, &info)?.specialize(body, &info, rows.len())
}
