//! Carry logical array lengths alongside the pointers used by
//! C and Objective-C parameters.
use super::{languages::Syntax, objpak_reader::LibrarySource, real_printing::names_of};
use crate::meta::{GrammarError, Node, name, number, rewrite, walk};
use std::collections::{HashMap, HashSet};

type Result<T> = std::result::Result<T, GrammarError>;
type Signature = Vec<Slot>;
type Signatures = HashMap<String, Signature>;
type Bindings = HashMap<String, String>;
type Counts = HashMap<String, String>;

const MARKER: &str = "/* Arrays carry their logical lengths. */";
const LEGACY_MARKER: &str = "/* Numeric arrays carry their logical lengths. */";
const ALIAS: &str = "ut_array_length";
const STORAGE: &str = "ut_empty_array";

struct Slot {
    parameter: Node,
    count: Option<String>,
}

fn invalid(detail: &str) -> GrammarError {
    GrammarError::new(format!("Invalid C array length: {detail}"))
}

fn family(syntax: &Syntax) -> bool {
    matches!(syntax.id, "c" | "objc")
}

fn numeric(kind: Option<&str>) -> bool {
    matches!(kind, Some("array" | "array<real>"))
}

fn length(array: Node) -> Node {
    Node::new("Length")
        .with("array", array)
        .with("type", "integer")
}

fn fresh(base: &str, used: &mut HashSet<String>) -> String {
    let candidate = std::iter::once(base.to_owned())
        .chain((2..).map(|suffix| format!("{base}{suffix}")))
        .find(|candidate| !used.contains(candidate))
        .expect("an unused C identifier");
    used.insert(candidate.clone());
    candidate
}

fn bindings_of(body: &Node, parameters: &Node, field: &str) -> Bindings {
    bindings_retaining(body, parameters, field, |_, _| false)
}

fn bindings_retaining(
    body: &Node,
    parameters: &Node,
    field: &str,
    mut retains_type: impl FnMut(&str, &Node) -> bool,
) -> Bindings {
    let mut local: Bindings = parameters
        .nodes(field)
        .into_iter()
        .filter_map(|p| Some((p.str("name")?.to_owned(), p.str("type")?.to_owned())))
        .collect();
    walk(body, |node| {
        if let Some(binding) = node.str("name") {
            if node.is("Declaration") {
                let kind = if local.contains_key(binding) {
                    ""
                } else {
                    node.str("type").unwrap_or_default()
                };
                local.insert(binding.to_owned(), kind.to_owned());
            }
            if node.is("Assignment") && !retains_type(binding, node) {
                local.insert(binding.to_owned(), String::new());
            }
        }
        if matches!(node.kind.as_str(), "CountingLoop" | "ForEach")
            && let Some(variable) = node.str("variable")
        {
            local.insert(variable.to_owned(), String::new());
        }
    });
    local
}

fn counts_of(signature: Option<&Signature>) -> Counts {
    signature
        .into_iter()
        .flatten()
        .filter_map(|slot| Some((slot.parameter.str("name")?.to_owned(), slot.count.clone()?)))
        .collect()
}

fn counted(kind: Option<&str>, syntax: &Syntax) -> bool {
    numeric(kind) || (syntax.id == "c" && kind == Some("array<text>"))
}

// A returned pointer can reuse its first argument's length only when
// every exit returns that argument and the binding itself stays fixed.
fn pointer(kind: Option<&str>) -> bool {
    matches!(kind, Some("source:int *" | "source:long long *"))
}

struct Borrowed {
    results: HashSet<String>,
    owned: HashSet<String>,
    pointer_type: &'static str,
}

impl Borrowed {
    fn new(items: Vec<&Node>, reading: bool, wide: bool) -> Self {
        let results: HashSet<_> = items
            .iter()
            .filter_map(|function| {
                let input = *function.nodes("parameters").first()?;
                let result = function.str("returnType");
                if input.str("type") != Some("array")
                    || !(if reading {
                        pointer(result)
                    } else {
                        result == Some("array")
                    })
                {
                    return None;
                }
                let id = input.str("name")?;
                let body = function.node("body")?;
                let mut valid = body.nodes("statements").last()?.is("Return");
                walk(body, |node| {
                    if node.is("Return") && !node.node("value").is_some_and(|v| v.is_name(id)) {
                        valid = false;
                    }
                });
                if valid
                    && bindings_of(body, function, "parameters")
                        .get(id)
                        .map(String::as_str)
                        == Some("array")
                {
                    return Some(function.str("name")?.to_owned());
                }
                None
            })
            .collect();
        let owned = items
            .into_iter()
            .filter(|f| f.node("body").is_some() && numeric(f.str("returnType")))
            .filter_map(|f| f.str("name"))
            .filter(|id| !results.contains(*id))
            .map(str::to_owned)
            .collect();
        Self {
            results,
            owned,
            pointer_type: if wide {
                "source:long long *"
            } else {
                "source:int *"
            },
        }
    }

