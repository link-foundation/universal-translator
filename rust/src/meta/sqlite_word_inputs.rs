//! Give every distinct word one code across the whole call batch. Keep
//! per-call bounds on code vectors before indexing the immutable dictionary.
use super::sql_values::{text_value, writes_unescaped};
use super::{Node, binary, block, name, number, rewrite, rewrite_opt, text, walk};
use std::collections::{BTreeMap, BTreeSet};

// Rank zero is also the initial value of a selection. Infer it only for
// variables whose later writes all come from proven scalar reads or copies.
pub(super) fn optional_letters(body: &Node, letters: &mut BTreeSet<String>) {
    let mut writes: BTreeMap<String, Vec<Node>> = BTreeMap::new();
    walk(body, |v| {
        if let (Some(id), Some(value)) = (v.str("name"), v.node("value")) {
            if v.is("Declaration")
                && v.flag("mutable") == Some(true)
                && text_value(value) == Some("")
            {
                writes.insert(id.to_owned(), Vec::new());
            } else if v.is("Assignment")
                && let Some(values) = writes.get_mut(id)
            {
                values.push(value.clone());
            }
        }
    });
    loop {
        let before = writes.len();
        writes.retain(|key, values| {
            if !values.is_empty()
                && values.iter().all(|v| {
                    v.is("TextItem")
                        || (v.is("Name") && v.str("name").is_some_and(|id| letters.contains(id)))
                })
            {
                letters.insert(key.clone());
                return false;
            }
            true
        });
        if before == writes.len() {
            break;
        }
    }
}

const WORDS: &str = "utarraywords";
const LENGTHS: &str = "utarraylengths";

fn at(key: &str, index: Node) -> Node {
    Node::new("Index")
        .with("array", name(key))
        .with("index", index)
}

fn table(key: &str, ty: &str, elements: Vec<Node>) -> Node {
    Node::new("Declaration")
        .with("name", key)
        .with("type", ty)
        .with(
            "value",
            Node::new("ArrayLiteral").with("elements", elements),
        )
        .with("mutable", false)
}

fn lookup(v: &Node) -> Option<&Node> {
    if v.is("Index") && v.node("array")?.str("name")? == WORDS {
        return v.node("index");
    }
    None
}

fn comparison(v: &Node, words: Option<&Words>) -> Option<Node> {
    if !v.is("Binary")
        || !matches!(v.str("operator")?, "equal" | "notEqual")
        || !v.node("left")?.is("TextCompare")
        || !v.node("right")?.is("Number")
        || v.node("right")?.number("value")? != 0.0
    {
        return None;
    }
    let args = v.node("left")?.nodes("arguments");
    let [a, b] = args.as_slice() else { return None };
    if lookup(a).is_none() && lookup(b).is_none() {
        return None;
    }
    let code = |arg: &Node| {
        if let Some(index) = lookup(arg) {
            return Some(index.clone());
        }
        let words = words?;
        let s = arg.str("value").filter(|_| arg.is("Text"))?;
        let rank = words
            .values
            .iter()
            .position(|x| x == s)
            .map_or(-1.0, |i| words.code(i) as f64);
        Some(number(rank))
    };
    Some(v.clone().with("left", code(a)?).with("right", code(b)?))
}

// rewrite_opt drops a rejected child from its parent. A failed proof in
// any statement or argument must instead reject the whole specialization.
pub(super) fn try_rewrite(tree: Node, mut visit: impl FnMut(Node) -> Option<Node>) -> Option<Node> {
    let mut valid = true;
    let result = rewrite_opt(tree, |node| {
        if !valid {
            return Some(node);
        }
        let changed = visit(node);
        valid = changed.is_some();
        changed
    })?;
    valid.then_some(result)
}

