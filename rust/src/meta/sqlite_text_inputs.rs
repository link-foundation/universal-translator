//! Specialize closed text calls using checked SQLite vector operations.
//! Scalar ranks preserve Unicode order. Rank zero is the empty character
//! returned by indexing at the end of an input.
mod slices;

use super::sql_values::{text_value, writes_unescaped};
use super::sqlite_word_inputs::{WordTraversal, optional_letters, reuse_input_sizes, select_word};
use super::{
    Node, Value, binary, block, name, number, rewrite, text, tree::MAX_SAFE_INTEGER, walk,
};
use std::collections::{BTreeMap, BTreeSet};

const CURSOR: &str = "utinputrow";
const ALPHABET: &str = "utinputchars";

const DONE: &str = "utinputdone";

fn assign(key: &str, value: Node) -> Node {
    Node::new("Assignment")
        .with("name", key)
        .with("operator", "=")
        .with("value", value)
}

fn branch(condition: Node, yes: Vec<Node>, no: Option<Vec<Node>>) -> Node {
    Node::new("If")
        .with("condition", condition)
        .with("then", block(yes))
        .with_opt("otherwise", no.map(block))
}

fn jump(depth: usize) -> Node {
    Node::new("LoopControl").with("action", if depth == 0 { "continue" } else { "break" })
}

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

fn literal(v: &Node, limit: usize) -> Option<&str> {
    let s = text_value(v)?;
    (s.encode_utf16().count() <= limit && writes_unescaped(s)).then_some(s)
}

fn arguments<'a>(item: &'a Node, function: &Node, params: &[&Node]) -> Option<Vec<&'a Node>> {
    let call = if function.str("returnType")? == "boolean" {
        if !item.is("If") {
            return None;
        }
        for (arm, expected) in [("then", 1.0), ("otherwise", 0.0)] {
            let [print]: [&Node; 1] = item.node(arm)?.nodes("statements").try_into().ok()?;
            if !print.is("Print")
                || !print.flag("newline")?
                || !print.node("value")?.is_number(expected)
            {
                return None;
            }
        }
        item.node("condition")?
    } else {
        if !item.is("Print") || !item.flag("newline")? {
            return None;
        }
        item.node("value")?
    };
    let args = call.nodes("arguments");
    if !call.is("Call")
        || call.str("callee")? != function.str("name")?
        || args.len() != params.len()
    {
        return None;
    }
    for (arg, param) in args.iter().zip(params) {
        if param.str("type")? == "integer" {
            let n = arg.number("value")?;
            if !arg.is("Number")
                || arg.str("type")? != "integer"
                || n.fract() != 0.0
                || n.abs() > MAX_SAFE_INTEGER
                || n.to_bits() == (-0.0_f64).to_bits()
            {
                return None;
            }
        } else if param.str("type")? == "array<text>" {
            let elements = arg.nodes("elements");
            if !arg.is("ArrayLiteral") || elements.len() > 63 {
                return None;
            }
            for word in elements {
                literal(word, 512)?;
            }
        } else {
            literal(arg, 512)?;
        }
    }
    Some(args)
}

#[derive(Default)]
struct Info {
    emptiness: BTreeSet<String>,
    aliases: BTreeMap<String, Node>,
    lengths: BTreeMap<String, String>,
    indexed: Vec<String>,
    letters: BTreeSet<String>,
    inputs: BTreeSet<String>,
    constants: Vec<String>,
    plain: BTreeSet<String>,
    compared: BTreeSet<String>,
    comparisons: BTreeSet<char>,
    lookup: Option<(String, f64)>,
}

