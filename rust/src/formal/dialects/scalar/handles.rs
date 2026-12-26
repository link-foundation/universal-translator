//! Propagate ownership of sockets and worker handles through nested calls.
use crate::meta::{Node, rewrite, walk};
use std::collections::HashMap;

type Modes = HashMap<String, Vec<Option<&'static str>>>;
fn passing<'a>(id: &str, methods: &'a Modes, item: &Node) -> &'a [Option<&'static str>] {
    match item.kind.as_str() {
        "Call" => methods
            .get(item.str("callee").unwrap_or_default())
            .map_or(&[], Vec::as_slice),
        "TcpClose" | "ThreadJoin" if id == "blood" => &[Some("move")],
        "TcpClose" => &[Some("own")],
        "TcpSend" | "TcpAccept" | "TcpReceive" if id == "kova" => &[Some("mut")],
        _ => &[],
    }
}
fn modes(id: &str, methods: &Modes, body: &Node) -> HashMap<String, &'static str> {
    let mut vars = HashMap::new();
    walk(body, |item| {
        for (i, mode) in passing(id, methods, item).iter().enumerate() {
            if let Some(mode) = *mode
                && let Some(name) = item
                    .nodes("arguments")
                    .get(i)
                    .filter(|a| a.is("Name"))
                    .and_then(|arg| arg.str("name"))
                && (mode != "mut" || !vars.contains_key(name))
            {
                vars.insert(name.to_owned(), mode);
            }
        }
    });
    vars
}
fn prepare_body(id: &str, methods: &Modes, body: &Node) -> Node {
    let vars = modes(id, methods, body);
    rewrite(body.clone(), |mut item| {
        if id == "kova"
            && item.is("Declaration")
            && item.str("name").is_some_and(|n| vars.contains_key(n))
        {
            item.set("mutable", true);
        }
        let params = passing(id, methods, &item);
        if !params.is_empty() {
            let mut args = item.node_list("arguments");
            for (mode, arg) in params.iter().zip(&mut args) {
                if let Some(mode) = mode
                    && arg.is("Name")
                {
                    arg.set(
                        "name",
                        format!("{mode} {}", arg.str("name").unwrap_or_default()),
                    );
                }
            }
            item.set("arguments", args);
        }
        item
    })
}
pub(super) fn prepare(mut program: Node, id: &str) -> Node {
    let mut methods = Modes::new();
    let mut functions = program.node_list("functions");
    loop {
        let mut changed = false;
        for f in &functions {
            let Some(body) = f.node("body") else { continue };
            let vars = modes(id, &methods, body);
            let args: Vec<_> = f
                .nodes("parameters")
                .into_iter()
                .map(|p| p.str("name").and_then(|name| vars.get(name).copied()))
                .collect();
            let name = f.str("name").unwrap_or_default();
            if args.iter().any(Option::is_some) && methods.get(name) != Some(&args) {
                methods.insert(name.to_owned(), args);
                changed = true;
            }
        }
        if !changed {
            break;
        }
    }
    for f in &mut functions {
        if let Some(modes) = methods.get(f.str("name").unwrap_or_default()) {
            let mut params = f.node_list("parameters");
            for (mode, p) in modes.iter().zip(&mut params) {
                if let Some(mode) = mode {
                    p.set("handleMode", *mode);
                }
            }
            f.set("parameters", params);
        }
        if let Some(body) = f.node("body") {
            f.set("body", prepare_body(id, &methods, body));
        }
    }
    program.set("functions", functions);
    if let Some(body) = program.node("main") {
        program.set("main", prepare_body(id, &methods, body));
    }
    program
}
