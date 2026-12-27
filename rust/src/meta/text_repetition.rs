//! A portable append loop for Python repetition and its bounded SQLite form.
use super::sql_values::writes_unescaped;
use super::sqlite_recurrence::{executable_statements, integer_literal};
use super::{Node, block, number, same_meaning, text};
use std::collections::{BTreeMap, BTreeSet};

fn typed_name(name: &str, kind: &str) -> Node {
    Node::new("Name").with("name", name).with("type", kind)
}

fn returned(value: Node) -> Node {
    Node::new("Return").with("value", value)
}

pub(crate) fn definition(
    name: &str,
    reversed: bool,
    count_type: &str,
    mut fresh: impl FnMut(&str) -> String,
) -> Node {
    let word = fresh("repeat-value");
    let count = fresh("repeat-count");
    let value = typed_name(&word, "text");
    let times = typed_name(&count, count_type);
    let statements = if count_type == "boolean" {
        vec![
            Node::new("If")
                .with("condition", times)
                .with("then", block(vec![returned(value)])),
            returned(text("").with("type", "text")),
        ]
    } else {
        let result = fresh("repeat-result");
        let index = fresh("repeat-index");
        let built = typed_name(&result, "text");
        vec![
            Node::new("Declaration")
                .with("name", result.as_str())
                .with("type", "text")
                .with("value", text("").with("type", "text"))
                .with("mutable", true),
            Node::new("CountingLoop")
                .with("variable", index)
                .with("start", number(0.0).with("type", "integer"))
                .with("end", times)
                .with(
                    "body",
                    block(vec![
                        Node::new("Assignment")
                            .with("name", result)
                            .with("operator", "=")
                            .with(
                                "value",
                                Node::new("Interpolation")
                                    .with("parts", vec![built.clone(), value])
                                    .with("type", "text"),
                            ),
                    ]),
                ),
            returned(built),
        ]
    };
    let mut parameters = vec![
        Node::new("Parameter")
            .with("name", word)
            .with("type", "text"),
        Node::new("Parameter")
            .with("name", count)
            .with("type", count_type),
    ];
    if reversed {
        parameters.reverse();
    }
    Node::new("Function")
        .with("name", name)
        .with("parameters", parameters)
        .with("returnType", "text")
        .with("blankAfter", true)
        .with("body", block(statements))
        .with("comments", Vec::<String>::new())
}

pub(crate) type Rows = Vec<(String, f64)>;

// Match the full function so that extra effects cannot be dropped.
fn matches_loop(function: &Node, reversed: bool) -> Option<()> {
    let name = function.str("name")?;
    let [word, count] = function.nodes("parameters").try_into().ok()?;
    let (word, count) = if reversed {
        (count, word)
    } else {
        (word, count)
    };
    let [result, loop_, _] = executable_statements(function.node("body")?)
        .try_into()
        .ok()?;
    let roles = [
        word.str("name")?,
        count.str("name")?,
        result.str("name")?,
        loop_.str("variable")?,
    ];
    if word.str("type")? != "text"
        || count.str("type")? != "integer"
        || function.str("returnType")? != "text"
        || roles
            .iter()
            .enumerate()
            .any(|(i, role)| role.is_empty() || roles[..i].contains(role))
    {
        return None;
    }
    let expected = definition(name, reversed, "integer", |role| {
        match role {
            "repeat-value" => roles[0],
            "repeat-count" => roles[1],
            "repeat-result" => roles[2],
            "repeat-index" => roles[3],
            _ => unreachable!("known repetition binding"),
        }
        .to_owned()
    });
    same_meaning(function, &expected).then_some(())
}

// A forwarding function must pass each parameter once and preserve types.
fn repetition_order<'a>(
    mut function: &'a Node,
    functions: &BTreeMap<&str, &'a Node>,
    used: &mut BTreeSet<&'a str>,
) -> Option<bool> {
    let mut path = BTreeSet::new();
    let mut reversed = None;
    loop {
        let name = function.str("name")?;
        if !path.insert(name) || !function.is("Function") || function.str("returnType")? != "text" {
            return None;
        }
        used.insert(name);
        let params = function.nodes("parameters");
        let [first, second] = params.as_slice() else {
            return None;
        };
        let swap = first.str("type")? == "integer";
        reversed.get_or_insert(swap);
        if matches_loop(function, swap).is_some() {
            return reversed;
        }
        let [result] = function.node("body")?.nodes("statements").try_into().ok()?;
        let call = result.node("value")?;
        let next = *functions.get(call.str("callee")?)?;
        let args = call.nodes("arguments");
        let targets = next.nodes("parameters");
        if !result.is("Return")
            || !call.is("Call")
            || args.len() != 2
            || targets.len() != 2
            || first.str("name")? == second.str("name")?
            || args[0].str("name")? == args[1].str("name")?
            || !args.iter().zip(targets).all(|(arg, target)| {
                arg.is("Name")
                    && params.iter().any(|p| {
                        p.str("name") == arg.str("name") && p.str("type") == target.str("type")
                    })
            })
        {
            return None;
        }
        function = next;
    }
}

// Bound cumulative work, including empty strings. Every prefix is materialized.
pub(crate) fn bounded(rows: &[(String, f64)]) -> bool {
    if rows.is_empty() || rows.len() > 4096 {
        return false;
    }
    let mut budget = 8_000_000_f64;
    for (word, n) in rows {
        if !writes_unescaped(word) || n.is_sign_negative() || n.fract() != 0.0 || *n > 4096.0 {
            return false;
        }
        budget -= (1 + word.encode_utf16().count()) as f64 * (n + 1.0) * (n + 2.0) / 2.0;
    }
    budget >= 0.0
}

pub(crate) fn plan(program: &Node) -> Option<Rows> {
    let definitions = program.nodes("functions");
    if definitions.is_empty() || definitions.len() > 16 {
        return None;
    }
    let mut functions = BTreeMap::new();
    for function in definitions {
        if functions.insert(function.str("name")?, function).is_some() {
            return None;
        }
    }
    let mut used = BTreeSet::new();
    let main = program.node("main")?;
    if ["definitions", "imports", "mainParameters"]
        .iter()
        .any(|key| !program.nodes(key).is_empty() || !program.texts(key).is_empty())
        || !main.nodes("parameters").is_empty()
        || !main.texts("parameters").is_empty()
    {
        return None;
    }
    let mut rows = Vec::new();
    for item in executable_statements(main) {
        let call = item.node("value")?;
        let [word, count] = call.nodes("arguments").try_into().ok()?;
        let reversed =
            repetition_order(functions.get(call.str("callee")?)?, &functions, &mut used)?;
        let (word, count) = if reversed {
            (count, word)
        } else {
            (word, count)
        };
        if !item.is("Print")
            || item.flag("newline") != Some(true)
            || !call.is("Call")
            || !word.is("Text")
        {
            return None;
        }
        rows.push((word.str("value")?.to_owned(), integer_literal(count)?));
    }
    (used.len() == functions.len() && bounded(&rows)).then_some(rows)
}

pub(crate) fn lift(rows: Rows) -> Vec<Node> {
    let callee = "sqlite-repeat";
    let mut statements = vec![definition(callee, false, "integer", str::to_owned)];
    statements.extend(rows.into_iter().map(|(word, n)| {
        Node::new("Print").with("newline", true).with(
            "value",
            Node::new("Call")
                .with("callee", callee)
                .with("arguments", vec![text(word), number(n)]),
        )
    }));
    statements
}
