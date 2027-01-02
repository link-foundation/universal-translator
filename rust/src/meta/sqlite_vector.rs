//! Bounded integer arrays in recursive SQLite rows. Delegate every index
//! and scalar calculation to the same checked integer grammar.
use super::sqlite_flow::Step;
use super::sqlite_recurrence::{Diagnostic, evaluate_integer, integer_expression};
use super::{GrammarError, Node, block, name, number, rewrite, text, walk};
use std::collections::{BTreeMap, BTreeSet};

pub(super) const ARRAY_ARITY: usize = 100;

type Scope<'a> = BTreeMap<&'a str, &'a str>;
type Checked = Result<Node, GrammarError>;

fn call(n: &Node, op: &str) -> bool {
    n.is("Call") && n.str("callee").is_some_and(|s| s.eq_ignore_ascii_case(op))
}
fn args<'a, const N: usize>(n: &'a Node, op: &str) -> Option<[&'a Node; N]> {
    if !call(n, op) {
        return None;
    }
    n.nodes("arguments").try_into().ok()
}
fn string(n: &Node, value: &str) -> bool {
    n.is("Text") && n.str("value") == Some(value)
}
fn path(expr: &Node) -> Option<&Node> {
    let [format, index] = args(expr, "printf")?;
    string(format, "$[%d]").then_some(index)
}
fn operand(item: &Node, sql: bool) -> bool {
    if sql {
        call(item, "json_extract") || call(item, "json_array_length")
    } else {
        matches!(item.kind.as_str(), "Index" | "Length")
    }
}
fn read_operand(item: &Node, scope: &Scope, fail: Diagnostic, sql: bool) -> Option<Node> {
    let (array, index) = if sql {
        if call(item, "json_extract") {
            let [array, p] = args(item, "json_extract")?;
            (array, Some(path(p)?))
        } else {
            let [array] = args(item, "json_array_length")?;
            (array, None)
        }
    } else {
        let index = if item.is("Index") {
            Some(item.node("index")?)
        } else {
            None
        };
        (item.node("array")?, index)
    };
    let array = integer_expression(array, scope, fail, sql).ok()?;
    if !array.is("Name") || array.str("name")?.starts_with('@') {
        return None;
    }
    Some(if let Some(index) = index {
        Node::new("Index")
            .with("array", array)
            .with("index", integer_expression(index, scope, fail, sql).ok()?)
    } else {
        Node::new("Length").with("array", array)
    })
}

fn restore(expr: Node, reads: &[Node]) -> Node {
    rewrite(expr, |n| {
        if n.is("Name")
            && let Some(i) = n
                .str("name")
                .and_then(|s| s.strip_prefix('@'))
                .and_then(|s| s.parse::<usize>().ok())
            && let Some(value) = reads.get(i)
        {
            return value.clone();
        }
        n
    })
}

// A reserved identifier holds each read's place while the expression
// reader validates the surrounding arithmetic and comparisons.
pub(crate) fn term(
    expr: &Node,
    scope: &Scope,
    fail: Diagnostic,
    sql: bool,
    parse: impl Fn(&Node, &Scope, Diagnostic, bool) -> Checked,
) -> Checked {
    let mut slots = Vec::new();
    let mut reserved = false;
    walk(expr, |n| {
        if operand(n, sql) {
            slots.push(format!("@{}", slots.len()));
        }
        reserved |= n.is("Name") && n.str("name").is_some_and(|s| s.starts_with('@'));
    });
    if reserved {
        return Err(fail("invalid vector identifier"));
    }
    if slots.is_empty() {
        return parse(expr, scope, fail, sql);
    }
    let mut reads = Vec::new();
    let mut scope = scope.clone();
    let mut valid = true;
    let simplified = rewrite(expr.clone(), |n| {
        if !operand(&n, sql) {
            return n;
        }
        let Some(value) = read_operand(&n, &scope, fail, sql) else {
            valid = false;
            return n;
        };
        // Restore the previously validated reads in this index before
        // introducing a new slot for the enclosing expression.
        let slot = slots[reads.len()].as_str();
        reads.push(restore(value, &reads));
        scope.insert(slot, slot);
        name(slot)
    });
    if !valid {
        return Err(fail("invalid vector access"));
    }
    Ok(restore(parse(&simplified, &scope, fail, sql)?, &reads))
}

