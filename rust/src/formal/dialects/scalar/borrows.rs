//! Propagate writes through instance dispatch before adding mutable borrows.
use crate::meta::{Node, collections::OPERATIONS, rewrite, walk};
use std::collections::{HashMap, HashSet};

type Routines = HashMap<String, Vec<usize>>;

fn writable<'a>(call: &Node, routines: &'a Routines) -> &'a [usize] {
    if call.is("Call") {
        return routines
            .get(call.str("callee").unwrap_or_default())
            .map_or(&[], Vec::as_slice);
    }
    if call.is("CollectionCall")
        && call
            .str("operation")
            .and_then(|op| OPERATIONS.get(op))
            .and_then(|op| op.access.as_deref())
            == Some("write")
    {
        return &[0];
    }
    &[]
}

fn writes(body: &Node, routines: &Routines) -> HashSet<String> {
    let mut changed = HashSet::new();
    walk(body, |item| {
        for &pos in writable(item, routines) {
            if let Some(name) = item
                .nodes("arguments")
                .get(pos)
                .filter(|arg| arg.is("Name"))
                .and_then(|arg| arg.str("name"))
            {
                changed.insert(name.to_owned());
            }
        }
    });
    changed
}

fn body(block: Node, routines: &Routines, id: &str) -> Node {
    let changed = writes(&block, routines);
    rewrite(block, |mut item| {
        if item.is("Declaration") && item.str("name").is_some_and(|name| changed.contains(name)) {
            item.set("mutable", true);
        }
        let positions = writable(&item, routines);
        let attached = item.flag("attached") == Some(true)
            || (id == "kova"
                && item.is("CollectionCall")
                && item
                    .str("operation")
                    .and_then(|op| OPERATIONS.get(op))
                    .is_some_and(|op| op.access.is_some()));
        if attached {
            item.set(
                "receiverOperator",
                if positions.contains(&0) { "->" } else { "." },
            );
        }
        if attached || !positions.is_empty() {
            let mut args = item.node_list("arguments");
            if attached && let Some(arg) = args.first_mut().filter(|v| v.is("Call")) {
                arg.set("asReceiver", true);
            }
            for &i in positions {
                if attached && i == 0 {
                    continue;
                }
                if let Some(arg) = args.get_mut(i).filter(|arg| arg.is("Name")) {
                    arg.set(
                        "name",
                        format!("mut {}", arg.str("name").unwrap_or_default()),
                    );
                }
            }
            item.set("arguments", args);
        }
        item
    })
}

pub(super) fn prepare(mut program: Node, id: &str) -> Node {
    let mut routines = Routines::new();
    let mut functions = program.node_list("functions");
    loop {
        let mut again = false;
        for f in &functions {
            let Some(block) = f.node("body") else {
                continue;
            };
            let changed = writes(block, &routines);
            let positions: Vec<_> = f
                .nodes("parameters")
                .iter()
                .enumerate()
                .filter(|(_, p)| {
                    p.str("type") == Some("map")
                        && (p.flag("writable") == Some(true)
                            || p.str("name").is_some_and(|n| changed.contains(n)))
                })
                .map(|(i, _)| i)
                .collect();
            let name = f.str("name").unwrap_or_default();
            if positions.len() > routines.get(name).map_or(0, Vec::len) {
                routines.insert(name.to_owned(), positions);
                again = true;
            }
        }
        if !again {
            break;
        }
    }
    for f in &mut functions {
        if let Some(positions) = routines.get(f.str("name").unwrap_or_default()) {
            let mut params = f.node_list("parameters");
            for &i in positions {
                params[i].set("writable", true)
            }
            f.set("parameters", params);
        }
        if let Some(block) = f.node("body") {
            f.set("body", body(block.clone(), &routines, id))
        }
    }
    program.set("functions", functions);
    if let Some(block) = program.node("main") {
        program.set("main", body(block.clone(), &routines, id))
    }
    program
}