impl Info {
    fn inspect(body: &Node, params: &[&str], integer_result: bool) -> Option<Self> {
        let mut names: BTreeSet<String> = params.iter().map(|p| p.to_string()).collect();
        if names.len() != params.len() {
            return None;
        }
        let mut info = Self::default();
        let mut accumulators = BTreeSet::new();
        let mut valid = Some(());
        let mut count = 0;
        walk(body, |v| {
            count += 1;
            valid = valid.and_then(|()| {
                if count > 256
                    || v.is("Call")
                    || (v.is("Print") && !(integer_result && v.flag("newline")?))
                {
                    return None;
                }
                match v.kind.as_str() {
                    "Declaration" | "CountingLoop" => {
                        let key = v.str("name").or_else(|| v.str("variable"))?;
                        if v.is("Declaration") && v.node("value")?.is("Text") {
                            if v.flag("mutable") == Some(true) {
                                accumulators.insert(key.to_owned());
                            } else {
                                info.aliases
                                    .insert(key.to_owned(), v.node("value")?.clone());
                            }
                        }
                        if !names.insert(key.to_owned()) {
                            return None;
                        }
                        if v.is("Declaration")
                            && let Some(value) = v.node("value")
                            && (value.is("TextItem")
                                || (value.is("Name") && info.letters.contains(value.str("name")?)))
                        {
                            info.letters.insert(key.to_owned());
                        }
                    }
                    "Assignment" => {
                        let key = v.str("name")?;
                        if params.contains(&key) || info.aliases.contains_key(key) {
                            return None;
                        }
                        if info.letters.contains(key)
                            && let Some(s) = literal(v.node("value")?, 2)
                            && s.chars().count() == 1
                        {
                            info.comparisons.extend(s.chars());
                        }
                    }
                    "ScalarLookup" => {
                        info.lookup = Some((v.str("symbols")?.to_owned(), v.number("missing")?));
                    }
                    "TextCompare" => {
                        let args = v.nodes("arguments");
                        if let [left, right] = args.as_slice()
                            && let Some(key) = left.str("name")
                            && accumulators.contains(key)
                            && text_value(right) == Some("")
                        {
                            info.emptiness.insert(key.to_owned());
                        }
                        if let [slice, word] = args.as_slice()
                            && slice.is("TextSlice")
                            && word.is("Text")
                        {
                            let s = literal(word, 128)?;
                            if !info.constants.iter().any(|value| value == s) {
                                info.constants.push(s.to_owned());
                            }
                        }
                        for arg in v.nodes("arguments") {
                            if arg.is("Text")
                                && let Some(s) = literal(arg, 2)
                                && s.chars().count() == 1
                            {
                                info.comparisons.extend(s.chars());
                            }
                            if arg.is("Name") && params.contains(&arg.str("name")?) {
                                info.compared.insert(arg.str("name")?.to_owned());
                            }
                        }
                    }
                    "TextItem" | "TextLength" | "TextSlice" => {
                        let source = *v.nodes("arguments").first()?;
                        let source = if source.is("Name") {
                            info.aliases.get(source.str("name")?).unwrap_or(source)
                        } else {
                            source
                        };
                        if source.is("Name") && accumulators.contains(source.str("name")?) {
                            let key = source.str("name")?;
                            if !v.is("TextLength") && !info.indexed.iter().any(|k| k == key) {
                                info.indexed.push(key.to_owned());
                            }
                            let id = info.lengths.len();
                            info.lengths
                                .entry(key.to_owned())
                                .or_insert_with(|| format!("utinputlength{id}"));
                        } else if source.is("Text") {
                            let s = literal(source, 128)?;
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
        optional_letters(body, &mut info.letters);
        info.emptiness
            .retain(|key| !info.lengths.contains_key(key) && !info.letters.contains(key));
        for key in &info.emptiness {
            info.lengths
                .insert(key.clone(), format!("utinputlength{}", info.lengths.len()));
        }
        info.plain.retain(|key| !info.inputs.contains(key));
        Some(info)
    }
}

struct Source {
    bounds: Option<(Node, Node)>,
    slot: String,
    size: Node,
}

#[derive(Default)]
struct Tables {
    emptiness: BTreeSet<String>,
    word_setup: BTreeMap<String, Vec<Node>>,
    predicate: bool,
    lengths: BTreeMap<String, String>,
    indexed: Vec<String>,
    outer: Vec<Node>,
    inner: Vec<Node>,
    inputs: BTreeMap<String, Source>,
    literals: BTreeMap<String, Source>,
    plain: BTreeMap<String, Node>,
    chars: Vec<String>,
    lookup: bool,
    slices: usize,
    exits: usize,
    comparisons: usize,
    sizes: usize,
}

impl Tables {
    fn build(
        params: &[&str],
        rows: &[Vec<&Node>],
        info: &Info,
        words: Option<&WordTraversal<'_>>,
    ) -> Option<Self> {
        let mut tables = Self::default();
        let mut characters = info.comparisons.clone();
        let column = |i: usize| {
            if let Some(w) = words.filter(|w| w.variables.contains_key(&i)) {
                w.values.clone()
            } else {
                rows.iter().map(|row| row[i]).collect::<Vec<_>>()
            }
        };
        for (i, &key) in params.iter().enumerate() {
            if info.inputs.contains(key) || info.compared.contains(key) {
                for value in column(i) {
                    characters.extend(text_value(value)?.chars());
                }
            }
        }
        for s in &info.constants {
            characters.extend(s.chars());
        }
        if characters.len() >= 100 {
            return None;
        }
        tables.chars.push(String::new());
        tables
            .chars
            .extend(characters.into_iter().map(|ch| ch.to_string()));
        if let Some((symbols, missing)) = &info.lookup {
            let positions = tables
                .chars
                .iter()
                .map(|s| {
                    let index = s
                        .chars()
                        .next()
                        .and_then(|c| symbols.chars().position(|ch| ch == c));
                    number(index.map_or(*missing, |i| i as f64))
                })
                .collect();
            tables
                .outer
                .push(vector("utinputlookup", "array", positions));
        }
        for (i, &param) in params.iter().enumerate() {
            let key = format!("utinput{i}");
            if info.inputs.contains(param) {
                if let Some(w) = words.filter(|w| w.variables.contains_key(&i)) {
                    if w.index == i {
                        tables
                            .outer
                            .push(vector("utinputcounts", "array", w.lengths.clone()));
                        tables
                            .outer
                            .push(vector("utinputstarts", "array", w.offsets.clone()));
                    }
                    let &variable = w.variables.get(&i)?;
                    let position = binary("add", at("utinputstarts", name(CURSOR)), name(variable));
                    let from = tables.inner.len();
                    tables.column(&key, param, &w.values, position)?;
                    tables
                        .word_setup
                        .insert(variable.to_owned(), tables.inner.split_off(from));
                } else {
                    let values = column(i);
                    let first = text_value(values.first()?)?;
                    // Immutable text can share one sentinel-terminated rank table.
                    if values.len() > 1
                        && first.chars().count() < 100
                        && values.iter().all(|v| text_value(v) == Some(first))
                    {
                        let mut ranks = tables.codes(first)?;
                        let size = format!("{key}size");
                        let length = number(ranks.len() as f64);
                        ranks.push(number(0.0));
                        tables.outer.push(vector(&key, "array", ranks));
                        tables.outer.push(declare(&size, "integer", length));
                        tables.inputs.insert(
                            param.to_owned(),
                            Source {
                                bounds: None,
                                slot: key,
                                size: name(size),
                            },
                        );
                    } else {
                        tables.column(&key, param, &values, name(CURSOR))?;
                    }
                }
            } else {
                if !info.plain.contains(param) {
                    return None;
                }
                let item = at(&key, name(CURSOR));
                let value = if info.compared.contains(param) {
                    let ranks = rows
                        .iter()
                        .map(|row| tables.rank(text_value(row[i])?))
                        .collect::<Option<Vec<_>>>()?;
                    tables.outer.push(vector(&key, "array", ranks));
                    Node::new("ScalarRank").with("value", item)
                } else {
                    let elements = rows.iter().map(|row| row[i].clone()).collect();
                    let ty = if rows.first()?[i].is("Number") {
                        "array"
                    } else {
                        "array<text>"
                    };
                    tables.outer.push(vector(&key, ty, elements));
                    if ty == "array" {
                        tables.inner.push(declare(param, "integer", item));
                        name(param)
                    } else {
                        item
                    }
                };
                tables.plain.insert(param.to_owned(), value);
            }
        }
        for (i, s) in info.constants.iter().enumerate() {
            let slot = format!("utinputliteral{i}");
            let mut data = tables.codes(s)?;
            let size = number(data.len() as f64);
            if data.len() < 100 {
                data.push(number(0.0));
                tables.outer.push(vector(&slot, "array", data));
            } else {
                if data.len() >= 1024 {
                    return None;
                }
                let key = format!("{slot}data");
                let j = format!("{slot}j");
                tables
                    .outer
                    .push(vector(&key, "array", data[..64].to_vec()));
                let read =
                    tables.packed_read(&key, &data, &slot, &j, name(&j), std::convert::identity);
                let array = Node::new("NewArray")
                    .with("length", number((data.len() + 1) as f64))
                    .with("fill", number(0.0));
                tables
                    .outer
                    .push(declare(&slot, "array", array).with("elementsAssigned", true));
                tables
                    .outer
                    .push(counted(&j, number(0.0), size.clone(), vec![read]));
            }
            tables.literals.insert(
                s.clone(),
                Source {
                    slot,
                    size,
                    bounds: None,
                },
            );
        }
        // The flow checker proves that all reads and appends fit this vector.
        for key in &info.indexed {
            let slot = format!("{}slot", info.lengths.get(key)?);
            let array = Node::new("NewArray")
                .with("length", number(tables.chars.len() as f64))
                .with("fill", number(0.0));
            tables
                .inner
                .push(declare(&slot, "array", array).with("elementsAssigned", true));
        }
        tables.indexed.clone_from(&info.indexed);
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
    fn column(&mut self, key: &str, param: &str, values: &[&Node], position: Node) -> Option<()> {
        let mut starts = vec![number(0.0)];
        let mut data = Vec::new();
        for value in values {
            data.extend(self.codes(text_value(value)?)?);
            if data.len() > 1024 {
                return None;
            }
            starts.push(number(data.len() as f64));
        }
        let pos = format!("{key}pos");
        let off = format!("{key}off");
        let size = format!("{key}size");
        let j = format!("{key}j");
        let slot = format!("{key}slot");
        // Pack four base-100 ranks into each signed 32-bit cell. Offsets
        // still count scalars so two calls may share a cell at the boundary.
        let compact = data.len() > 64;
        if compact {
            data = data
                .chunks(4)
                .map(|chunk| {
                    chunk
                        .iter()
                        .rev()
                        .try_fold(0.0, |v, rank| Some(v * 100.0 + rank.number("value")?))
                        .map(number)
                })
                .collect::<Option<Vec<_>>>()?;
        }
        let mut chunks = data.chunks(64);
        self.outer.push(vector(
            key,
            "array",
            chunks.next().unwrap_or_default().to_vec(),
        ));
        self.outer.push(vector(&pos, "array", starts));
        self.inner
            .push(declare(&off, "integer", at(&pos, position.clone())));
        let end = at(&pos, binary("add", position, number(1.0)));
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
        let index = binary("add", name(&off), name(&j));
        let read = if compact {
            let powers = format!("{key}powers");
            self.outer.push(vector(
                &powers,
                "array",
                [1.0, 100.0, 10000.0, 1000000.0]
                    .into_iter()
                    .map(number)
                    .collect(),
            ));
            let divisor = at(&powers, binary("remainder", index.clone(), number(4.0)));
            let position = binary("divide", index, number(4.0));
            self.packed_read(key, &data, &slot, &j, position, |cell| {
                binary(
                    "remainder",
                    binary("divide", cell, divisor.clone()),
                    number(100.0),
                )
            })
        } else {
            self.packed_read(key, &data, &slot, &j, index, std::convert::identity)
        };
        self.inner
            .push(counted(&j, number(0.0), name(&size), vec![read]));
        self.inputs.insert(
            param.to_owned(),
            Source {
                bounds: None,
                slot,
                size: name(size),
            },
        );
        Some(())
    }

    fn packed_read(
        &mut self,
        key: &str,
        data: &[Node],
        slot: &str,
        j: &str,
        index: Node,
        unpack: impl Fn(Node) -> Node,
    ) -> Node {
        let copy = |value: Node| {
            Node::new("IndexAssignment")
                .with("name", slot)
                .with("index", name(j))
                .with("value", unpack(value))
        };
        let mut read = copy(at(key, index.clone()));
        for (part, chunk) in data.chunks(64).skip(1).enumerate() {
            let start = (part + 1) * 64;
            let tail = format!("{key}tail{start}");
            self.outer.push(vector(&tail, "array", chunk.to_vec()));
            read = branch(
                binary("less", index.clone(), number(start as f64)),
                vec![read],
                Some(vec![copy(at(
                    &tail,
                    binary("subtract", index.clone(), number(start as f64)),
                ))]),
            );
        }
        read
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
            "ScalarLookup" => Some(at("utinputlookup", self.letter(v.node("key")?)?)),
            "ScalarPair" => {
                let [a, b] = *v.nodes("parts").as_slice() else {
                    return None;
                };
                Some(binary(
                    "add",
                    binary("multiply", number(100.0), self.letter(a)?),
                    self.letter(b)?,
                ))
            }
            "Name" if v.str("type") == Some("boolean") => {
                Some(binary("equal", name(v.str("name")?), number(1.0)))
            }
            "Unary"
                if v.str("operator") == Some("not")
                    && v.node("operand")?.is("Binary")
                    && v.node("operand")?.str("operator") == Some("equal") =>
            {
                Some(v.node("operand")?.clone().with("operator", "notEqual"))
            }
            "Binary" if v.str("operator") == Some("floorDivide") => {
                super::sqlite_helper::floor_term(&v)
            }
            "Name" if info.aliases.contains_key(v.str("name")?) => {
                info.aliases.get(v.str("name")?).cloned()
            }
            "Name" if info.letters.contains(v.str("name")?) => {
                Some(Node::new("ScalarRank").with("value", name(v.str("name")?)))
            }
            "Name" if info.plain.contains(v.str("name")?) => {
                self.plain.get(v.str("name")?).cloned()
            }
            "TextLength" => {
                let source = *v.nodes("arguments").first()?;
                if let Some(key) = source.str("name").and_then(|n| info.lengths.get(n)) {
                    Some(name(key))
                } else {
                    Some(self.source(source)?.size.clone())
                }
            }
            "TextItem" => {
                let [source, index]: [&Node; 2] = v.nodes("arguments").try_into().ok()?;
                let rank = if let Some(key) = source.str("name")
                    && info.indexed.iter().any(|k| k == key)
                {
                    at(&format!("{}slot", info.lengths.get(key)?), index.clone())
                } else {
                    at(&self.source(source)?.slot, index.clone())
                };
                Some(Node::new("ScalarRank").with("value", rank))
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
                if right.is("Text")
                    && text_value(right)?.is_empty()
                    && let Some(length) = left.str("name").and_then(|n| info.lengths.get(n))
                {
                    return Some(binary(op, name(length), number(0.0)));
                }
                if left.is("TextSlice") || right.is("TextSlice") {
                    if !matches!(op, "equal" | "notEqual") {
                        return None;
                    }
                    if left.is("TextSlice") {
                        return Some(v);
                    }
                    let compare = v
                        .node("left")?
                        .clone()
                        .with("arguments", vec![right.clone(), left.clone()]);
                    return Some(v.with("left", compare));
                }
                Some(binary(op, self.letter(left)?, self.letter(right)?))
            }
            "Assignment" if info.letters.contains(v.str("name")?) => {
                // Keep a rank only when each write also represents one scalar.
                let rhs = v.node("value")?;
                if v.str("operator")? != "="
                    || !(rhs.is("ScalarRank")
                        || literal(rhs, 2).is_some_and(|s| s.chars().count() == 1))
                {
                    return None;
                }
                let value = self.letter(v.node("value")?)?;
                Some(v.with("value", value))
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

    fn output(&mut self, expr: &Node, counter: Option<&str>) -> Option<Vec<Node>> {
        let mut statements = Vec::new();
        if self.predicate {
            let print = |n| {
                Node::new("Print")
                    .with("value", number(n))
                    .with("newline", true)
            };
            return Some(vec![branch(
                expr.clone(),
                vec![print(1.0)],
                Some(vec![print(0.0)]),
            )]);
        }
        let value = if expr.is("Interpolation") {
            let parts = expr
                .nodes("parts")
                .into_iter()
                .map(|part| self.unpack(part, counter, &mut statements))
                .collect::<Option<_>>()?;
            format(parts)
        } else {
            self.unpack(expr, counter, &mut statements)?
        };
        statements.push(
            Node::new("Print")
                .with("value", value)
                .with("newline", true),
        );
        Some(statements)
    }

    // Reconstruct each requested input span in its own buffer on this path.
    fn unpack(
        &mut self,
        expr: &Node,
        counter: Option<&str>,
        statements: &mut Vec<Node>,
    ) -> Option<Node> {
        let mut value = self.project(expr.clone())?;
        if value.is("TextSlice")
            || (value.is("Name") && self.inputs.contains_key(value.str("name")?))
        {
            let (source, start, end) = if value.is("TextSlice") {
                let [source, start, end]: [&Node; 3] = value.nodes("arguments").try_into().ok()?;
                (self.source(source)?, start.clone(), end.clone())
            } else {
                let source = self.source(&value)?;
                let (start, end) = source
                    .bounds
                    .clone()
                    .unwrap_or_else(|| (number(0.0), source.size.clone()));
                (source, start, end)
            };
            let suffix = if self.slices == 0 {
                String::new()
            } else {
                self.slices.to_string()
            };
            let key = format!("utinputout{suffix}");
            let i = format!("utinputi{suffix}");
            let rank = at(&source.slot, name(&i));
            self.slices += 1;
            self.lookup = true;
            let start = if start.is("Index") {
                let first = format!("utinputfirst{suffix}");
                statements.push(declare(&first, "integer", start));
                name(first)
            } else {
                start
            };
            let append = assign(&key, format(vec![name(&key), at(ALPHABET, rank)]));
            let mut items = vec![append];
            let bound = if let Some(counter) = counter {
                let limit = format!("utinputlimit{suffix}");
                statements.push(declare(&limit, "integer", end));
                items.push(Self::track(&items[0], counter, false)?);
                name(limit)
            } else {
                end
            };
            statements.push(declare(&key, "text", text("")).with("mutable", true));
            statements.push(counted(&i, start, bound, items));
            value = name(key);
        }
        Some(value)
    }

    // Track the Unicode length only for append-only strings. Rank zero
    // appends the empty string, so it must leave the counter unchanged.
    fn track(item: &Node, key: &str, indexed: bool) -> Option<Node> {
        let value = item.node("value")?;
        if item.is("Declaration") {
            let size = text_value(value)?.chars().count();
            if indexed && size != 0 {
                return None;
            }
            return Some(declare(key, "integer", number(size as f64)).with("mutable", true));
        }
        if !item.is("Assignment") || item.str("operator")? != "=" || !value.is("Interpolation") {
            return None;
        }
        let [first, part]: [&Node; 2] = value.nodes("parts").try_into().ok()?;
        if !first.is("Name") || first.str("name")? != item.str("name")? {
            return None;
        }
        let increment = |n| assign(key, binary("add", name(key), number(n)));
        if !indexed && part.is("Text") {
            return Some(increment(text_value(part)?.chars().count() as f64));
        }
        if !part.is("Index") || part.node("array")?.str("name")? != ALPHABET {
            return None;
        }
        let mut update = Vec::new();
        if indexed {
            update.push(
                Node::new("IndexAssignment")
                    .with("name", format!("{key}slot"))
                    .with("index", name(key))
                    .with("value", part.node("index")?.clone()),
            );
        }
        update.push(increment(1.0));
        Some(branch(
            binary("notEqual", part.node("index")?.clone(), number(0.0)),
            update,
            None,
        ))
    }

    fn appends_slice(&self, item: &Node) -> bool {
        append_part(item).is_some_and(|part| {
            part.is("TextSlice")
                || (part.is("Name")
                    && part
                        .str("name")
                        .is_some_and(|key| self.inputs.contains_key(key)))
        })
    }

    // A return ends one invocation. Unwind one loop at a time, then
    // continue the outer input loop without evaluating the suffix.
    fn lower(&mut self, body: Vec<Node>, depth: usize) -> Option<Vec<Node>> {
        let mut statements = Vec::new();
        for item in body {
            // Never redirect a jump into the synthetic loop over calls.
            if item.is("LoopControl") && (depth == 0 || item.str("action")? != "break") {
                return None;
            }
            if item.is("Declaration") && item.node("value")?.is("TextSlice") {
                self.capture(&item, &mut statements)?;
                continue;
            }
            if item.is("Assignment") && self.inputs.contains_key(item.str("name")?) {
                return None;
            }
            if item.is("WordCursor") {
                statements.extend(self.word_setup.get(item.str("variable")?)?.iter().cloned());
                continue;
            }
            if let Some(local) = item.str("name")
                && let Some(key) = self.lengths.get(local)
            {
                let indexed = self.indexed.iter().any(|k| k == local);
                if !indexed
                    && item.is("Assignment")
                    && item.str("operator")? == "="
                    && let Some(value) = item.node("value")
                    && value.is("Name")
                    && self.inputs.contains_key(value.str("name")?)
                {
                    // Snapshot both the word and its width before the next iteration.
                    let width = assign(key, self.source(value)?.size.clone());
                    let part = self.unpack(value, None, &mut statements)?;
                    statements.extend([assign(local, format(vec![part])), width]);
                    continue;
                }
                if indexed || !self.appends_slice(&item) {
                    // An integer contributes at least one digit. Never substitute a
                    // presence flag for a measured length or an indexed buffer.
                    let counter = if self.emptiness.contains(local)
                        && append_part(&item)
                            .is_some_and(|part| part.str("type") == Some("integer"))
                    {
                        assign(key, number(1.0))
                    } else {
                        Self::track(&item, key, indexed)?
                    };
                    statements.extend([item, counter]);
                    continue;
                }
            }
            match item.kind.as_str() {
                "Declaration"
                    if item.node("value")?.is("NewArray")
                        && item.node("value")?.node("length")?.is("Binary") =>
                {
                    // Select the empty-safe allocator for computed lengths.
                    let key = format!("utinputsize{}", self.sizes);
                    self.sizes += 1;
                    let array = item.node("value")?.clone();
                    statements.push(declare(&key, "integer", array.node("length")?.clone()));
                    statements.push(item.with("value", array.with("length", name(key))));
                }
                "Declaration" if item.node("value")?.is("TextCompare") => {
                    // A stored comparison exposes only the sign of the rank difference.
                    let [left, right]: [&Node; 2] =
                        item.node("value")?.nodes("arguments").try_into().ok()?;
                    let key = item.str("name")?;
                    let delta = binary("subtract", self.letter(left)?, self.letter(right)?);
                    statements.push(declare(key, "integer", delta).with("mutable", true));
                    for (op, sign) in [("less", -1.0), ("greater", 1.0)] {
                        statements.push(branch(
                            binary(op, name(key), number(0.0)),
                            vec![assign(key, number(sign))],
                            None,
                        ));
                    }
                }
                "Declaration" if item.str("type") == Some("boolean") => {
                    if item.flag("mutable") == Some(true) {
                        return None;
                    }
                    let key = item.str("name")?;
                    statements.push(declare(key, "integer", number(0.0)).with("mutable", true));
                    statements.push(branch(
                        item.node("value")?.clone(),
                        vec![assign(key, number(1.0))],
                        None,
                    ));
                }
                "Assignment" if self.appends_slice(&item) => {
                    if self.predicate {
                        return None;
                    }
                    let key = item.str("name")?;
                    let counter = self.lengths.get(key).cloned();
                    let part = item.node("value")?.nodes("parts")[1];
                    let mut result = self.output(part, counter.as_deref())?;
                    let expr = result.pop()?.node("value")?.clone();
                    statements.extend(result);
                    statements.push(assign(key, format(vec![name(key), expr])));
                }
                "Return" => {
                    statements.extend(self.output(item.node("value")?, None)?);
                    if depth != 0 {
                        self.exits += 1;
                        statements.push(assign(DONE, number(1.0)));
                    }
                    statements.push(jump(depth));
                }
                "If" => {
                    let test = self.condition(item.node("condition")?, &mut statements)?;
                    let yes = self.lower(item.node("then")?.node_list("statements"), depth)?;
                    let no = if let Some(arm) = item.node("otherwise") {
                        let items = if arm.is("If") {
                            vec![arm.clone()]
                        } else {
                            arm.node_list("statements")
                        };
                        Some(self.lower(items, depth)?)
                    } else {
                        None
                    };
                    statements.push(branch(test, yes, no));
                }
                "While" | "CountingLoop" => {
                    let before = self.exits;
                    let mut items =
                        self.lower(item.node("body")?.node_list("statements"), depth + 1)?;
                    if let Some(setup) = item.str("variable").and_then(|v| self.word_setup.get(v)) {
                        items.splice(..0, setup.iter().cloned());
                    }
                    if let Some(test) = item
                        .node("condition")
                        .filter(|n| n.is("Binary") && n.str("operator") == Some("and"))
                    {
                        let left = test.node("left")?.clone();
                        let mut guards = Vec::new();
                        let right = self.condition(test.node("right")?, &mut guards)?;
                        guards.push(branch(right, items, Some(vec![jump(1)])));
                        statements.push(item.with("condition", left).with("body", block(guards)));
                    } else {
                        statements.push(item.with("body", block(items)));
                    }
                    if self.exits != before {
                        statements.push(branch(
                            binary("equal", name(DONE), number(1.0)),
                            vec![jump(depth)],
                            None,
                        ));
                    }
                }
                _ => statements.push(item),
            }
        }
        Some(statements)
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
        let lowered = self.lower(items, 0)?;
        if self.exits != 0 {
            self.inner
                .push(declare(DONE, "integer", number(0.0)).with("mutable", true));
        }
        self.inner.extend(lowered);
        let output = self.output(last.node("value")?, None)?;
        self.inner.extend(output);
        for item in &self.inner {
            walk(item, |v| {
                if matches!(
                    v.kind.as_str(),
                    "ScalarRank" | "TextCompare" | "TextSlice" | "Return"
                ) || (v.is("Name")
                    && v.str("name")
                        .is_some_and(|key| self.inputs.contains_key(key)))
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
        if !self.emptiness.is_empty() {
            let sizes = self
                .inputs
                .values()
                .filter_map(|s| s.size.str("name"))
                .collect();
            self.inner = reuse_input_sizes(self.inner, &sizes);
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

// Leave straight-line integer calls to the ordinary helper planner.
// Text loops need per-call unwinding for returns and rank tables for indexing.
fn needs_text_loop(function: &Node) -> bool {
    if function.str("returnType") != Some("text")
        && !function
            .nodes("parameters")
            .iter()
            .any(|p| p.str("type") == Some("array<text>"))
    {
        return false;
    }
    let mut needs_loop = false;
    if let Some(body) = function.node("body") {
        walk(body, |item| {
            if matches!(item.kind.as_str(), "CountingLoop" | "While") {
                walk(item, |v| needs_loop |= v.is("Return") || v.is("TextItem"));
            }
        });
    }
    needs_loop
}

fn text_function(function: &Node, single: bool) -> Option<()> {
    let params = function.nodes("parameters");
    let list = single
        && params
            .iter()
            .filter(|p| p.str("type") == Some("array<text>"))
            .count()
            == 1;
    if !function.is("Function")
        || !matches!(function.str("returnType")?, "text" | "integer" | "boolean")
        || !(1..=8).contains(&params.len())
        || !list
            && function
                .get("comments")
                .and_then(Value::as_list)
                .is_some_and(|items| !items.is_empty())
        || !(params.iter().any(|p| p.str("type") == Some("text")) || needs_text_loop(function))
        || params.iter().any(|p| {
            !(matches!(p.str("type"), Some("text" | "integer"))
                || list && p.str("type") == Some("array<text>"))
        })
        || function.fields.keys().any(|key| {
            !matches!(
                key.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
    {
        return None;
    }
    Some(())
}

fn append_part(item: &Node) -> Option<&Node> {
    let value = item.node("value")?;
    if !item.is("Assignment") || item.str("operator")? != "=" || !value.is("Interpolation") {
        return None;
    }
    let [first, part]: [&Node; 2] = value.nodes("parts").try_into().ok()?;
    first.is_name(item.str("name")?).then_some(part)
}

// Bind arguments at each append, including inside loops. A helper's return
// must never become a return from its caller.
fn compose_text(root: &Node, leaf: &Node) -> Option<Node> {
    let callee = leaf.str("name")?;
    let mut calls = 0;
    let mut valid = true;
    let body = rewrite(root.node("body")?.clone(), |v| {
        if !v.is("Block") {
            return v;
        }
        let mut statements = Vec::new();
        for item in v.node_list("statements") {
            if !append_part(&item)
                .is_some_and(|part| part.is("Call") && part.str("callee") == Some(callee))
            {
                statements.push(item);
                continue;
            }
            if calls == 8 {
                valid = false;
                return v;
            }
            let helpers = BTreeMap::from([(callee, leaf)]);
            let Some(items) = super::sqlite_array_inputs::append_helper(&item, &helpers, calls)
            else {
                valid = false;
                return v;
            };
            calls += 1;
            for stmt in items {
                walk(&stmt, |n| valid &= !n.is("Return"));
                statements.push(stmt);
            }
        }
        block(statements)
    });
    (valid && calls > 0).then(|| root.clone().with("body", body))
}

// Keep helper locals private and bound the expanded tree again in inspect.
fn compose(root: &Node, leaf: &Node) -> Option<Node> {
    let body = root.node("body")?;
    if root.str("name")? == leaf.str("name")? {
        return None;
    }
    for tree in [body, leaf.node("body")?] {
        let mut count = 0;
        walk(tree, |_| count += 1);
        if count > 256 {
            return None;
        }
    }
    let params = root.nodes("parameters");
    let mut valid = !params
        .iter()
        .any(|p| p.str("name").is_some_and(|key| key.starts_with("utleaf")));
    walk(body, |v| {
        valid &= !v
            .str("name")
            .or_else(|| v.str("variable"))
            .is_some_and(|key| key.starts_with("utleaf"));
    });
    if !valid {
        return None;
    }
    if leaf.str("returnType")? == "text" {
        return compose_text(root, leaf);
    }
    if let Some(search) = super::sqlite_scalar_lookup::search(root, leaf) {
        return Some(search);
    }
    let items = body.nodes("statements");
    let (first, rest) = items.split_first()?;
    let expr = first.node("value")?;
    if leaf.str("returnType")? != "integer"
        || !first.is("Declaration")
        || !expr.is("Binary")
        || !matches!(expr.str("operator")?, "add" | "subtract" | "multiply")
    {
        return None;
    }
    let mut statements = Vec::new();
    let mut value = expr.clone();
    for (side, prefix) in [("left", "utleaf0x"), ("right", "utleaf1x")] {
        let call = expr.node(side)?;
        if !call.is("Call") || call.str("callee")? != leaf.str("name")? {
            return None;
        }
        let args = call.nodes("arguments");
        for arg in &args {
            let key = arg.str("name")?;
            let ty = arg.str("type")?;
            if !params
                .iter()
                .any(|p| p.str("name") == Some(key) && p.str("type") == Some(ty))
            {
                return None;
            }
        }
        let mut parts = super::sqlite_array_inputs::substitute(leaf, call)?;
        let last = parts.pop()?;
        if !last.is("Return") {
            return None;
        }
        let mut rename = |mut v: Node| {
            valid &= !v.is("Return");
            let field = if v.is("CountingLoop") {
                "variable"
            } else {
                "name"
            };
            if let Some(key) = v.str(field)
                && !args.iter().any(|arg| arg.is_name(key))
            {
                v.set(field, format!("{prefix}{key}"));
            }
            v
        };
        for part in parts {
            statements.push(rewrite(part, &mut rename));
        }
        let key = format!("{prefix}result");
        let result = rewrite(last.node("value")?.clone(), rename);
        statements.push(declare(&key, "integer", result));
        value.set(side, name(key));
    }
    statements.push((*first).clone().with("value", value));
    statements.extend(rest.iter().copied().cloned());
    valid.then(|| root.clone().with("body", block(statements)))
}

// Ordering against empty text is equivalent to ordering its scalar length
// against zero. Leave each comparison and its branches in SQLite.
fn length_test(function: &Node) -> Option<&Node> {
    let [param]: [&Node; 1] = function.nodes("parameters").try_into().ok()?;
    let id = param.str("name")?;
    let items = function.node("body")?.nodes("statements");
    let (result, locals) = items.split_last()?;
    let test = result.node("value")?;
    let left = test.node("left")?;
    let right = test.node("right")?;
    let args = left.nodes("arguments");
    let input = args.first()?;
    if param.str("type")? != "text"
        || !result.is("Return")
        || !test.is("Binary")
        || !input.is("Name")
        || input.str("name")? != id
        || !right.is("Number")
        || right.str("type")? != "integer"
    {
        return None;
    }
    match (left.kind.as_str(), args.as_slice(), locals) {
        ("TextLength", [_], []) => Some(test),
        ("TextCompare", [_, blank], _) if right.is_number(0.0) => {
            let value = match locals {
                [] => *blank,
                [local]
                    if local.is("Declaration")
                        && !local.flag("mutable").unwrap_or(false)
                        && local.str("name")? != id
                        && blank.is("Name")
                        && blank.str("name")? == local.str("name")? =>
                {
                    local.node("value")?
                }
                _ => return None,
            };
            text_value(value)?.is_empty().then_some(test)
        }
        _ => None,
    }
}

fn length_predicates(functions: &[&Node], calls: &[&Node]) -> Option<Vec<Node>> {
    let mut tests = BTreeMap::new();
    for &function in functions {
        let entry = (function, length_test(function)?);
        tests.insert(function.str("name")?, entry);
    }
    if tests.len() != functions.len() {
        return None;
    }
    let key = "utinputlengths";
    let mut lengths = Vec::new();
    let mut branches = Vec::new();
    for (i, &item) in calls.iter().enumerate() {
        let &(function, test) = tests.get(item.node("condition")?.str("callee")?)?;
        let args = arguments(item, function, &function.nodes("parameters"))?;
        lengths.push(number(text_value(args[0])?.chars().count() as f64));
        let condition = test.clone().with("left", at(key, number(i as f64)));
        branches.push(item.clone().with("condition", condition));
    }
    branches.insert(0, vector(key, "array", lengths));
    Some(branches)
}

pub(super) fn specialize(program: &Node) -> Option<Vec<Node>> {
    let main = program.node("main")?;
    let functions = program.nodes("functions");
    if !(1..=2).contains(&functions.len())
        || !program.texts("imports").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.nodes("mainParameters").is_empty()
        || !main.nodes("parameters").is_empty()
    {
        return None;
    }
    for function in &functions {
        text_function(function, functions.len() == 1)?;
    }
    let calls = main
        .nodes("statements")
        .into_iter()
        .filter(|v| !matches!(v.kind.as_str(), "Blank" | "Comment"))
        .collect::<Vec<_>>();
    if !(1..=63).contains(&calls.len()) {
        return None;
    }
    if functions.len() == 2
        && functions
            .iter()
            .all(|f| f.str("returnType") == Some("boolean"))
    {
        return length_predicates(&functions, &calls);
    }
    let first = calls.first()?;
    let target = first
        .node("value")
        .or_else(|| first.node("condition"))?
        .str("callee")?;
    let root = functions
        .iter()
        .copied()
        .find(|f| f.str("name") == Some(target))?;
    let composed;
    let function = if functions.len() == 2 {
        let leaf = functions
            .iter()
            .copied()
            .find(|f| f.str("name") != Some(target))?;
        composed = compose(root, leaf)?;
        &composed
    } else {
        root
    };
    let parser = super::sqlite_radix::expand_parser(function);
    let function = parser.as_ref().unwrap_or(function);
    let params = function.nodes("parameters");
    let mut names = params
        .iter()
        .map(|p| p.str("name"))
        .collect::<Option<Vec<_>>>()?;
    let empty = text("");
    let selected;
    let mut rows = calls
        .into_iter()
        .map(|item| arguments(item, function, &params))
        .collect::<Option<Vec<_>>>()?;
    let body = function.node("body")?;
    let words = if let Some(index) = params
        .iter()
        .position(|p| p.str("type") == Some("array<text>"))
    {
        selected = select_word(body, &params, &mut names, &mut rows, index, &empty)?;
        Some(WordTraversal::parse(
            &selected, &mut names, index, &rows, CURSOR,
        )?)
    } else {
        None
    };
    if let Some(passes) = &words {
        names.extend(passes.extra.iter().map(String::as_str));
    }
    let body = words.as_ref().map_or(body, |w| &w.body);
    let buffered = slices::buffer(body, &params);
    let body = buffered.as_ref().unwrap_or(body);
    let mut vectors = Vec::new();
    let dictionary = slices::dictionary(body, &mut vectors);
    let body = dictionary.as_ref().unwrap_or(body);
    let pairs = super::sqlite_scalar_lookup::pairs(body);
    let body = pairs.as_ref().unwrap_or(body);
    let info = Info::inspect(body, &names, function.str("returnType")? == "integer")?;
    if words
        .as_ref()
        .is_some_and(|w| w.variables.keys().any(|&i| !info.inputs.contains(names[i])))
    {
        return None;
    }
    // A counted loop over a whole text argument belongs to the repetition
    // planner. Its structural and cumulative cost checks must remain decisive.
    if function.str("returnType")? == "text"
        && info.inputs.is_empty()
        && info.compared.is_empty()
        && params.len() == 2
        && params.iter().any(|p| p.str("type") == Some("text"))
        && params.iter().any(|p| p.str("type") == Some("integer"))
        && body
            .nodes("statements")
            .iter()
            .any(|item| item.is("CountingLoop"))
    {
        return None;
    }
    let mut tables = Tables::build(&names, &rows, &info, words.as_ref())?;
    tables.outer.extend(vectors);
    tables.predicate = function.str("returnType")? == "boolean";
    tables.lengths = info.lengths.clone();
    tables.emptiness = info.emptiness.clone();
    tables.specialize(body, &info, rows.len())
}