    // A replacement result carries a new length. Parameters still have
    // fixed caller-supplied counts and cannot be reassigned.
    fn result_bindings(&self, body: &Node, owner: &Node, field: &str) -> Bindings {
        let parameters = owner.nodes(field);
        bindings_retaining(body, owner, field, |id, item| {
            item.str("operator") == Some("=")
                && item
                    .node("value")
                    .filter(|v| v.is("Call"))
                    .and_then(|v| v.str("callee"))
                    .is_some_and(|callee| self.owned.contains(callee))
                && !parameters.iter().any(|p| p.str("name") == Some(id))
        })
    }

    // Only the alias reads the original parameter, so a hidden count has
    // one unambiguous owner when we restore length expressions.
    fn binding(
        &self,
        body: &Node,
        owner: &Node,
        counts: &Counts,
        reading: bool,
    ) -> Option<(String, String)> {
        if self.results.is_empty() {
            return None;
        }
        let first = *body.nodes("statements").first()?;
        let initial = first.node("value")?;
        let input = initial.str("name")?;
        let id = first.str("name")?;
        let kind = first.str("type");
        if !first.is("Declaration")
            || !(if reading {
                pointer(kind)
            } else {
                kind == Some("array")
            })
            || !initial.is("Name")
            || !counts.contains_key(input)
            || !owner
                .nodes("parameters")
                .iter()
                .any(|p| p.str("name") == Some(input) && p.str("type") == Some("array"))
        {
            return None;
        }
        let mut reads = 0;
        walk(body, |node| {
            if node.is_name(input) {
                reads += 1;
            }
        });
        let mut writes = false;
        let retained = bindings_retaining(body, owner, "parameters", |binding, node| {
            if binding == id
                && node.str("operator") == Some("=")
                && let Some(call) = node.node("value")
                && call.is("Call")
                && call
                    .str("callee")
                    .is_some_and(|name| self.results.contains(name))
                && call
                    .nodes("arguments")
                    .first()
                    .is_some_and(|v| v.is_name(id))
            {
                writes = true;
                return true;
            }
            false
        });
        (reads == 1 && writes && retained.get(id).map(String::as_str) == kind)
            .then(|| (id.to_owned(), input.to_owned()))
    }
}

// A physical {0} must be distinguishable from the empty list it
// stands for, even when the callee never measures that parameter.
fn passes_empty(program: &Node, call: &Node, syntax: &Syntax) -> bool {
    call.is("Call")
        && call
            .nodes("arguments")
            .into_iter()
            .enumerate()
            .any(|(index, arg)| {
                empty_literal(arg)
                    && program.nodes("functions").into_iter().any(|function| {
                        function.str("name") == call.str("callee")
                            && function
                                .nodes("parameters")
                                .get(index)
                                .is_some_and(|p| counted(p.str("type"), syntax))
                    })
            })
}

fn needs_lengths(program: &Node, syntax: &Syntax, owned: &HashSet<String>) -> bool {
    program.nodes("functions").iter().any(|function| {
        let arrays: HashSet<_> = function
            .nodes("parameters")
            .into_iter()
            .filter(|p| counted(p.str("type"), syntax))
            .filter_map(|p| p.str("name"))
            .collect();
        let mut needed = false;
        let mut aliases = HashSet::new();
        let mut replaced = HashSet::new();
        if let Some(body) = function.node("body") {
            walk(body, |node| {
                needed |= node.is("Length")
                    && node
                        .node("array")
                        .and_then(|array| array.str("name"))
                        .is_some_and(|binding| arrays.contains(binding));
                if let (Some(value), Some(id)) = (node.node("value"), node.str("name")) {
                    if node.is("Declaration")
                        && value.is("Name")
                        && value
                            .str("name")
                            .is_some_and(|binding| arrays.contains(binding))
                    {
                        aliases.insert(id.to_owned());
                    }
                    if node.is("Assignment")
                        && value
                            .str("callee")
                            .is_some_and(|callee| owned.contains(callee))
                    {
                        replaced.insert(id.to_owned());
                    }
                }
            });
        }
        needed || !aliases.is_disjoint(&replaced)
    })
}

// C requires a positive physical bound even at runtime length zero.
// The reserved slot is excluded from all logical length measurements.
fn may_be_empty(bound: &Node) -> bool {
    !bound.is("Number") || bound.is_number(0.0)
}