// A flag becomes 0 or 1 only when every read is a direct branch test.
// Reject interpolation and assignments that could break that invariant.
fn lower_flags(body: &Node) -> Option<Node> {
    let mut flags = BTreeSet::new();
    walk(body, |v| {
        if v.is("Declaration")
            && v.str("type") == Some("boolean")
            && v.node("value").is_some_and(|value| value.is("Boolean"))
            && let Some(id) = v.str("name")
        {
            flags.insert(id.to_owned());
        }
    });
    if flags.is_empty() {
        return Some(body.clone());
    }
    let flag = |v: &Node| v.is("Name") && v.str("name").is_some_and(|id| flags.contains(id));
    let mut uses = 0;
    walk(body, |v| {
        if flag(v) {
            uses += 1;
        }
    });
    let lowered = try_rewrite(body.clone(), |mut v| {
        if matches!(v.kind.as_str(), "Declaration" | "Assignment") && flags.contains(v.str("name")?)
        {
            if v.is("Assignment") && v.str("operator")? != "=" {
                return None;
            }
            let value = v.node("value")?;
            if !value.is("Boolean") {
                return None;
            }
            let n = if value.flag("value")? { 1.0 } else { 0.0 };
            v.set("value", number(n));
            if v.is("Declaration") {
                v.set("type", "integer");
            }
        } else if matches!(v.kind.as_str(), "If" | "While") {
            let condition = v.node("condition")?;
            let negative = condition.is("Unary") && condition.str("operator") == Some("not");
            let test = if negative {
                condition.node("operand")?
            } else {
                condition
            };
            if flag(test) {
                uses -= 1;
                let check = binary(
                    "equal",
                    name(test.str("name")?),
                    number(if negative { 0.0 } else { 1.0 }),
                );
                v.set("condition", check);
            }
        }
        Some(v)
    })?;
    (uses == 0).then_some(lowered)
}

pub(super) struct Words {
    names: BTreeSet<String>,
    values: Vec<String>,
}

impl Words {
    // Controls can participate in equality tests but cannot be emitted by
    // the shell. Keep them out of the printable table so a direct read fails
    // the same checked bounds as any other invalid index.
    fn code(&self, i: usize) -> usize {
        if !writes_unescaped(&self.values[i]) {
            return super::sqlite_vector::ARRAY_ARITY + i;
        }
        self.values[..i]
            .iter()
            .filter(|v| writes_unescaped(v))
            .count()
    }
    fn encode(&mut self, v: &Node) -> Option<Node> {
        if !v.is("Text") {
            return None;
        }
        let s = v.str("value")?;
        let code = if let Some(i) = self.values.iter().position(|x| x == s) {
            i
        } else {
            let i = self.values.len();
            if i >= super::sqlite_vector::ARRAY_ARITY {
                return None;
            }
            self.values.push(s.to_owned());
            i
        };
        Some(number(self.code(code) as f64).with("type", "integer"))
    }

    pub(super) fn encode_batch(main: &Node, function: &Node) -> Option<(Self, Node, Node)> {
        let mut words = Self {
            names: BTreeSet::new(),
            values: vec![],
        };
        let mut params = function.node_list("parameters");
        for p in &mut params {
            if p.str("type")? == "array<text>" {
                words.names.insert(p.str("name")?.to_owned());
                p.set("type", "array");
            }
        }
        let body = lower_flags(function.node("body")?)?;
        let mut changed = false;
        walk(&body, |v| {
            changed |= v.is("IndexAssignment")
                && v.str("name").is_some_and(|key| words.names.contains(key));
        });
        if changed {
            return None;
        }
        let main = try_rewrite(main.clone(), |v| {
            if !v.is("Call") {
                return Some(v);
            }
            let mut args = v.node_list("arguments");
            for (p, a) in params.iter().zip(&mut args) {
                if words.names.contains(p.str("name")?) {
                    if !a.is("ArrayLiteral") || a.str("type")? != "array<text>" {
                        return None;
                    }
                    let values = a
                        .nodes("elements")
                        .iter()
                        .map(|element| words.encode(element))
                        .collect::<Option<Vec<_>>>()?;
                    a.set("elements", values);
                    a.set("type", "array");
                }
            }
            Some(v.with("arguments", args))
        })?;
        if words.values.is_empty() {
            return None;
        }
        Some((
            words,
            main,
            function
                .clone()
                .with("parameters", params)
                .with("body", body),
        ))
    }

