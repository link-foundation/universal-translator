//! Keep integer results folded from text wide through their callers. Only
//! direct bindings used for comparisons or printing qualify. In particular,
//! never silently change the type of an index or a runtime argument.

use super::languages::Syntax;
use crate::meta::{GrammarError, Node, rewrite, walk};
use std::collections::{HashMap, HashSet};

fn width(id: &str) -> Option<&'static str> {
    match id {
        "c" | "objc" | "cpp" => Some("long long"),
        "java" | "csharp" => Some("long"),
        "kotlin" => Some("Long"),
        "r" => Some("numeric"),
        "crystal" => Some("Int64"),
        _ => None,
    }
}

pub(super) fn type_name(id: &str, item: &Node) -> Option<&'static str> {
    width(id).filter(|_| item.flag("wideAccumulator") == Some(true))
}

pub(super) fn declaration(id: &str, item: &Node, initial: &str) -> Option<String> {
    let kind = type_name(id, item)?;
    let name = item.str("name")?;
    if id == "crystal" {
        // The method's result and its callers infer their width from the seed.
        return item
            .node("value")?
            .is("Number")
            .then(|| format!("{name} = {initial}_i64"));
    }
    if id == "r" {
        // A numeric seed keeps products out of R's 32-bit integer arithmetic.
        let value = initial.strip_suffix('L').unwrap_or(initial);
        return Some(format!("{name} <- {value}"));
    }
    if id == "kotlin" {
        let binding = if item.flag("mutable") == Some(true) {
            "var"
        } else {
            "val"
        };
        return Some(format!("{binding} {name}: Long = {initial}"));
    }
    Some(format!("{kind} {name} = {initial};"))
}

fn multiplied(value: &Node, name: &str) -> bool {
    let product = if value.str("operator") == Some("multiply") {
        Some(value)
    } else {
        value.node("left")
    };
    product.is_some_and(|p| {
        p.str("operator") == Some("multiply")
            && ["left", "right"]
                .iter()
                .any(|key| p.node(key).is_some_and(|v| v.is_name(name)))
    })
}

fn accumulator<'a>(item: &'a Node, input_type: &str) -> Option<&'a str> {
    if item.str("returnType") != Some("integer")
        || !item
            .nodes("parameters")
            .iter()
            .any(|p| p.str("type") == Some(input_type))
    {
        return None;
    }
    let body = item.node("body")?;
    let last = *body.nodes("statements").last()?;
    let returned = last.node("value")?;
    if !last.is("Return") || !returned.is("Name") {
        return None;
    }
    let name = returned.str("name")?;
    let (mut seeds, mut updates, mut reads, mut valid) = (0, 0, 0, true);
    walk(body, |n| {
        if n.is("Return") && !n.node("value").is_some_and(|v| v.is_name(name)) {
            valid = false;
        }
        if n.str("name") != Some(name) {
            return;
        }
        match n.kind.as_str() {
            "Name" => reads += 1,
            "Declaration"
                if n.str("type") == Some("integer")
                    && n.node("value").is_some_and(|v| v.is("Number")) =>
            {
                seeds += 1
            }
            "Assignment" if n.node("value").is_some_and(|v| multiplied(v, name)) => updates += 1,
            _ => valid = false,
        }
    });
    (valid && seeds == 1 && updates > 0 && reads == updates + 1).then_some(name)
}

fn callers(program: &Node, callee: &str) -> Option<HashSet<String>> {
    let main = program.node("main")?;
    let names: HashSet<_> = main
        .nodes("statements")
        .into_iter()
        .filter(|n| {
            n.is("Declaration")
                && n.node("value").and_then(|v| v.str("callee")) == Some(callee)
                && n.flag("mutable") != Some(true)
        })
        .filter_map(|n| n.str("name").map(str::to_owned))
        .collect();
    if names.is_empty() {
        return None;
    }
    let (mut calls, mut uses, mut permitted, mut declarations) = (0, 0, 0, 0);
    walk(program, |n| {
        if n.str("callee") == Some(callee) {
            calls += 1;
        }
    });
    let binding = |v: &Node| v.str("name").is_some_and(|id| names.contains(id));
    let result = |v: &Node| v.is("Name") && binding(v);
    walk(main, |n| {
        if n.is("Declaration") && binding(n) {
            declarations += 1;
        }
        if result(n) {
            uses += 1;
        }
        if n.is("Print") && n.node("value").is_some_and(result) {
            permitted += 1;
        }
        if n.is("Binary") && n.str("operator").is_some_and(super::lowering::is_relation) {
            for key in ["left", "right"] {
                if n.node(key).is_some_and(result) {
                    permitted += 1;
                }
            }
        }
    });
    (calls == names.len() && declarations == calls && uses == permitted).then_some(names)
}

