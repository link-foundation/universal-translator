//! Infer host effects across the call graph, including recursive calls.
use super::{Emitter, Node, Result};
use crate::meta::{rewrite, walk};
use std::collections::{HashMap, HashSet};

pub(super) fn prepare(program: Node, id: &str) -> Node {
    let mut required: HashMap<String, HashSet<&'static str>> = HashMap::new();
    loop {
        let mut changed = false;
        for f in program.nodes("functions") {
            let mut needs = HashSet::new();
            let Some(body) = f.node("body") else { continue };
            walk(body, |item| {
                let effects: &[&str] = match item.kind.as_str() {
                    "RandomBelow" => &["random"],
                    "ThreadStart" if id == "blood" => &["threads"],
                    "TcpClose" | "TcpLocalPort" if id == "blood" => &["net"],
                    "TcpListen" | "TcpConnect" | "TcpReceive" => &["net", "decode"],
                    "TcpSend" | "TcpAccept" => &["net"],
                    "Print" | "PrintError" | "ReadByte" | "WriteByte" => &["stdio"],
                    "ReadLine" | "ReadCharacter" => &["stdio", "decode"],
                    "ReadFile" | "ReadFileLines" => &["fs", "decode"],
                    kind if crate::formal::runtime_operations::is_path_operation(kind) => &["fs"],
                    "ProcessArguments" => &["argv"],
                    "Call" => {
                        if let Some(used) = item.str("callee").and_then(|k| required.get(k)) {
                            needs.extend(used.iter().copied());
                        }
                        &[]
                    }
                    _ => &[],
                };
                needs.extend(effects.iter().copied());
            });
            let current = required
                .entry(f.str("name").unwrap_or_default().to_owned())
                .or_default();
            if current.len() < needs.len() {
                *current = needs;
                changed = true;
            }
        }
        if !changed {
            break;
        }
    }
    // Only ut_args precedes the collection parameter.
    let methods: HashSet<_> = program
        .nodes("functions")
        .into_iter()
        .filter(|f| {
            id == "kova" && f.nodes("parameters").first().and_then(|p| p.str("type")) == Some("map")
        })
        .filter_map(|f| f.str("name").map(str::to_owned))
        .collect();
    rewrite(program, |mut item| {
        let key = match item.kind.as_str() {
            "Call" => item.str("callee"),
            "Function" => item.str("name"),
            _ => None,
        };
        if let Some(key) = key
            && let Some(needs) = required.get(key)
        {
            if !needs.contains("argv") && methods.contains(key) {
                item.set("attached", true);
            }
            for &effect in needs {
                item.set(effect, true);
            }
        }
        item
    })
}

pub(super) fn signature(id: &str, f: &Node, mut args: Vec<String>, mut result: String) -> String {
    let io = f.flag("random") == Some(true)
        || f.flag("stdio") == Some(true)
        || f.flag("fs") == Some(true)
        || f.flag("net") == Some(true)
        || f.flag("threads") == Some(true);
    let argv = f.flag("argv") == Some(true);
    if id == "blood" && (io || argv) {
        let mut needs = Vec::new();
        let mut fails = Vec::new();
        if f.flag("random") == Some(true) {
            needs.push("std.sys.Random");
        }
        if f.flag("stdio") == Some(true) {
            needs.push("std.sys.Stdio");
        }
        if f.flag("fs") == Some(true) {
            needs.push("std.sys.Fs");
        }
        if f.flag("net") == Some(true) {
            needs.push("std.sys.Net");
        }
        if f.flag("threads") == Some(true) {
            needs.push("std.sys.Threads");
        }
        if argv {
            needs.push("std.sys.Env");
        }
        if io {
            fails.push("std.sys.IoError");
        }
        if argv || f.flag("decode") == Some(true) {
            fails.push("std.Malformed");
        }
        result.push_str(&format!(
            " needs {{ {} }} fails {{ {} }}",
            needs.join(", "),
            fails.join(", ")
        ));
    }
    if id == "kova" {
        if argv {
            args.insert(0, "ut_args: []String".to_owned());
        }
        if io {
            args.push("io: std::Io".to_owned());
            result.push_str(" !std::IoError");
        }
        if f.flag("attached") == Some(true) {
            let operator = if f.nodes("parameters")[0].flag("writable") == Some(true) {
                "->"
            } else {
                "."
            };
            let receiver = args.remove(0);
            let name = f.str("name").unwrap_or_default();
            return format!(
                "fn ({receiver}){operator}{name}({}){result} {{",
                args.join(", ")
            );
        }
    }
    format!(
        "fn {}({}){result} {{",
        f.str("name").unwrap_or_default(),
        args.join(", ")
    )
}

pub(super) fn call(e: &mut Emitter, item: &Node, parent: f64) -> Result<String> {
    let io = item.flag("random") == Some(true)
        || item.flag("stdio") == Some(true)
        || item.flag("fs") == Some(true)
        || item.flag("net") == Some(true)
        || item.flag("threads") == Some(true);
    let argv = item.flag("argv") == Some(true);
    let operator = item.str("receiverOperator");
    if !item.is("Call") || (!io && !argv && operator.is_none()) {
        return e.base_expression_in(item, parent);
    }
    let name = item.str("callee").unwrap_or_default();
    let mut args = Vec::new();
    if e.id() == "kova" && argv {
        args.push("ut_args".to_owned());
    }
    for arg in item.nodes("arguments") {
        args.push(e.expression(arg)?);
    }
    if e.id() == "kova" && io {
        args.push("io".to_owned());
    }
    let mut written =
        if let (Some(operator), Some((receiver, rest))) = (operator, args.split_first()) {
            format!("{receiver}{operator}{name}({})", rest.join(", "))
        } else {
            format!("{name}({})", args.join(", "))
        };
    if e.id() == "blood" {
        written.push('?');
    } else if io {
        written.insert_str(0, "try ");
        // A leading try unwraps the entire method chain unless grouped.
        if item.flag("asReceiver") == Some(true) {
            written = format!("({written})");
        }
    }
    Ok(written)
}