fn marked_bound(bound: &Node, storage: &str) -> bool {
    bound.is_name(storage)
        || (bound.is("Binary")
            && bound.str("operator") == Some("add")
            && bound
                .node("right")
                .is_some_and(|right| right.is_name(storage)))
}

fn stored_array(kind: Option<&str>) -> bool {
    numeric(kind) || kind == Some("array<text>")
}

fn empty_storage(node: &Node, matches_bound: impl FnOnce(&Node) -> bool) -> bool {
    node.is("Declaration")
        && stored_array(node.str("type"))
        && node.node("value").is_some_and(|value| {
            value.is("NewArray")
                && value.node("fill").is_some_and(|fill| {
                    fill.is_number(0.0) || (fill.is("Text") && fill.str("value") == Some(""))
                })
                && value.node("length").is_some_and(matches_bound)
        })
}

fn empty_bindings(
    body: &Node,
    local: &Bindings,
    matches_bound: impl Fn(&Node) -> bool,
) -> Result<HashSet<String>> {
    let mut empty = HashSet::new();
    walk(body, |node| {
        if empty_storage(node, &matches_bound)
            && let Some(binding) = node.str("name")
        {
            empty.insert(binding.to_owned());
        }
    });
    if empty
        .iter()
        .any(|binding| !stored_array(local.get(binding).map(String::as_str)))
    {
        return Err(invalid("an empty array is shadowed or reassigned"));
    }
    Ok(empty)
}

fn set_bound(declaration: &mut Node, bound: Node) {
    let value = declaration
        .node("value")
        .expect("an empty array")
        .clone()
        .with("length", bound);
    declaration.set("value", value);
}

fn write_empty_storage(body: Node, local: &Bindings, storage: &str) -> Result<Node> {
    let empty = empty_bindings(&body, local, may_be_empty)?;
    if empty.is_empty() {
        return Ok(body);
    }
    // A caller copying an empty result needs the logical zero as well.
    let mut returned = HashSet::new();
    walk(&body, |item| {
        if item.is("Return")
            && let Some(id) = item
                .node("value")
                .filter(|v| v.is("Name"))
                .and_then(|v| v.str("name"))
        {
            returned.insert(id.to_owned());
        }
    });
    Ok(rewrite(body, |mut node| {
        if empty_storage(&node, may_be_empty) {
            let bound = node
                .node("value")
                .and_then(|v| v.node("length"))
                .expect("array bound");
            let padded = if bound.is_number(0.0)
                && !node.str("name").is_some_and(|id| returned.contains(id))
            {
                name(storage)
            } else {
                Node::new("Binary")
                    .with("operator", "add")
                    .with("left", bound.clone())
                    .with("right", name(storage))
            };
            set_bound(&mut node, padded);
        } else if node.is("Length")
            && node
                .node("array")
                .and_then(|array| array.str("name"))
                .is_some_and(|name| empty.contains(name))
        {
            return Node::new("Binary")
                .with("operator", "subtract")
                .with("left", node)
                .with("right", number(1.0));
        }
        node
    }))
}

pub(super) fn rewrite_checked(
    body: &Node,
    mut visit: impl FnMut(&mut Node) -> Result<()>,
) -> Result<Node> {
    let mut error = None;
    let tree = rewrite(body.clone(), |mut node| {
        if error.is_none() {
            error = visit(&mut node).err();
        }
        node
    });
    error.map_or(Ok(tree), Err)
}

fn sized_argument(
    actual: &Node,
    kind: Option<&str>,
    local: &Bindings,
    counts: &Counts,
) -> Result<(Node, Node)> {
    if actual.is("Name")
        && let Some(binding) = actual.str("name")
        && local.get(binding).map(String::as_str) == kind
    {
        let size = counts
            .get(binding)
            .map_or_else(|| length(actual.clone()), name);
        return Ok((actual.clone(), size));
    }
    let elements = actual.nodes("elements");
    if !actual.is("ArrayLiteral") || (!elements.is_empty() && actual.str("type") != kind) {
        return Err(invalid(
            "the array argument needs a matching element type and length",
        ));
    }
    let count = number(elements.len() as f64);
    let kind = kind.expect("counted array parameter type");
    let mut actual = actual.clone().with("type", kind);
    if elements.is_empty() {
        let sentinel = match kind {
            "array<text>" => crate::meta::text("").with("type", "text"),
            "array<real>" => number(0.0).with("type", "real"),
            _ => number(0.0).with("type", "integer"),
        };
        actual.set("elements", vec![sentinel]);
    }
    Ok((actual, count))
}