fn mark(body: &Node, names: &HashSet<String>) -> Node {
    rewrite(body.clone(), |mut n| {
        if (n.is("Declaration") || n.is("Name"))
            && n.str("name").is_some_and(|id| names.contains(id))
        {
            n.set("wideAccumulator", true);
        }
        n
    })
}

// A scaled term can flow back through a temporary in the same loop.
// Forget a temporary as soon as its value is replaced.
fn scaled_feedback(body: &Node) -> bool {
    let mut sums = HashMap::new();
    for statement in body.nodes("statements") {
        if !matches!(statement.kind.as_str(), "Declaration" | "Assignment") {
            continue;
        }
        let Some(name) = statement.str("name") else {
            continue;
        };
        let sum = statement.node("value").and_then(|value| {
            if value.is("Name") {
                sums.get(value.str("name")?).copied()
            } else {
                Some(value)
            }
        });
        sums.remove(name);
        let Some(sum) = sum else { continue };
        if sum.str("type") != Some("integer")
            || !matches!(sum.str("operator"), Some("add" | "subtract"))
        {
            continue;
        }
        if statement.is("Assignment")
            && ["left", "right"]
                .iter()
                .filter_map(|side| sum.node(side))
                .any(|term| term.str("operator") == Some("multiply") && multiplied(term, name))
        {
            return true;
        }
        sums.insert(name, sum);
    }
    false
}

fn array_feedback(value: &Node, name: &str) -> bool {
    let (Some(left), Some(right)) = (value.node("left"), value.node("right")) else {
        return false;
    };
    let terms = [left, right];
    let reads_array =
        |term: &Node| term.is("Index") && term.node("array").is_some_and(|a| a.is_name(name));
    // Two earlier terms of the same array can grow like Fibonacci numbers.
    if value.str("operator") == Some("add") && terms.into_iter().all(reads_array) {
        return true;
    }
    // A convolution can accumulate many small products before any carry.
    terms.into_iter().any(reads_array)
        && terms
            .into_iter()
            .any(|term| term.str("operator") == Some("multiply"))
}

// A local positional fold may overflow even though all literals fit.
// Text parsers have separate caller and index analysis.
fn local_fold(program: &Node) -> bool {
    let mut found = false;
    let mut detect = |item: &Node| {
        if matches!(item.kind.as_str(), "CountingLoop" | "While" | "ForEach") {
            found |= item.node("body").is_some_and(scaled_feedback);
        }
        if (item.is("Assignment") || item.is("IndexAssignment"))
            && let (Some(value), Some(name)) = (item.node("value"), item.str("name"))
            && value.str("type") == Some("integer")
            && matches!(value.str("operator"), Some("add" | "subtract"))
        {
            if item.is("IndexAssignment") {
                found |= array_feedback(value, name);
                return;
            }
            // Doubling by self-addition grows just as fast as multiplying by two.
            found |= value.str("operator") == Some("add")
                && ["left", "right"]
                    .iter()
                    .all(|side| value.node(side).is_some_and(|term| term.is_name(name)));
            found |= ["left", "right"]
                .iter()
                .filter_map(|side| value.node(side))
                .any(|product| {
                    product.str("operator") == Some("multiply")
                        && multiplied(product, name)
                        && ["left", "right"]
                            .iter()
                            .filter_map(|side| product.node(side))
                            .any(|factor| {
                                factor.is("Number")
                                    && factor.number("value").is_some_and(|n| n.abs() >= 2.0)
                            })
                });
        }
    };
    if let Some(main) = program.node("main") {
        walk(main, &mut detect);
    }
    for f in program.nodes("functions") {
        if accumulator(f, "text").is_none()
            && let Some(body) = f.node("body")
        {
            walk(body, &mut detect);
        }
    }
    found
}

