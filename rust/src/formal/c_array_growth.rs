//! Consecutive appends and append loops over literal ranges have an exact final length.
//! During construction only initialized slots may be read. After the loop
//! sizeof reflects the actual length, so no count has to escape the loop.
use super::real_printing::names_of;
use crate::meta::{Node, add, block, name, number, rewrite, walk};
use std::collections::HashSet;

fn literal(n: usize) -> Node {
    number(n as f64).with("type", "integer")
}

fn variable(id: &str) -> Node {
    name(id).with("type", "integer")
}

fn natural(node: &Node) -> Option<usize> {
    let n = node.number("value")?;
    (node.is("Number")
        && node.str("type") != Some("real")
        && n >= 0.0
        && n.fract() == 0.0
        && n <= crate::meta::tree::MAX_SAFE_INTEGER)
        .then_some(n as usize)
}

struct Growth<'a> {
    array: &'a str,
    index: &'a str,
    start: usize,
    seeds: usize,
}

impl Growth<'_> {
    fn initialized(&self, index: &Node) -> bool {
        if let Some(position) = natural(index) {
            return position < self.seeds;
        }
        self.start < self.seeds
            && (index.is_name(self.index)
                || (index.is("Binary")
                    && index.str("operator") == Some("subtract")
                    && index.node("left").is_some_and(|v| v.is_name(self.index))
                    && index
                        .node("right")
                        .and_then(natural)
                        .is_some_and(|n| n <= self.start)))
    }

    fn safe(&self, value: &Node) -> bool {
        if value.is("Index") {
            return value.node("array").is_some_and(|v| v.is_name(self.array))
                && value.node("index").is_some_and(|v| self.initialized(v));
        }
        if value.is("Binary")
            && matches!(value.str("operator"), Some("add" | "subtract" | "multiply"))
        {
            return ["left", "right"]
                .iter()
                .all(|key| value.node(key).is_some_and(|v| self.safe(v)));
        }
        natural(value).is_some() || value.is_name(self.index)
    }
}

fn capacity(loop_: &Node, array: &str, elements: &[Node], values: &[Node]) -> Option<usize> {
    let index = loop_.str("variable")?;
    let start = natural(loop_.node("start")?)?;
    let end = natural(loop_.node("end")?)?;
    let plan = Growth {
        array,
        index,
        start,
        seeds: elements.len(),
    };
    if !loop_.is("CountingLoop")
        || loop_.get("step").is_some()
        || end > i32::MAX as usize
        || end <= start
        || index == array
        || index == format!("ut_used_{array}")
        || elements.is_empty()
        || !elements.iter().all(|v| natural(v).is_some())
        || values.is_empty()
        || !values.iter().all(|v| plan.safe(v))
    {
        return None;
    }
    // Bound automatic storage independently of runtime inputs.
    let length = elements
        .len()
        .checked_add((end - start).checked_mul(values.len())?)?;
    (length <= 16_384).then_some(length)
}

// A straight-line initializer cannot expose unused slots or the cursor.
// Keep calls, real values and reads of the growing array out of this path.
fn direct_capacity(array: &str, elements: &[Node], values: &[Node]) -> Option<usize> {
    let length = elements.len().checked_add(values.len())?;
    let cursor = format!("ut_used_{array}");
    let independent = |v: &Node| {
        natural(v).is_some()
            || (v.is("Index")
                && matches!(v.str("type"), None | Some("integer"))
                && v.node("array")
                    .is_some_and(|a| a.is("Name") && !a.is_name(array) && !a.is_name(&cursor))
                && v.node("index").and_then(natural).is_some())
    };
    (!values.is_empty() && length <= 16_384 && elements.iter().chain(values).all(independent))
        .then_some(length)
}