fn write_body(
    owner: &Node,
    body_field: &str,
    parameter_field: &str,
    signatures: &Signatures,
    signature: Option<&Signature>,
    storage: Option<&str>,
    borrowed: &Borrowed,
) -> Result<Node> {
    let body = owner.node(body_field).expect("program block");
    let mut counts = counts_of(signature);
    let mut local = borrowed.result_bindings(body, owner, parameter_field);
    if counts
        .keys()
        .any(|array| !stored_array(local.get(array).map(String::as_str)))
    {
        return Err(invalid("an array parameter is shadowed or reassigned"));
    }
    let binding = borrowed.binding(body, owner, &counts, false);
    if let Some((id, input)) = &binding {
        local.insert(id.clone(), "array".into());
        counts.insert(id.clone(), counts[input].clone());
    }
    let calls = rewrite_checked(body, |node| {
        if node.is("Declaration")
            && binding
                .as_ref()
                .is_some_and(|(id, _)| node.str("name") == Some(id.as_str()))
        {
            node.set("type", borrowed.pointer_type);
        }
        if node.is("Length")
            && let Some(count) = node
                .node("array")
                .and_then(|array| array.str("name"))
                .and_then(|binding| counts.get(binding))
        {
            *node = name(count).with("type", "integer");
        }
        if node.is("FunctionReference")
            && node
                .str("name")
                .is_some_and(|name| signatures.contains_key(name))
        {
            return Err(invalid("a counted array function requires a direct call"));
        }
        if node.is("Call")
            && let Some(callee) = node.str("callee").and_then(|name| signatures.get(name))
        {
            let actuals = node.nodes("arguments");
            if actuals.len() != callee.len() {
                return Err(invalid(
                    "incorrect number of arguments for a counted array function",
                ));
            }
            let mut arguments = Vec::new();
            for (slot, actual) in callee.iter().zip(actuals) {
                if slot.count.is_some() {
                    let (actual, count) =
                        sized_argument(actual, slot.parameter.str("type"), &local, &counts)?;
                    arguments.extend([actual, count]);
                } else {
                    arguments.push(actual.clone());
                }
            }
            node.set("arguments", arguments);
        }
        Ok(())
    })?;
    match storage {
        Some(storage) => write_empty_storage(calls, &local, storage),
        None => Ok(calls),
    }
}

fn empty_literal(value: &Node) -> bool {
    value.is("ArrayLiteral") && value.nodes("elements").is_empty()
}

fn file_buffer(value: &Node, managed: &HashSet<String>) -> bool {
    value.is("ReadFileBytes")
        || value.is("ReadFileLines")
        || value.str("operation") == Some("map-keys")
        || value.is("TextCharacters")
        || value.is("ListDirectory")
        || (value.is("ProcessArguments") && value.str("callee") == Some("process_arguments"))
        || (empty_literal(value) && value.str("type") != Some("array<text>"))
        || (value.is("Name") && value.str("name").is_some_and(|name| managed.contains(name)))
}

fn bytes(value: &Node) -> Node {
    if empty_literal(value) {
        Node::new("Call")
            .with("callee", "ut_empty_bytes")
            .with("arguments", Vec::<Node>::new())
            .with("type", "array")
    } else {
        value.clone()
    }
}