    pub(super) fn mark_nonempty(&self, tables: &mut BTreeSet<String>) {
        if self.values.iter().all(|v| !v.is_empty()) {
            tables.extend(self.names.iter().cloned());
        }
    }

    pub(super) fn project(&self, statements: Vec<Node>) -> Vec<Node> {
        let mut measured = false;
        let body = rewrite(block(statements), |v| {
            if v.is("Index")
                && let Some(key) = v.node("array").and_then(|a| a.str("name"))
                && self.names.contains(key)
                && let Some(index) = v.node("index")
            {
                return at(WORDS, at(key, index.clone()));
            }
            if v.is("TextLength")
                && let [arg] = v.nodes("arguments").as_slice()
                && let Some(index) = lookup(arg)
            {
                measured = true;
                return at(LENGTHS, index.clone());
            }
            comparison(&v, Some(self)).unwrap_or(v)
        });
        let mut result = vec![table(
            WORDS,
            "array<text>",
            self.values
                .iter()
                .filter(|s| writes_unescaped(s))
                .map(|s| text(s.as_str()))
                .collect(),
        )];
        if measured {
            result.push(table(
                LENGTHS,
                "array",
                self.values
                    .iter()
                    .filter(|s| writes_unescaped(s))
                    .map(|s| number(s.chars().count() as f64))
                    .collect(),
            ));
        }
        result.extend(body.node_list("statements"));
        result
    }
}

// Fold only single, read-only scalar delimiters that are identical in
// every call. Remove the corresponding parameters and arguments together.
pub(super) fn shared_delimiters(
    main: &Node,
    function: &Node,
    calls: &[Vec<&Node>],
) -> Option<(Node, Node)> {
    let mut names = BTreeSet::new();
    let mut constants = BTreeMap::new();
    let mut keep = vec![];
    let mut params = vec![];
    for (i, p) in function.nodes("parameters").into_iter().enumerate() {
        let id = p.str("name")?;
        if !names.insert(id) {
            return None;
        }
        if p.str("type")? != "text" {
            keep.push(i);
            params.push(p.clone());
            continue;
        }
        let first = calls.first()?[i];
        let value = first.str("value")?;
        if value.chars().count() != 1
            || !calls
                .iter()
                .all(|args| args[i].is("Text") && args[i].str("value") == Some(value))
        {
            return None;
        }
        constants.insert(id, first);
    }
    let body = try_rewrite(function.node("body")?.clone(), |v| {
        if let Some(c) = v.str("name").and_then(|id| constants.get(id)) {
            return v.is("Name").then(|| (**c).clone());
        }
        if v.str("variable")
            .is_some_and(|id| constants.contains_key(id))
        {
            return None;
        }
        Some(v)
    })?;
    let main = try_rewrite(main.clone(), |v| {
        if !v.is("Print") {
            return Some(v);
        }
        let call = v.node("value")?;
        let args = call.nodes("arguments");
        let remaining = keep.iter().map(|i| args[*i].clone()).collect::<Vec<_>>();
        let value = call.clone().with("arguments", remaining);
        Some(v.with("value", value))
    })?;
    Some((
        main,
        function
            .clone()
            .with("parameters", params)
            .with("body", body),
    ))
}

pub(super) struct Lookup {
    pub(super) entries: Vec<Node>,
    pub(super) keys: Vec<Node>,
    pub(super) body: Vec<Node>,
}

fn mentions(body: &Node, names: &[&str]) -> bool {
    let mut found = false;
    walk(body, |v| {
        found |= ["name", "variable"]
            .iter()
            .any(|k| v.str(k).is_some_and(|id| names.contains(&id)));
    });
    found
}

