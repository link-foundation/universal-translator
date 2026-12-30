//! A closure is a map handle. The tag selects a direct call and numbered
//! fields retain the captured words, including handles of other closures.
use super::{c_array_lengths::rewrite_checked, c_closures, emitter::Result};
use crate::meta::{GrammarError, Node, block, name, number, rewrite, same_meaning, text, walk};
use std::collections::{HashMap, HashSet};

const ENV: &str = "ut_fn_env";
const ARG: &str = "ut_fn_arg";
const HANDLE: &str = "source:ut_fn";

fn make(index: usize) -> String {
    format!("ut_fn_make{index}")
}

fn evaluator(id: &str) -> bool {
    id.strip_prefix("ut_fn_eval")
        .is_some_and(|d| !d.is_empty() && d.bytes().all(|b| b.is_ascii_digit()))
}

pub(super) fn call(id: &str, args: Vec<Node>) -> Node {
    Node::new("Call")
        .with("callee", id)
        .with("arguments", args)
        .with("type", "integer")
}

pub(super) fn result(value: Node) -> Node {
    Node::new("Return").with("value", value)
}

pub(super) fn helper(id: &str, params: Vec<String>, statements: Vec<Node>) -> Node {
    let parameters = params
        .into_iter()
        .map(|p| {
            Node::new("Parameter")
                .with("name", p)
                .with("type", "integer")
        })
        .collect::<Vec<_>>();
    Node::new("Function")
        .with("name", id)
        .with("parameters", parameters)
        .with("body", block(statements))
        .with("returnType", "integer")
        .with("comments", Vec::<String>::new())
}

pub(super) fn map(op: &str, args: Vec<Node>, ty: &str) -> Node {
    Node::new("CollectionCall")
        .with("operation", op)
        .with("arguments", args)
        .with("type", ty)
}

fn field(key: &str) -> Vec<Node> {
    vec![
        name(ENV).with("type", "map"),
        text(key).with("type", "text"),
    ]
}

fn get(key: &str) -> Node {
    map("map-get", field(key), "integer")
}

fn set(key: &str, value: Node, ty: &str) -> Node {
    let mut args = field(key);
    args.push(value.with("type", ty));
    Node::new("Evaluate").with("expression", map("map-set", args, "nothing"))
}

fn constructor(index: usize, count: usize, types: &[&str], handle: &str) -> Node {
    let params = (0..count)
        .map(|i| format!("ut_fn_slot{i}"))
        .collect::<Vec<_>>();
    let mut statements = vec![
        Node::new("Declaration")
            .with("name", ENV)
            .with("type", "map")
            .with("value", map("map-create", vec![], "map"))
            .with("mutable", false),
        set("tag", number(index as f64), "integer"),
    ];
    statements.extend(params.iter().enumerate().map(|(i, p)| {
        set(
            &i.to_string(),
            name(p),
            types.get(i).copied().unwrap_or("integer"),
        )
    }));
    statements.push(result(name(ENV)));
    let function = helper(&make(index), params, statements).with("returnType", handle);
    let mut args = function.node_list("parameters");
    for (arg, ty) in args.iter_mut().zip(types) {
        arg.set("type", *ty);
    }
    function.with("parameters", args)
}

fn dispatch(ids: &[String], unary: &HashSet<&str>, handle: &str) -> Node {
    let mut branches = Vec::new();
    for (i, id) in ids.iter().enumerate() {
        let args = if evaluator(id) && !unary.contains(id.as_str()) {
            vec![name(ENV), name(ARG)]
        } else {
            vec![name(ARG)]
        };
        let condition = Node::new("Binary")
            .with("operator", "equal")
            .with("left", get("tag"))
            .with("right", number(i as f64))
            .with("type", "boolean");
        branches.push(
            Node::new("If")
                .with("condition", condition)
                .with("then", block(vec![result(call(id, args))])),
        );
    }
    branches.push(result(number(0.0)));
    let function = helper(
        "ut_fn_apply",
        vec![ENV.to_owned(), ARG.to_owned()],
        branches,
    );
    let mut args = function.node_list("parameters");
    args[0].set("type", handle);
    function.with("parameters", args)
}