fn lower(statements: &[Node], used: &HashSet<String>) -> Option<(usize, Vec<Node>)> {
    let [declaration, next, ..] = statements else {
        return None;
    };
    let array = declaration.str("name")?;
    let id = format!("ut_used_{array}");
    let value = declaration.node("value")?;
    if !declaration.is("Declaration")
        || declaration.str("type") != Some("array")
        || !value.is("ArrayLiteral")
        || used.contains(&id)
    {
        return None;
    }
    let elements = value.node_list("elements");
    let targets =
        |s: &Node| s.is("ArrayAppend") && s.node("array").is_some_and(|a| a.is_name(array));
    let mut values = Vec::new();
    let (length, count) = if next.is("CountingLoop") {
        for push in next.node("body")?.nodes("statements") {
            if !targets(push) {
                return None;
            }
            values.push(push.node("value")?.clone());
        }
        (capacity(next, array, &elements, &values)?, 2)
    } else {
        for push in statements[1..].iter().take_while(|s| targets(s)) {
            values.push(push.node("value")?.clone());
        }
        (
            direct_capacity(array, &elements, &values)?,
            1 + values.len(),
        )
    };
    let mut more = false;
    for statement in &statements[count..] {
        walk(statement, |n| more |= targets(n));
    }
    if more {
        return None;
    }
    let store = |value: Node, index: Node| {
        Node::new("IndexAssignment")
            .with("name", array)
            .with("index", index)
            .with("value", value)
    };
    let mut writes = Vec::new();
    for value in values {
        writes.push(store(value, variable(&id)));
        writes.push(
            Node::new("Assignment")
                .with("name", id.as_str())
                .with("operator", "=")
                .with(
                    "value",
                    add(variable(&id), literal(1)).with("type", "integer"),
                ),
        );
    }
    let storage = Node::new("NewArray")
        .with("length", literal(length))
        .with("fill", literal(0))
        .with("type", "array");
    let mut result = vec![declaration.clone().with("value", storage)];
    result.extend(
        elements
            .iter()
            .enumerate()
            .map(|(i, v)| store(v.clone(), literal(i))),
    );
    result.push(
        Node::new("Declaration")
            .with("name", id)
            .with("type", "integer")
            .with("mutable", true)
            .with("value", literal(elements.len())),
    );
    if next.is("CountingLoop") {
        result.push(next.clone().with("body", block(writes)));
    } else {
        result.extend(writes);
    }
    Some((count, result))
}

fn matches_type(declaration: &Node, expected: &str, untyped: bool) -> bool {
    declaration
        .str("type")
        .map_or(untyped, |kind| kind == expected)
}

fn raise(statements: &[Node], untyped: bool) -> Option<(usize, Vec<Node>)> {
    let declaration = statements.first()?;
    let value = declaration.node("value")?;
    if !declaration.is("Declaration")
        || !matches_type(declaration, "array", untyped)
        || !value.is("NewArray")
        || natural(value.node("fill")?) != Some(0)
    {
        return None;
    }
    let length = natural(value.node("length")?)?;
    let array = declaration.str("name")?;
    let id = format!("ut_used_{array}");
    let stores = |s: &Node| s.is("IndexAssignment") && s.str("name") == Some(array);
    let mut elements = Vec::new();
    let mut i = 1;
    while stores(statements.get(i)?) {
        let store = &statements[i];
        if natural(store.node("index")?)? != elements.len() {
            return None;
        }
        elements.push(store.node("value")?.clone());
        i += 1;
    }
    let counter = statements.get(i)?;
    let next = statements.get(i + 1)?;
    if !counter.is("Declaration")
        || counter.str("name") != Some(id.as_str())
        || !matches_type(counter, "integer", untyped)
        || natural(counter.node("value")?)? != elements.len()
        || length <= elements.len()
        || length > 16_384
    {
        return None;
    }
    let (writes, end) = if next.is("CountingLoop") {
        (next.node("body")?.nodes("statements"), i + 2)
    } else {
        let end = i + 1 + (length - elements.len()) * 2;
        (statements.get(i + 1..end)?.iter().collect(), end)
    };
    let mut values = Vec::new();
    for pair in writes.chunks(2) {
        let [store, update] = pair else { return None };
        let increment = update.node("value")?;
        if !stores(store)
            || !store.node("index")?.is_name(&id)
            || !update.is("Assignment")
            || update.str("name") != Some(id.as_str())
            || update.str("operator") != Some("=")
            || !increment.is("Binary")
            || increment.str("operator") != Some("add")
            || !increment.node("left")?.is_name(&id)
            || natural(increment.node("right")?)? != 1
        {
            return None;
        }
        values.push(store.node("value")?.clone());
    }
    let expected = if next.is("CountingLoop") {
        capacity(next, array, &elements, &values)?
    } else {
        direct_capacity(array, &elements, &values)?
    };
    if expected != length
        || statements[end..]
            .iter()
            .any(|s| names_of(s, str::to_owned).contains(&id))
    {
        return None;
    }
    let pushes: Vec<_> = values
        .into_iter()
        .map(|v| {
            Node::new("ArrayAppend")
                .with("array", name(array))
                .with("value", v)
        })
        .collect();
    let mut items = vec![declaration.clone().with(
        "value",
        Node::new("ArrayLiteral").with("elements", elements),
    )];
    if next.is("CountingLoop") {
        items.push(next.clone().with("body", block(pushes)));
    } else {
        items.extend(pushes);
    }
    Some((end, items))
}

