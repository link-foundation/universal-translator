//! Ranges in closed text inputs are immutable views into scalar tables.
use super::{
    Node, Source, Tables, assign, at, binary, branch, counted, declare, jump, name, number,
    rewrite, text_value, walk,
};

// Store slices of one immutable argument as pairs of scalar offsets. The
// default (0, 0) is the empty string. Snapshot both ends at each write.
pub(super) fn buffer(body: &Node, params: &[&Node]) -> Option<Node> {
    let array = body.nodes("statements").into_iter().find(|item| {
        item.is("Declaration")
            && item.str("type") == Some("array<text>")
            && item.node("value").is_some_and(|v| {
                v.is("NewArray") && v.node("fill").and_then(text_value) == Some("")
            })
    })?;
    let key = array.str("name")?;
    let mut writes = Vec::new();
    walk(body, |item| {
        if item.is("IndexAssignment") && item.str("name") == Some(key) {
            writes.push(item.clone());
        }
    });
    let [write] = writes.as_slice() else {
        return None;
    };
    let slice = write.node("value")?;
    let [input, start, end]: [&Node; 3] = slice.nodes("arguments").try_into().ok()?;
    let slot = input.str("name")?;
    let simple = |v: &Node| v.is("Name") || v.is("Number");
    if !slice.is("TextSlice")
        || !simple(write.node("index")?)
        || !input.is("Name")
        || !params
            .iter()
            .any(|p| p.str("name") == Some(slot) && p.str("type") == Some("text"))
    {
        return None;
    }
    let size = Node::new("TextLength")
        .with("arguments", vec![input.clone()])
        .with("type", "integer");
    let updated = rewrite(body.clone(), |v| {
        if v.is("Index")
            && v.node("array")
                .is_some_and(|a| a.is("Name") && a.str("name") == Some(key))
            && let Some(index) = v.node("index").filter(|i| simple(i))
        {
            return Node::new("TextSlice")
                .with(
                    "arguments",
                    vec![
                        input.clone(),
                        at("utslicestarts", index.clone()),
                        at("utsliceends", index.clone()),
                    ],
                )
                .with("type", "text");
        }
        if !v.is("Block") {
            return v;
        }
        let mut statements = Vec::new();
        for item in v.nodes("statements") {
            if item.str("name") == Some(key)
                && item.is("Declaration")
                && let Some(value) = item.node("value")
            {
                for id in ["utslicestarts", "utsliceends"] {
                    statements.push(
                        item.clone().with("name", id).with("type", "array").with(
                            "value",
                            value
                                .clone()
                                .with("type", "array")
                                .with("fill", number(0.0)),
                        ),
                    );
                }
            } else if item.str("name") == Some(key) && item.is("IndexAssignment") {
                let (lo, hi) = snapshot(start, end, &size, "utslicewrite", &mut statements);
                for (id, bound) in [("utslicestarts", lo), ("utsliceends", hi)] {
                    statements.push(
                        item.clone()
                            .with("name", id)
                            .with("type", "integer")
                            .with("value", bound),
                    );
                }
            } else {
                statements.push(item.clone());
            }
        }
        v.with("statements", statements)
    });
    let mut valid = true;
    walk(&updated, |v| valid &= v.str("name") != Some(key));
    valid.then_some(updated)
}

impl Tables {
    pub(super) fn capture(&mut self, item: &Node, statements: &mut Vec<Node>) -> Option<()> {
        if item.flag("mutable") == Some(true) {
            return None;
        }
        // A word cursor reuses its storage on the next pass. Materialize
        // a saved slice before the next iteration can overwrite it.
        if !self.word_setup.is_empty() {
            if self.predicate {
                return None;
            }
            let part = self.unpack(item.node("value")?, None, statements)?;
            statements.push(item.clone().with("value", super::format(vec![part])));
            return Some(());
        }
        let prefix = format!("utinputspan{}", self.inputs.len() + self.plain.len());
        let view = self.slice_range(item.node("value")?, &prefix, statements, false)?;
        self.inputs.insert(item.str("name")?.to_owned(), view);
        Some(())
    }

    // Snapshot both endpoints before later statements can change the bounds.
    fn slice_range(
        &self,
        slice: &Node,
        prefix: &str,
        statements: &mut Vec<Node>,
        immediate: bool,
    ) -> Option<Source> {
        let [input, start, end]: [&Node; 3] = slice.nodes("arguments").try_into().ok()?;
        // A comparison finishes before another write can change the slot.
        // Captured slices must continue to borrow immutable storage only.
        let local;
        let data = if immediate
            && let Some(key) = input.str("name")
            && self.indexed.iter().any(|k| k == key)
        {
            let length = self.lengths.get(key)?;
            local = Source {
                slot: format!("{length}slot"),
                size: name(length),
                bounds: None,
            };
            &local
        } else {
            self.source(input)?
        };
        if data.bounds.is_some() {
            return None;
        }
        let (lo, hi) = snapshot(start, end, &data.size, prefix, statements);
        Some(Source {
            slot: data.slot.clone(),
            size: binary("subtract", hi.clone(), lo.clone()),
            bounds: Some((lo, hi)),
        })
    }
}

fn snapshot(
    start: &Node,
    end: &Node,
    size: &Node,
    prefix: &str,
    statements: &mut Vec<Node>,
) -> (Node, Node) {
    let lo = format!("{prefix}lo");
    let hi = format!("{prefix}hi");
    statements.push(declare(&lo, "integer", start.clone()).with("mutable", true));
    statements.push(branch(
        binary("less", name(&lo), number(0.0)),
        vec![assign(&lo, number(0.0))],
        None,
    ));
    statements.push(declare(&hi, "integer", end.clone()).with("mutable", true));
    statements.push(branch(
        binary("greater", name(&hi), size.clone()),
        vec![assign(&hi, size.clone())],
        None,
    ));
    statements.push(branch(
        binary("less", name(&hi), name(&lo)),
        vec![assign(&hi, name(&lo))],
        None,
    ));
    (name(lo), name(hi))
}