fn erase(mut item: Node, indices: &HashMap<&str, usize>, handle: &str) -> Node {
    if item.is("Call") {
        let args = item.nodes("arguments");
        match item.str("callee") {
            Some("ut_fn_value" | "ut_fn_at") => {
                let ty = if item.str("callee") == Some("ut_fn_at") {
                    handle
                } else {
                    "integer"
                };
                return get(&args[1].number("value").expect("capture index").to_string())
                    .with("type", ty);
            }
            Some("ut_fn_box") => return args[0].clone(),
            Some("ut_fn_named" | "ut_fn_bind") => {
                let i = indices[args[0].str("name").expect("closure function")];
                return call(&make(i), args.into_iter().skip(2).cloned().collect())
                    .with("type", handle);
            }
            _ => {}
        }
    }
    for key in ["type", "returnType"] {
        if item.str(key) == Some(HANDLE) {
            item.set(key, handle);
        }
    }
    item
}

pub(crate) fn lower(program: Node) -> Node {
    lower_with(program, "integer", false)
}
fn lower_with(program: Node, handle: &str, omit_empty: bool) -> Node {
    let mut lowered = c_closures::lower(program, "machine");
    if lowered.remove("subprogramClosures").is_none() {
        return lowered;
    }
    let mut slots = HashMap::new();
    walk(&lowered, |item| {
        if item.is("Call") && matches!(item.str("callee"), Some("ut_fn_bind" | "ut_fn_named")) {
            let args = item.nodes("arguments");
            slots.insert(
                args[0].str("name").expect("closure function").to_owned(),
                args.iter()
                    .skip(2)
                    .map(|arg| {
                        if arg.str("callee") == Some("ut_fn_box") {
                            "integer"
                        } else {
                            handle
                        }
                    })
                    .collect::<Vec<_>>(),
            );
        }
    });
    let ids = lowered
        .nodes("functions")
        .into_iter()
        .filter_map(|f| f.str("name"))
        .filter(|id| slots.contains_key(*id))
        .map(str::to_owned)
        .collect::<Vec<_>>();
    let indices = ids
        .iter()
        .enumerate()
        .map(|(i, id)| (id.as_str(), i))
        .collect();
    let rewritten = rewrite(lowered, |item| erase(item, &indices, handle));
    // Fortran diagnoses unused dummy arguments, even in internal functions.
    let unary: HashSet<_> = ids
        .iter()
        .filter(|id| omit_empty && evaluator(id) && slots[*id].is_empty())
        .map(String::as_str)
        .collect();
    let mut functions = vec![dispatch(&ids, &unary, handle)];
    functions.extend(
        ids.iter()
            .enumerate()
            .map(|(i, id)| constructor(i, slots[id].len(), &slots[id], handle)),
    );
    for mut function in rewritten.node_list("functions") {
        if function.str("name").is_some_and(|id| unary.contains(id)) {
            let mut parameters = function.node_list("parameters");
            parameters.remove(0);
            function.set("parameters", parameters);
        }
        functions.push(function);
    }
    rewritten.with("functions", functions)
}

fn invalid() -> GrammarError {
    GrammarError::new("Invalid machine closure environment")
}

fn normalize(mut item: Node) -> Node {
    for key in ["name", "callee"] {
        if let Some(id) = item.str(key).filter(|id| id.starts_with("ut-fn-")) {
            item.set(key, id.replace('-', "_"));
        }
    }
    item
}

fn restore_slot(item: &mut Node) -> Result<()> {
    if item.is("CollectionCall")
        && item
            .nodes("arguments")
            .first()
            .is_some_and(|v| v.is_name(ENV))
    {
        let args = item.nodes("arguments");
        let key = args
            .get(1)
            .and_then(|v| v.str("value"))
            .ok_or_else(invalid)?;
        let index = key.parse::<usize>().map_err(|_| invalid())?;
        if index.to_string() != key || !same_meaning(item, &get(key)) {
            return Err(invalid());
        }
        *item = call("ut_fn_value", vec![name(ENV), number(index as f64)]);
    }
    Ok(())
}