pub(crate) fn uses_fixed_append_storage(language: &str) -> bool {
    matches!(
        language,
        "c" | "objc"
            | "fortran"
            | "matlab"
            | "gml"
            | "java"
            | "vb"
            | "csharp"
            | "kotlin"
            | "scala"
            | "groovy"
            | "d"
    )
}

pub(crate) fn bounded_growth(program: Node, reading: bool) -> Node {
    adapt(program, reading, false, false)
}

// Some readers infer array and cursor types after recognizing the storage pattern.
pub(crate) fn raise_inferred(program: Node) -> Node {
    adapt(program, true, true, false)
}

pub(crate) fn raise_checked(program: Node, untyped: bool) -> Node {
    adapt(program, true, untyped, true)
}

fn is_cursor(n: &Node) -> bool {
    n.is("Declaration") && n.str("name").is_some_and(|s| s.starts_with("ut_used_"))
}

// Match checked JVM indices before the cursor name is normalized. Only use
// this candidate if raise proves capacity, cursor updates and initialized reads.
fn checked_index(mut item: Node) -> Node {
    let field = match item.kind.as_str() {
        "Index" | "IndexAssignment" => "index",
        "NewArray" => "length",
        _ => return item,
    };
    if let Some(operand) = item
        .node(field)
        .and_then(super::wide_accumulators::java_index_operand)
    {
        item.set(field, operand.clone());
    }
    item
}

fn adapt(program: Node, reading: bool, untyped: bool, checked_indices: bool) -> Node {
    let mut needed = false;
    walk(&program, |n| {
        needed |= if reading {
            is_cursor(n)
        } else {
            n.is("ArrayAppend")
        };
    });
    if !needed {
        return program;
    }
    let used = (!reading).then(|| names_of(&program, str::to_owned));
    rewrite(program, |current| {
        if !current.is("Block") {
            return current;
        }
        let statements = current.node_list("statements");
        let checked = (checked_indices && statements.iter().any(is_cursor)).then(|| {
            statements
                .iter()
                .cloned()
                .map(|s| rewrite(s, checked_index))
                .collect::<Vec<_>>()
        });
        let candidate = checked.as_deref().unwrap_or(&statements);
        let mut result = Vec::new();
        let mut i = 0;
        while i < statements.len() {
            let found = match &used {
                Some(used) => lower(&statements[i..], used),
                None => raise(&candidate[i..], untyped),
            };
            if let Some((count, items)) = found {
                result.extend(items);
                i += count;
            } else {
                result.push(statements[i].clone());
                i += 1;
            }
        }
        current.with("statements", result)
    })
}

/// Fortran array constructors need a provably integer scalar even before
/// inference. On read, resolve names against the procedure declarations.
pub(crate) fn integer_append_value(value: &Node, declared: &impl Fn(&Node, &str) -> bool) -> bool {
    match value.kind.as_str() {
        "Name" => declared(value, "integer"),
        "Number" => {
            value.str("type") != Some("real")
                && value.number("value").is_some_and(|n| n.fract() == 0.0)
        }
        "Index" => value.node("array").is_some_and(|a| declared(a, "array")),
        "Call" => {
            declared(value, "integer")
                && value
                    .nodes("arguments")
                    .iter()
                    .all(|v| integer_append_value(v, declared))
        }
        "Binary" => {
            matches!(
                value.str("operator"),
                Some("add" | "subtract" | "multiply" | "divide" | "remainder")
            ) && ["left", "right"].iter().all(|key| {
                value
                    .node(key)
                    .is_some_and(|v| integer_append_value(v, declared))
            })
        }
        _ => false,
    }
}

