//! Expand radix formatting after closed calls become ordinary rows. Keep all
//! division, lookup and text operations visible to the bounded flow planner.
use super::{
    Node, binary, block, name, number, rewrite,
    sqlite_flow::FLOW_LIMIT,
    sqlite_helper::{declare, set},
    text, walk,
};
use std::collections::BTreeSet;

fn branch(condition: Node, statements: Vec<Node>) -> Node {
    Node::new("If")
        .with("condition", condition)
        .with("then", block(statements))
}
fn join(parts: Vec<Node>) -> Node {
    Node::new("Interpolation")
        .with("parts", parts)
        .with("type", "text")
}

fn operands(item: &Node) -> Option<(&Node, &Node)> {
    if !matches!(item.kind.as_str(), "Declaration" | "Assignment" | "Print") {
        return None;
    }
    let args = item
        .node("value")
        .filter(|v| v.is("FormatIntegerRadix"))?
        .nodes("arguments");
    let [input, base] = args.as_slice() else {
        return None;
    };
    args.iter()
        .all(|v| v.is("Number") || v.is("Name"))
        .then_some((*input, *base))
}

fn format_value(item: &Node, digits: &str, fresh: &mut impl FnMut() -> String) -> Vec<Node> {
    let Some((input, base)) = operands(item) else {
        return vec![item.clone()];
    };
    let n = fresh();
    let result = fresh();
    let negative = binary("less", input.clone(), number(0.0));
    let valid = binary(
        "and",
        binary("greaterOrEqual", base.clone(), number(2.0)),
        binary("lessOrEqual", base.clone(), number(36.0)),
    );
    let digit = Node::new("Index")
        .with("array", name(digits))
        .with("index", binary("remainder", name(&n), base.clone()));
    vec![
        declare(&result, text("")).with("type", "text"),
        declare(&n, input.clone()),
        branch(
            valid,
            vec![
                branch(
                    negative.clone(),
                    vec![set(&n, binary("subtract", number(0.0), input.clone()))],
                ),
                branch(
                    binary("equal", name(&n), number(0.0)),
                    vec![set(&result, text("0"))],
                ),
                Node::new("While")
                    .with("condition", binary("greater", name(&n), number(0.0)))
                    .with(
                        "body",
                        block(vec![
                            set(&result, join(vec![digit, name(&result)])),
                            set(&n, binary("divide", name(&n), base.clone())),
                        ]),
                    ),
                branch(
                    negative,
                    vec![set(&result, join(vec![text("-"), name(&result)]))],
                ),
            ],
        ),
        item.clone().with("value", join(vec![name(result)])),
    ]
}

pub(super) fn lower(program: Node) -> Node {
    let Some(main) = program
        .node("main")
        .filter(|_| program.nodes("functions").is_empty())
    else {
        return program;
    };
    let mut used = BTreeSet::new();
    let mut count = 0;
    walk(main, |item| {
        if operands(item).is_some() {
            count += 1;
        }
        for field in ["name", "variable"] {
            if let Some(id) = item.str(field) {
                used.insert(id.to_owned());
            }
        }
    });
    // Each formatting site emits at least twelve flow steps.
    if count == 0 || count * 12 > FLOW_LIMIT {
        return program;
    }
    let mut id = 0;
    let mut fresh = || loop {
        let key = format!("utradix{id}");
        id += 1;
        if !used.contains(&key) {
            break key;
        }
    };
    let digits = fresh();
    let main = rewrite(main.clone(), |item| {
        if item.get("statements").is_none() {
            return item;
        }
        let statements: Vec<_> = item
            .nodes("statements")
            .into_iter()
            .flat_map(|row| format_value(row, &digits, &mut fresh))
            .collect();
        item.with("statements", statements)
    });
    let elements: Vec<_> = "0123456789abcdefghijklmnopqrstuvwxyz"
        .chars()
        .map(|c| text(c.to_string()))
        .collect();
    let mut statements = main.node_list("statements");
    statements.insert(
        0,
        declare(
            &digits,
            Node::new("ArrayLiteral").with("elements", elements),
        )
        .with("type", "array<text>"),
    );
    program.with("main", main.with("statements", statements))
}

// A pure forwarding body can use the shared parser in its own frame.
// Keep the call target so the closed-input checker still validates every call.
pub(super) fn expand_parser(function: &Node) -> Option<Node> {
    let params = function.nodes("parameters");
    let [digits, base] = params.as_slice() else {
        return None;
    };
    if function.str("returnType")? != "integer"
        || digits.str("type")? != "text"
        || base.str("type")? != "integer"
        || digits.str("name")? == base.str("name")?
    {
        return None;
    }
    let rows = function.node("body")?.nodes("statements");
    let item = match rows.as_slice() {
        [ret] if ret.is("Return") => ret,
        [decl, ret]
            if decl.is("Declaration")
                && ret.is("Return")
                && ret.node("value")?.is("Name")
                && ret.node("value")?.str("name")? == decl.str("name")? =>
        {
            decl
        }
        _ => return None,
    };
    let operands = item
        .node("value")
        .filter(|v| v.is("ParseIntegerRadix"))?
        .nodes("arguments");
    if operands.len() != params.len()
        || !operands
            .iter()
            .zip(params)
            .all(|(v, p)| v.is("Name") && v.str("name") == p.str("name"))
    {
        return None;
    }
    Some(super::integer_arithmetic::radix_parser().with("name", function.str("name")?))
}