fn restore(item: &mut Node, constructors: &HashMap<String, (&str, usize)>) -> Result<()> {
    if item.is("Function") {
        let mut params = item.node_list("parameters");
        if evaluator(item.str("name").ok_or_else(invalid)?) {
            if params.len() == 1 {
                params.insert(0, Node::new("Parameter").with("name", ENV));
            }
            params.first_mut().ok_or_else(invalid)?.set("type", HANDLE);
        } else {
            // Infer which machine words were callable parameters and results.
            for p in &mut params {
                if matches!(p.str("type"), Some("integer" | "map")) {
                    p.remove("type");
                }
            }
            if matches!(item.str("returnType"), Some("integer" | "map")) {
                item.remove("returnType");
            }
        }
        item.set("parameters", params);
    }
    if item.str("type") == Some("map") {
        item.remove("type");
    }
    let Some(&(id, count)) = item.str("callee").and_then(|id| constructors.get(id)) else {
        return restore_slot(item);
    };
    let args = item.node_list("arguments");
    if args.len() != count {
        return Err(invalid());
    }
    *item = if evaluator(id) {
        let mut values = vec![name(id), number(count as f64)];
        values.extend(args.into_iter().map(|a| call("ut_fn_box", vec![a])));
        call("ut_fn_bind", values)
    } else {
        call("ut_fn_named", vec![name(id)])
    };
    Ok(())
}

fn branch_id(branch: &Node) -> Result<String> {
    branch
        .node("then")
        .and_then(|b| b.nodes("statements").first().copied())
        .and_then(|r| r.node("value"))
        .and_then(|v| v.str("callee"))
        .map(str::to_owned)
        .ok_or_else(invalid)
}

pub(crate) fn lower_formal(program: Node, handle: &str, target: &str) -> Node {
    let lowered = lower_with(program, handle, target == "fortran");
    if !encoded(&lowered) {
        return lowered;
    }
    super::names::rename_declared(lowered, |id, _| {
        if id.starts_with("ut_fn_") {
            id.replace('_', "-")
        } else {
            id.to_owned()
        }
    })
}
pub(crate) fn encoded(program: &Node) -> bool {
    let functions = program.nodes("functions");
    matches!(
        functions.first().and_then(|f| f.str("name")),
        Some("ut-fn-apply" | "ut_fn_apply")
    ) && matches!(
        functions.get(1).and_then(|f| f.str("name")),
        Some("ut-fn-make0" | "ut_fn_make0")
    )
}
pub(crate) fn read(program: Node) -> Result<Node> {
    if !encoded(&program) {
        return Ok(program);
    }
    let normalized = rewrite(program, normalize);
    let functions = normalized.nodes("functions");
    let (dispatcher, rest) = functions.split_first().ok_or_else(invalid)?;
    let branches = dispatcher
        .node("body")
        .ok_or_else(invalid)?
        .nodes("statements");
    let (_, cases) = branches.split_last().ok_or_else(invalid)?;
    let ids = cases
        .iter()
        .copied()
        .map(branch_id)
        .collect::<Result<Vec<_>>>()?;
    let functions = rest.get(ids.len()..).ok_or_else(invalid)?;
    let mut available = functions
        .iter()
        .filter_map(|f| f.str("name"))
        .collect::<HashSet<_>>();
    let unary = functions
        .iter()
        .filter(|f| f.nodes("parameters").len() == 1)
        .filter_map(|f| f.str("name").filter(|id| evaluator(id)))
        .collect::<HashSet<_>>();
    if ids.is_empty()
        || ids.iter().any(|id| !available.remove(id.as_str()))
        || !same_meaning(dispatcher, &dispatch(&ids, &unary, "integer"))
    {
        return Err(invalid());
    }
    // Check the complete dispatch and constructor bodies before removing them.
    let mut constructors = HashMap::new();
    for (i, id) in ids.iter().enumerate() {
        let count = rest[i].nodes("parameters").len();
        if (count != 0 && (!evaluator(id) || unary.contains(id.as_str())))
            || !same_meaning(rest[i], &constructor(i, count, &[], "integer"))
        {
            return Err(invalid());
        }
        constructors.insert(make(i), (id.as_str(), count));
    }
    let mut items = functions.iter().copied().cloned().collect::<Vec<_>>();
    items.push(normalized.node("main").ok_or_else(invalid)?.clone());
    let tree = rewrite_checked(&Node::new("Program").with("items", items), |item| {
        restore(item, &constructors)
    })?;
    let mut decoded = c_closures::restore_values(tree, str::to_owned, true)?.node_list("items");
    let main = decoded.pop().ok_or_else(invalid)?;
    Ok(normalized.with("functions", decoded).with("main", main))
}