// An append can invalidate every pointer to the old allocation. Accept
// only independent results, never a borrowed parameter or an alias of it.
fn owned_result(function: &Node, reading: bool, helper: Option<&str>) -> bool {
    let Some(body) = function.node("body").filter(|_| {
        function.str("returnType") == Some("array")
            || (reading && indexed_append(helper) && function.str("returnType").is_none())
    }) else {
        return false;
    };
    let candidate = reading.then(|| read_growth(body, helper));
    returns_owned_array(function, candidate.as_ref().unwrap_or(body))
}

pub(super) fn returns_owned_array(function: &Node, body: &Node) -> bool {
    let mut forbidden: HashSet<_> = function
        .nodes("parameters")
        .into_iter()
        .filter_map(|p| p.str("name").map(str::to_owned))
        .collect();
    let mut fresh = HashSet::new();
    let mut returns = Vec::new();
    walk(body, |n| {
        if let Some(id) = n.str("name") {
            if n.is("Assignment") || (n.is("Declaration") && fresh.contains(id)) {
                forbidden.insert(id.to_owned());
            }
            if n.is("Declaration")
                && n.node("value")
                    .is_some_and(|v| v.is("ArrayLiteral") || v.is("NewArray"))
            {
                fresh.insert(id.to_owned());
            }
        }
        if n.is("Return") {
            returns.push(n.node("value").cloned());
        }
    });
    !returns.is_empty()
        && returns.iter().all(|v| {
            v.as_ref().is_some_and(|v| {
                v.is("ArrayLiteral")
                    || (v.is("Name")
                        && v.str("name")
                            .is_some_and(|id| fresh.contains(id) && !forbidden.contains(id)))
            })
        })
}

fn element_type(array: &Node) -> Option<&'static str> {
    match array.str("type")? {
        "array" => Some("integer"),
        "array<text>" | "array<ut-key>" => Some("text"),
        "array<real>" => Some("real"),
        _ => None,
    }
}

fn growable_locals(
    body: &Node,
    parameters: Vec<&Node>,
    producers: &HashSet<&str>,
    reading: bool,
    target: &str,
) -> HashSet<String> {
    let mut declared: HashSet<_> = parameters
        .into_iter()
        .filter_map(|p| p.str("name").map(str::to_owned))
        .collect();
    let mut excluded = HashSet::new();
    let mut local = HashSet::new();
    let mut appended = HashSet::new();
    let produces =
        |n: &Node| n.is("Call") && n.str("callee").is_some_and(|id| producers.contains(id));
    let binding = |n: &Node| n.str("name").filter(|_| n.is("Name")).map(str::to_owned);
    walk(body, |n| {
        if let Some(var) = n.str("variable") {
            excluded.insert(var.to_owned());
        }
        if n.is("ForEach")
            && let Some(id) = n.node("array").and_then(binding)
            && let Some(loop_body) = n.node("body")
        {
            // Rebinding during traversal could change which elements it visits.
            walk(loop_body, |item| {
                if item.is("ArrayAppend")
                    && item.node("array").and_then(binding).as_ref() == Some(&id)
                {
                    excluded.insert(id.clone());
                }
            });
        }
        if n.is("Call") && element_type(n).is_some() && !produces(n) {
            excluded.extend(n.nodes("arguments").into_iter().filter_map(binding));
        }
        if (n.is("Assignment") || n.is("Declaration"))
            && let Some(id) = n.str("name")
        {
            if !declared.insert(id.to_owned()) || n.is("Assignment") {
                excluded.insert(id.to_owned());
            }
            if let Some(value) = n.node("value") {
                if let Some(alias) = binding(value) {
                    excluded.insert(alias);
                }
                let inferred = reading && n.str("type").is_none();
                if ((element_type(n).is_some() || inferred)
                    && (value.is("ArrayLiteral")
                        || (target == "fortran"
                            && matches!(
                                value.kind.as_str(),
                                "ReadFileLines"
                                    | "ProcessArguments"
                                    | "ListDirectory"
                                    | "TextCharacters"
                            ))
                        || (matches!(target, "zig" | "fortran") && value.is("NewArray"))))
                    || ((n.str("type") == Some("array") || inferred) && produces(value))
                {
                    local.insert(id.to_owned());
                }
            }
        }
        if n.is("ArrayAppend")
            && let Some(array) = n.node("array")
            && let Some(id) = binding(array)
            && let Some(value) = n.node("value")
        {
            if (!reading && value.str("type") != element_type(array))
                || (!reading
                    && target == "fortran"
                    && array.str("type") != Some("array<text>")
                    && (array.str("type") != Some("array")
                        || !integer_append_value(value, &|n, ty| {
                            (n.is("Name") || n.is("Call")) && n.str("type") == Some(ty)
                        })))
                || (!matches!(target, "ada" | "pascal" | "d" | "zig" | "lean" | "bash")
                    && names_of(value, str::to_owned).contains(&id))
            {
                excluded.insert(id.clone());
            }
            appended.insert(id);
        }
    });
    appended.retain(|id| local.contains(id) && !excluded.contains(id));
    appended
}

