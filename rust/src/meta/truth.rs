//! Languages without a boolean type (Perl, and machine code) return truth
//! values as the integers 0 and 1. A function reads as returning a boolean
//! when every value it returns is 0, 1 or a truth value and every call to it
//! is used as a condition. Its literal returns then become false and true.

use std::collections::{HashMap, HashSet};

use super::tree::{Node, Value, binary, number, rewrite, walk};

const COMPARISONS: [&str; 6] = [
    "equal",
    "notEqual",
    "less",
    "lessOrEqual",
    "greater",
    "greaterOrEqual",
];

fn is_number(expression: Option<&Node>, values: &[f64]) -> bool {
    expression.is_some_and(|value| {
        value.is("Number")
            && value
                .number("value")
                .is_some_and(|number| values.contains(&number))
    })
}

fn is_logical(expression: &Node) -> bool {
    expression.is("Binary") && matches!(expression.str("operator"), Some("and" | "or"))
}

fn is_truth_value(expression: &Node, truth_functions: &HashSet<String>) -> bool {
    let operator = expression.str("operator").unwrap_or_default();
    match expression.kind.as_str() {
        "Boolean" => true,
        "Unary" => operator == "not",
        "Call" => truth_functions.contains(callee(expression)),
        "Binary" => COMPARISONS.contains(&operator) || is_logical(expression),
        _ => false,
    }
}

fn callee(call: &Node) -> &str {
    call.str("callee").unwrap_or_default()
}

/// `call != 0` and `call == 0` test a truth value written as an integer.
fn zero_test(expression: &Node) -> Option<&Node> {
    let tests = expression.is("Binary")
        && matches!(expression.str("operator"), Some("equal" | "notEqual"))
        && is_number(expression.node("right"), &[0.0]);
    expression
        .node("left")
        .filter(|left| tests && left.is("Call"))
}

/// Functions called somewhere other than as a condition.
fn used_otherwise(program: &Node, zero_only: bool) -> HashSet<String> {
    let mut as_condition: HashMap<String, usize> = HashMap::new();
    let mut all: HashMap<String, usize> = HashMap::new();
    let mut condition = |expression: Option<&Node>| {
        let Some(expression) = expression else {
            return;
        };
        let call = if !zero_only && expression.is("Call") {
            Some(expression)
        } else {
            zero_test(expression)
        };
        if let Some(call) = call {
            *as_condition.entry(callee(call).to_owned()).or_default() += 1;
        }
    };
    walk(program, |current| {
        if current.is("Call") {
            *all.entry(callee(current).to_owned()).or_default() += 1;
        }
        if current.is("If") || current.is("While") {
            condition(current.node("condition"));
        }
        if current.is("Unary") && current.str("operator") == Some("not") {
            condition(current.node("operand"));
        }
        if is_logical(current) {
            condition(current.node("left"));
            condition(current.node("right"));
        }
    });
    // A recursive return forwards a predicate unchanged. Require both
    // a condition use and a nonrecursive base case.
    for function in program.nodes("functions") {
        let Some(name) = function.str("name") else {
            continue;
        };
        let Some(uses) = as_condition.get_mut(name) else {
            continue;
        };
        if all.get(name) == Some(&*uses) {
            continue;
        }
        let mut recursive = 0;
        let mut base = false;
        if let Some(body) = function.node("body") {
            walk(body, |item| {
                if item.is("Return") {
                    if self_call(item.node("value"), name) {
                        recursive += 1;
                    } else {
                        base = true;
                    }
                }
            });
        }
        if base {
            *uses += recursive;
        }
    }
    all.into_iter()
        .filter(|(name, total)| as_condition.get(name) != Some(total))
        .map(|(name, _)| name)
        .collect()
}

fn self_call(value: Option<&Node>, name: &str) -> bool {
    value.is_some_and(|item| item.is("Call") && callee(item) == name)
}

/// Every returned value is 0, 1 or a truth value; a function nobody calls
/// must also return at least one truth value besides 0 and 1.
fn returns_bits_or_truth(body: &Node, truth_functions: &HashSet<String>, called: bool) -> bool {
    let mut values = 0;
    let mut all = true;
    let mut truth = false;
    walk(body, |current| {
        if current.is("Return") {
            values += 1;
            let value = current.node("value");
            let is_truth = value.is_some_and(|value| is_truth_value(value, truth_functions));
            truth |= is_truth;
            all &= is_truth || is_number(value, &[0.0, 1.0]);
        }
    });
    values > 0 && all && (called || truth)
}

