//! Scoped calls to pure integer helpers with branches or loops. Expand
//! eager expressions at the original statement, inside any enclosing guard.
use super::sqlite_helper::{declare, has_return, integer_exits, integer_function, set};
use super::sqlite_recurrence::integer_literal;
use super::sqlite_vector::ARRAY_ARITY;
use super::{Node, binary, block, name, number, rewrite, walk};
use std::collections::{BTreeMap, BTreeSet};

struct Entry<'a> {
    key: &'a str,
    target: &'a str,
    index: &'a Node,
    value: &'a Node,
}

fn entry(item: &Node) -> Option<Entry<'_>> {
    let test = item.node("condition")?;
    let arm = item.node("then")?.nodes("statements");
    let [put] = arm.as_slice() else { return None };
    let key = test.node("left")?;
    let index = test.node("right")?;
    let value = put.node("value")?;
    if !item.is("If")
        || item.node("otherwise").is_some()
        || !test.is("Binary")
        || test.str("operator")? != "equal"
        || !key.is("Name")
        || !put.is("Assignment")
        || put.str("operator")? != "="
        || put.str("name")? == key.str("name")?
    {
        return None;
    }
    integer_literal(index)?;
    integer_literal(value)?;
    Some(Entry {
        key: key.str("name")?,
        target: put.str("name")?,
        index,
        value,
    })
}

fn column(header: &mut Vec<Node>, cursor: &str, elements: Vec<Node>) -> Node {
    let key = format!("utcalltable{}", header.len());
    header.push(
        Node::new("Declaration")
            .with("name", key.as_str())
            .with("type", "array")
            .with("mutable", false)
            .with(
                "value",
                Node::new("ArrayLiteral").with("elements", elements),
            ),
    );
    Node::new("Index")
        .with("array", name(key))
        .with("index", name(cursor))
}

// Index dense zero-based keys directly. Scan other keys in source order
// so the last matching write wins. Missing keys keep the original default.
fn compact(body: Node, header: &mut Vec<Node>) -> Node {
    if !body.is("Block") {
        return body;
    }
    let items = body.nodes("statements");
    let mut out = Vec::new();
    let mut pos = 0;
    while pos < items.len() {
        let Some(first) = entry(items[pos]) else {
            out.push(items[pos].clone());
            pos += 1;
            continue;
        };
        let rows: Vec<_> = items[pos..]
            .iter()
            .take(ARRAY_ARITY)
            .map_while(|s| entry(s))
            .take_while(|row| row.key == first.key && row.target == first.target)
            .collect();
        if rows.len() < 5 {
            out.push(items[pos].clone());
            pos += 1;
            continue;
        }
        pos += rows.len();
        if rows
            .iter()
            .enumerate()
            .all(|(i, row)| integer_literal(row.index) == Some(i as f64))
        {
            let condition = binary(
                "and",
                binary("greaterOrEqual", name(first.key), number(0.0)),
                binary("less", name(first.key), number(rows.len() as f64)),
            );
            let values = column(
                header,
                first.key,
                rows.iter().map(|r| r.value.clone()).collect(),
            );
            out.push(
                Node::new("If")
                    .with("condition", condition)
                    .with("then", block(vec![set(first.target, values)])),
            );
            continue;
        }
        let cursor = format!("utcallscan{}", header.len());
        let keys = column(
            header,
            &cursor,
            rows.iter().map(|r| r.index.clone()).collect(),
        );
        let values = column(
            header,
            &cursor,
            rows.iter().map(|r| r.value.clone()).collect(),
        );
        let arm = Node::new("If")
            .with("condition", binary("equal", name(first.key), keys))
            .with("then", block(vec![set(first.target, values)]));
        out.push(
            Node::new("CountingLoop")
                .with("variable", cursor)
                .with("start", number(0.0))
                .with("end", number(rows.len() as f64))
                .with("body", block(vec![arm])),
        );
    }
    body.with("statements", out)
}

struct Helper {
    params: Vec<String>,
    body: Vec<Node>,
    result: Node,
}

impl Helper {
    // Guard all statements after an early return, including the final value.
    fn returning(&self, key: &str) -> Option<Vec<Node>> {
        let mut suffix = vec![set(key, self.result.clone())];
        for item in self.body.iter().rev() {
            if item.is("If")
                && item.node("otherwise").is_none()
                && let Some(arm) = item.node("then")
                && let [single] = arm.nodes("statements").as_slice()
                && single.is("Return")
                && let Some(value) = single.node("value")
            {
                suffix.reverse();
                suffix = vec![
                    item.clone()
                        .with("then", block(vec![set(key, value.clone())]))
                        .with("otherwise", block(suffix)),
                ];
            } else {
                suffix.push(item.clone());
            }
        }
        suffix.reverse();
        if suffix.iter().any(has_return) {
            integer_exits(suffix, key)
        } else {
            Some(suffix)
        }
    }
}

fn prepare(function: &Node, index: usize, header: &mut Vec<Node>) -> Option<Helper> {
    integer_function(function, false)?;
    let prefix = format!("utcall{index}x");
    let mut constants = BTreeSet::new();
    let mut size = 0;
    let body = function.node("body")?;
    walk(body, |part| {
        size += 1;
        if part.is("Declaration") && part.flag("mutable") != Some(true) {
            constants.insert(part.str("name").unwrap_or_default().to_owned());
        }
    });
    if size > 1024 {
        return None;
    }
    let mut valid = true;
    // Qualify every reference, including writes. The flow compiler then
    // rejects free names even if the caller has a binding of the same name.
    let scoped = rewrite(body.clone(), |part| {
        valid &= match part.kind.as_str() {
            "Print" | "LoopControl" | "IndexAssignment" => false,
            "Assignment" => !constants.contains(part.str("name").unwrap_or_default()),
            "Declaration" => part.str("type") == Some("integer"),
            _ => true,
        };
        let field = if part.is("CountingLoop") {
            "variable"
        } else {
            "name"
        };
        if let Some(key) = part.str(field) {
            let key = format!("{prefix}{key}");
            return part.with(field, key);
        }
        compact(part, header)
    });
    let mut body = scoped.node_list("statements");
    let last = body.pop()?;
    if !valid || !last.is("Return") {
        return None;
    }
    let params = function
        .nodes("parameters")
        .iter()
        .map(|p| {
            if !p.nodes("annotations").is_empty() {
                return None;
            }
            Some(format!("{prefix}{}", p.str("name")?))
        })
        .collect::<Option<_>>()?;
    Some(Helper {
        params,
        body,
        result: last.node("value")?.clone(),
    })
}

