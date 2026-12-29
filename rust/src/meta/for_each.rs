//! The for-each loop of the meta language: ForEach { variable, array, body }.
//! Languages with a for-each syntax write it natively (the `for_each`
//! template of their description in formal/languages.rs). The others write the
//! counting loop over a fresh index whose body starts by reading the element,
//!
//! ```text
//!   for index in 0..len(a): x = a[index]; ...
//! ```
//!
//! and the rule that reads a program raises that loop back to a ForEach, so
//! that every language round-trips to the same meta program.

use std::collections::{HashMap, HashSet};

use super::tree::{Node, Value, block, name, number, rewrite, walk};

/// The names a function body and its parameters already use.
pub fn used_names(body: &Node, parameters: &[&Node]) -> HashSet<String> {
    let mut used: HashSet<String> = parameters
        .iter()
        .filter_map(|parameter| parameter.str("name").map(str::to_owned))
        .collect();
    walk(body, |current| {
        for key in ["name", "variable"] {
            used.extend(current.str(key).map(str::to_owned));
        }
    });
    used
}

/// A name for a loop index that is not in `used`.
pub fn fresh_name(used: &HashSet<String>) -> String {
    ["index", "position", "slot", "place"]
        .into_iter()
        .map(str::to_owned)
        .chain((2usize..).map(|count| format!("index-{count}")))
        .find(|candidate| !used.contains(candidate))
        .expect("a finite set cannot occupy all loop names")
}

fn mentions(tree: &Node, identifier: &str) -> bool {
    let mut found = false;
    walk(tree, |current| {
        if current.is_name(identifier) {
            found = true;
        }
    });
    found
}

/// Whether a tree assigns or declares the name, or stores into the array of
/// that name.
fn changes(tree: &Node, identifier: &str) -> bool {
    let mut found = false;
    walk(tree, |current| {
        if (current.is("Assignment") || current.is("Declaration") || current.is("IndexAssignment"))
            && current.str("name") == Some(identifier)
        {
            found = true;
        }
    });
    found
}

/// A loop that changes its own variable or the array it reads is written as
/// a counting loop everywhere: the loop variable is read-only in many
/// languages and the array may not change while it is being read.
pub fn is_plain(each: &Node) -> bool {
    let variable = each.str("variable").unwrap_or_default();
    let array = each
        .node("array")
        .and_then(|array| array.str("name"))
        .unwrap_or_default();
    let body = each.node("body").cloned().unwrap_or_else(|| block(vec![]));
    !changes(&body, variable) && !changes(&body, array)
}

/// The ForEach written out as a counting loop over the index.
fn lowered(each: &Node, index: &str, body: Node) -> Node {
    let variable = each.str("variable").unwrap_or_default();
    let array = each.node("array").cloned().unwrap_or_else(|| name(""));
    let original = each.node("body").cloned().unwrap_or_else(|| block(vec![]));
    let element_type = array
        .str("type")
        .and_then(super::types::collection_element)
        .unwrap_or("integer");
    let element = Node::new("Declaration")
        .with("name", variable)
        .with("type", element_type)
        .with(
            "value",
            Node::new("Index")
                .with("array", array.clone())
                .with("index", name(index))
                .with("type", element_type),
        )
        .with("mutable", changes(&original, variable));
    let mut statements = vec![element];
    statements.extend(body.node_list("statements"));
    Node::new("CountingLoop")
        .with("variable", index)
        .with("start", number(0.0))
        .with(
            "end",
            Node::new("Length")
                .with("array", array)
                .with("type", "integer"),
        )
        .with("body", block(statements))
}

// Read the length and elements from one snapshot, even when the
// loop body changes a value used to initialize the array.
fn bind_literals(
    tree: &mut Node,
    keep: &dyn Fn(&Node) -> bool,
    names: &mut dyn Iterator<Item = String>,
) {
    if !tree.is("Block") {
        return;
    }
    let Some(Value::List(statements)) = tree.fields.get_mut("statements") else {
        return;
    };
    if !statements
        .iter()
        .any(|value| matches!(value, Value::Node(n) if n.is("ForEach")))
    {
        return;
    }
    for mut statement in std::mem::take(statements) {
        if let Value::Node(each) = &mut statement
            && each.is("ForEach")
            && let Some(array) = each.node("array").filter(|item| item.is("ArrayLiteral"))
            && !keep(each)
        {
            let id = names.next().expect("available iteration name");
            let ty = array.str("type").unwrap_or("array").to_owned();
            let binding = Node::new("Declaration")
                .with("name", id.as_str())
                .with("type", ty.as_str())
                .with("value", array.clone())
                .with("mutable", false);
            statements.push(Value::Node(binding));
            each.set("array", name(&id).with("type", ty));
        }
        statements.push(statement);
    }
}