// Even 2^31 exceeds signed int. Limit the work per node on long chains.
fn factors(item: &Node, limit: i32) -> i32 {
    if limit <= 1 || item.str("operator") != Some("multiply") || item.str("type") != Some("integer")
    {
        return 1;
    }
    let left = item.node("left").map_or(1, |n| factors(n, limit - 1));
    left + item.node("right").map_or(1, |n| factors(n, limit - left))
}

// Scalar parameters, products and arithmetic helpers must agree on width.
pub(super) fn scalar_syntax(program: &Node, mut syntax: Syntax) -> Syntax {
    if matches!(syntax.id, "java" | "csharp" | "kotlin" | "crystal")
        || (syntax.id == "cpp" && syntax.version.is_none())
    {
        return native_syntax(program, syntax);
    }
    if !matches!(syntax.id, "c" | "objc" | "r") {
        return syntax;
    }
    let mut magnitude = 0.0_f64;
    let mut degree = 1;
    let mut scales = false;
    walk(program, |item| {
        if item.is("FileSize") || item.is("ParseIntegerRadix") {
            magnitude = f64::INFINITY;
        } else if item.is("Number") && item.str("type") != Some("real") {
            magnitude = magnitude.max(item.number("value").map_or(f64::INFINITY, f64::abs));
        }
        // Successive place values can outgrow the largest literal by many orders.
        if item.is("Assignment")
            && let (Some(value), Some(name)) = (item.node("value"), item.str("name"))
            && value.str("operator") == Some("multiply")
            && value.str("type") == Some("integer")
            && multiplied(value, name)
        {
            scales |= ["left", "right"].iter().any(|key| {
                value.node(key).is_some_and(|factor| {
                    factor.is("Number") && factor.number("value").is_some_and(|n| n.abs() >= 2.0)
                })
            });
        }
        degree = degree.max(factors(item, 31));
        scales |= product_remainder(item);
        // R lowers truncating division and remainder to calls. Their
        // operands have to fit before the callee can reduce them.
        if syntax.id == "r" && item.is("Call") {
            scales |= item.nodes("arguments").into_iter().any(computed_product);
        }
    });
    // Each digit can be tiny even when their positional value exceeds int.
    let array_fold = program
        .nodes("functions")
        .iter()
        .any(|f| accumulator(f, "array").is_some());
    if scales || array_fold || local_fold(program) || magnitude.powi(degree) > f64::from(i32::MAX) {
        // Unsuffixed R numbers are doubles. Positional folds can exceed
        // 32-bit integer arithmetic even when each digit is small.
        if syntax.id == "r" {
            syntax.number_suffix = None;
            return syntax;
        }
        syntax.number_suffix = Some("LL");
        if let Some(types) = &mut syntax.types {
            types.integer = "long long";
        }
    }
    syntax
}

pub(super) fn wide_argument(syntax: &Syntax, part: &Node) -> bool {
    matches!(syntax.id, "c" | "objc")
        && syntax.number_suffix == Some("LL")
        && part.str("type") == Some("integer")
}

// Array elements and lengths can still have type int. Convert them for %lld.
pub(super) fn variadic_value(syntax: &Syntax, part: &Node, value: String) -> String {
    if wide_argument(syntax, part) {
        format!("(long long) ({value})")
    } else {
        value
    }
}

// Removing a cast on a real value would lose the truncation.
pub(crate) fn check_casts(program: Node, id: &str) -> Result<Node, GrammarError> {
    let mut invalid = false;
    let checked = rewrite(program, |mut item| {
        if id == "java"
            && item.is("Call")
            && item.str("callee") == Some("int")
            && let [value] = item.nodes("arguments").as_slice()
            && bounded_remainder(value)
        {
            return (**value).clone();
        }
        if matches!(id, "java" | "kotlin") {
            return index_conversion(item, false, None);
        }
        if item.remove("cWideCast").is_some() && item.str("type") != Some("integer") {
            invalid = true;
        }
        item
    });
    if invalid {
        return Err(GrammarError::new(
            "A long long cast needs an integer operand",
        ));
    }
    Ok(checked)
}