fn fill_arguments(expr: &Node) -> Option<(&Node, &Node, &Node)> {
    if let Some([format, trimmed]) = args(expr, "printf") {
        let [body, comma] = args(trimmed, "rtrim")?;
        let [digits, zero, replacement] = args(body, "replace")?;
        let [repeated] = args(digits, "hex")?;
        let [count] = args(repeated, "zeroblob")?;
        let [element, fill] = args(replacement, "printf")?;
        return (string(format, "[%s]")
            && string(comma, ",")
            && string(zero, "00")
            && string(element, "%d,"))
        .then_some((count, fill, fill));
    }
    let [format, body, fill] = args(expr, "printf")?;
    let [digits, zero, replacement] = args(body, "replace")?;
    let [repeated] = args(digits, "hex")?;
    let [count] = args(repeated, "zeroblob")?;
    let [element, initial] = args(replacement, "printf")?;
    if !string(format, "[%s%d]")
        || !string(zero, "00")
        || !string(element, "%d,")
        || !count.is("SqlBinary")
        || count.str("operator") != Some("subtract")
        || !count.node("right")?.is_number(1.0)
        || count.node("right")?.str("type") == Some("real")
    {
        return None;
    }
    Some((count.node("left")?, fill, initial))
}

pub(crate) fn init(expr: &Node, scope: &Scope, fail: Diagnostic, sql: bool) -> Option<Node> {
    let checked = |n| integer_expression(n, scope, fail, sql).ok();
    if (sql && call(expr, "printf")) || (!sql && expr.is("NewArray")) {
        let (size, final_, initial) = if sql {
            fill_arguments(expr)?
        } else {
            (expr.node("length")?, expr.node("fill")?, expr.node("fill")?)
        };
        let fill = checked(final_)?;
        if !fill.is("Number") || fill != checked(initial)? {
            return None;
        }
        let length = term(size, scope, fail, sql, integer_expression).ok()?;
        let trimmed = sql && expr.nodes("arguments").len() == 2;
        // The untrimmed printf form appends a final element even at length zero.
        if !sql && length.is_number(0.0) {
            return Some(Node::new("ArrayLiteral").with("elements", Vec::<Node>::new()));
        }
        // Retain the old initializer's lower bound through flow simulation.
        let nonempty = if sql {
            !trimmed && !length.is("Number")
        } else {
            expr.flag("nonempty") == Some(true)
        };
        let mut array = Node::new("NewArray")
            .with("length", length)
            .with("fill", fill);
        if nonempty {
            array = array.with("nonempty", true);
        }
        return Some(array);
    }
    let elements = if sql && call(expr, "json_array") {
        expr.nodes("arguments")
    } else if !sql && expr.is("ArrayLiteral") {
        expr.nodes("elements")
    } else {
        return None;
    };
    if elements.len() > ARRAY_ARITY {
        return None;
    }
    if elements.iter().all(|item| item.is("Text")) {
        let literals = elements
            .into_iter()
            .map(|item| {
                let value = item.str("value")?;
                super::sql_values::writes_unescaped(value).then(|| text(value))
            })
            .collect::<Option<Vec<_>>>()?;
        return Some(Node::new("ArrayLiteral").with("elements", literals));
    }
    let elements = elements
        .into_iter()
        .map(|item| term(item, scope, fail, sql, integer_expression).ok())
        .collect::<Option<Vec<_>>>()?;
    Some(Node::new("ArrayLiteral").with("elements", elements))
}
pub(crate) fn update(
    expr: &Node,
    key: &str,
    scope: &Scope,
    fail: Diagnostic,
    sql: bool,
) -> Option<Node> {
    let (index, value) = if sql {
        if call(expr, "json_array") || call(expr, "printf") {
            return init(expr, scope, fail, true);
        }
        if !call(expr, "json_set") {
            return term(expr, scope, fail, true, integer_expression).ok();
        }
        let [array, p, value] = args(expr, "json_set")?;
        if !integer_expression(array, scope, fail, true)
            .ok()?
            .is_name(key)
        {
            return None;
        }
        (path(p)?, value)
    } else {
        (expr.node("index")?, expr.node("value")?)
    };
    Some(
        Node::new("IndexAssignment")
            .with("name", key)
            .with(
                "index",
                term(index, scope, fail, sql, integer_expression).ok()?,
            )
            .with(
                "value",
                term(value, scope, fail, sql, integer_expression).ok()?,
            ),
    )
}