pub fn raise_truth_functions(program: Node) -> Node {
    raise_functions(program, false)
}

/// Numeric predicate results must be used exclusively in zero tests.
/// Check the final return as well, so no path can fall through.
pub(crate) fn raise_integer_predicates(program: Node) -> Node {
    raise_functions(program, true)
}

fn integer_predicate(item: &Node) -> bool {
    let Some(body) = item.node("body") else {
        return false;
    };
    if item.str("returnType") != Some("integer")
        || !body
            .nodes("statements")
            .last()
            .is_some_and(|stmt| stmt.is("Return"))
    {
        return false;
    }
    let mut bits = true;
    walk(body, |node| {
        if node.is("Return") {
            bits &= is_number(node.node("value"), &[0.0, 1.0])
                || self_call(node.node("value"), item.str("name").unwrap_or_default());
        }
    });
    bits
}

fn raise_functions(program: Node, zero_only: bool) -> Node {
    let functions = program.node_list("functions");
    let otherwise = used_otherwise(&program, zero_only);
    let mut called = HashSet::new();
    walk(&program, |current| {
        if current.is("Call") {
            called.insert(callee(current).to_owned());
        }
    });
    let candidates: Vec<&Node> = functions
        .iter()
        .filter(|item| {
            let name = item.str("name").unwrap_or_default();
            !otherwise.contains(name)
                && (!zero_only || (called.contains(name) && integer_predicate(item)))
                && matches!(item.str("returnType"), None | Some("integer" | "boolean"))
        })
        .collect();
    // A function may return the result of another truth function, so the set
    // shrinks until every member returns only bits and truth values.
    let mut truth_functions: HashSet<String> = candidates
        .iter()
        .map(|item| item.str("name").unwrap_or_default().to_owned())
        .collect();
    loop {
        let kept: HashSet<String> = candidates
            .iter()
            .map(|item| (item.str("name").unwrap_or_default(), item))
            .filter(|(name, item)| {
                truth_functions.contains(*name)
                    && returns_bits_or_truth(
                        item.node("body").unwrap_or(item),
                        &truth_functions,
                        called.contains(*name),
                    )
            })
            .map(|(name, _)| name.to_owned())
            .collect();
        if kept.len() == truth_functions.len() {
            break;
        }
        truth_functions = kept;
    }
    if truth_functions.is_empty() {
        return program;
    }
    let raised: Vec<Node> = functions
        .into_iter()
        .map(|mut item| {
            if !truth_functions.contains(item.str("name").unwrap_or_default()) {
                return item;
            }
            if let Some(body) = item.node("body").cloned() {
                item.set("body", rewrite(body, raise_return));
            }
            if item.str("returnType").is_some() {
                item.set("returnType", "boolean");
            }
            item
        })
        .collect();
    let mut program = program;
    program.set("functions", raised);
    rewrite(program, |current| {
        let Some(call) = zero_test(&current) else {
            return current;
        };
        if !truth_functions.contains(callee(call)) {
            return current;
        }
        let call = call.clone();
        if current.str("operator") == Some("notEqual") {
            call
        } else {
            Node::new("Unary")
                .with("operator", "not")
                .with("operand", call)
        }
    })
}

fn raise_return(mut current: Node) -> Node {
    if current.is("Return") && is_number(current.node("value"), &[0.0, 1.0]) {
        let value = current
            .node("value")
            .and_then(|value| value.number("value"));
        current.set(
            "value",
            Node::new("Boolean").with("value", value == Some(1.0)),
        );
    }
    current
}

// An integer inferred for an array element or an unresolved call is a
// fallback. A missing element or a failed match can still be nullish.
fn dynamic_value(value: &Node, names: &HashSet<String>) -> bool {
    value.is("Index")
        || (value.is("Call") && value.str("type").is_none())
        || (value.is("Name") && value.str("name").is_some_and(|name| names.contains(name)))
}

fn dynamic_names(scope: &Node) -> HashSet<String> {
    let mut names = HashSet::from(["undefined".to_owned(), "null".to_owned()]);
    let mut aliases: HashMap<String, Vec<String>> = HashMap::new();
    walk(scope, |item| {
        if !matches!(item.kind.as_str(), "Declaration" | "Assignment") {
            return;
        }
        let (Some(value), Some(name)) = (item.node("value"), item.str("name")) else {
            return;
        };
        if dynamic_value(value, &names) {
            names.insert(name.to_owned());
        } else if value.is("Name")
            && let Some(source) = value.str("name")
        {
            aliases
                .entry(source.to_owned())
                .or_default()
                .push(name.to_owned());
        }
    });
    let mut pending: Vec<_> = names.iter().cloned().collect();
    while let Some(name) = pending.pop() {
        for alias in aliases.remove(&name).unwrap_or_default() {
            if names.insert(alias.clone()) {
                pending.push(alias);
            }
        }
    }
    names
}