// Refuse constructors that did not lift to a local append. The parser's
// private marker is never a user-callable function.
pub(crate) fn check_fortran_appends(program: Node) -> Result<Node, crate::meta::GrammarError> {
    let mut invalid = false;
    walk(&program, |n| {
        invalid |= n.is("Call") && n.str("callee") == Some("$fortranAppend");
    });
    if invalid {
        return Err(crate::meta::GrammarError::new(
            "Fortran append requires an owned local array",
        ));
    }
    Ok(program)
}

// A D slice can move on concatenation. An alias still has its original
// length, so only lift a single addition to an independently owned array.
pub(crate) fn validate_d_appends(tree: &Node) -> Result<(), crate::meta::GrammarError> {
    let (functions, fragment): (Vec<_>, Vec<_>) = tree
        .nodes("items")
        .into_iter()
        .partition(|item| item.is("Function"));
    let producers = functions
        .iter()
        .filter(|f| owned_result(f, false, None))
        .filter_map(|f| f.str("name"))
        .collect();
    let fragment = block(fragment.into_iter().cloned().collect());
    let bodies = functions
        .iter()
        .filter_map(|f| Some((f.node("body")?, f.nodes("parameters"))));
    for (body, parameters) in bodies.chain(std::iter::once((&fragment, Vec::new()))) {
        let locals = growable_locals(body, parameters, &producers, true, "d");
        let mut invalid = None;
        walk(body, |n| {
            if n.is("ArrayAppend")
                && !n
                    .node("array")
                    .and_then(|a| a.str("name"))
                    .is_some_and(|id| locals.contains(id))
            {
                invalid = Some(
                    n.origin
                        .as_ref()
                        .and_then(|origin| origin.lines.first().copied())
                        .unwrap_or_default(),
                );
            }
        });
        if let Some(line) = invalid {
            return Err(crate::meta::GrammarError::syntax(
                "D append requires an owned local array",
                line,
            ));
        }
    }
    Ok(())
}

fn linked_append(target: &str) -> Option<&'static str> {
    match target {
        "lean" => Some("Array.push"),
        "gml" => Some("array_length"),
        "matlab" => Some("numel"),
        "fortran" => Some("$fortranAppend"),
        "pascal" => Some("System.Insert"),
        "zig" => Some("common_library.appendValue"),
        "csharp" => Some("global::UniversalTranslator.CommonLibrary.Arrays.AppendValue"),
        "vb" => Some("CommonLibrary.AppendValue"),
        "kotlin" => Some("utAppendValue"),
        "java@1.4" | "java@5" | "scala" | "groovy" => Some("CommonLibrary.appendValue"),
        _ => None,
    }
}

