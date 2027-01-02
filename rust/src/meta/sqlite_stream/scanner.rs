//! Inline eager integer readers with independent state for every call site.
use super::{Node, Step, read};
use crate::meta::sqlite_helper::{declare, set};
use crate::meta::{Value, binary, block, name, number, rewrite, walk};
use std::collections::BTreeMap;

fn lower(items: &[&Node], result: &str, live: &str) -> Option<Vec<Node>> {
    let mut body = Vec::new();
    for (i, item) in items.iter().copied().enumerate() {
        let rest = &items[i + 1..];
        if item.is("Return") && rest.is_empty() {
            body.push(set(result, item.node("value")?.clone()));
            body.push(set(live, number(0.0)));
            continue;
        }
        if item.is("If") && item.node("otherwise").is_none() {
            let arm = item.node("then")?.nodes("statements");
            if arm.last().is_some_and(|s| s.is("Return")) {
                let mut test = item.clone().with("then", block(lower(&arm, result, live)?));
                if !rest.is_empty() {
                    test.set("otherwise", block(lower(rest, result, live)?));
                }
                body.push(test);
                break;
            }
        }
        // After the first match the remaining bounded iterations are no-ops.
        if item.is("CountingLoop")
            && let [fallback] = rest
            && fallback.is("Return")
            && fallback.node("value")?.is("Number")
        {
            let start = item.node("start")?;
            let end = item.node("end")?;
            if start.is("Number")
                && end.is("Number")
                && end.number("value")? - start.number("value")? <= 256.0
            {
                body.push(set(result, fallback.node("value")?.clone()));
                let guard = Node::new("If")
                    .with("condition", binary("equal", name(live), number(1.0)))
                    .with(
                        "then",
                        block(lower(
                            &item.node("body")?.nodes("statements"),
                            result,
                            live,
                        )?),
                    );
                body.push(item.clone().with("body", block(vec![guard])));
                break;
            }
        }
        body.push(item.clone());
    }
    Some(body)
}

fn expand(item: &Node, function: &Node, calls: &mut usize) -> Option<Vec<Node>> {
    let call = item.node("value")?;
    if !matches!(item.kind.as_str(), "Declaration" | "Assignment")
        || !call.is("Call")
        || call.str("callee")? != function.str("name")?
        || !call.nodes("arguments").is_empty()
        || *calls >= 8
    {
        return None;
    }
    let prefix = format!("utscan{}", *calls);
    *calls += 1;
    let result = format!("{prefix}result");
    let live = format!("{prefix}live");
    let body = rewrite(function.node("body")?.clone(), |mut v| {
        for key in ["name", "variable"] {
            if let Some(value) = v.str(key) {
                v.set(key, format!("{prefix}x{value}"));
            }
        }
        v
    });
    let mut rows = vec![declare(&result, number(0.0)), declare(&live, number(1.0))];
    rows.extend(lower(&body.nodes("statements"), &result, &live)?);
    rows.push(item.clone().with("value", name(&result)));
    Some(rows)
}

pub(crate) fn inline(program: &Node) -> Option<Node> {
    let functions = program.nodes("functions");
    let [function] = functions.as_slice() else {
        return None;
    };
    let body = function.node("body")?;
    if !function.is("Function")
        || function.str("returnType")? != "integer"
        || !function.nodes("parameters").is_empty()
        || function
            .get("comments")
            .and_then(Value::as_list)
            .is_some_and(|v| !v.is_empty())
        || !function.fields.keys().all(|field| {
            matches!(
                field.as_str(),
                "name" | "parameters" | "returnType" | "body" | "comments" | "blankAfter"
            )
        })
        || !body.nodes("statements").last()?.is("Return")
    {
        return None;
    }
    let mut blocked = false;
    let mut reads = false;
    walk(program, |p| {
        blocked |= ["name", "variable"]
            .iter()
            .any(|key| p.str(key).is_some_and(|s| s.starts_with("utscan")))
    });
    let mut returns = 0;
    walk(body, |p| {
        reads |= p.is("ReadCharacter");
        if p.is("Return") {
            returns += 1;
        }
    });
    if blocked || !reads || returns > 16 {
        return None;
    }
    let mut calls = 0;
    let main = rewrite(program.node("main")?.clone(), |p| {
        if !p.is("Block") {
            return p;
        }
        block(
            p.nodes("statements")
                .into_iter()
                .flat_map(|item| {
                    expand(item, function, &mut calls).unwrap_or_else(|| vec![item.clone()])
                })
                .collect(),
        )
    });
    let next = program
        .clone()
        .with("functions", Vec::<Node>::new())
        .with("main", main);
    (calls > 0).then_some(())?;
    super::plan(&next)?;
    Some(next)
}