// sizeof is meaningful on a local array, but loses the extent of a read
// buffer. Track the latter across aliases in each function separately.
fn prepare_buffers(body: &Node, owner: &Node, parameters: &str) -> Result<Node> {
    let mut managed = HashSet::new();
    let mut local = HashSet::new();
    walk(body, |item| {
        if item.is("Declaration")
            && let (Some(name), Some(value)) = (item.str("name"), item.node("value"))
        {
            if item.flag("growing") != Some(true) && file_buffer(value, &managed) {
                managed.insert(name.to_owned());
            } else if value.is("ArrayLiteral")
                || value.is("NewArray")
                || (numeric(item.str("type")) && value.is("Call"))
            {
                local.insert(name.to_owned());
            }
        }
    });
    let types = bindings_retaining(body, owner, parameters, |name, node| {
        managed.contains(name)
            && node
                .node("value")
                .is_some_and(|value| file_buffer(value, &managed))
    });
    let array = |name: &str| types.get(name).is_some_and(|kind| kind == "array");
    rewrite_checked(body, |item| {
        // A sizeof-based file write would expose the uninitialized sentinel.
        if empty_storage(item, |bound| bound.is("Name")) {
            let pad = item
                .node("value")
                .and_then(|v| v.node("length"))
                .expect("empty array storage")
                .clone();
            set_bound(item, crate::meta::add(number(0.0), pad));
        }
        if item.is("Assignment") && item.str("name").is_some_and(|name| managed.contains(name)) {
            item.set("value", bytes(item.node("value").expect("assigned buffer")));
        } else if item.is("Declaration")
            && let Some(name) = item.str("name")
            && managed.contains(name)
        {
            if !matches!(
                types.get(name).map(String::as_str),
                Some("array" | "array<text>")
            ) {
                return Err(invalid("a file buffer is shadowed or reassigned"));
            }
            item.set(
                "value",
                bytes(item.node("value").expect("buffer initializer")),
            );
            item.set("fileBuffer", true);
        } else if item.is("Length")
            && let Some(value) = item.node("array")
            && file_buffer(value, &managed)
        {
            *item = Node::new("Call")
                .with("callee", "ut_file_length")
                .with("arguments", vec![bytes(value)])
                .with("type", "integer");
        } else if item.is("WriteFileBytes")
            && let [path, values] = item.nodes("arguments").as_slice()
        {
            if file_buffer(values, &managed) {
                item.set("arguments", vec![(*path).clone(), bytes(values)]);
            } else if values.is("ArrayLiteral")
                || values
                    .str("name")
                    .is_some_and(|name| local.contains(name) && array(name))
            {
                item.set("localArray", true);
            } else {
                return Err(invalid("missing byte-buffer length"));
            }
        }
        Ok(())
    })
}

pub(super) fn prepare_file_bytes(program: &Node, syntax: &Syntax) -> Result<Option<Node>> {
    if !family(syntax) {
        return Ok(None);
    }
    let mut needed = false;
    walk(program, |item| {
        needed |= matches!(
            item.kind.as_str(),
            "ReadFileBytes"
                | "ReadFileLines"
                | "TextCharacters"
                | "ListDirectory"
                | "WriteFileBytes"
        ) || item.str("operation") == Some("map-keys")
            || (item.is("ProcessArguments") && syntax.id == "c");
    });
    if !needed {
        return Ok(None);
    }
    let main = prepare_buffers(
        program.node("main").expect("program block"),
        program,
        "mainParameters",
    )?;
    let mut functions = Vec::new();
    for function in program.nodes("functions") {
        let mut prepared = function.clone();
        if let Some(body) = function.node("body") {
            prepared.set("body", prepare_buffers(body, function, "parameters")?);
        }
        functions.push(prepared);
    }
    Ok(Some(
        program
            .clone()
            .with("main", main)
            .with("functions", functions),
    ))
}

pub(super) fn carry(program: &Node, syntax: &Syntax) -> Result<Option<(Node, String)>> {
    if !family(syntax) {
        return Ok(None);
    }
    let borrowed = Borrowed::new(
        if syntax.id == "c" {
            program.nodes("functions")
        } else {
            Vec::new()
        },
        false,
        syntax.number_suffix == Some("LL"),
    );
    let mut needs_counts =
        !borrowed.results.is_empty() || needs_lengths(program, syntax, &borrowed.owned);
    let mut needs_empty = false;
    walk(program, |node| {
        needs_empty |= empty_storage(node, may_be_empty);
        needs_counts = needs_counts || passes_empty(program, node, syntax);
    });
    if !needs_counts && !needs_empty {
        return Ok(None);
    }
    let mut used = names_of(program, str::to_owned);
    let alias = fresh(ALIAS, &mut used);
    let storage = needs_empty.then(|| fresh(STORAGE, &mut used));
    let alias_type = format!("source:{alias}");
    let mut signatures = Signatures::new();
    for function in program
        .nodes("functions")
        .into_iter()
        .filter(|_| needs_counts)
    {
        let signature: Signature = function
            .nodes("parameters")
            .into_iter()
            .map(|parameter| Slot {
                parameter: parameter.clone(),
                count: counted(parameter.str("type"), syntax).then(|| fresh("ut_count", &mut used)),
            })
            .collect();
        if signature.iter().any(|slot| slot.count.is_some()) {
            signatures.insert(function.str("name").unwrap_or_default().into(), signature);
        }
    }
    let mut functions = Vec::new();
    for function in program.nodes("functions") {
        let signature = function.str("name").and_then(|name| signatures.get(name));
        let body = write_body(
            function,
            "body",
            "parameters",
            &signatures,
            signature,
            storage.as_deref(),
            &borrowed,
        )?;
        let mut function = function.clone().with("body", body);
        if function
            .str("name")
            .is_some_and(|id| borrowed.results.contains(id))
        {
            function.set("returnType", borrowed.pointer_type);
        }
        if let Some(signature) = signature {
            let mut parameters = Vec::new();
            for slot in signature {
                parameters.push(slot.parameter.clone());
                if let Some(count) = &slot.count {
                    parameters.push(
                        Node::new("Parameter")
                            .with("name", count.clone())
                            .with("type", alias_type.clone()),
                    );
                }
            }
            function.set("parameters", parameters);
        }
        functions.push(function);
    }
    let main = write_body(
        program,
        "main",
        "mainParameters",
        &signatures,
        None,
        storage.as_deref(),
        &borrowed,
    )?;
    let mut prelude = format!("{MARKER}\ntypedef int {alias};\n");
    if let Some(storage) = storage {
        prelude.push_str(&format!("enum {{ {storage} = 1 }};\n"));
    }
    prelude.push('\n');
    Ok(Some((
        program
            .clone()
            .with("functions", functions)
            .with("main", main),
        prelude,
    )))
}

