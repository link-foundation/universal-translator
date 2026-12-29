//! Give every distinct word one code across the whole call batch. Keep
//! per-call bounds on code vectors before indexing the immutable dictionary.
use super::{Node, binary, block, name, number, rewrite, rewrite_opt, text, walk};
use std::collections::BTreeSet;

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

fn comparison(v: &Node) -> Option<Node> {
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
    Some(
        v.clone()
            .with("left", lookup(a)?.clone())
            .with("right", lookup(b)?.clone()),
    )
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
    let lowered = rewrite_opt(body.clone(), |mut v| {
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
    fn encode(&mut self, v: &Node) -> Option<Node> {
        if !v.is("Text") {
            return None;
        }
        let s = v.str("value")?;
        let code = if let Some(i) = self.values.iter().position(|x| x == s) {
            i
        } else {
            let i = self.values.len();
            if i >= 64 {
                return None;
            }
            self.values.push(s.to_owned());
            i
        };
        Some(number(code as f64).with("type", "integer"))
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
        let main = rewrite_opt(main.clone(), |v| {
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
            comparison(&v).unwrap_or(v)
        });
        let mut result = vec![table(
            WORDS,
            "array<text>",
            self.values.iter().map(|s| text(s.as_str())).collect(),
        )];
        if measured {
            result.push(table(
                LENGTHS,
                "array",
                self.values
                    .iter()
                    .map(|s| number(s.chars().count() as f64))
                    .collect(),
            ));
        }
        result.extend(body.node_list("statements"));
        result
    }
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
            comparison(&v).unwrap_or(v)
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