// Only equality may consume a dictionary lookup. Any other use must
// retain the original string, including order comparisons and output.
impl Words {
    pub(super) fn lookup(
        function: &Node,
        key: &str,
        calls: &[Vec<&Node>],
        data: &str,
        scalars: &str,
        row: &str,
    ) -> Option<Lookup> {
        let original = function.node("body")?;
        let mut items = original.node_list("statements").into_iter();
        let table = items.next()?;
        let id = table.str("name")?;
        let array = table.node("value")?;
        let values = array.nodes("elements");
        let reserved = [WORDS, data, scalars, row, "utreturned"];
        if !table.is("Declaration")
            || table.str("type")? != "array<text>"
            || !array.is("ArrayLiteral")
            || !(1..=64).contains(&values.len())
            || key == id
            || reserved.contains(&key)
            || mentions(original, &reserved)
        {
            return None;
        }
        let mut words = Self {
            names: BTreeSet::new(),
            values: vec![],
        };
        let entries = values
            .iter()
            .map(|v| words.encode(v))
            .collect::<Option<Vec<_>>>()?;
        let keys = calls
            .iter()
            .map(|args| words.encode(args.first()?))
            .collect::<Option<Vec<_>>>()?;
        let body = rewrite(block(items.collect()), |v| {
            if v.is("Name") && v.str("name") == Some(key) {
                return at(WORDS, at(scalars, name(row)));
            }
            if v.node("array")
                .is_some_and(|a| a.is("Name") && a.str("name") == Some(id))
            {
                if v.is("Length") {
                    return number(entries.len() as f64);
                }
                if v.is("Index")
                    && let Some(index) = v.node("index")
                {
                    return at(WORDS, at(data, index.clone()));
                }
            }
            comparison(&v, None).unwrap_or(v)
        });
        if mentions(&body, &[WORDS, key, id]) {
            return None;
        }
        let body = body.node_list("statements");
        body.last()?.is("Return").then_some(Lookup {
            entries,
            keys,
            body,
        })
    }
}

// A triangular comparison binds the current and an earlier word to two
// immutable locals. Neither read may escape the current list.
struct Pair<'a> {
    variable: &'a str,
    current: &'a str,
    earlier: &'a str,
}

fn word_binding<'a>(item: &'a Node, key: &str, variable: &str) -> Option<&'a str> {
    let value = item.node("value")?;
    (item.is("Declaration")
        && item.flag("mutable") != Some(true)
        && value.is("Index")
        && value.node("array")?.is_name(key)
        && value.node("index")?.is_name(variable))
    .then_some(item.str("name")?)
}

fn pair_in<'a>(target: &'a Node, key: &str) -> Option<Pair<'a>> {
    let outer = target.str("variable")?;
    target
        .node("body")?
        .nodes("statements")
        .into_iter()
        .find_map(|item| {
            if !item.is("CountingLoop")
                || !item.node("start")?.is_number(0.0)
                || !item.node("end")?.is_name(outer)
            {
                return None;
            }
            let variable = item.str("variable")?;
            let items = item.node("body")?.nodes("statements");
            Some(Pair {
                variable,
                current: word_binding(items.first()?, key, outer)?,
                earlier: word_binding(items.get(1)?, key, variable)?,
            })
        })
}

// Guarded searches can stop at the first match. The indexed load must
// remain inside both guards, not before the test on an empty list.
struct Scan<'a> {
    variable: &'a str,
    alias: Option<&'a str>,
    reads: usize,
}
fn guarded_scan<'a>(init: &Node, item: &'a Node, key: &str) -> Option<Scan<'a>> {
    let guard = item.node("condition")?;
    let bound = guard.node("left")?;
    let variable = bound.node("left")?.str("name")?;
    let items = item.node("body")?.nodes("statements");
    let step = items.last()?;
    let next = step.node("value")?;
    (init.is("Declaration")
        && init.str("name")? == variable
        && init.node("value")?.is_number(0.0)
        && item.is("While")
        && guard.str("operator")? == "and"
        && bound.str("operator")? == "less"
        && bound.node("left")?.is_name(variable)
        && bound.node("right")?.is("Length")
        && bound.node("right")?.node("array")?.is_name(key)
        && step.is("Assignment")
        && step.str("name")? == variable
        && step.str("operator")? == "="
        && next.str("operator")? == "add"
        && next.node("left")?.is_name(variable)
        && next.node("right")?.is_number(1.0))
    .then_some(Scan {
        variable,
        alias: word_binding(items.first()?, key, variable),
        reads: word_reads(item, key, variable)?,
    })
}