pub(super) fn prepare_source(source: &str, syntax: &Syntax) -> LibrarySource {
    let mut library = LibrarySource::default();
    if family(syntax)
        && let Some(rest) = source
            .strip_prefix(MARKER)
            .or_else(|| source.strip_prefix(LEGACY_MARKER))
        && let Some(declaration) = next_line(rest)
        && let Some((alias, tail)) = declaration
            .strip_prefix("typedef int ")
            .and_then(|rest| rest.split_once(';'))
        && numbered_name(alias, ALIAS)
    {
        library.bindings.push(format!("source:{alias}"));
        let tail = match next_line(tail)
            .and_then(|line| line.strip_prefix("enum { "))
            .and_then(|line| line.split_once(" = 1 };"))
        {
            Some((storage, after)) if numbered_name(storage, STORAGE) => {
                library.bindings.push(storage.into());
                after
            }
            _ => tail,
        };
        library.definitions.push((0, source.len() - tail.len()));
    }
    library
}

fn next_line(rest: &str) -> Option<&str> {
    rest.strip_prefix("\r\n")
        .or_else(|| rest.strip_prefix('\n'))
}

pub(super) fn numbered_name(name: &str, prefix: &str) -> bool {
    name.strip_prefix(prefix)
        .is_some_and(|suffix| suffix.bytes().all(|c| c.is_ascii_digit()))
}

fn read_signature(function: &Node, alias: &str) -> Result<Signature> {
    let mut signature: Signature = Vec::new();
    for parameter in function.nodes("parameters") {
        if parameter.str("type") == Some(alias) {
            let Some(slot) = signature
                .last_mut()
                .filter(|slot| stored_array(slot.parameter.str("type")) && slot.count.is_none())
            else {
                return Err(invalid("a length parameter has no preceding array"));
            };
            slot.count = parameter.str("name").map(str::to_owned);
        } else {
            signature.push(Slot {
                parameter: parameter.clone(),
                count: None,
            });
        }
    }
    Ok(signature)
}

fn reads_size_of(count: &Node, array: &str) -> bool {
    count.is("Binary")
        && count.str("operator") == Some("divide")
        && count
            .node("left")
            .filter(|left| left.is("SizeOf"))
            .and_then(|left| left.node("operand"))
            .is_some_and(|operand| operand.is_name(array))
        && count
            .node("right")
            .filter(|right| right.is("SizeOf"))
            .and_then(|right| right.node("operand"))
            .is_some_and(|index| {
                index.is("Index")
                    && index
                        .node("array")
                        .is_some_and(|owner| owner.is_name(array))
                    && index
                        .node("index")
                        .is_some_and(|index| index.is_number(0.0))
            })
}

fn measured_empty<'a>(node: &'a Node, empty: &HashSet<String>) -> Option<&'a str> {
    if !node.is("Binary")
        || node.str("operator") != Some("subtract")
        || !node.node("right").is_some_and(|right| right.is_number(1.0))
    {
        return None;
    }
    let measured = node.node("left")?;
    let array = measured.node("left")?.node("operand")?.str("name")?;
    (empty.contains(array) && reads_size_of(measured, array)).then_some(array)
}

