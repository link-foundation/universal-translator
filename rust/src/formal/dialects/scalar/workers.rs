//! Kova's taskgroup joins at scope exit. Group only adjacent pure launches.
use super::{Emitter, GrammarError, Node, Result, field};
use std::collections::HashSet;
pub(super) fn body(e: &mut Emitter, p: &Node) -> Result<()> {
    let wrappers: HashSet<&str> = p
        .nodes("functions")
        .into_iter()
        .filter(|f| {
            let Some(body) = f.node("body") else {
                return false;
            };
            let statements = body.nodes("statements");
            let [s] = statements.as_slice() else {
                return false;
            };
            f.nodes("parameters").is_empty()
                && s.is("Return")
                && s.node("value").is_some_and(|v| v.is("ThreadStart"))
        })
        .filter_map(|f| f.str("name"))
        .collect();
    let start = |v: &Node| {
        v.is("ThreadStart")
            || (v.is("Call") && v.str("callee").is_some_and(|c| wrappers.contains(c)))
    };
    let group = |s: &Node| {
        s.is("Declaration") && s.flag("mutable") != Some(true) && s.node("value").is_some_and(start)
    };
    let items = field(p, "main")?.nodes("statements");
    let expected = wrappers.len() + items.iter().filter(|s| group(s)).count();
    let mut found = 0;
    let mut invalid = false;
    crate::meta::walk(p, |v| {
        if start(v) {
            found += 1;
        }
        if v.is("ThreadStart") {
            let name = v.nodes("arguments").first().and_then(|a| a.str("name"));
            invalid |= p
                .nodes("functions")
                .into_iter()
                .find(|f| f.str("name") == name)
                .is_none_or(|f| {
                    ["stdio", "fs", "argv", "net"]
                        .iter()
                        .any(|k| f.flag(k) == Some(true))
                });
        }
    });
    if invalid || found != expected {
        return Err(GrammarError::new(
            "Kova requires pure worker declarations in main",
        ));
    }
    let mut i = 0;
    while i < items.len() {
        if !group(items[i]) {
            e.statement(items[i])?;
            i += 1;
            continue;
        }
        let first = i;
        while i < items.len() && group(items[i]) {
            e.line(&format!(
                "let {}: UtThreadHandle",
                items[i].str("name").unwrap_or_default()
            ));
            i += 1;
        }
        e.line("taskgroup (io) {");
        e.depth += 1;
        for s in &items[first..i] {
            let expr = e.expression(field(s, "value")?)?;
            e.line(&format!(
                "{} = spawn {expr}",
                s.str("name").unwrap_or_default()
            ));
        }
        e.depth -= 1;
        e.line("}");
    }
    Ok(())
}