pub(crate) fn creates(expr: &Node) -> bool {
    matches!(expr.kind.as_str(), "ArrayLiteral" | "NewArray")
}

pub(crate) fn words(expr: &Node) -> bool {
    expr.is("ArrayLiteral") && expr.nodes("elements").first().is_some_and(|n| n.is("Text"))
}

pub(crate) fn array_type(expr: &Node) -> &'static str {
    if words(expr) { "array<text>" } else { "array" }
}

// An indexed word may only be printed directly or interpolated. Check
// every branch before simulating the program with lengths in place of text.
fn text_vectors(steps: &[Step]) -> Option<BTreeSet<&str>> {
    let keys = steps
        .iter()
        .filter(|s| s.value.as_ref().is_some_and(words))
        .filter_map(|s| s.key.as_deref())
        .collect::<BTreeSet<_>>();
    if keys.is_empty() {
        return Some(keys);
    }
    let word = |n: &Node| {
        n.is("Index")
            && n.node("array")
                .and_then(|a| a.str("name"))
                .is_some_and(|k| keys.contains(k))
    };
    for row in steps {
        if row.key.as_deref().is_some_and(|k| keys.contains(k))
            != row.value.as_ref().is_some_and(words)
        {
            return None;
        }
        let Some(expr) = row.guard.as_ref().or(row.value.as_ref()) else {
            continue;
        };
        let printable = row.guard.is_none() && (row.key.is_none() || expr.is("Interpolation"));
        let parts = if expr.is("Interpolation") {
            expr.nodes("parts")
        } else {
            vec![expr]
        };
        for part in parts {
            let numeric = if printable && word(part) {
                part.node("index")?
            } else {
                part
            };
            let mut valid = true;
            walk(numeric, |term| valid &= !word(term));
            if !valid {
                return None;
            }
        }
    }
    Some(keys)
}

type Values<'a> = BTreeMap<&'a str, f64>;
// JSON stores a safe integer as up to 16 digits, a sign and a separator.
pub(crate) const MAX_INTEGER_BYTES: usize = 18;
fn integer_bytes(value: f64) -> usize {
    let n = value as i64;
    n.unsigned_abs().checked_ilog10().unwrap_or(0) as usize + 2 + usize::from(n < 0)
}

