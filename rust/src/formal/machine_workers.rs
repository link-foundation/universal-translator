//! Dispatch closed zero-argument workers by checked integer tag.
use super::{
    c_array_lengths::rewrite_checked,
    emitter::Result,
    machine_closures::{call, helper, result},
};
use crate::meta::{GrammarError, Node, block, name, number, same_meaning, walk};
use std::collections::HashSet;

fn invalid() -> GrammarError {
    GrammarError::new("Invalid machine worker dispatch")
}

fn dispatch(ids: &[String], read: bool) -> Node {
    let (id, tag) = if read {
        ("ut-worker-dispatch", "ut-worker-tag")
    } else {
        ("ut_worker_dispatch", "ut_worker_tag")
    };
    let mut branches = ids
        .iter()
        .enumerate()
        .map(|(i, callee)| {
            let condition = Node::new("Binary")
                .with("operator", "equal")
                .with("left", name(tag))
                .with("right", number(i as f64))
                .with("type", "boolean");
            Node::new("If")
                .with("condition", condition)
                .with("then", block(vec![result(call(callee, vec![]))]))
        })
        .collect::<Vec<_>>();
    branches.push(result(number(0.0)));
    helper(id, vec![tag.to_owned()], branches)
}

fn pure(function: &Node, untyped: bool) -> bool {
    let mut valid = (untyped || function.str("returnType") == Some("integer"))
        && function.nodes("parameters").is_empty();
    if let Some(body) = function.node("body") {
        walk(body, |item| {
            valid &= matches!(
                item.kind.as_str(),
                "Block"
                    | "Return"
                    | "Binary"
                    | "Unary"
                    | "Number"
                    | "Name"
                    | "Declaration"
                    | "Assignment"
                    | "If"
                    | "While"
                    | "Boolean"
            );
        });
    }
    valid
}

pub(crate) fn lower(program: Node) -> Result<Node> {
    let functions = program.nodes("functions");
    let mut ids = Vec::new();
    let mut invalid_worker = false;
    walk(&program, |item| {
        if item.is("ThreadStart") {
            let worker = item.nodes("arguments");
            if let [worker] = worker.as_slice()
                && worker.is("FunctionReference")
                && let Some(id) = worker.str("name")
                && functions
                    .iter()
                    .any(|f| f.str("name") == Some(id) && pure(f, false))
            {
                if !ids.iter().any(|s| s == id) {
                    ids.push(id.to_owned());
                }
            } else {
                invalid_worker = true;
            }
        }
    });
    if invalid_worker {
        return Err(GrammarError::new(
            "Machine workers need a named zero-argument integer computation",
        ));
    }
    if ids.is_empty() {
        return Ok(program);
    }
    if functions
        .iter()
        .any(|f| f.str("name") == Some("ut_worker_dispatch"))
    {
        return Err(invalid());
    }
    let lowered = rewrite_checked(&program, |item| {
        if item.is("ThreadStart") {
            let key = item.nodes("arguments")[0].str("name").ok_or_else(invalid)?;
            let index = ids.iter().position(|id| id == key).ok_or_else(invalid)?;
            item.set("arguments", vec![number(index as f64)]);
        }
        Ok(())
    })?;
    let mut functions = lowered.node_list("functions");
    functions.insert(0, dispatch(&ids, false));
    Ok(lowered.with("functions", functions))
}

pub(crate) fn read(program: Node) -> Result<Node> {
    let functions = program.nodes("functions");
    let mut workers = false;
    walk(&program, |item| workers |= item.is("ThreadStart"));
    if !workers {
        return Ok(program);
    }
    if functions.first().and_then(|f| f.str("name")) != Some("ut-worker-dispatch") {
        return Err(invalid());
    }
    let statements = functions[0]
        .node("body")
        .ok_or_else(invalid)?
        .nodes("statements");
    let (_, branches) = statements.split_last().ok_or_else(invalid)?;
    let ids = branches
        .iter()
        .map(|item| {
            item.node("then")?
                .nodes("statements")
                .first()?
                .node("value")?
                .str("callee")
                .map(str::to_owned)
        })
        .collect::<Option<Vec<_>>>()
        .ok_or_else(invalid)?;
    if ids.is_empty()
        || !same_meaning(functions[0], &dispatch(&ids, true))
        || ids.iter().any(|id| {
            !functions
                .iter()
                .skip(1)
                .any(|f| f.str("name") == Some(id.as_str()) && pure(f, true))
        })
    {
        return Err(invalid());
    }
    let mut used = HashSet::new();
    let rest = program
        .node_list("functions")
        .into_iter()
        .skip(1)
        .collect::<Vec<_>>();
    let decoded = rewrite_checked(&program.with("functions", rest), |item| {
        if item.is("Call") && item.str("callee") == Some("ut-worker-dispatch") {
            return Err(invalid());
        }
        if item.is("ThreadStart") {
            let args = item.nodes("arguments");
            let n = args
                .first()
                .filter(|v| v.is("Number"))
                .and_then(|v| v.number("value"))
                .ok_or_else(invalid)?;
            let index = n as usize;
            if index as f64 != n || index >= ids.len() {
                return Err(invalid());
            }
            used.insert(index);
            item.set(
                "arguments",
                vec![Node::new("FunctionReference").with("name", ids[index].clone())],
            );
        }
        Ok(())
    })?;
    if used.len() != ids.len() {
        return Err(invalid());
    }
    Ok(decoded)
}