pub(super) fn widen(program: &Node, syntax: &Syntax) -> Option<Node> {
    let id = syntax.id;
    if id == "kotlin" && syntax.number_suffix == Some("L") {
        // Only array sizes and indices need checked narrowing. The text
        // helpers take Number so that they can clip out-of-range positions.
        return Some(rewrite(program.clone(), |item| {
            if matches!(item.kind.as_str(), "Index" | "IndexAssignment" | "NewArray") {
                index_conversion(item, true, None)
            } else {
                item
            }
        }));
    }
    if matches!(id, "csharp" | "crystal") && syntax.number_suffix.is_some() {
        return None;
    }
    if id == "java" && syntax.types.is_some_and(|t| t.integer == "long") {
        return Some(rewrite(program.clone(), |item| {
            index_conversion(item, true, syntax.version)
        }));
    }
    if id == "cpp" && syntax.types.is_some_and(|t| t.integer == "std::int64_t") {
        return None;
    }
    width(id)?;
    let mut results = HashSet::new();
    let mut replacements = Vec::new();
    for (i, item) in program.nodes("functions").iter().enumerate() {
        if let Some(local) = accumulator(item, "text")
            && let Some(bindings) = callers(program, item.str("name")?)
        {
            results.extend(bindings);
            replacements.push((
                i,
                mark(item.node("body")?, &HashSet::from([local.to_owned()])),
            ));
        }
    }
    if results.is_empty() {
        return None;
    }
    let mut functions = program.node_list("functions");
    for (i, body) in replacements {
        functions[i].set("body", body);
        functions[i].set("wideAccumulator", true);
    }
    Some(
        program
            .clone()
            .with("functions", functions)
            .with("main", mark(program.node("main")?, &results)),
    )
}

// Both factors fit int, but their product may need 64 bits before the
// comparison or remainder. Only widen when the final result still fits.
fn positive_int(n: &Node) -> bool {
    n.is("Number")
        && n.str("type") == Some("integer")
        && n.number("value")
            .is_some_and(|value| value > 0.0 && value <= f64::from(i32::MAX))
}

fn scaled(n: &Node) -> bool {
    n.str("operator") == Some("multiply")
        && n.node("left")
            .is_some_and(|left| left.is("Name") && left.str("type") == Some("integer"))
        && n.node("right").is_some_and(positive_int)
}

fn bounded_remainder(n: &Node) -> bool {
    n.str("operator") == Some("remainder")
        && n.node("left").is_some_and(scaled)
        && n.node("right").is_some_and(positive_int)
}

// The product is evaluated before reduction and can exceed int even
// when every literal and the remainder itself fit.
fn computed_product(product: &Node) -> bool {
    product.str("operator") == Some("multiply")
        && product.str("type") == Some("integer")
        && ["left", "right"]
            .iter()
            .any(|side| product.node(side).is_some_and(|term| !term.is("Number")))
}

fn product_remainder(n: &Node) -> bool {
    matches!(n.str("operator"), Some("remainder" | "modulo"))
        && n.node("left").is_some_and(computed_product)
}

pub(super) fn operation(
    syntax: &Syntax,
    expression: &Node,
    left: &str,
    operator: &str,
    right: &str,
) -> String {
    let id = syntax.id;
    if syntax.number_suffix.is_none() && matches!(id, "java" | "cpp") {
        let suffix = if id == "java" { "L" } else { "LL" };
        if bounded_remainder(expression) {
            let result = format!("{left}{suffix} % {right}");
            return if id == "java" {
                format!("(int) ({result})")
            } else {
                result
            };
        }
        if expression
            .str("operator")
            .is_some_and(super::lowering::is_relation)
        {
            let widen = |side| {
                if expression.node(side).is_some_and(scaled) {
                    suffix
                } else {
                    ""
                }
            };
            return format!(
                "{left}{} {operator} {right}{}",
                widen("left"),
                widen("right")
            );
        }
    }
    format!("{left} {operator} {right}")
}