pub(crate) struct Memory<'a> {
    data: BTreeMap<&'a str, Vec<f64>>,
    // Only these steps need index or length substitution at execution time.
    pub(super) reads: Vec<bool>,
    sizes: BTreeMap<&'a str, usize>,
    pub(crate) bytes: usize,
    pub(crate) strings: BTreeSet<&'a str>,
    pub(crate) carried: usize,
}
impl<'a> Memory<'a> {
    pub(crate) fn new(steps: &'a [Step]) -> Option<Self> {
        let keys = steps
            .iter()
            .filter(|s| s.value.as_ref().is_some_and(creates))
            .filter_map(|s| s.key.as_deref())
            .collect::<BTreeSet<_>>();
        let mut reads = vec![false; steps.len()];
        for (pc, row) in steps.iter().enumerate() {
            let writes = row
                .value
                .as_ref()
                .is_some_and(|v| creates(v) || v.is("IndexAssignment"));
            if row.key.as_deref().is_some_and(|k| keys.contains(k)) != writes {
                return None;
            }
            let Some(expr) = row.guard.as_ref().or(row.value.as_ref()) else {
                continue;
            };
            let mut refs = 0;
            let mut valid = true;
            walk(expr, |n| {
                if n.is("Name") && n.str("name").is_some_and(|k| keys.contains(k)) {
                    refs += 1;
                }
                if matches!(n.kind.as_str(), "Index" | "Length") {
                    reads[pc] = true;
                    valid &= n
                        .node("array")
                        .and_then(|a| a.str("name"))
                        .is_some_and(|k| keys.contains(k));
                    refs -= 1;
                }
            });
            if !valid || refs != 0 {
                return None;
            }
        }
        Some(Self {
            data: BTreeMap::new(),
            reads,
            sizes: BTreeMap::new(),
            bytes: 0,
            strings: text_vectors(steps)?,
            carried: 0,
        })
    }
    fn index(expr: &Node, values: &Values) -> Option<usize> {
        let n = evaluate_integer(expr, values)?;
        (n >= 0.0).then_some(n as usize)
    }
    pub(crate) fn resolve<'b>(
        &self,
        expr: &'b Node,
        values: &Values,
    ) -> Option<std::borrow::Cow<'b, Node>> {
        if self.data.is_empty() || matches!(expr.kind.as_str(), "Number" | "Name") {
            return Some(std::borrow::Cow::Borrowed(expr));
        }
        let read = |n: &Node| {
            let data = self.data.get(n.node("array")?.str("name")?)?;
            if n.is("Index") {
                Some(number(*data.get(Self::index(n.node("index")?, values)?)?))
            } else {
                Some(number(data.len() as f64))
            }
        };
        let mut valid = true;
        let result = rewrite(expr.clone(), |n| {
            if !matches!(n.kind.as_str(), "Index" | "Length") {
                return n;
            }
            read(&n).unwrap_or_else(|| {
                valid = false;
                n
            })
        });
        valid.then_some(std::borrow::Cow::Owned(result))
    }
    pub(crate) fn write(&mut self, key: &'a str, value: &Node, values: &Values) -> Option<()> {
        let data = match value.kind.as_str() {
            "ArrayLiteral" if words(value) => {
                let sizes = value
                    .nodes("elements")
                    .into_iter()
                    .map(|e| Some(e.str("value")?.encode_utf16().count() as f64))
                    .collect::<Option<Vec<_>>>()?;
                self.carried += sizes.iter().sum::<f64>() as usize;
                if let Some(old) = self.data.get(key) {
                    self.carried -= old.iter().sum::<f64>() as usize;
                }
                sizes
            }
            "ArrayLiteral" => value
                .nodes("elements")
                .into_iter()
                .map(|e| evaluate_integer(self.resolve(e, values)?.as_ref(), values))
                .collect::<Option<Vec<_>>>()?,
            "NewArray" => {
                let size = evaluate_integer(
                    self.resolve(value.node("length")?, values)?.as_ref(),
                    values,
                )?;
                let min = if !value.node("length")?.is("Number")
                    && value.flag("nonempty") != Some(true)
                {
                    0.0
                } else {
                    1.0
                };
                if !(min..=1024.0).contains(&size) {
                    return None;
                }
                vec![value.node("fill")?.number("value")?; size as usize]
            }
            "IndexAssignment" => {
                let result =
                    evaluate_integer(self.resolve(value.node("value")?, values)?.as_ref(), values)?;
                let index = self.resolve(value.node("index")?, values)?;
                let position = Self::index(index.as_ref(), values)?;
                let cell = self.data.get_mut(key)?.get_mut(position)?;
                let size = self.sizes.get_mut(key)?;
                let (old, new) = (integer_bytes(*cell), integer_bytes(result));
                *size = *size - old + new;
                self.bytes = self.bytes - old + new;
                *cell = result;
                return Some(());
            }
            _ => return None,
        };
        // Charge the live JSON payload, including when a later iteration
        // replaces the vector. Text also has a separate UTF-16 budget.
        let size = if self.strings.contains(key) {
            data.len() * MAX_INTEGER_BYTES
        } else if value.is("NewArray") {
            data.len() * integer_bytes(value.node("fill")?.number("value")?)
        } else {
            data.iter().map(|&n| integer_bytes(n)).sum()
        };
        self.bytes += size;
        self.bytes -= self.sizes.insert(key, size).unwrap_or_default();
        self.data.insert(key, data);
        Some(())
    }
}
pub(crate) fn lower_each(main: &Node) -> Option<std::borrow::Cow<'_, Node>> {
    let mut found = false;
    walk(main, |n| found |= n.is("ForEach"));
    if !found {
        return Some(std::borrow::Cow::Borrowed(main));
    }
    // Indexed scans may also be recognized inside another loop or branch.
    let mut valid = true;
    let lowered = rewrite(main.clone(), |n| {
        if n.is("ForEach") {
            if let Some(item) = lower_loop(&n, "integer") {
                return item;
            }
            valid = false;
        }
        n
    });
    valid.then_some(std::borrow::Cow::Owned(lowered))
}