fn read_empty_storage(body: &Node, empty: &HashSet<String>, storage: &str) -> Result<Node> {
    let restored = rewrite(body.clone(), |mut node| {
        if empty_storage(&node, |bound| marked_bound(bound, storage)) {
            let logical = node
                .node("value")
                .and_then(|v| v.node("length"))
                .and_then(|bound| bound.node("left"))
                .cloned()
                .unwrap_or_else(|| number(0.0));
            set_bound(&mut node, logical);
        } else if let Some(array) = measured_empty(&node, empty) {
            return length(name(array));
        }
        node
    });
    rewrite_checked(&restored, |node| {
        if ["name", "variable", "callee"]
            .iter()
            .any(|field| node.str(field) == Some(storage))
        {
            return Err(invalid(
                "the empty storage constant is used outside an empty array bound",
            ));
        }
        if node.is("SizeOf")
            && let Some(operand) = node.node("operand")
            && operand
                .str("name")
                .or_else(|| operand.node("array").and_then(|array| array.str("name")))
                .is_some_and(|array| empty.contains(array))
        {
            return Err(invalid(
                "the length of an empty array must exclude its storage element",
            ));
        }
        Ok(())
    })
}

struct Scope<'a> {
    local: Bindings,
    counts: Counts,
    parameters: HashSet<&'a str>,
    empty: HashSet<String>,
    buffers: HashSet<String>,
}

impl Scope<'_> {
    fn reads_count(&self, count: &Node, array: &str) -> bool {
        if let Some(hidden) = self.counts.get(array) {
            return count.is_name(hidden);
        }
        if self.buffers.contains(array) {
            return count.is("Call")
                && count.str("callee") == Some("ut_file_length")
                && matches!(count.nodes("arguments").as_slice(), [arg] if arg.is_name(array));
        }
        if self.empty.contains(array) {
            return count.is("Length")
                && count
                    .node("array")
                    .is_some_and(|owner| owner.is_name(array));
        }
        !self.parameters.contains(array) && reads_size_of(count, array)
    }
}

fn read_argument(actual: &Node, count: &Node, kind: Option<&str>, scope: &Scope) -> Result<Node> {
    if actual.is("Name")
        && let Some(binding) = actual.str("name")
        && scope.local.get(binding).map(String::as_str) == kind
        && scope.reads_count(count, binding)
    {
        return Ok(actual.clone());
    }
    if actual.is("ArrayLiteral") && Some(actual.str("type").unwrap_or("array")) == kind {
        let elements = actual.nodes("elements");
        if count.is_number(elements.len() as f64) {
            return Ok(actual.clone());
        }
        if count.is_number(0.0)
            && let [sentinel] = elements.as_slice()
            && match kind {
                Some("array<text>") => sentinel.is("Text") && sentinel.str("value") == Some(""),
                _ => sentinel.is_number(0.0),
            }
        {
            return Ok(actual.clone().with("elements", Vec::<Node>::new()));
        }
    }
    Err(invalid(
        "the call does not pass the length of its array argument",
    ))
}

fn read_call(call: &Node, signature: &Signature, scope: &Scope) -> Result<Vec<Node>> {
    let mut physical = call.nodes("arguments").into_iter();
    let wrong_arity = || invalid("incorrect number of arguments for a counted array function");
    let mut logical = Vec::with_capacity(signature.len());
    for slot in signature {
        let actual = physical.next().ok_or_else(wrong_arity)?;
        logical.push(if slot.count.is_some() {
            read_argument(
                actual,
                physical.next().ok_or_else(wrong_arity)?,
                slot.parameter.str("type"),
                scope,
            )?
        } else {
            actual.clone()
        });
    }
    if physical.next().is_some() {
        return Err(wrong_arity());
    }
    Ok(logical)
}

struct Reader<'a> {
    alias: &'a str,
    storage: Option<&'a str>,
    signatures: Signatures,
    scalar_helpers: HashSet<String>,
    used_counts: HashSet<String>,
    borrowed: Borrowed,
}