// IndexAssignment uses a zero-based offset even for lifted Octave subscripts.
fn indexed_append(helper: Option<&str>) -> bool {
    matches!(helper, Some("array_length" | "numel"))
}

fn end_store<'a>(n: &'a Node, helper: Option<&str>) -> Option<&'a Node> {
    if !n.is("IndexAssignment") {
        return None;
    }
    let index = n.node("index")?;
    let array = if index.is("Length") {
        index.node("array")?
    } else if index.is("Call") && index.str("callee") == helper {
        let args = index.nodes("arguments");
        let [array] = args.as_slice() else {
            return None;
        };
        *array
    } else {
        return None;
    };
    array.is_name(n.str("name")?).then_some(array)
}

// Only the statement a = appendValue(a, item) may change the logical
// length. Other uses return an independent array and must stay as calls.
fn read_growth(body: &Node, helper: Option<&str>) -> Node {
    if indexed_append(helper) {
        return rewrite(body.clone(), |n| {
            if let Some(array) = end_store(&n, helper)
                && let Some(value) = n.node("value")
            {
                return Node::new("ArrayAppend")
                    .with("array", array.clone())
                    .with("value", value.clone());
            }
            n
        });
    }
    if helper == Some("System.Insert") {
        return rewrite(body.clone(), |n| {
            if n.is("Evaluate")
                && let Some(call) = n.node("expression")
                && call.str("callee") == Some("System.Insert")
                && let [value, array, position] = call.nodes("arguments").as_slice()
                && array.is("Name")
                && let Some(id) = array.str("name")
                && position.str("callee") == Some("System.Length")
                && let [owner] = position.nodes("arguments").as_slice()
                && owner.is_name(id)
            {
                return Node::new("ArrayAppend")
                    .with("array", (*array).clone())
                    .with("value", (*value).clone());
            }
            n
        });
    }
    let Some(helper) = helper else {
        return read_java_growth(body);
    };
    rewrite(body.clone(), |n| {
        if n.is("Assignment")
            && n.str("operator") == Some("=")
            && let Some(id) = n.str("name")
            && let Some(call) = n
                .node("value")
                .filter(|v| v.is("Call") && v.str("callee") == Some(helper))
            && (Some(helper) != linked_append("zig") || call.flag("zigAppend") == Some(true))
            && let [array, value] = call.nodes("arguments").as_slice()
            && array.is_name(id)
        {
            return Node::new("ArrayAppend")
                .with("array", (*array).clone())
                .with("value", (*value).clone());
        }
        n
    })
}

fn write_linked_growth(body: &Node, locals: &HashSet<String>, helper: &str) -> Node {
    rewrite(body.clone(), |n| {
        if n.is("Declaration") && n.str("name").is_some_and(|id| locals.contains(id)) {
            return n.with("mutable", true);
        }
        if n.is("ArrayAppend")
            && let Some(array) = n.node("array")
            && let Some(id) = array.str("name").filter(|id| locals.contains(*id))
            && let Some(value) = n.node("value")
        {
            if indexed_append(Some(helper)) {
                return Node::new("IndexAssignment")
                    .with("name", id)
                    .with(
                        "index",
                        Node::new("Length")
                            .with("array", array.clone())
                            .with("type", "integer"),
                    )
                    .with("value", value.clone());
            }
            if matches!(helper, "~=" | "+=") {
                return Node::new("Assignment")
                    .with("name", id)
                    .with("operator", helper)
                    .with("value", value.clone());
            }
            if helper == "$fortranAppend" && array.str("type") == Some("array<text>") {
                let call = Node::new("Call")
                    .with("library", "standard")
                    .with("callee", "ut_append_text")
                    .with("arguments", vec![array.clone(), value.clone()]);
                return Node::new("Evaluate").with("expression", call);
            }
            if helper == "System.Insert" {
                let end = Node::new("Call")
                    .with("library", "standard")
                    .with("callee", "System.Length")
                    .with("arguments", vec![array.clone()])
                    .with("type", "integer");
                let insert = Node::new("Call")
                    .with("library", "standard")
                    .with("callee", helper)
                    .with("arguments", vec![value.clone(), array.clone(), end]);
                return Node::new("Evaluate").with("expression", insert);
            }
            let mut append = Node::new("Call")
                .with("callee", helper)
                .with("arguments", vec![array.clone(), value.clone()])
                .with("type", array.str("type").unwrap_or("array"));
            if helper == "Array.push" {
                append.set("library", "standard");
            }
            return Node::new("Assignment")
                .with("name", id)
                .with("operator", "=")
                .with("value", append);
        }
        n
    })
}