fn word_scan<'a>(body: &'a Node, key: &str) -> Option<Scan<'a>> {
    body.nodes("statements")
        .into_iter()
        .filter(|v| v.is("While"))
        .find_map(|outer| {
            outer
                .node("body")?
                .nodes("statements")
                .windows(2)
                .filter_map(|items| guarded_scan(items[0], items[1], key))
                .find(|scan| scan.reads > 0)
        })
}

// Immutable aliases can refer directly to a packed input size in the
// same pass. Both the caller and the generated counters have unique names.
pub(super) fn reuse_input_sizes(items: Vec<Node>, sizes: &BTreeSet<&str>) -> Vec<Node> {
    let body = block(items);
    let mut aliases = BTreeMap::new();
    walk(&body, |v| {
        if v.is("Declaration")
            && v.flag("mutable") != Some(true)
            && let Some(id) = v.str("name")
            && let Some(value) = v.node("value")
            && value.is("Name")
            && value.str("name").is_some_and(|n| sizes.contains(n))
        {
            aliases.insert(id.to_owned(), value.clone());
        }
    });
    rewrite(body, |v| {
        if v.is("Name")
            && let Some(value) = v.str("name").and_then(|id| aliases.get(id))
        {
            return value.clone();
        }
        if v.is("Block") {
            let mut items = v.node_list("statements");
            items.retain(|stmt| {
                !stmt.is("Declaration")
                    || !stmt.str("name").is_some_and(|id| aliases.contains_key(id))
            });
            return v.with("statements", items);
        }
        v
    })
    .node_list("statements")
}

fn list_length(item: &Node, key: &str) -> bool {
    item.is("Length") && item.node("array").is_some_and(|a| a.is_name(key))
}

fn word_counts(body: &Node, key: &str) -> BTreeSet<String> {
    let mut counts: BTreeSet<_> = body
        .nodes("statements")
        .into_iter()
        .filter(|v| {
            v.is("Declaration")
                && v.flag("mutable") != Some(true)
                && v.node("value").is_some_and(|n| list_length(n, key))
        })
        .filter_map(|v| v.str("name").map(str::to_owned))
        .collect();
    walk(body, |v| {
        if v.is("Assignment")
            && let Some(id) = v.str("name")
        {
            counts.remove(id);
        }
    });
    counts
}

// In a counted traversal every subscript must select the current word.
// The scalar buffer is initialized inside the loop, including its own
// end sentinel. The packed data and list boundaries stay outside it.
// Collect counted passes in postorder, matching the scalar planner's walk.
// A read can only use a cursor owned by an enclosing pass.
fn word_loops<'a>(item: &'a Node, key: &str, counts: &BTreeSet<String>, loops: &mut Vec<&'a Node>) {
    for child in item.nodes("statements").into_iter().chain(
        ["body", "then", "otherwise"]
            .into_iter()
            .filter_map(|field| item.node(field)),
    ) {
        word_loops(child, key, counts, loops);
    }
    if item.is("CountingLoop")
        && item
            .node("start")
            .is_some_and(|v| v.is_number(0.0) || v.is_number(1.0))
        && item.node("end").is_some_and(|v| {
            list_length(v, key)
                || (v.is("Name") && v.str("name").is_some_and(|id| counts.contains(id)))
        })
    {
        loops.push(item);
    }
}

fn word_reads(item: &Node, key: &str, variable: &str) -> Option<usize> {
    let mut reads = 0;
    walk(item.node("body")?, |v| {
        if v.is("Index")
            && v.node("array").is_some_and(|a| a.is_name(key))
            && v.node("index").is_some_and(|a| a.is_name(variable))
        {
            reads += 1;
        }
    });
    Some(reads)
}