impl Reader<'_> {
    fn body(&self, body: &Node, owner: &Node, signature: Option<&Signature>) -> Result<Node> {
        let mut counts = counts_of(signature);
        let mut local = self.borrowed.result_bindings(body, owner, "parameters");
        let parameters = owner
            .nodes("parameters")
            .into_iter()
            .filter_map(|parameter| parameter.str("name"))
            .collect();
        if counts.iter().any(|(array, count)| {
            !stored_array(local.get(array).map(String::as_str))
                || local.get(count).map(String::as_str) != Some(self.alias)
        }) {
            return Err(invalid(
                "an array parameter or its length is shadowed or reassigned",
            ));
        }
        let (body, empty) = if let Some(storage) = self.storage {
            let empty = empty_bindings(body, &local, |bound| marked_bound(bound, storage))?;
            (read_empty_storage(body, &empty, storage)?, empty)
        } else {
            (body.clone(), HashSet::new())
        };
        let binding = self.borrowed.binding(&body, owner, &counts, true);
        if let Some((id, input)) = &binding {
            local.insert(id.clone(), "array".into());
            counts.insert(id.clone(), counts[input].clone());
        }
        let mut buffers = HashSet::new();
        walk(&body, |item| {
            if item.is("Declaration")
                && let Some(id) = item.str("name")
                && let Some(value) = item.node("value").filter(|v| v.is("Call"))
                && let Some(callee) = value.str("callee")
                && (self.scalar_helpers.contains(callee)
                    || matches!(
                        callee,
                        "readFileBytes"
                            | "readFileLines"
                            | "listDirectory"
                            | "read_file_bytes"
                            | "read_file_lines"
                            | "list_directory"
                            | "process_arguments"
                            | "ut_empty_bytes"
                    ))
            {
                buffers.insert(id.to_owned());
            }
        });
        let scope = Scope {
            local,
            counts,
            parameters,
            empty,
            buffers,
        };
        let mut arrays: HashMap<_, _> = scope
            .counts
            .iter()
            .map(|(array, count)| (count.as_str(), array.as_str()))
            .collect();
        if let Some((id, input)) = &binding {
            arrays.insert(scope.counts[input].as_str(), id.as_str());
        }
        let calls = rewrite_checked(&body, |node| {
            if node.is("Declaration")
                && binding
                    .as_ref()
                    .is_some_and(|(id, _)| node.str("name") == Some(id.as_str()))
            {
                node.set("type", "array");
            }
            if node.is("Call")
                && let Some(callee) = node
                    .str("callee")
                    .and_then(|name| self.signatures.get(name))
            {
                node.set("arguments", read_call(node, callee, &scope)?);
            }
            Ok(())
        })?;
        rewrite_checked(&calls, |node| {
            if node.is("Name")
                && let Some(array) = node.str("name").and_then(|name| arrays.get(name))
            {
                *node = length(name(*array));
            } else if node.str("type") == Some(self.alias)
                || ["name", "variable", "callee"].iter().any(|field| {
                    node.str(field)
                        .is_some_and(|name| self.used_counts.contains(name))
                })
            {
                return Err(invalid("the length binding is used outside its array"));
            }
            Ok(())
        })
    }

    fn item(&self, item: &Node) -> Result<Node> {
        if !item.is("Function") {
            return self.body(item, item, None);
        }
        let signature = item.str("name").and_then(|name| self.signatures.get(name));
        let body = self.body(item.node("body").expect("function block"), item, signature)?;
        let mut logical = item.clone().with("body", body);
        if item
            .str("name")
            .is_some_and(|id| self.borrowed.results.contains(id))
        {
            logical.set("returnType", "array");
        }
        if let Some(signature) = signature {
            let parameters = signature
                .iter()
                .map(|slot| slot.parameter.clone())
                .collect::<Vec<_>>();
            logical.set("parameters", parameters);
        }
        Ok(logical)
    }
}

pub(super) fn read(tree: Node, bindings: &[String]) -> Result<Node> {
    let (tree, bindings) = super::c_closures::read(tree, bindings)?;
    let (tree, bindings) = super::c_array_storage::read(tree, bindings)?;
    let Some(alias) = bindings.first() else {
        return Ok(tree);
    };
    let mut reader = Reader {
        alias,
        storage: bindings.get(1).map(String::as_str),
        signatures: Signatures::new(),
        scalar_helpers: tree
            .texts("textOperationBindings")
            .into_iter()
            .filter(|id| super::runtime_operations::binding_operation(id) == Some("TextCharacters"))
            .collect(),
        used_counts: HashSet::new(),
        borrowed: Borrowed::new(tree.nodes("items"), true, false),
    };
    for function in tree
        .nodes("items")
        .into_iter()
        .filter(|item| item.is("Function"))
    {
        let signature = read_signature(function, alias)?;
        for count in signature.iter().filter_map(|slot| slot.count.as_ref()) {
            if !reader.used_counts.insert(count.clone()) {
                return Err(invalid("a length parameter is shared by two arrays"));
            }
        }
        if signature.iter().any(|slot| slot.count.is_some()) {
            reader
                .signatures
                .insert(function.str("name").unwrap_or_default().into(), signature);
        }
    }
    if reader.signatures.is_empty() && reader.storage.is_none() {
        return Err(invalid("the length declaration has no counted arrays"));
    }
    if let Some(storage) = reader.storage {
        let mut found = false;
        walk(&tree, |node| {
            found |= empty_storage(node, |bound| marked_bound(bound, storage));
        });
        if !found {
            return Err(invalid("the empty storage declaration has no empty arrays"));
        }
    }
    let items = tree
        .nodes("items")
        .into_iter()
        .map(|item| reader.item(item))
        .collect::<Result<Vec<_>>>()?;
    Ok(tree.with("items", items))
}