impl Tables {
    pub(super) fn condition(&mut self, test: &Node, statements: &mut Vec<Node>) -> Option<Node> {
        if test.is("Binary") && matches!(test.str("operator")?, "and" | "or") {
            if total_guard(test) {
                return Some(test.clone());
            }
            // Do not evaluate a guarded index until the left operand allows it.
            let left = self.condition(test.node("left")?, statements)?;
            let key = format!("utinputguard{}", self.comparisons);
            self.comparisons += 1;
            let mut right = Vec::new();
            let value = self.condition(test.node("right")?, &mut right)?;
            let yes = vec![assign(&key, number(1.0))];
            right.push(branch(value, yes.clone(), None));
            statements.push(declare(&key, "integer", number(0.0)).with("mutable", true));
            statements.push(if test.str("operator")? == "and" {
                branch(left, right, None)
            } else {
                branch(left, yes, Some(right))
            });
            return Some(binary("equal", name(key), number(1.0)));
        }
        if !test.is("Binary") || !test.node("left")?.is("TextCompare") {
            return Some(test.clone());
        }
        let [slice, word]: [&Node; 2] = test.node("left")?.nodes("arguments").try_into().ok()?;
        if !slice.is("TextSlice") || !(word.is("Name") || word.is("Text")) {
            return None;
        }
        let prefix = format!("utinputcmp{}", self.comparisons);
        self.comparisons += 1;
        let data = self.slice_range(slice, &prefix, statements, true)?;
        let (lo, _) = data.bounds?;
        let other = self.source(word)?;
        let i = format!("{prefix}i");
        let offset = other.bounds.as_ref().map_or_else(
            || name(&i),
            |(start, _)| binary("add", start.clone(), name(&i)),
        );
        statements.push(declare(&prefix, "integer", number(1.0)).with("mutable", true));
        let mismatch = binary(
            "notEqual",
            at(&data.slot, binary("add", lo, name(&i))),
            at(&other.slot, offset),
        );
        let stop = branch(mismatch, vec![assign(&prefix, number(1.0)), jump(1)], None);
        let scan = counted(&i, number(0.0), other.size.clone(), vec![stop]);
        statements.push(branch(
            binary("equal", data.size, other.size.clone()),
            vec![assign(&prefix, number(0.0)), scan],
            None,
        ));
        Some(binary(test.str("operator")?, name(prefix), number(0.0)))
    }
}

// Only combine total integer predicates. In particular an index or a
// variable divisor must stay behind the earlier guard.
fn total_guard(test: &Node) -> bool {
    if test.is("Name") || test.is("Number") {
        return true;
    }
    let (Some(left), Some(right)) = (test.node("left"), test.node("right")) else {
        return false;
    };
    test.is("Binary")
        && match test.str("operator") {
            Some("remainder") => {
                right.is("Number")
                    && right.number("value").is_some_and(|n| n > 0.0)
                    && total_guard(left)
            }
            Some(
                "equal" | "notEqual" | "less" | "lessOrEqual" | "greater" | "greaterOrEqual"
                | "and" | "or",
            ) => total_guard(left) && total_guard(right),
            _ => false,
        }
}

// Store dictionary entries as scalar spans. Both endpoint arrays have
// exactly the original length so out-of-range indices cannot alias a word.
pub(super) fn dictionary(body: &Node, vectors: &mut Vec<Node>) -> Option<Node> {
    let position = body.nodes("statements").iter().position(|v| {
        v.is("Declaration")
            && v.str("type") == Some("array<text>")
            && v.flag("mutable") != Some(true)
            && v.node("value").is_some_and(|value| {
                let entries = value.nodes("elements");
                value.is("ArrayLiteral")
                    && (1..=64).contains(&entries.len())
                    && entries.iter().all(|entry| entry.is("Text"))
            })
    })?;
    let mut items = body.node_list("statements");
    let dict = items.remove(position);
    let key = dict.str("name")?;
    let mut contents = String::new();
    let mut positions = vec![number(0.0)];
    let mut offset = 0;
    for word in dict.node("value")?.nodes("elements") {
        let value = text_value(word)?;
        contents.push_str(value);
        offset += value.chars().count();
        positions.push(number(offset as f64));
    }
    if contents.encode_utf16().count() > 128 || !super::writes_unescaped(&contents) {
        return None;
    }
    let bounds = ["utinputdictlo", "utinputdicthi"];
    let mut used = false;
    let candidate = rewrite(super::block(items), |v| {
        if !v.is("TextCompare") {
            return v;
        }
        let mut args = v.node_list("arguments");
        for term in &mut args {
            if term.is("Index")
                && term
                    .node("array")
                    .is_some_and(|a| a.is("Name") && a.str("name") == Some(key))
                && let Some(index) = term.node("index")
            {
                let mut parts = vec![super::text(&contents)];
                parts.extend(bounds.map(|id| at(id, index.clone())));
                *term = Node::new("TextSlice")
                    .with("arguments", parts)
                    .with("type", "text");
                used = true;
            }
        }
        v.with("arguments", args)
    });
    // Any mutation, alias or other use needs the original representation.
    walk(&candidate, |v| used &= v.str("name") != Some(key));
    if !used {
        return None;
    }
    vectors.push(super::vector(
        bounds[0],
        "array",
        positions[..positions.len() - 1].to_vec(),
    ));
    vectors.push(super::vector(bounds[1], "array", positions[1..].to_vec()));
    Some(candidate)
}
