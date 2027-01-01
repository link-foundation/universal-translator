//! Preserve bindings and nonlocal transfers across Elixir reductions.
use super::{Emitter, Node, Result, field};

pub(super) fn return_handler(e: &mut Emitter, body: &Node, scope: bool) {
    let mut nested = scope;
    for statement in body.nodes("statements") {
        if !statement.is("Return") || statement.node("value").is_none() {
            crate::meta::walk(statement, |node| nested |= node.is("Return"));
        }
    }
    if nested {
        e.line("catch");
        e.depth += 1;
        e.line("{:ut_return, value} -> value");
        e.depth -= 1;
    }
}

pub(super) fn state_tuple(node: &Node) -> String {
    fn visit(node: &Node, locals: &mut Vec<String>, names: &mut Vec<String>) {
        match node.kind.as_str() {
            "Block" => {
                let mut scope = locals.clone();
                for item in node.nodes("statements") {
                    visit(item, &mut scope, names);
                }
            }
            "Declaration" => locals.push(node.str("name").unwrap_or_default().into()),
            "Assignment" | "IndexAssignment" | "ArrayAppend" => {
                let binding = node.node("array").unwrap_or(node);
                let name = binding.str("name").unwrap_or_default().to_owned();
                if !locals.contains(&name) && !names.contains(&name) {
                    names.push(name);
                }
            }
            "If" | "While" | "CountingLoop" | "ForEach" => {
                for field in ["then", "otherwise", "body"] {
                    if let Some(child) = node.node(field) {
                        visit(child, locals, names);
                    }
                }
            }
            _ => {}
        }
    }
    let mut names = vec![];
    visit(node, &mut vec![], &mut names);
    format!("{{{}}}", names.join(", "))
}

// Each reduction catches only transfers of its own accumulator. A tagged
// function return still propagates through every surrounding reduction.
pub(super) fn controlled_loop(e: &mut Emitter, s: &Node, items: Option<&str>) -> Result<bool> {
    use crate::meta::loop_control::current_loop_control;
    let body = field(s, "body")?;
    if current_loop_control(body, "break").is_none()
        && current_loop_control(body, "continue").is_none()
    {
        return Ok(false);
    }
    let tuple = state_tuple(s);
    let var = s.str("variable").unwrap_or("_");
    let sequence = items.map_or_else(
        || "Stream.cycle([nil])".to_string(),
        |items| format!("({items})"),
    );
    e.open_block(&format!(
        "{tuple} = Enum.reduce_while {sequence}, {tuple}, fn {var}, {tuple} ->"
    ));
    e.open_block("try do");
    if items.is_none() {
        let test = e.condition(field(s, "condition")?)?;
        e.open_block(&format!("if {test} do"));
    }
    let controlled = crate::meta::rewrite(body.clone(), |mut node| {
        if node.is("LoopControl") {
            node.set("loopState", tuple.clone());
        }
        node
    });
    e.body(&controlled)?;
    e.line(&format!("{{:cont, {tuple}}}"));
    if items.is_none() {
        e.depth -= 1;
        e.line("else");
        e.depth += 1;
        e.line(&format!("{{:halt, {tuple}}}"));
        e.close_block();
    }
    e.depth -= 1;
    e.line("catch");
    e.depth += 1;
    e.line("{:ut_loop, result} -> result");
    e.close_block();
    e.close_block();
    Ok(true)
}

pub(super) fn comprehension(e: &mut Emitter, s: &Node, items: &str) -> Result<()> {
    if controlled_loop(e, s, Some(items))? {
        return Ok(());
    }
    let tuple = state_tuple(s);
    let var = s.str("variable").unwrap_or_default();
    let header = format!("for {var} <- {items}");
    if tuple == "{}" {
        e.open_block(&format!("{header} do"));
        e.body(field(s, "body")?)?;
    } else {
        e.open_block(&format!("{tuple} = {header}, reduce: {tuple} do"));
        e.open_block(&format!("{tuple} ->"));
        e.body(field(s, "body")?)?;
        e.line(&tuple);
        e.depth -= 1;
    }
    e.close_block();
    Ok(())
}