pub(super) fn line_scan(guard: &Node, body: &[&Node]) -> Option<()> {
    if guard.str("operator")? != "notEqual" || !guard.node("left")?.is("TextCompare") {
        return None;
    }
    let args = guard.node("left")?.nodes("arguments");
    let [line, stop] = args.as_slice() else {
        return None;
    };
    let last = body.last()?;
    (line.is_name(last.str("name")?)
        && stop.is("Text")
        && stop.str("value")?.is_empty()
        && guard.node("right")?.is_number(0.0)
        && last.is("Assignment")
        && read(last.node("value")?))
    .then_some(())
}

#[derive(Clone, PartialEq)]
enum Known {
    Number(f64),
    Text(String),
    Bool(bool),
}
type State = BTreeMap<String, Known>;
fn known(expr: &Node, state: &State) -> Option<Known> {
    use Known::{Bool, Number, Text};
    match expr.kind.as_str() {
        "ReadCharacter" => Some(Text(String::new())),
        "Number" => Some(Number(expr.number("value")?)),
        "Text" => Some(Text(expr.str("value")?.to_owned())),
        "Name" => state.get(expr.str("name")?).cloned(),
        "TextCompare" => {
            let args = expr.nodes("arguments");
            let [a, b] = args.as_slice() else { return None };
            let (Text(a), Text(b)) = (known(a, state)?, known(b, state)?) else {
                return None;
            };
            if a == b {
                Some(Number(0.0))
            } else if a.is_empty() {
                Some(Number(-1.0))
            } else if b.is_empty() {
                Some(Number(1.0))
            } else {
                None
            }
        }
        "Binary" => {
            let a = known(expr.node("left")?, state);
            let b = known(expr.node("right")?, state);
            let op = expr.str("operator")?;
            if op == "and" && (a == Some(Bool(false)) || b == Some(Bool(false))) {
                return Some(Bool(false));
            }
            if op == "or" && (a == Some(Bool(true)) || b == Some(Bool(true))) {
                return Some(Bool(true));
            }
            Some(Bool(match (op, a?, b?) {
                ("equal", a, b) => a == b,
                ("notEqual", a, b) => a != b,
                ("less", Number(a), Number(b)) => a < b,
                ("greater", Number(a), Number(b)) => a > b,
                ("lessOrEqual", Number(a), Number(b)) => a <= b,
                ("greaterOrEqual", Number(a), Number(b)) => a >= b,
                ("and", Bool(a), Bool(b)) => a && b,
                ("or", Bool(a), Bool(b)) => a || b,
                _ => return None,
            }))
        }
        _ => None,
    }
}

// Start with unknown columns, follow both successors of unknown conditions,
// and reject any path that could continue the loop on empty input.
pub(super) fn character_exit(steps: &[Step], start: usize) -> Option<()> {
    if !steps[start..]
        .iter()
        .any(|s| s.value.as_ref().is_some_and(|v| v.is("ReadCharacter")))
    {
        return None;
    }
    let mut pending = vec![(start + 1, State::new())];
    let mut budget = 1024usize;
    while let Some((i, mut state)) = pending.pop() {
        budget = budget.checked_sub(1)?;
        if i <= start {
            return None;
        }
        if i == steps.len() {
            if known(steps[start].guard.as_ref()?, &state) != Some(Known::Bool(false)) {
                return None;
            }
            continue;
        }
        let step = steps.get(i)?;
        if let Some(test) = &step.guard {
            let choice = known(test, &state);
            if choice != Some(Known::Bool(false)) {
                pending.push((i + 1, state.clone()));
            }
            if choice == Some(Known::Bool(true)) {
                continue;
            }
        } else if let Some(key) = &step.key {
            if let Some(value) = step.value.as_ref().and_then(|v| known(v, &state)) {
                state.insert(key.clone(), value);
            } else {
                state.remove(key);
            }
        }
        pending.push((step.next, state));
    }
    Some(())
}
