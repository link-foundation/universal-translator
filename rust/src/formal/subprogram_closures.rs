//! Ada, Pascal and Zig use typed subprogram addresses and a linked environment.
//! Keep the lifted evaluators and capture checks shared with C.
use super::{
    c_array_lengths::rewrite_checked,
    emitter::{Emitter, Result},
    languages::Syntax,
    objpak_reader::LibrarySource,
    real_printing::names_of,
};
use crate::meta::{GrammarError, Node, name, number, rewrite};
use std::collections::HashMap;
use std::sync::LazyLock;

static HEADERS: LazyLock<HashMap<String, Vec<String>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/subprogram-closures.json"
    ))
    .expect("subprogram closure runtimes")
});

fn invalid() -> GrammarError {
    GrammarError::new("Invalid subprogram closure environment")
}

fn constructor(item: &Node) -> bool {
    item.is("Call") && matches!(item.str("callee"), Some("ut_fn_named" | "ut_fn_bind"))
}

// Introduce addresses only after the lowered program passes support checks.
pub(super) fn write(program: &Node) -> Option<Node> {
    if program.flag("subprogramClosures") != Some(true) {
        return None;
    }
    Some(rewrite(program.clone(), |mut item| {
        if constructor(&item) {
            let args = item.node_list("arguments");
            let mut actuals = vec![
                Node::new("FunctionReference")
                    .with(
                        "name",
                        args[0].str("name").expect("closure entry").to_owned(),
                    )
                    .with("closureEntry", true),
            ];
            if item.str("callee") == Some("ut_fn_bind") {
                actuals.push(args.into_iter().skip(2).rev().fold(
                    name("ut_fn_nil"),
                    |tail, slot| {
                        Node::new("Call")
                            .with("callee", "ut_fn_cons")
                            .with("arguments", vec![slot, tail])
                    },
                ));
            }
            item.set("arguments", actuals);
        }
        item
    }))
}

fn unused_inputs(scope: &Node, names: &[&str], indent: &str) -> Option<String> {
    let used = names_of(scope, str::to_owned);
    let unused = names
        .iter()
        .copied()
        .filter(|n| !used.contains(*n))
        .collect::<Vec<_>>();
    (!unused.is_empty()).then(|| format!("{indent}pragma Unreferenced ({});", unused.join(", ")))
}

pub(super) fn unused_parameters(e: &mut Emitter, item: &Node) {
    if !item
        .str("name")
        .is_some_and(|id| id.starts_with("ut_fn_eval"))
    {
        return;
    }
    let params = item.nodes("parameters");
    if params.first().and_then(|p| p.str("type")) == Some("source:ut_fn") {
        let names = params
            .iter()
            .filter_map(|p| p.str("name"))
            .collect::<Vec<_>>();
        if let Some(line) = unused_inputs(item.node("body").expect("evaluator body"), &names, "") {
            e.line(&line);
        }
    }
}

pub(super) fn prelude(program: &Node, target: &str) -> Vec<String> {
    if program.flag("subprogramClosures") != Some(true) {
        return Vec::new();
    }
    let mut lines = HEADERS[target].clone();
    if target == "ada" {
        let optional = [
            "ut_fn_named",
            "ut_fn_cons",
            "ut_fn_box",
            "ut_fn_value",
            "ut_fn_apply",
        ];
        lines.extend(unused_inputs(program, &optional, "    "));
    }
    lines.push(String::new());
    lines
}

pub(super) fn prepare(source: &str, syntax: &Syntax) -> Result<LibrarySource> {
    if !matches!(syntax.id, "ada" | "pascal" | "zig") {
        return Ok(LibrarySource::default());
    }
    let lines = &HEADERS[syntax.id];
    let Some(offset) = source.find(&format!("\n{}", lines[0])) else {
        return Ok(LibrarySource::default());
    };
    let start = offset + 1;
    let tail = &source[start..];
    let header = lines.join(if tail.contains("\r\n") { "\r\n" } else { "\n" });
    if !tail
        .strip_prefix(&header)
        .is_some_and(|s| s.starts_with('\n') || s.starts_with("\r\n"))
        || (syntax.id == "ada"
            && !source[..start]
                .lines()
                .any(|line| line == "with System.Pool_Local;"))
    {
        return Err(invalid());
    }
    Ok(LibrarySource {
        bindings: vec!["ut_fn".to_owned()],
        definitions: vec![(start, start + header.len())],
    })
}

fn unpack(mut tail: &Node) -> Result<Vec<Node>> {
    let mut slots = Vec::new();
    while tail.is("Call") && tail.str("callee") == Some("ut_fn_cons") {
        let args = tail.nodes("arguments");
        let [slot, next] = args.as_slice() else {
            return Err(invalid());
        };
        slots.push((*slot).clone());
        tail = next;
    }
    if !tail.is_name("ut_fn_nil") {
        return Err(invalid());
    }
    Ok(slots)
}

pub(super) fn read(tree: Node, library: &LibrarySource, target: &str) -> Result<Node> {
    if library.bindings.is_empty() {
        return Ok(tree);
    }
    let unpacked = rewrite_checked(&tree, |item| {
        if !constructor(item) {
            return Ok(());
        }
        let args = item.nodes("arguments");
        let named = item.str("callee") == Some("ut_fn_named");
        if args.len() != (if named { 1 } else { 2 }) || !args[0].is("FunctionReference") {
            return Err(invalid());
        }
        let mut actuals = vec![name(args[0].str("name").ok_or_else(invalid)?)];
        if !named {
            let slots = unpack(args[1])?;
            actuals.push(number(slots.len() as f64));
            actuals.extend(slots);
        }
        item.set("arguments", actuals);
        Ok(())
    })?;
    if target == "zig" {
        super::c_closures::restore(unpacked, str::to_owned)
    } else {
        super::c_closures::restore(unpacked, str::to_ascii_lowercase)
    }
}