fn shadows_append(program: &Node, target: &str, helper: &str) -> bool {
    if target == "csharp" {
        return false; // Fully qualified from the global namespace.
    }
    let binding = helper.split('.').next().unwrap_or_default();
    let matches = |id: &str| {
        if matches!(target, "vb" | "pascal") {
            id.eq_ignore_ascii_case(binding)
        } else {
            id == binding
        }
    };
    let mut shadowed = program.texts("imports").iter().any(|text| {
        text.split(|c: char| !c.is_ascii_alphanumeric() && c != '_')
            .any(matches)
            || text.ends_with(".*")
    });
    walk(program, |n| {
        shadowed |= (!n.is("Name") && n.str("name").is_some_and(matches))
            || n.str("variable").is_some_and(matches)
            || n.nodes("parameters")
                .iter()
                .any(|p| p.str("name").is_some_and(matches))
            || (n.is("Lambda") && n.texts("parameters").iter().any(|p| matches(p)));
    });
    shadowed
}

pub(crate) fn local_growth(program: Node, target: &str, reading: bool) -> Node {
    let mut helper = linked_append(target);
    if helper.is_none()
        && target != "java"
        && (reading || !matches!(target, "c" | "objc" | "ada" | "d" | "bash"))
    {
        return program;
    }
    let mut needed = false;
    walk(&program, |n| {
        // Java editions share one reader. Java 1.4 and 5 link an
        // overload implemented with System.arraycopy instead of copyOf.
        if reading && target == "java" && n.str("callee") == linked_append("java@5") {
            helper = linked_append("java@5");
        }
        needed |= if reading && indexed_append(helper) {
            end_store(n, helper).is_some()
        } else if reading {
            n.str("callee") == Some(helper.unwrap_or(JAVA_COPY))
        } else {
            n.is("ArrayAppend")
        }
    });
    if !needed || helper.is_some_and(|h| shadows_append(&program, target, h)) {
        return program;
    }
    let producers: HashSet<_> = program
        .nodes("functions")
        .into_iter()
        .filter(|f| owned_result(f, reading, helper))
        .filter_map(|f| f.str("name"))
        .collect();
    let adapt = |body: &Node, parameters: Vec<&Node>| {
        if reading {
            let candidate = read_growth(body, helper);
            let locals = growable_locals(&candidate, parameters, &producers, true, target);
            let mut valid = true;
            walk(&candidate, |n| {
                if n.is("ArrayAppend")
                    && !n
                        .node("array")
                        .and_then(|a| a.str("name"))
                        .is_some_and(|id| locals.contains(id))
                {
                    valid = false;
                }
            });
            return if valid { candidate } else { body.clone() };
        }
        let locals = growable_locals(body, parameters, &producers, false, target);
        if locals.is_empty() {
            return body.clone();
        }
        if target == "ada" {
            return super::ada_vectors::write_vectors(body, &locals);
        }
        if target == "bash" {
            return write_linked_growth(body, &locals, "+=");
        }
        if let Some(helper) = helper.or_else(|| (target == "d").then_some("~=")) {
            return write_linked_growth(body, &locals, helper);
        }
        if target == "java" {
            return write_java_growth(body, &locals);
        }
        rewrite(body.clone(), |n| {
            if n.is("Declaration") && n.str("name").is_some_and(|id| locals.contains(id)) {
                return n.with("growing", true);
            }
            if n.is("ArrayAppend")
                && let Some(array) = n.node("array")
                && array.str("name").is_some_and(|id| locals.contains(id))
                && let Some(value) = n.node("value")
            {
                return Node::new("Evaluate").with(
                    "expression",
                    Node::new("Call")
                        .with("callee", "$append")
                        .with("localAppend", true)
                        .with("arguments", vec![array.clone(), value.clone()]),
                );
            }
            n
        })
    };
    let main = adapt(
        program.node("main").expect("program body"),
        program.nodes("mainParameters"),
    );
    let functions = program
        .nodes("functions")
        .into_iter()
        .map(|f| {
            if let Some(body) = f.node("body") {
                f.clone().with("body", adapt(body, f.nodes("parameters")))
            } else {
                f.clone()
            }
        })
        .collect::<Vec<_>>();
    program.with("main", main).with("functions", functions)
}