#[derive(Default)]
struct Calls {
    header: Vec<Node>,
    helpers: BTreeMap<String, Helper>,
    active: BTreeSet<String>,
    used: BTreeSet<String>,
    count: usize,
}
impl Calls {
    fn invoke(&mut self, call: &Node, out: &mut Vec<Node>) -> Option<Node> {
        let id = call.str("callee")?;
        let helper = self.helpers.get(id)?;
        let args = call.nodes("arguments");
        self.count += 1;
        if self.count > 16
            || self.active.len() >= 4
            || !self.active.insert(id.to_owned())
            || args.len() != helper.params.len()
        {
            return None;
        }
        self.used.insert(id.to_owned());
        let key = format!("utcallresult{}", self.count);
        self.header.push(declare(&key, number(0.0)));
        let mut frame: Vec<_> = helper
            .params
            .iter()
            .zip(args)
            .map(|(p, arg)| declare(p, arg.clone()))
            .collect();
        frame.extend(helper.returning(&key)?);
        let body = self.expand(block(frame))?;
        self.active.remove(id);
        out.push(
            Node::new("If")
                .with("condition", Node::new("Boolean").with("value", true))
                .with("then", body),
        );
        Some(name(key))
    }

    fn statements(&mut self, body: &Node) -> Option<Vec<Node>> {
        let mut out = Vec::new();
        for item in body.nodes("statements") {
            let before = out.len();
            let field = match item.kind.as_str() {
                "Declaration" | "Assignment" | "Print" => "value",
                "If" | "While" => "condition",
                _ => {
                    out.push(item.clone());
                    continue;
                }
            };
            let mut valid = true;
            let value = rewrite(item.node(field)?.clone(), |term| {
                if matches!(term.str("operator"), Some("and" | "or"))
                    && let Some(right) = term.node("right")
                {
                    walk(right, |part| {
                        valid &= !part
                            .str("name")
                            .is_some_and(|id| id.starts_with("utcallresult"));
                    });
                }
                if valid && term.is("Call") {
                    if let Some(replacement) = self.invoke(&term, &mut out) {
                        return replacement;
                    }
                    valid = false;
                }
                term
            });
            if !valid {
                return None;
            }
            if item.is("While") && out.len() > before {
                // Both a normal back edge and a continue must repeat
                // the argument evaluations before testing the result.
                if item.node("otherwise").is_some() {
                    return None;
                }
                let mut body = out.split_off(before);
                body.push(
                    Node::new("If")
                        .with("condition", value)
                        .with("then", item.node("body")?.clone())
                        .with(
                            "otherwise",
                            block(vec![Node::new("LoopControl").with("action", "break")]),
                        ),
                );
                out.push(
                    item.clone()
                        .with("condition", Node::new("Boolean").with("value", true))
                        .with("body", block(body)),
                );
            } else {
                out.push(item.clone().with(field, value));
            }
        }
        Some(out)
    }

    fn expand(&mut self, body: Node) -> Option<Node> {
        let mut valid = true;
        let expanded = rewrite(body, |part| {
            if valid && part.is("Block") {
                if let Some(items) = self.statements(&part) {
                    return part.with("statements", items);
                }
                valid = false;
            }
            part
        });
        valid.then_some(expanded)
    }
}

pub(super) fn inline(program: &Node) -> Option<Vec<Node>> {
    let functions = program.nodes("functions");
    let main = program.node("main")?;
    if functions.len() > 16
        || !main.nodes("parameters").is_empty()
        || ["definitions", "imports", "mainParameters"]
            .iter()
            .any(|field| !program.nodes(field).is_empty())
        || !functions.iter().any(|f| {
            f.node("body").is_some_and(|b| {
                b.nodes("statements")
                    .iter()
                    .any(|s| matches!(s.kind.as_str(), "If" | "While" | "CountingLoop"))
            })
        })
        || super::sqlite_recurrence::plans(program).is_some()
    {
        return None;
    }
    let mut collision = false;
    walk(main, |part| {
        collision |= ["name", "variable"]
            .iter()
            .any(|field| part.str(field).is_some_and(|s| s.starts_with("utcall")));
    });
    if collision {
        return None;
    }
    let mut calls = Calls::default();
    for (index, function) in functions.iter().enumerate() {
        let helper = prepare(function, index, &mut calls.header)?;
        if calls
            .helpers
            .insert(function.str("name")?.to_owned(), helper)
            .is_some()
        {
            return None;
        }
    }
    let prepared = rewrite(main.clone(), |part| compact(part, &mut calls.header));
    let expanded = calls.expand(prepared)?;
    if calls.used.len() != functions.len() {
        return None;
    }
    let mut items = calls.header;
    items.extend(expanded.node_list("statements"));
    let result = program
        .clone()
        .with("functions", Vec::<Node>::new())
        .with("main", main.clone().with("statements", items.clone()));
    super::sqlite_flow::plan(&result)?;
    Some(items)
}