// Keep the same width through synthesized arithmetic helpers and calls.
// Small bounded products can still use operation() with native int storage.
fn native_syntax(program: &Node, mut syntax: Syntax) -> Syntax {
    // Only these writers promote individual products in operation().
    let local_products = matches!(syntax.id, "java" | "cpp");
    let mut magnitude = 0.0_f64;
    let mut degree = 1;
    let (mut products, mut bounded, mut scale) = (0, 0, false);
    walk(program, |n| {
        if n.is("FileSize") || n.is("ParseIntegerRadix") {
            magnitude = f64::INFINITY;
        } else if n.is("Number") && n.str("type") != Some("real") {
            magnitude = magnitude.max(n.number("value").map_or(f64::INFINITY, f64::abs));
        }
        if n.str("operator") == Some("multiply") && n.str("type") == Some("integer") {
            products += 1;
            degree = degree.max(factors(n, 31));
        }
        if bounded_remainder(n) {
            bounded += i32::from(local_products);
        } else {
            scale |= product_remainder(n);
        }
        if local_products && n.str("operator").is_some_and(super::lowering::is_relation) {
            for side in ["left", "right"] {
                if n.node(side).is_some_and(scaled) {
                    bounded += 1;
                }
            }
        }
        if n.is("Assignment")
            && let (Some(value), Some(name)) = (n.node("value"), n.str("name"))
            && value.str("operator") == Some("multiply")
            && multiplied(value, name)
        {
            scale |= ["left", "right"].iter().any(|side| {
                value.node(side).is_some_and(|factor| {
                    positive_int(factor) && factor.number("value").is_some_and(|v| v >= 2.0)
                })
            });
        }
    });
    let array_fold = program
        .nodes("functions")
        .iter()
        .any(|f| accumulator(f, "array").is_some());
    if !scale
        && magnitude <= f64::from(i32::MAX)
        && (products <= bounded || magnitude.powi(degree) <= f64::from(i32::MAX))
        && !array_fold
        && !local_fold(program)
    {
        return syntax;
    }
    if syntax.id == "crystal" {
        syntax.number_suffix = Some("_i64");
        return syntax;
    }
    let cpp = syntax.id == "cpp";
    syntax.number_suffix = Some(if cpp { "LL" } else { "L" });
    if let Some(types) = &mut syntax.types {
        types.integer = if cpp {
            "std::int64_t"
        } else {
            width(syntax.id).unwrap_or(types.integer)
        };
    }
    syntax
}

pub(super) fn java_index_operand(value: &Node) -> Option<&Node> {
    fn argument<'a>(call: &'a Node, callee: &str) -> Option<&'a Node> {
        if call.is("Call")
            && call.str("callee") == Some(callee)
            && let [arg] = call.nodes("arguments").as_slice()
        {
            return Some(*arg);
        }
        None
    }
    argument(value, "Math.toIntExact")
        .or_else(|| argument(argument(value, "Integer.parseInt")?, "Long.toString"))
}

// Java array positions are int even when their elements are long.
fn index_conversion(mut item: Node, writing: bool, version: Option<&str>) -> Node {
    let convert = |value: &Node| {
        if writing {
            // Before Math.toIntExact, the signed decimal parser provides
            // a checked conversion without wrapping an oversized index.
            if matches!(version, Some("1.4" | "5")) {
                let decimal = Node::new("Call")
                    .with("callee", "Long.toString")
                    .with("arguments", vec![value.clone()])
                    .with("type", "text");
                return Node::new("Call")
                    .with("callee", "Integer.parseInt")
                    .with("arguments", vec![decimal])
                    .with("type", "integer");
            }
            return Node::new("Call")
                .with("callee", "Math.toIntExact")
                .with("arguments", vec![value.clone()])
                .with("type", "integer");
        }
        if let Some(arg) = java_index_operand(value)
            && arg.str("type") == Some("integer")
        {
            return arg.clone();
        }
        value.clone()
    };
    if item.is("Call")
        && item.str("callee") == Some("java.util.Arrays.copyOf")
        && let [array, length] = item.nodes("arguments").as_slice()
    {
        item.set("arguments", vec![(*array).clone(), convert(length)]);
        return item;
    }
    let field = match item.kind.as_str() {
        "Index" | "IndexAssignment" => "index",
        "NewArray" => "length",
        "TextItem" | "TextSlice" => {
            let mut args = item.node_list("arguments");
            for index in args.iter_mut().skip(1) {
                *index = convert(index);
            }
            item.set("arguments", args);
            return item;
        }
        _ => return item,
    };
    if let Some(value) = item.node(field) {
        item.set(field, convert(value));
    }
    item
}
