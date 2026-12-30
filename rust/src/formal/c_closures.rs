//! Lift unary integer lambdas into functions with an immutable environment.
//! The environment and its children outlive the creating call.
use super::{
    c_array_lengths::rewrite_checked, emitter::Result, languages::Syntax,
    objpak_reader::LibrarySource, real_printing::names_of,
};
use crate::meta::{GrammarError, Node, block, name, number, rewrite, walk};
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

const SIGNATURE: &str = "function<integer;integer>";
const HANDLE: &str = "source:ut_fn";
const ENV: &str = "ut_fn_env";
static HEADER: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-closures.json"))
        .expect("C closure runtime")
        .join("\n")
});

fn invalid() -> GrammarError {
    GrammarError::new("Invalid C closure environment")
}

fn call(callee: &str, args: Vec<Node>, ty: &str) -> Node {
    Node::new("Call")
        .with("callee", callee)
        .with("arguments", args)
        .with("type", ty)
}

fn supported(program: &Node, target: &str) -> bool {
    let mut found = false;
    let mut valid = true;
    walk(program, |n| {
        valid &= match n.kind.as_str() {
            "Lambda" => {
                found = true;
                n.str("type") == Some(SIGNATURE)
                    && n.texts("parameters").len() == 1
                    && n.texts("mutableCaptures").is_empty()
                    && n.texts("captureTypes")
                        .iter()
                        .all(|t| matches!(t.as_str(), "integer" | SIGNATURE))
            }
            "BlockLambda" => false,
            "Invoke" => {
                n.node("target").and_then(|v| v.str("type")) == Some(SIGNATURE)
                    && n.nodes("arguments").len() == 1
            }
            "FunctionReference" => {
                found |= target == "machine";
                n.str("type") == Some(SIGNATURE)
            }
            _ => true,
        };
    });
    found
        && valid
        && !names_of(program, |id| {
            if target == "machine" {
                super::names::neutral_name(id).replace('-', "_")
            } else {
                id.replace('-', "_")
            }
        })
        .iter()
        .any(|id| {
            id.starts_with("ut_fn")
                || (target != "c" && id.to_ascii_lowercase().starts_with("ut_fn"))
        })
}

fn lift(item: &Node, functions: &mut Vec<Node>) -> Node {
    let captures = item.texts("captures");
    let types = item.texts("captureTypes");
    let boxed = |i: usize| types.get(i).is_some_and(|t| t == "integer");
    let evaluator = format!("ut_fn_eval{}", functions.len());
    let value = rewrite(item.node("body").expect("lambda body").clone(), |part| {
        let Some(i) = captures.iter().position(|id| part.is_name(id)) else {
            return part;
        };
        let (callee, ty) = if boxed(i) {
            ("ut_fn_value", "integer")
        } else {
            ("ut_fn_at", HANDLE)
        };
        call(callee, vec![name(ENV), number(i as f64)], ty)
    });
    let params = vec![
        Node::new("Parameter")
            .with("name", ENV)
            .with("type", HANDLE),
        Node::new("Parameter")
            .with("name", item.texts("parameters")[0].clone())
            .with("type", "integer"),
    ];
    functions.push(
        Node::new("Function")
            .with("name", evaluator.clone())
            .with("parameters", params)
            .with("returnType", "integer")
            .with(
                "body",
                block(vec![Node::new("Return").with("value", value)]),
            )
            .with("comments", Vec::<String>::new())
            .with("blankAfter", true),
    );
    let mut args = vec![name(evaluator), number(captures.len() as f64)];
    for (i, id) in captures.into_iter().enumerate() {
        args.push(if boxed(i) {
            call("ut_fn_box", vec![name(id)], HANDLE)
        } else {
            name(id)
        });
    }
    call("ut_fn_bind", args, HANDLE)
}