fn expand(
    mut tree: Node,
    names: &mut dyn Iterator<Item = String>,
    used: &HashSet<String>,
    around: &HashSet<String>,
    keep: &dyn Fn(&Node) -> bool,
) -> Node {
    bind_literals(&mut tree, keep, names);
    if tree.is("ForEach") && !keep(&tree) {
        let taken: HashSet<String> = used.union(around).cloned().collect();
        let index = fresh_name(&taken);
        let mut inner = around.clone();
        inner.insert(index.clone());
        let body = tree
            .node("body")
            .cloned()
            .map(|body| expand(body, names, used, &inner, keep))
            .unwrap_or_else(|| block(vec![]));
        return crate::source_origins::inherit(lowered(&tree, &index, body), &tree);
    }
    let mut value = |item: Value, around: &HashSet<String>| match item {
        Value::Node(node) => Value::Node(expand(node, names, used, around, keep)),
        Value::List(items) => Value::List(
            items
                .into_iter()
                .map(|item| match item {
                    Value::Node(node) => Value::Node(expand(node, names, used, around, keep)),
                    other => other,
                })
                .collect(),
        ),
        other => other,
    };
    let fields = std::mem::take(&mut tree.fields);
    for (key, item) in fields {
        tree.fields.insert(key, value(item, around));
    }
    tree
}

/// Every ForEach the `keep` test refuses becomes a counting loop. The index
/// differs from every name of the function and from the index of the loops
/// around it.
pub fn lower_for_each(mut program: Node, keep: &dyn Fn(&Node) -> bool) -> Node {
    let reserved = used_names(&program, &[]);
    let mut names = (1..)
        .map(|n| format!("utiteration{n}"))
        .filter(|id| !reserved.contains(id));
    let mut inside = |body: Node, parameters: &[&Node]| {
        let used = used_names(&body, parameters);
        expand(body, &mut names, &used, &HashSet::new(), keep)
    };
    let functions: Vec<Node> = program
        .node_list("functions")
        .into_iter()
        .map(|item| {
            let parameters = item.node_list("parameters");
            let references: Vec<&Node> = parameters.iter().collect();
            let body = item.node("body").cloned().unwrap_or_else(|| block(vec![]));
            let lowered = inside(body, &references);
            item.with("body", lowered)
        })
        .collect();
    program.set("functions", functions);
    if let Some(main) = program.node("main").cloned() {
        let lowered = inside(main, &[]);
        program.set("main", lowered);
    }
    program
}

/// `for index in 0..len(a): x = a[index]; ...` where the index is used for
/// nothing else is the loop `for x in a`.
fn raised(counting: &Node) -> Option<Node> {
    let variable = counting.str("variable")?;
    let end = counting.node("end")?;
    let array = end.node("array").filter(|_| end.is("Length"))?;
    let statements = counting.node("body")?.node_list("statements");
    let (first, rest) = statements.split_first()?;
    let reads = first.node("value")?;
    if counting.node("step").is_some()
        || !counting.node("start")?.is_number(0.0)
        || !first.is("Declaration")
        || !reads.is("Index")
        || !same_iteration_array(array, reads.node("array")?)
        || !reads.node("index")?.is_name(variable)
    {
        return None;
    }
    let remaining = block(rest.to_vec());
    if mentions(&remaining, variable)
        || array
            .str("name")
            .is_some_and(|name| changes(&remaining, name))
    {
        return None;
    }
    let mut lifted = Node::new("ForEach")
        .with("variable", first.str("name")?)
        .with("array", array.clone())
        .with("body", remaining);
    if let Some(kind) = first.str("type") {
        lifted.set("type", kind);
    }
    Some(lifted)
}

// Argument snapshots are stable, including when a machine target inlines them.
fn same_iteration_array(array: &Node, indexed: &Node) -> bool {
    match (array.kind.as_str(), indexed.kind.as_str()) {
        ("Name", "Name") => array.str("name") == indexed.str("name"),
        ("ProcessArguments", "ProcessArguments") => {
            array.flag("includeProgram").unwrap_or_default()
                == indexed.flag("includeProgram").unwrap_or_default()
        }
        _ => false,
    }
}

fn snapshot(id: &str) -> bool {
    id.strip_prefix("utiteration").is_some_and(|suffix| {
        !suffix.is_empty() && !suffix.starts_with('0') && suffix.bytes().all(|c| c.is_ascii_digit())
    })
}

pub fn raise_for_each(program: Node) -> Node {
    let mut possible = false;
    let raised_loops = rewrite(program, |current| {
        possible |= current.is("Declaration") && current.str("name").is_some_and(snapshot);
        if !current.is("CountingLoop") {
            return current;
        }
        raised(&current).unwrap_or(current)
    });
    if !possible {
        return raised_loops;
    }
    // A later use, mutation or shadowing declaration needs the named binding.
    let mut occurrences = HashMap::<String, usize>::new();
    walk(&raised_loops, |item| {
        for key in ["name", "variable", "callee"] {
            if let Some(id) = item.str(key).filter(|id| snapshot(id)) {
                *occurrences.entry(id.to_owned()).or_default() += 1;
            }
        }
    });
    rewrite(raised_loops, |mut item| {
        if !item.is("Block") {
            return item;
        }
        let mut result = Vec::<Node>::new();
        for mut each in item.node_list("statements") {
            if each.is("ForEach")
                && let Some(array) = each.node("array").filter(|a| a.is("Name"))
                && let Some(binding) = result.last().filter(|b| b.is("Declaration"))
                && let Some(value) = binding.node("value").filter(|v| v.is("ArrayLiteral"))
                && let Some(id) = binding.str("name")
                && array.is_name(id)
                && occurrences.get(id) == Some(&2)
            {
                each.set("array", value.clone());
                result.pop();
            }
            result.push(each);
        }
        item.set("statements", result);
        item
    })
}
