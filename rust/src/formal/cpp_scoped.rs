//! Resolve standard stream imports only in closed calls to string predicates.
use crate::meta::{
    Node, binary, block, name, number, rewrite_opt, runtime_operations::operation,
    types::infer_types, walk,
};

const POSITION: &str = "utposition";

// UTF-8 matches begin and end at scalar boundaries. Use scalar slices only
// for presence tests, never for byte offsets.
fn search(receiver: &str, needle: &str, hit: &Node, miss: &Node) -> Option<Node> {
    let length = |id: &str| operation("TextLength")?.expression(vec![name(id)]);
    let end = binary("add", name(POSITION), length(needle)?);
    let part =
        operation("TextSlice")?.expression(vec![name(receiver), name(POSITION), end.clone()])?;
    let comparison = operation("TextCompare")?.expression(vec![part, name(needle)])?;
    let test = Node::new("If")
        .with("condition", binary("equal", comparison, number(0.0)))
        .with("then", block(vec![hit.clone()]));
    let advance = Node::new("Assignment")
        .with("name", POSITION)
        .with("operator", "=")
        .with("value", binary("add", name(POSITION), number(1.0)));
    Some(block(vec![
        Node::new("Declaration")
            .with("name", POSITION)
            .with("type", "integer")
            .with("value", number(0.0))
            .with("mutable", true),
        Node::new("While")
            .with("condition", binary("lessOrEqual", end, length(receiver)?))
            .with("body", block(vec![test, advance])),
        miss.clone(),
    ]))
}

fn predicate(function: &Node) -> Option<Node> {
    let parameters = function.nodes("parameters");
    let [first, second] = parameters.as_slice() else {
        return None;
    };
    let receiver = first.str("name")?;
    let needle = second.str("name")?;
    if first.str("cppType")? != "source:const std :: string &"
        || second.str("cppType")? != "source:const char *"
        || function.str("returnType")? != "integer"
        || receiver.to_lowercase() == needle.to_lowercase()
        || [receiver, needle]
            .iter()
            .any(|s| s.eq_ignore_ascii_case(POSITION))
    {
        return None;
    }
    let body = function.node("body")?;
    let statements = body.nodes("statements");
    let [test, fallback] = statements.as_slice() else {
        return None;
    };
    let choice = test.node("then")?.nodes("statements");
    let [selected] = choice.as_slice() else {
        return None;
    };
    if !test.is("If")
        || test.node("otherwise").is_some()
        || ![selected, fallback]
            .iter()
            .all(|item| item.is("Return") && item.node("value").is_some_and(|v| v.is("Number")))
    {
        return None;
    }
    let condition = test.node("condition")?;
    let left = condition.node("left")?;
    let right = condition.node("right")?;
    let arguments = left.nodes("arguments");
    let [arg] = arguments.as_slice() else {
        return None;
    };
    if !left.is("Call")
        || left.str("callee")? != format!("{receiver}.find")
        || !arg.is("Name")
        || arg.str("name")? != needle
        || !right.is("Name")
        || right.str("name")? != "std::string::npos"
    {
        return None;
    }
    let (hit, miss) = match condition.str("operator")? {
        "equal" => (fallback, selected),
        "notEqual" => (selected, fallback),
        _ => return None,
    };
    let mut lowered = search(receiver, needle, hit, miss)?;
    lowered.origin.clone_from(&body.origin);
    let params: Vec<_> = [receiver, needle]
        .into_iter()
        .map(|id| Node::new("Parameter").with("name", id).with("type", "text"))
        .collect();
    Some(
        function
            .clone()
            .with("parameters", params)
            .with("body", lowered),
    )
}

// All names must already have resolved to printing or direct calls.
// The literal arguments prove the two C strings have no embedded NUL.
fn resolved(main: &Node, callee: &str) -> bool {
    let mut safe = true;
    let mut calls = 0;
    walk(main, |item| {
        safe &= match item.kind.as_str() {
            "Block" | "Boolean" | "Text" | "Blank" | "Comment" => true,
            "Import" => matches!(
                item.str("text"),
                Some("using namespace std" | "using std::cout" | "using std::endl")
            ),
            "If" => item.node("condition").is_some_and(|v| v.is("Boolean")),
            "Print" => item.node("value").is_some_and(|v| v.is("Call")),
            "Call" => {
                calls += 1;
                let args = item.nodes("arguments");
                item.str("callee") == Some(callee)
                    && args.len() == 2
                    && args
                        .iter()
                        .all(|a| a.is("Text") && a.str("value").is_some_and(|s| !s.contains('\0')))
            }
            _ => false,
        };
    });
    safe && calls > 0
}

pub(crate) fn lower_scoped(program: Node, to: &str) -> Node {
    if to == "cpp" || !program.nodes("mainParameters").is_empty() {
        return program;
    }
    let functions = program.nodes("functions");
    let [function] = functions.as_slice() else {
        return program;
    };
    let imports = program.texts("imports");
    if !["#include <string>", "#include <iostream>"]
        .iter()
        .all(|&id| imports.iter().any(|s| s == id))
    {
        return program;
    }
    if let Some(main) = program.node("main")
        && let Some(lowered) = predicate(function)
        && lowered.str("name").is_some_and(|id| resolved(main, id))
        && let Some(clean) = rewrite_opt(main.clone(), |s| (!s.is("Import")).then_some(s))
    {
        return infer_types(program.with("functions", vec![lowered]).with("main", clean));
    }
    program
}