fn types(mut item: Node, from: &str, to: &str) -> Node {
    if item.is("Function") {
        if from == SIGNATURE {
            item.remove("type");
        }
        if item.str("returnType") == Some(from) {
            item.set("returnType", to);
        }
    } else if item.str("type") == Some(from) {
        item.set("type", to);
    }
    item
}

pub(crate) fn lower(program: Node, target: &str) -> Node {
    if !supported(&program, target) {
        return program;
    }
    let mut functions = Vec::new();
    let result = rewrite(program, |item| {
        if item.is("Lambda") {
            return lift(&item, &mut functions);
        }
        if item.is("Invoke") {
            let mut args = vec![item.node("target").expect("invocation target").clone()];
            args.extend(item.node_list("arguments"));
            return call("ut_fn_apply", args, "integer");
        }
        if item.is("FunctionReference") {
            return call(
                "ut_fn_named",
                vec![name(item.str("name").expect("function reference"))],
                HANDLE,
            );
        }
        types(item, SIGNATURE, HANDLE)
    });
    functions.extend(result.node_list("functions"));
    let flag = if target == "c" {
        "cClosures"
    } else {
        "subprogramClosures"
    };
    result.with("functions", functions).with(flag, true)
}

// The shared prelude contains helpers a particular closure may not need.
fn header(integer: &str, annotate: bool) -> String {
    let text = HEADER.replace("$INTEGER$", integer);
    if annotate {
        text.replace(
            "static inline ",
            "#ifdef __GNUC__\n__attribute__((unused))\n#endif\nstatic inline ",
        )
    } else {
        text
    }
}

pub(super) fn prelude(program: &Node, syntax: &Syntax) -> String {
    if program.flag("cClosures") != Some(true) {
        return String::new();
    }
    let integer = syntax.types.expect("C scalar types").integer;
    header(integer, true) + "\n\n"
}

pub(super) fn prepare(source: &str, library: &mut LibrarySource) -> Result<()> {
    let start = library.definitions.last().map_or(0, |p| p.1);
    let tail = source[start..].trim_start();
    if !tail.starts_with("/* Immutable unary integer closures. */") {
        return Ok(());
    }
    for ty in ["int", "long long"] {
        let mut header = header(ty, tail.contains("__attribute__((unused))"));
        if tail.contains("\r\n") {
            header = header.replace('\n', "\r\n");
        }
        if tail
            .strip_prefix(&header)
            .is_some_and(|s| s.starts_with('\n') || s.starts_with("\r\n"))
        {
            library.definitions.clear();
            library
                .definitions
                .push((0, source.len() - tail.len() + header.len()));
            library.bindings.push("ut_fn".to_owned());
            return Ok(());
        }
    }
    Err(invalid())
}

fn read_slot(
    item: &Node,
    slots: &[&Node],
    used: &mut HashSet<usize>,
    parameter: &str,
    spelling: fn(&str) -> String,
) -> Result<Node> {
    let args = item.nodes("arguments");
    let [env, index] = args.as_slice() else {
        return Err(invalid());
    };
    let i = index.number("value").ok_or_else(invalid)? as usize;
    if !env.is_name(ENV) || !index.is_number(i as f64) {
        return Err(invalid());
    }
    let slot = *slots.get(i).ok_or_else(invalid)?;
    used.insert(i);
    let captured = if item.str("callee") == Some("ut_fn_value") {
        let args = slot.nodes("arguments");
        if !slot.is("Call") || slot.str("callee") != Some("ut_fn_box") || args.len() != 1 {
            return Err(invalid());
        }
        args[0]
    } else {
        slot
    };
    if !captured.is("Name")
        || spelling(captured.str("name").ok_or_else(invalid)?) == spelling(parameter)
    {
        return Err(invalid());
    }
    Ok(captured.clone())
}

