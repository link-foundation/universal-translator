//! Turn an isolated shared integer update into a value parameter and result.
//! Calls in larger expressions, indirect references or shadowing require
//! separate analysis. Keep the original program intact in those cases.
use crate::meta::{Node, types::infer_types, walk};
use std::collections::HashSet;

fn updates(function: &Node, name: &str) -> bool {
    let Some(body) = function.node("body") else {
        return false;
    };
    let items: Vec<_> = body
        .nodes("statements")
        .into_iter()
        .filter(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"))
        .collect();
    let Some((last, steps)) = items.split_last() else {
        return false;
    };
    function.nodes("parameters").is_empty()
        && function.str("returnType") == Some("integer")
        && last.is("Return")
        && last
            .node("value")
            .is_some_and(|v| v.is("Name") && v.str("name") == Some(name))
        && !steps.is_empty()
        && steps.iter().all(|s| {
            let Some(value) = s.node("value") else {
                return false;
            };
            let mut safe = s.is("Assignment") && s.str("name") == Some(name);
            walk(value, |item| {
                safe &= matches!(item.kind.as_str(), "Number" | "Binary" | "Unary")
                    || (item.is("Name") && item.str("name") == Some(name));
            });
            safe
        })
}

fn direct_call<'a>(item: &'a Node, writers: &HashSet<&str>) -> Option<&'a Node> {
    if item.number("cppFileOrder").is_some()
        || !matches!(
            item.kind.as_str(),
            "Print" | "Declaration" | "Assignment" | "Return"
        )
        || (item.is("Assignment") && item.str("operator") != Some("="))
    {
        return None;
    }
    item.node("value").filter(|v| {
        v.is("Call")
            && v.nodes("arguments").is_empty()
            && v.str("callee").is_some_and(|id| writers.contains(id))
    })
}

fn lower(program: &Node, main: &Node, name: &str) -> Option<Node> {
    let mut functions = program.node_list("functions");
    let writers: HashSet<_> = program
        .nodes("functions")
        .into_iter()
        .filter(|f| updates(f, name))
        .filter_map(|f| f.str("name"))
        .collect();
    if writers.is_empty() {
        return None;
    }
    let mut unsafe_use = program
        .nodes("mainParameters")
        .iter()
        .any(|p| p.str("name") == Some(name));
    let mut calls = 0usize;
    walk(program, |item| {
        if item.str("callee").is_some_and(|id| writers.contains(id)) {
            calls += 1;
        }
        unsafe_use |= !item.is("Function")
            && item.str("name").is_some_and(|id| writers.contains(id))
            || item.str("variable") == Some(name)
            || (item.is("Declaration")
                && item.number("cppFileOrder").is_none()
                && item.str("name") == Some(name));
    });
    for function in &mut functions {
        function.remove("cppFileOrder");
        if function.str("name").is_some_and(|id| writers.contains(id)) {
            unsafe_use |= !updates(function, name);
            function.set(
                "parameters",
                vec![
                    Node::new("Parameter")
                        .with("name", name)
                        .with("type", "integer"),
                ],
            );
        } else if let Some(body) = function.node("body") {
            walk(body, |item| unsafe_use |= item.str("name") == Some(name));
        }
    }
    if unsafe_use || calls == 0 {
        return None;
    }
    let mut statements = vec![];
    for mut item in main.node_list("statements") {
        if let Some(call) = direct_call(&item, &writers) {
            calls -= 1;
            let mut read = Node::new("Name").with("name", name);
            read.origin.clone_from(&call.origin);
            let value = call.clone().with("arguments", vec![read.clone()]);
            let mut assignment = Node::new("Assignment")
                .with("name", name)
                .with("operator", "=")
                .with("value", value);
            assignment.origin.clone_from(&call.origin);
            statements.push(assignment);
            if item.is("Assignment") && item.str("name") == Some(name) {
                continue;
            }
            item.set("value", read);
        }
        if item.remove("cppFileOrder").is_some() && item.is("Declaration") {
            item.set("mutable", true);
        }
        statements.push(item);
    }
    (calls == 0).then(|| {
        infer_types(
            program
                .clone()
                .with("functions", functions)
                .with("main", main.clone().with("statements", statements)),
        )
    })
}

pub(crate) fn lower_globals(program: Node, to: &str) -> Node {
    if to == "cpp" {
        return program;
    }
    let Some(main) = program.node("main") else {
        return program;
    };
    let mut globals = main
        .nodes("statements")
        .into_iter()
        .filter(|item| item.is("Declaration") && item.number("cppFileOrder").is_some());
    if let Some(global) = globals.next()
        && globals.next().is_none()
        && global.str("type") == Some("integer")
        && global.node("value").is_some()
        && let Some(lowered) = global
            .str("name")
            .and_then(|name| lower(&program, main, name))
    {
        return lowered;
    }
    program
}
