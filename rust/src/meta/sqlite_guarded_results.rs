//! Lower eager calls in a text result to ordered scalar branches.
use super::sqlite_helper::{declare, set};
use super::{Node, binary, block, name, number, rewrite, walk};

fn select_result(leaf: &Node, output: &str, input: &str) -> Option<Node> {
    let params = leaf.nodes("parameters");
    let key = params.first()?.str("name")?;
    let mut valid = true;
    let body = rewrite(leaf.node("body")?.clone(), |part| {
        if part.is("Name") {
            valid &= part.str("name") == Some(key);
            return name(input);
        }
        valid &= matches!(
            part.kind.as_str(),
            "Block" | "If" | "Number" | "Binary" | "Return" | "Unary"
        );
        part
    });
    let mut statements = body.node_list("statements");
    let fallback = statements.pop()?;
    if !valid || !fallback.is("Return") || statements.len() > 8 {
        return None;
    }
    let mut tail = set(output, fallback.node("value")?.clone());
    for guard in statements.into_iter().rev() {
        let arm = guard.node("then")?.nodes("statements");
        let [result] = arm.as_slice() else {
            return None;
        };
        if !guard.is("If") || guard.node("otherwise").is_some() || !result.is("Return") {
            return None;
        }
        let assignment = set(output, result.node("value")?.clone());
        tail = guard
            .with("then", block(vec![assignment]))
            .with("otherwise", block(vec![tail]));
    }
    Some(tail)
}

pub(super) fn guarded_results(root: &Node, leaf: &Node) -> Option<Node> {
    if leaf.nodes("parameters").len() != 1 || root.str("name")? == leaf.str("name")? {
        return None;
    }
    let mut collision = false;
    walk(root, |part| {
        collision |= ["name", "variable"]
            .iter()
            .any(|field| part.str(field).is_some_and(|key| key.starts_with("utleaf")));
    });
    let mut items = root.node("body")?.node_list("statements");
    let last = items.pop()?;
    let value = last.node("value")?;
    if collision || !last.is("Return") || !value.is("Interpolation") {
        return None;
    }
    let mut calls = 0;
    let mut parts = value.node_list("parts");
    for part in &mut parts {
        if !part.is("Call") {
            continue;
        }
        calls += 1;
        let args = part.nodes("arguments");
        if calls > 8 || part.str("callee")? != leaf.str("name")? || args.len() != 1 {
            return None;
        }
        let input = format!("utleafinput{calls}");
        let result = format!("utleafresult{calls}");
        items.push(declare(&input, args[0].clone()));
        items.push(declare(&result, number(0.0)));
        items.push(select_result(leaf, &result, &input)?);
        *part = name(&result);
    }
    let interpolation = value.clone().with("parts", parts);
    items.push(last.with("value", interpolation));
    (calls > 0).then(|| root.clone().with("body", block(items)))
}

// Check every input before reconstructing a long column by an offset,
// a periodic index, or an index into a sequence of equal-length runs.
pub(super) fn column(values: Vec<Node>, key: &str, vectors: &mut Vec<Node>) -> Option<Node> {
    let cursor = name("utcall");
    let (elements, index) = if values.len() <= 64 {
        (values, cursor)
    } else {
        let numbers = values
            .iter()
            .map(|v| v.number("value"))
            .collect::<Option<Vec<_>>>()?;
        if numbers.iter().any(|v| {
            v.fract() != 0.0
                || v.abs() > super::tree::MAX_SAFE_INTEGER
                || v.to_bits() == (-0.0_f64).to_bits()
        }) {
            return None;
        }
        if numbers
            .iter()
            .enumerate()
            .all(|(j, v)| *v == numbers[0] + j as f64)
        {
            return Some(binary("add", values[0].clone(), cursor));
        }
        if let Some(period) = (1..=64).find(|&n| {
            numbers
                .iter()
                .enumerate()
                .all(|(j, v)| *v == numbers[j % n])
        }) {
            (
                values[..period].to_vec(),
                binary("remainder", cursor, number(period as f64)),
            )
        } else {
            let run = numbers.iter().position(|v| *v != numbers[0])?;
            if run <= 1
                || numbers.len().div_ceil(run) > 64
                || !numbers
                    .iter()
                    .enumerate()
                    .all(|(j, v)| *v == numbers[j - j % run])
            {
                return None;
            }
            (
                values.into_iter().step_by(run).collect(),
                binary("divide", cursor, number(run as f64)),
            )
        }
    };
    vectors.push(
        Node::new("Declaration")
            .with("name", key)
            .with("type", "array")
            .with("mutable", false)
            .with(
                "value",
                Node::new("ArrayLiteral").with("elements", elements),
            ),
    );
    Some(
        Node::new("Index")
            .with("array", name(key))
            .with("index", index),
    )
}