pub(crate) fn normalize_numeric_tests(mut program: Node, language: &str) -> Node {
    if !matches!(language, "javascript" | "typescript") {
        return normalize_scope(program, language, None);
    }
    let normalize = |scope: Node| {
        let names = dynamic_names(&scope);
        normalize_scope(scope, language, Some(&names))
    };
    let functions = program.remove("functions");
    let mut main = normalize(program);
    if let Some(Value::List(items)) = functions {
        let functions = items
            .into_iter()
            .map(|item| match item {
                Value::Node(function) => Value::Node(normalize(function)),
                other => other,
            })
            .collect();
        main.set("functions", Value::List(functions));
    }
    main
}

// Python and JavaScript short-circuit operators return operands. Only
// convert their operands where the surrounding expression tests truth.
fn normalize_scope(program: Node, language: &str, names: Option<&HashSet<String>>) -> Node {
    fn predicate(parent: &mut Node, key: &str, language: &str, names: Option<&HashSet<String>>) {
        let Some(Value::Node(mut value)) = parent.remove(key) else {
            return;
        };
        if is_logical(&value) {
            predicate(&mut value, "left", language, names);
            predicate(&mut value, "right", language, names);
        }
        let kind = value.str("type");
        if (kind == Some("integer") || (language == "objc" && kind == Some("real")))
            && !names.is_some_and(|names| dynamic_value(&value, names))
        {
            let origin = value.origin.clone();
            value = binary("notEqual", value, number(0.0).with("type", "integer"))
                .with("type", "boolean");
            value.origin = origin;
        }
        parent.set(key, value);
    }
    rewrite(program, |mut current| {
        if matches!(current.kind.as_str(), "While" | "If" | "Query") {
            predicate(&mut current, "condition", language, names);
        } else if current.is("Unary") && current.str("operator") == Some("not") {
            predicate(&mut current, "operand", language, names);
        }
        current
    })
}

// Double negation distinguishes stored Perl predicates from ordinary counters.
fn map_bindings(mut current: Node, transform: impl Fn(&mut Node)) -> Node {
    match current.kind.as_str() {
        "Call" => {
            if let Some(Value::List(arguments)) = current.fields.get_mut("arguments") {
                for arg in arguments {
                    if let Value::Node(value) = arg {
                        transform(value);
                    }
                }
            }
        }
        "Binary" => {
            for side in ["left", "right"] {
                if let Some(Value::Node(value)) = current.fields.get_mut(side) {
                    transform(value);
                }
            }
        }
        "Declaration" | "Assignment" => {
            if let Some(Value::Node(value)) = current.fields.get_mut("value") {
                transform(value);
            }
        }
        _ => {}
    }
    current
}

pub(crate) fn spell_truth_bindings(program: Node, (yes, no): (&str, &str)) -> Node {
    let spell = |value: &mut Node| {
        if value.is("Boolean") {
            let truth = value.flag("value") == Some(true);
            if (truth && yes != "1") || (!truth && no != "0") {
                return;
            }
            let negate = |operand: Node| {
                Node::new("Unary")
                    .with("operator", "not")
                    .with("operand", operand)
            };
            let bit = number(if truth { 1.0 } else { 0.0 });
            *value = crate::source_origins::inherit(negate(negate(bit)), value);
        }
    };
    rewrite(program, |current| map_bindings(current, spell))
}

// Common library flags are recognized before general truth values.
pub(crate) fn predicate_bit(value: &Node) -> Option<bool> {
    if value.is("Unary")
        && value.str("operator") == Some("not")
        && let Some(inner) = value.node("operand")
        && inner.is("Unary")
        && inner.str("operator") == Some("not")
        && let Some(bit) = inner.node("operand")
        && (bit.is_number(0.0) || bit.is_number(1.0))
    {
        return Some(bit.is_number(1.0));
    }
    None
}

pub(crate) fn read_truth_binding(current: Node) -> Node {
    if let Some(bit) = predicate_bit(&current) {
        let predicate = Node::new("Boolean").with("value", bit);
        return crate::source_origins::inherit(predicate, &current);
    }
    current
}