const JAVA_COPY: &str = "java.util.Arrays.copyOf";

// Keep the observable length exact at every Java call boundary.
fn write_java_growth(body: &Node, locals: &HashSet<String>) -> Node {
    rewrite(body.clone(), |n| {
        if n.is("Declaration") && n.str("name").is_some_and(|id| locals.contains(id)) {
            return n.with("mutable", true);
        }
        if !n.is("Block") {
            return n;
        }
        let mut statements = Vec::new();
        for s in n.nodes("statements") {
            if s.is("ArrayAppend")
                && let Some(array) = s.node("array")
                && let Some(id) = array.str("name").filter(|id| locals.contains(*id))
                && let Some(value) = s.node("value")
            {
                let length = Node::new("Length")
                    .with("array", array.clone())
                    .with("type", "integer");
                let size = add(length.clone(), literal(1)).with("type", "integer");
                let index = crate::meta::subtract(length, literal(1)).with("type", "integer");
                let copy = Node::new("Call")
                    .with("callee", JAVA_COPY)
                    .with("library", "standard")
                    .with("arguments", vec![array.clone(), size])
                    .with("type", array.str("type").unwrap_or("array"));
                statements.push(
                    Node::new("Assignment")
                        .with("name", id.to_owned())
                        .with("operator", "=")
                        .with("value", copy),
                );
                statements.push(
                    Node::new("IndexAssignment")
                        .with("name", id.to_owned())
                        .with("index", index)
                        .with("value", value.clone()),
                );
            } else {
                statements.push(s.clone());
            }
        }
        n.with("statements", statements)
    })
}

fn java_offset(expression: &Node, op: &str, id: &str) -> bool {
    let expression = if expression.is("Call")
        && expression.str("callee") == Some("Math.toIntExact")
        && let [value] = expression.nodes("arguments").as_slice()
    {
        *value
    } else {
        expression
    };
    expression.is("Binary")
        && expression.str("operator") == Some(op)
        && expression
            .node("left")
            .is_some_and(|v| v.is("Length") && v.node("array").is_some_and(|a| a.is_name(id)))
        && expression.node("right").and_then(natural) == Some(1)
}

fn read_pair(s: &Node, next: &Node) -> Option<Node> {
    let id = s.str("name")?;
    let copy = s.node("value")?;
    if !s.is("Assignment")
        || s.str("operator") != Some("=")
        || !copy.is("Call")
        || copy.str("callee") != Some(JAVA_COPY)
    {
        return None;
    }
    let args = copy.nodes("arguments");
    let [array, length] = args.as_slice() else {
        return None;
    };
    if array.is_name(id)
        && java_offset(length, "add", id)
        && next.is("IndexAssignment")
        && next.str("name") == Some(id)
        && java_offset(next.node("index")?, "subtract", id)
    {
        return Some(
            Node::new("ArrayAppend")
                .with("array", (*array).clone())
                .with("value", next.node("value")?.clone()),
        );
    }
    None
}

fn read_java_growth(body: &Node) -> Node {
    rewrite(body.clone(), |n| {
        if !n.is("Block") {
            return n;
        }
        let mut statements = Vec::new();
        let mut items = n.nodes("statements").into_iter().peekable();
        while let Some(s) = items.next() {
            if let Some(push) = items.peek().and_then(|next| read_pair(s, next)) {
                statements.push(push);
                items.next();
            } else {
                statements.push(s.clone());
            }
        }
        n.with("statements", statements)
    })
}
