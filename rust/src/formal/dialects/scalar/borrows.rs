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

// Reading parameters borrows their storage. Bindings, list stores and
// returns need a copy of borrowed values. Keep other calls intact.
pub(super) fn borrowed_values(f: &Node, block: Node, reading: bool) -> Node {
    let borrowed: HashSet<&str> = f
        .nodes("parameters")
        .into_iter()
        .filter(|p| {
            matches!(
                p.str("type"),
                Some("text" | "source:str" | "array" | "array<real>")
            )
        })
        .filter_map(|p| p.str("name"))
        .collect();
    // Mark copied strings with their native type so readback can recognize
    // them before inference, including bindings initialized by a call.
    let mut strings = HashSet::new();
    walk(&block, |s| {
        if reading {
            if s.is("Declaration")
                && matches!(s.str("type"), Some("text" | "source:str"))
                && let Some(name) = s.str("name")
            {
                strings.insert(name.to_owned());
            }
        } else if matches!(
            s.kind.as_str(),
            "Declaration" | "Assignment" | "IndexAssignment"
        ) && let Some(value) = s.node("value")
            && value.is("Name")
            && value.str("type") == Some("text")
            && let Some(name) = value.str("name")
        {
            strings.insert(name.to_owned());
        }
    });
    if borrowed.is_empty() && strings.is_empty() {
        return block;
    }
    rewrite(block, |mut statement| {
        if matches!(
            statement.kind.as_str(),
            "Return" | "Declaration" | "Assignment" | "IndexAssignment"
        ) && let Some(value) = statement.node("value")
        {
            let needs_copy = |n: &&str| {
                borrowed.contains(n) || (!statement.is("Return") && strings.contains(*n))
            };
            if !reading
                && value.is("Name")
                && let Some(name) = value.str("name").filter(needs_copy)
            {
                let mut copy = Node::new("Call")
                    .with("callee", format!("{name}.clone"))
                    .with("arguments", Vec::<Node>::new());
                copy.origin = value.origin.clone();
                statement.set("value", copy);
            } else if reading
                && value.is("Call")
                && value.nodes("arguments").is_empty()
                && let Some(name) = value
                    .str("callee")
                    .and_then(|s| s.strip_suffix(".clone"))
                    .filter(needs_copy)
            {
                let mut receiver = crate::meta::name(name);
                receiver.origin = value.origin.clone();
                statement.set("value", receiver);
            }
        }
        if statement.is("Declaration") && statement.str("name").is_some_and(|n| strings.contains(n))
        {
            if reading {
                statement.set("type", "text");
            } else if statement.str("type") == Some("text") {
                statement.set("copySource", true);
            }
        }
        statement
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
            f.set(
                "body",
                body(borrowed_values(f, block.clone(), false), &routines, id),
            )
        }
    }
    program.set("functions", functions);
    if let Some(block) = program.node("main") {
        let main = borrowed_values(&program, block.clone(), false);
        program.set("main", body(main, &routines, id))
    }
    program
}