fn read_lambda(
    args: &[&Node],
    evaluators: &mut HashMap<String, Node>,
    spelling: fn(&str) -> String,
) -> Result<Node> {
    let [reference, count, slots @ ..] = args else {
        return Err(invalid());
    };
    if !reference.is("Name") || !count.is_number(slots.len() as f64) {
        return Err(invalid());
    }
    let function = evaluators
        .remove(reference.str("name").ok_or_else(invalid)?)
        .ok_or_else(invalid)?;
    let params = function.nodes("parameters");
    let [env, arg] = params.as_slice() else {
        return Err(invalid());
    };
    let statements = function
        .node("body")
        .ok_or_else(invalid)?
        .nodes("statements");
    if env.str("name") != Some(ENV)
        || env.str("type") != Some(SIGNATURE)
        || arg.str("type") != Some("integer")
        || function.str("returnType") != Some("integer")
        || statements.len() != 1
        || !statements[0].is("Return")
    {
        return Err(invalid());
    }
    let parameter = arg.str("name").ok_or_else(invalid)?;
    let mut used = HashSet::new();
    let body = rewrite_checked(statements[0].node("value").ok_or_else(invalid)?, |part| {
        if part.is("Call") && matches!(part.str("callee"), Some("ut_fn_value" | "ut_fn_at")) {
            *part = read_slot(part, slots, &mut used, parameter, spelling)?;
        }
        Ok(())
    })?;
    if used.len() != slots.len() {
        return Err(invalid());
    }
    Ok(Node::new("Lambda")
        .with("parameters", vec![parameter.to_owned()])
        .with("body", body))
}

fn decode(item: &mut Node) -> Result<()> {
    if item.is("Call") {
        let args = item.nodes("arguments");
        match item.str("callee") {
            Some("ut_fn_apply") => {
                let [target, arg] = args.as_slice() else {
                    return Err(invalid());
                };
                *item = Node::new("Invoke")
                    .with("target", (*target).clone())
                    .with("arguments", vec![(*arg).clone()]);
            }
            Some("ut_fn_named") => {
                if args.len() != 1 || !args[0].is("Name") {
                    return Err(invalid());
                }
                *item = Node::new("FunctionReference")
                    .with("name", args[0].str("name").ok_or_else(invalid)?.to_owned());
            }
            _ => {}
        }
    } else if item.is("Function") || item.str("type") == Some(HANDLE) {
        *item = types(item.clone(), HANDLE, SIGNATURE);
    }
    Ok(())
}

pub(super) fn read(tree: Node, bindings: &[String]) -> Result<(Node, &[String])> {
    let Some((_, rest)) = bindings.split_last().filter(|(id, _)| *id == "ut_fn") else {
        return Ok((tree, bindings));
    };
    Ok((restore(tree, str::to_owned)?, rest))
}

pub(super) fn restore(tree: Node, spelling: fn(&str) -> String) -> Result<Node> {
    restore_values(tree, spelling, false)
}

pub(super) fn restore_values(
    tree: Node,
    spelling: fn(&str) -> String,
    allow_named_only: bool,
) -> Result<Node> {
    let decoded = rewrite_checked(&tree, decode)?;
    let mut evaluators = HashMap::new();
    let mut items = Vec::new();
    for item in decoded.node_list("items") {
        if item.is("Function")
            && let Some(id) = item.str("name")
            && id
                .strip_prefix("ut_fn_eval")
                .is_some_and(|d| !d.is_empty() && d.bytes().all(|c| c.is_ascii_digit()))
        {
            if evaluators.insert(id.to_owned(), item).is_some() {
                return Err(invalid());
            }
        } else {
            items.push(item);
        }
    }
    if !allow_named_only && evaluators.is_empty() {
        return Err(invalid());
    }
    let result = rewrite_checked(&decoded.with("items", items), |item| {
        if item.is("Call") && item.str("callee") == Some("ut_fn_bind") {
            *item = read_lambda(&item.nodes("arguments"), &mut evaluators, spelling)?;
        }
        Ok(())
    })?;
    if !evaluators.is_empty()
        || names_of(&result, spelling)
            .iter()
            .any(|id| id.starts_with("ut_fn"))
    {
        return Err(invalid());
    }
    Ok(result)
}