pub(super) struct WordTraversal<'a> {
    pub(super) extra: Vec<String>,
    pub(super) index: usize,
    pub(super) variables: BTreeMap<usize, &'a str>,
    pub(super) body: Node,
    pub(super) values: Vec<&'a Node>,
    pub(super) lengths: Vec<Node>,
    pub(super) offsets: Vec<Node>,
}

impl<'a> WordTraversal<'a> {
    pub(super) fn parse(
        body: &'a Node,
        names: &mut Vec<&'a str>,
        index: usize,
        rows: &[Vec<&'a Node>],
        cursor: &str,
    ) -> Option<Self> {
        let key = names[index];
        let mut loops = Vec::new();
        word_loops(body, key, &word_counts(body, key), &mut loops);
        let target = loops.first().copied();
        let pair = target.and_then(|item| pair_in(item, key));
        let scan = target.is_none().then(|| word_scan(body, key)).flatten();
        let variable = if let Some(s) = &scan {
            names[index] = s.alias.unwrap_or(key);
            s.variable
        } else {
            target?.str("variable")?
        };
        let mut variables = BTreeMap::from([(index, variable)]);
        if let Some(p) = &pair {
            variables.insert(names.len(), p.variable);
            names[index] = p.current;
            names.push(p.earlier);
        }
        let mut lengths_used = 0;
        let mut extra = Vec::new();
        let mut buffers = BTreeMap::new();
        let mut reads = scan.as_ref().map_or(2, |s| s.reads);
        if pair.is_none()
            && let Some(item) = target
        {
            reads = word_reads(item, key, variable)?;
            if reads == 0 {
                return None;
            }
            for pass in loops.into_iter().skip(1) {
                let counter = pass.str("variable")?;
                let n = word_reads(pass, key, counter)?;
                if n > 0 {
                    reads += n;
                    variables.insert(names.len() + extra.len(), counter);
                    buffers.insert(counter, extra.len());
                    extra.push(format!("utwordpass{}", extra.len() + 1));
                }
            }
        }
        let mut uses = 0;
        let mut mutations = 0;
        walk(body, |v| {
            uses += usize::from(v.is_name(key));
            lengths_used +=
                usize::from(v.is("Length") && v.node("array").is_some_and(|a| a.is_name(key)));
            mutations += usize::from(
                (v.is("Assignment") || v.is("IndexAssignment"))
                    && v.str("name").is_some_and(|id| {
                        id == key || variables.values().any(|&counter| id == counter)
                    }),
            );
        });
        // Only the validated unit step may write a scan cursor.
        if uses != reads + lengths_used || mutations != usize::from(scan.is_some()) {
            return None;
        }
        let mut starts = BTreeMap::new();
        let mut values = Vec::new();
        let mut lengths = Vec::new();
        let mut offsets = Vec::new();
        for row in rows {
            let list = row[index].nodes("elements");
            let id = list
                .iter()
                .map(|v| text_value(v))
                .collect::<Option<Vec<_>>>()?;
            lengths.push(number(list.len() as f64));
            let start = starts.entry(id).or_insert_with(|| {
                let offset = values.len();
                values.extend(list);
                offset
            });
            if values.len() > 63 {
                return None;
            }
            offsets.push(number(*start as f64));
        }
        if values.is_empty() {
            return None;
        }
        let body = rewrite(body.clone(), |v| {
            if v.is("Declaration")
                && scan.as_ref().and_then(|s| s.alias).is_some_and(|alias| {
                    v.str("name") == Some(alias)
                        && v.node("value").is_some_and(|a| a.is_name(alias))
                })
            {
                return Node::new("WordCursor").with("variable", variable);
            }
            if scan.as_ref().is_some_and(|s| s.alias.is_none())
                && v.is("While")
                && let Some(condition) = v.node("condition")
                && condition.str("operator") == Some("and")
                && condition
                    .node("left")
                    .and_then(|left| left.node("left"))
                    .is_some_and(|n| n.is_name(variable))
                && let Some(nested) = v.node("body")
                && nested
                    .nodes("statements")
                    .last()
                    .and_then(|step| step.str("name"))
                    == Some(variable)
            {
                let mut items = nested.node_list("statements");
                items.insert(0, Node::new("WordCursor").with("variable", variable));
                return v.with("body", block(items));
            }
            if v.is("CountingLoop")
                && pair
                    .as_ref()
                    .is_some_and(|p| v.str("variable") == Some(p.variable))
            {
                let mut items = v
                    .node("body")
                    .map(|b| b.node_list("statements"))
                    .unwrap_or_default();
                return v.with("body", block(items.split_off(2.min(items.len()))));
            }
            if v.node("array").is_some_and(|a| a.is_name(key)) {
                if v.is("Index") {
                    let buffer = v
                        .node("index")
                        .and_then(|i| i.str("name"))
                        .and_then(|id| buffers.get(id))
                        .and_then(|&i| extra.get(i));
                    return name(buffer.map_or_else(
                        || scan.as_ref().and_then(|s| s.alias).unwrap_or(key),
                        String::as_str,
                    ));
                }
                if v.is("Length") {
                    return at("utinputcounts", name(cursor));
                }
            }
            v
        });
        Some(Self {
            extra,
            index,
            variables,
            body,
            values,
            lengths,
            offsets,
        })
    }
}

// An empty row can use a placeholder only when the function returns a
// literal before evaluating any subscript.
fn skips_empty(body: &Node, key: &str) -> Option<bool> {
    let first = *body.nodes("statements").first()?;
    let test = first.node("condition")?;
    let [exit]: [&Node; 1] = first.node("then")?.nodes("statements").try_into().ok()?;
    Some(
        first.is("If")
            && test.str("operator")? == "equal"
            && list_length(test.node("left")?, key)
            && test.node("right")?.is_number(0.0)
            && exit.is("Return")
            && exit.node("value")?.is("Text"),
    )
}

// Project a stable subscript to one separate scalar column. A scan can
// then compare the current word with the selected element of its own row.
pub(super) fn select_word<'a>(
    body: &Node,
    params: &[&Node],
    names: &mut Vec<&str>,
    rows: &mut [Vec<&'a Node>],
    index: usize,
    empty: &'a Node,
) -> Option<Node> {
    const SELECTED: &str = "utwordselected";
    let key = names[index];
    let mut integers: BTreeMap<_, _> = params
        .iter()
        .enumerate()
        .filter(|(_, p)| p.str("type") == Some("integer"))
        .filter_map(|(i, p)| Some((p.str("name")?, i)))
        .collect();
    walk(body, |v| {
        if v.is("Assignment")
            && let Some(id) = v.str("name")
        {
            integers.remove(id);
        }
    });
    let mut column = None;
    let mut valid = true;
    let projected = rewrite(body.clone(), |v| {
        if v.is("Index")
            && v.node("array").is_some_and(|a| a.is_name(key))
            && let Some(sub) = v.node("index")
        {
            let arg = sub.str("name").and_then(|id| integers.get(id)).copied();
            if sub.is_number(0.0) || sub.is("Name") && arg.is_some() {
                valid &= *column.get_or_insert(arg) == arg;
                return name(SELECTED);
            }
        }
        v
    });
    if !valid {
        return None;
    }
    if let Some(arg) = column {
        let guarded = skips_empty(body, key) == Some(true);
        for row in rows {
            let words = row[index].nodes("elements");
            let pos = if let Some(col) = arg {
                let n = row[col].number("value")?;
                if n < 0.0 && !(guarded && words.is_empty()) {
                    return None;
                }
                n as usize
            } else {
                0
            };
            row.push(if guarded && words.is_empty() {
                empty
            } else {
                *words.get(pos)?
            });
        }
        names.push(SELECTED);
    }
    Some(projected)
}