// Stream columns reserve a double underscore for generated text iterators.
fn each_index(key: &str, ty: &str) -> String {
    if ty == "text" {
        format!("uteach__{key}")
    } else {
        format!("uteach-{key}")
    }
}

pub(crate) fn lower_typed_each<'a>(main: &'a Node, ty: &str) -> Option<std::borrow::Cow<'a, Node>> {
    if !main.nodes("statements").iter().any(|n| n.is("ForEach")) {
        return Some(std::borrow::Cow::Borrowed(main));
    }
    let mut result = Vec::new();
    for item in main.nodes("statements") {
        if !item.is("ForEach") {
            result.push(item.clone());
            continue;
        }
        result.push(lower_loop(item, ty)?);
    }
    Some(std::borrow::Cow::Owned(block(result)))
}
fn lower_loop(item: &Node, ty: &str) -> Option<Node> {
    let key = item.str("variable")?;
    let id = each_index(key, ty);
    let array = item.node("array")?;
    let value = Node::new("Index")
        .with("array", array.clone())
        .with("index", name(id.as_str()));
    let mut body = vec![
        Node::new("Declaration")
            .with("name", key)
            .with("type", ty)
            .with("mutable", false)
            .with("value", value),
    ];
    body.extend(item.node("body")?.node_list("statements"));
    Some(
        Node::new("CountingLoop")
            .with("variable", id)
            .with("start", number(0.0))
            .with("end", Node::new("Length").with("array", array.clone()))
            .with("body", block(body)),
    )
}
fn lift_loop(item: &Node, ty: &str) -> Option<Node> {
    if !item.is("CountingLoop")
        || !item.node("start")?.is_number(0.0)
        || !item.node("end")?.is("Length")
    {
        return None;
    }
    let array = item.node("end")?.node("array")?;
    let body = item.node("body")?.nodes("statements");
    let (first, rest) = body.split_first()?;
    let key = first.str("name")?;
    let id = item.str("variable")?;
    let value = first.node("value")?;
    if !first.is("Declaration")
        || id != each_index(key, ty)
        || !value.is("Index")
        || !value.node("index")?.is_name(id)
        || value.node("array")? != array
    {
        return None;
    }
    Some(
        Node::new("ForEach")
            .with("variable", key)
            .with("array", array.clone())
            .with("body", block(rest.iter().copied().cloned().collect())),
    )
}
pub(crate) fn lift_each(main: &Node) -> Node {
    rewrite(main.clone(), |n| lift_loop(&n, "integer").unwrap_or(n))
}
pub(crate) fn lift_typed_each(main: &Node, ty: &str) -> Node {
    block(
        main.nodes("statements")
            .into_iter()
            .map(|n| lift_loop(n, ty).unwrap_or_else(|| n.clone()))
            .collect(),
    )
}

#[test]
fn only_vector_reads_need_substitution_in_the_loop() {
    let array = Node::new("ArrayLiteral").with("elements", vec![number(3.0)]);
    let scalar = name("i");
    let length = Node::new("Length").with("array", name("counts"));
    let read = Node::new("Index")
        .with("array", name("counts"))
        .with("index", scalar.clone());
    let steps = [
        Step {
            key: Some("counts".into()),
            value: Some(array.clone()),
            ..Step::default()
        },
        Step {
            guard: Some(super::binary("less", scalar.clone(), length)),
            ..Step::default()
        },
        Step {
            value: Some(super::binary("add", scalar.clone(), number(1.0))),
            ..Step::default()
        },
        Step {
            value: Some(Node::new("Interpolation").with("parts", vec![read.clone()])),
            ..Step::default()
        },
    ];
    let mut memory = Memory::new(&steps).unwrap();
    let mut values = BTreeMap::from([("i", 0.0)]);
    memory.write("counts", &array, &values).unwrap();
    assert_eq!(memory.reads, [false, true, false, true]);
    assert!(matches!(
        memory.resolve(&scalar, &values),
        Some(std::borrow::Cow::Borrowed(_))
    ));
    assert!(memory.resolve(&read, &values).unwrap().is_number(3.0));
    values.insert("i", 1.0);
    assert!(memory.resolve(&read, &values).is_none());
}
