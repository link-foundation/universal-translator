//! Runtime-sized and large local C arrays. Keep the physical count separate
//! from the logical length used for byte buffers and verify both on input.
use super::c_array_lengths::{numbered_name, rewrite_checked};
use super::{
    emitter::Result, languages::Syntax, objpak_reader::LibrarySource, real_printing::names_of,
};
use crate::meta::{GrammarError, Node, add, binary, name, number, text, walk};
use std::collections::{HashMap, HashSet};
use std::sync::LazyLock;

const WIDE_BYTES: &str = "#define UT_WIDE_FILE_BYTES 1";
const BASE: &str = "ut_heap";
const MARKER: &str = "/* Checked storage for local arrays. */";
static ROUTINE: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array.json"))
        .expect("C array storage runtime")
        .join("\n")
});
static RESULTS: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array-results.json"))
        .expect("C array result runtime")
        .join("\n")
});

static REPLACEMENT: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array-replace.json"))
        .expect("C array replacement runtime")
        .join("\n")
});
// Mixed programs share the ownership transfer between two element types.
static MIXED_REPLACEMENT: LazyLock<String> =
    LazyLock::new(|| REPLACEMENT.replace("$HEAP$_element *$HEAP$_adopt", "void *$HEAP$_adopt"));
static APPEND: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array-grow.json"))
        .expect("C typed array append runtime")
        .join("\n")
});
// Earlier translations appended integers only. Keep reading their exact prelude.
static LEGACY_APPEND: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array-append.json"))
        .expect("C array append runtime")
        .join("\n")
});

const TYPED: [(&str, &str); 2] = [("array<text>", "strings"), ("array<real>", "reals")];

fn result_routine(prefix: &str, integer: &str) -> String {
    RESULTS
        .replace("$HEAP$", prefix)
        .replace("$INTEGER$", integer)
}

// Both result types share the allocator, cleanup and local length metadata.
fn real_routine(prefix: &str) -> String {
    let mut routine = result_routine("$HEAP$_real", "double");
    for shared in ["buffer", "allocate", "lifetime", "local"] {
        routine = routine.replace(
            &format!("$HEAP$_real_{shared}"),
            &format!("$HEAP$_{shared}"),
        );
    }
    routine.replace("$HEAP$", prefix)
}

fn invalid() -> GrammarError {
    GrammarError::new("Invalid C array storage")
}

fn allocation(item: &Node) -> Option<&Node> {
    if !item.is("Declaration") {
        return None;
    }
    let bound = item
        .node("value")
        .filter(|v| v.is("NewArray"))?
        .node("length")?;
    // A single named storage element stands for a statically empty array.
    if bound.is("Number") {
        (bound.number("value").unwrap_or(f64::INFINITY) > 16384.0).then_some(bound)
    } else {
        (bound.is("Binary")
            && bound.str("operator") == Some("add")
            && bound.node("right").is_some_and(|item| item.is("Name")))
        .then_some(bound)
    }
}

fn call(callee: String, arguments: Vec<Node>) -> Node {
    Node::new("Call")
        .with("callee", callee)
        .with("arguments", arguments)
}

fn takes(item: &Node, producers: &HashSet<&str>) -> bool {
    item.is("Declaration")
        && item.node("value").is_some_and(|v| {
            v.is("Call") && v.str("callee").is_some_and(|id| producers.contains(id))
        })
}

fn local_array(item: &Node) -> bool {
    item.is("Declaration")
        && item
            .node("value")
            .is_some_and(|v| v.is("ArrayLiteral") || v.is("NewArray"))
}

struct Producers<'a> {
    owned: HashSet<&'a str>,
    real: HashSet<&'a str>,
    pointers: HashSet<&'a str>,
}

impl<'a> Producers<'a> {
    fn new(owned: HashSet<&'a str>, functions: Vec<&'a Node>) -> Self {
        let pointers = functions
            .into_iter()
            .filter(|f| {
                matches!(
                    f.str("returnType"),
                    Some("source:int *" | "source:long long *")
                )
            })
            .filter_map(|f| f.str("name"))
            .collect();
        Self {
            owned,
            pointers,
            real: HashSet::new(),
        }
    }

    fn suffix(&self, id: Option<&str>) -> &'static str {
        if id.is_some_and(|id| self.real.contains(id)) {
            "_real"
        } else {
            ""
        }
    }

    fn binding_suffix(&self, item: &Node, value: &Node) -> &'static str {
        if value.is("ArrayLiteral")
            && !self.real.is_empty()
            && item.str("type") == Some("array<real>")
        {
            "_real"
        } else {
            self.suffix(value.str("callee"))
        }
    }

    fn assigned(&self, item: &Node) -> bool {
        item.is("Assignment")
            && item
                .node("value")
                .and_then(|v| v.str("callee"))
                .is_some_and(|id| self.owned.contains(id))
    }

    // Reject aliases that could still reference a previous result after
    // the variable receives a fresh allocation.
    fn retained(&self, value: &Node, ids: &HashSet<String>) -> bool {
        (value.is("Name") && value.str("name").is_some_and(|id| ids.contains(id)))
            || (value.is("Call")
                && value
                    .str("callee")
                    .is_some_and(|id| self.pointers.contains(id))
                && value
                    .nodes("arguments")
                    .first()
                    .and_then(|arg| arg.str("name"))
                    .is_some_and(|id| ids.contains(id)))
    }

    fn replaced_locals(&self, body: &Node, owner: &Node) -> Result<HashSet<String>> {
        let mut ids = HashSet::new();
        walk(body, |item| {
            if self.assigned(item)
                && let Some(id) = item.str("name")
            {
                ids.insert(id.to_owned());
            }
        });
        if ids.is_empty() {
            return Ok(ids);
        }
        if owner
            .nodes("parameters")
            .iter()
            .any(|p| p.str("name").is_some_and(|id| ids.contains(id)))
        {
            return Err(invalid());
        }
        let mut declared = HashMap::new();
        let mut valid = true;
        walk(body, |item| {
            if item.str("variable").is_some_and(|id| ids.contains(id))
                || (item.is("ArrayAppend")
                    && item
                        .node("array")
                        .and_then(|a| a.str("name"))
                        .is_some_and(|id| ids.contains(id)))
            {
                valid = false;
            }
            if !(item.is("Assignment") || item.is("Declaration")) {
                return;
            }
            let value = item.node("value");
            if value.is_some_and(|v| self.retained(v, &ids)) {
                valid = false;
            }
            let Some(id) = item.str("name").filter(|id| ids.contains(*id)) else {
                return;
            };
            let suffix = value.map(|v| self.binding_suffix(item, v));
            if item.is("Assignment") {
                valid &= declared.get(id) == Some(&suffix)
                    && item.str("operator") == Some("=")
                    && value.is_some_and(|v| v.is("Call"))
                    && self.assigned(item);
            } else {
                valid &= declared.insert(id.to_owned(), suffix).is_none()
                    && item.flag("growing") != Some(true)
                    && (takes(item, &self.owned)
                        || value.is_some_and(|v| v.is("Name") || v.is("ArrayLiteral")));
            }
        });
        valid
            .then_some(ids)
            .ok_or_else(|| GrammarError::new("Invalid C array result replacement"))
    }
}

fn input_count<'a>(owner: &'a Node, input: &Node) -> Result<&'a str> {
    owner
        .nodes("parameters")
        .windows(2)
        .find_map(|pair| {
            if pair[0].str("type") == Some("array")
                && input.is_name(pair[0].str("name")?)
                && numbered_name(pair[1].str("type")?, "source:ut_array_length")
            {
                pair[1].str("name")
            } else {
                None
            }
        })
        .ok_or_else(invalid)
}

// Copy the logical elements before the producing stack frame is cleaned up.
fn returned(
    value: &Node,
    prefix: &str,
    arrays: &HashSet<String>,
    locals: &HashSet<String>,
) -> Result<Node> {
    if value.is("ArrayLiteral") {
        let args = value.node_list("elements");
        let operation = if args.is_empty() { "empty" } else { "literal" };
        return Ok(call(format!("{prefix}_{operation}"), args));
    }
    if value.is("Name")
        && let Some(id) = value.str("name").filter(|id| locals.contains(*id))
    {
        let source = if arrays.contains(id) { "heap" } else { "array" };
        return Ok(call(format!("{prefix}_from_{source}"), vec![value.clone()]));
    }
    Err(GrammarError::new("Invalid C array result"))
}

fn write_body(
    body: &Node,
    owner: &Node,
    prefix: &str,
    integer: &str,
    producers: &Producers<'_>,
    producer: bool,
    growth: bool,
) -> Result<Node> {
    let replaced = producers.replaced_locals(body, owner)?;
    let mut results = replaced.clone();
    let mut arrays = HashSet::new();
    let mut locals = HashSet::new();
    walk(body, |item| {
        if let Some(id) = item.str("name") {
            if item.flag("growing") == Some(true) || takes(item, &producers.owned) {
                results.insert(id.to_owned());
            }
            if allocation(item).is_some() || results.contains(id) {
                arrays.insert(id.to_owned());
                locals.insert(id.to_owned());
            } else if local_array(item) {
                locals.insert(id.to_owned());
            }
        }
    });
    rewrite_checked(body, |item| {
        if item.flag("localAppend") == Some(true) {
            *item = call(format!("{prefix}_push"), item.node_list("arguments"));
            return Ok(());
        }
        let replacement = item.str("name").is_some_and(|id| replaced.contains(id));
        if replacement && item.is("Assignment") {
            let args = vec![
                name(item.str("name").ok_or_else(invalid)?),
                item.node("value").ok_or_else(invalid)?.clone(),
            ];
            *item =
                Node::new("Evaluate").with("expression", call(format!("{prefix}_replace"), args));
            return Ok(());
        }
        if item.flag("growing") == Some(true)
            || takes(item, &producers.owned)
            || (replacement && item.is("Declaration"))
        {
            let value = item.node("value").ok_or_else(invalid)?;
            if replacement && value.is("Name") {
                let count = input_count(owner, value)?;
                let args = vec![
                    name(item.str("name").ok_or_else(invalid)?),
                    value.clone(),
                    name(count),
                ];
                *item = Node::new("Evaluate")
                    .with("expression", call(format!("{prefix}_borrow"), args));
                return Ok(());
            }
            if item.flag("growing") == Some(true)
                && let Some((_, suffix)) = TYPED
                    .into_iter()
                    .find(|(kind, _)| item.str("type") == Some(*kind))
            {
                let mut args = vec![name(item.str("name").ok_or_else(invalid)?)];
                args.extend(value.node_list("elements"));
                let empty = if args.len() == 1 { "empty_" } else { "" };
                *item = Node::new("Evaluate").with(
                    "expression",
                    call(format!("{prefix}_{empty}{suffix}"), args),
                );
                return Ok(());
            }
            let suffix = producers.binding_suffix(item, value);
            let initial = if value.is("ArrayLiteral") {
                returned(value, &format!("{prefix}{suffix}"), &arrays, &locals)?
            } else {
                value.clone()
            };
            let args = vec![name(item.str("name").ok_or_else(invalid)?), initial];
            *item = Node::new("Evaluate")
                .with("expression", call(format!("{prefix}{suffix}_take"), args));
            return Ok(());
        }
        if producer && item.is("Return") {
            // Forward an owned result directly without copying or freeing it here.
            if item
                .node("value")
                .and_then(|v| v.str("callee"))
                .is_some_and(|id| producers.owned.contains(id))
            {
                return Ok(());
            }
            let value = returned(
                item.node("value").ok_or_else(invalid)?,
                &format!("{prefix}{}", producers.suffix(owner.str("name"))),
                &arrays,
                &locals,
            )?;
            item.set("value", value);
            return Ok(());
        }
        if let Some(bound) = allocation(item) {
            let kind = match item.str("type") {
                Some("array<text>") => "text",
                Some("array<real>") => "real",
                _ => integer,
            };
            let (length, padding) = if bound.is("Number") {
                (bound.clone(), number(0.0))
            } else {
                (
                    bound.node("left").expect("logical length").clone(),
                    bound.node("right").expect("padding").clone(),
                )
            };
            let args = vec![name(item.str("name").unwrap_or_default()), length, padding];
            *item =
                Node::new("Evaluate").with("expression", call(format!("{prefix}_{kind}"), args));
            return Ok(());
        }
        if item.is("Index")
            && let Some(array) = item.node("array")
            && array.str("type") == Some("array<text>")
            && let Some(id) = array.str("name")
            && arrays.contains(id)
        {
            item.set("array", name(id));
        }
        if item.is("Length")
            && let Some(array) = item.node("array")
            && array.str("name").is_some_and(|id| arrays.contains(id))
        {
            let operation = if growth && array.str("name").is_some_and(|id| results.contains(id)) {
                "length"
            } else {
                "size"
            };
            *item =
                call(format!("{prefix}_{operation}"), vec![array.clone()]).with("type", "integer");
            return Ok(());
        }
        if item.is("WriteFileBytes")
            && item
                .nodes("arguments")
                .get(1)
                .and_then(|a| a.str("name"))
                .is_some_and(|id| arrays.contains(id))
        {
            item.set("heapWriter", format!("{prefix}_write"));
        }
        Ok(())
    })
}

pub(super) fn store(
    program: &Node,
    syntax: &Syntax,
    files: bool,
) -> Result<Option<(Node, String)>> {
    if !matches!(syntax.id, "c" | "objc") {
        return Ok(None);
    }
    let producers: HashSet<_> = program
        .nodes("functions")
        .into_iter()
        .filter(|f| {
            f.node("body").is_some() && matches!(f.str("returnType"), Some("array" | "array<real>"))
        })
        .filter_map(|f| f.str("name"))
        .collect();
    let mut producers = Producers::new(producers, program.nodes("functions"));
    let mut needed = !producers.owned.is_empty();
    let mut replacing = false;
    let mut growth = false;
    walk(program, |item| {
        needed |= allocation(item).is_some();
        replacing |= producers.assigned(item);
        growth |= item.flag("growing") == Some(true);
    });
    let wide = syntax.types.is_some_and(|t| t.integer == "long long");
    let bytes = if files && wide {
        format!("{WIDE_BYTES}\n")
    } else {
        String::new()
    };
    if !needed && !growth {
        return Ok((!bytes.is_empty()).then(|| (program.clone(), bytes)));
    }
    let produces = |kind| {
        program.nodes("functions").iter().any(|f| {
            f.str("name").is_some_and(|id| producers.owned.contains(id))
                && f.str("returnType") == Some(kind)
        })
    };
    let real_results = produces("array<real>");
    let mixed = real_results && (growth || produces("array"));
    if mixed {
        producers.real = program
            .nodes("functions")
            .into_iter()
            .filter(|f| f.str("returnType") == Some("array<real>"))
            .filter_map(|f| f.str("name"))
            .filter(|id| producers.owned.contains(id))
            .collect();
    }
    let used = names_of(program, str::to_owned);
    let mut prefix = BASE.to_owned();
    for suffix in 2.. {
        if !used.iter().any(|id| id.starts_with(&prefix)) {
            break;
        }
        prefix = format!("{BASE}{suffix}");
    }
    let integer = if wide { "i64" } else { "i32" };
    let functions = program
        .nodes("functions")
        .into_iter()
        .map(|f| {
            if let Some(body) = f.node("body") {
                let producer = f.str("name").is_some_and(|id| producers.owned.contains(id));
                let mut function = f.clone().with(
                    "body",
                    write_body(body, f, &prefix, integer, &producers, producer, growth)?,
                );
                if producer {
                    function.set(
                        "returnType",
                        format!("source:{prefix}{}_result", producers.suffix(f.str("name"))),
                    );
                }
                Ok(function)
            } else {
                Ok(f.clone())
            }
        })
        .collect::<Result<Vec<_>>>()?;
    let main = write_body(
        program.node("main").ok_or_else(invalid)?,
        program,
        &prefix,
        integer,
        &producers,
        false,
        growth,
    )?;
    let mut header = bytes + &ROUTINE.replace("$HEAP$", &prefix);
    if growth || !producers.owned.is_empty() {
        header.push('\n');
        header.push_str(&result_routine(
            &prefix,
            if real_results && !mixed {
                "double"
            } else if wide {
                "long long"
            } else {
                "int"
            },
        ));
    }
    if mixed {
        header.push('\n');
        header.push_str(&real_routine(&prefix));
    }
    if replacing {
        header.push('\n');
        let template = if mixed {
            &MIXED_REPLACEMENT
        } else {
            &REPLACEMENT
        };
        header.push_str(&template.replace("$HEAP$", &prefix));
    }
    if growth {
        header.push('\n');
        header.push_str(&APPEND.replace("$HEAP$", &prefix));
    }
    header.push_str("\n\n");
    Ok(Some((
        program
            .clone()
            .with("functions", functions)
            .with("main", main),
        header,
    )))
}

// A preprocessor line break can change a macro's meaning. Compare all
// definitions together including the continuation characters.
pub(super) fn prepare(source: &str, library: &mut LibrarySource) -> Result<()> {
    let start = library.definitions.last().map_or(0, |pair| pair.1);
    let mut tail = source[start..].trim_start();
    if let Some(after) = tail.strip_prefix(WIDE_BYTES) {
        if !after.starts_with('\n') && !after.starts_with("\r\n") {
            return Err(invalid());
        }
        library.definitions.clear();
        library.definitions.push((0, source.len() - after.len()));
        tail = after.trim_start();
    }
    if !tail.starts_with(MARKER) {
        return Ok(());
    }
    let (_, after) = tail.split_once("struct ut_heap").ok_or_else(invalid)?;
    let digits = after.bytes().take_while(u8::is_ascii_digit).count();
    let prefix = format!("{BASE}{}", &after[..digits]);
    let mut header = ROUTINE.replace("$HEAP$", &prefix);
    if tail.contains("\r\n") {
        header = header.replace('\n', "\r\n");
    }
    let mut binding = prefix.clone();
    for integer in ["int", "long long", "double"] {
        let mut extension = format!("\n{}", result_routine(&prefix, integer));
        if tail.contains("\r\n") {
            extension = extension.replace('\n', "\r\n");
        }
        if tail
            .strip_prefix(&header)
            .is_some_and(|s| s.starts_with(&extension))
        {
            header.push_str(&extension);
            if integer == "double" {
                binding.push_str("-real");
            } else {
                let mut second = format!("\n{}", real_routine(&prefix));
                if tail.contains("\r\n") {
                    second = second.replace('\n', "\r\n");
                }
                if tail[header.len()..].starts_with(&second) {
                    header.push_str(&second);
                    binding.push_str("-mixed");
                }
            }
            let replacement = if binding.ends_with("-mixed") {
                &MIXED_REPLACEMENT
            } else {
                &REPLACEMENT
            };
            binding.push_str("-results");
            for (template, marker) in [
                (replacement, "-replace"),
                (&APPEND, "-typed-grow"),
                (&LEGACY_APPEND, "-grow"),
            ] {
                let mut append = format!("\n{}", template.replace("$HEAP$", &prefix));
                if tail.contains("\r\n") {
                    append = append.replace('\n', "\r\n");
                }
                if tail[header.len()..].starts_with(&append) {
                    header.push_str(&append);
                    binding.push_str(marker);
                    if marker != "-replace" {
                        break;
                    }
                }
            }
            break;
        }
    }
    if !tail
        .strip_prefix(&header)
        .is_some_and(|s| s.starts_with('\n') || s.starts_with("\r\n"))
    {
        return Err(invalid());
    }
    library.bindings.push(binding);
    library.definitions.clear();
    library
        .definitions
        .push((0, source.len() - tail.len() + header.len()));
    Ok(())
}

fn measured(array: &Node) -> Node {
    let size = |operand: Node| Node::new("SizeOf").with("operand", operand);
    let index = Node::new("Index")
        .with("array", array.clone())
        .with("index", number(0.0));
    binary("divide", size(array.clone()), size(index))
}

fn restore_result(
    value: &Node,
    base: &str,
    arrays: &HashSet<String>,
    locals: &HashSet<String>,
) -> Result<Node> {
    let op = value
        .str("callee")
        .filter(|_| value.is("Call"))
        .and_then(|id| id.strip_prefix(base))
        .ok_or_else(invalid)?;
    let args = value.node_list("arguments");
    if op == if args.is_empty() { "empty" } else { "literal" } {
        return Ok(Node::new("ArrayLiteral").with("elements", args));
    }
    let [array] = args.as_slice() else {
        return Err(invalid());
    };
    let id = array
        .str("name")
        .filter(|id| array.is("Name") && locals.contains(*id))
        .ok_or_else(invalid)?;
    let expected = if arrays.contains(id) {
        "from_heap"
    } else {
        "from_array"
    };
    if op != expected {
        return Err(invalid());
    }
    Ok(array.clone())
}

struct Storage {
    result_kind: &'static str,
    found: bool,
    growth: bool,
    typed: bool,
    pushed: bool,
    replacing: bool,
    replaced: bool,
}

fn read_body(
    body: &Node,
    owner: &Node,
    prefix: &str,
    storage: Option<&str>,
    state: &mut Storage,
    producers: &Producers<'_>,
    producer: bool,
) -> Result<Node> {
    let mut arrays = HashSet::new();
    let mut locals = HashSet::new();
    let mut results = HashSet::new();
    let mut replaceable = HashSet::new();
    let mut borrowed = HashSet::new();
    let base = format!("{prefix}_");
    let declared = rewrite_checked(body, |item| {
        if producers.assigned(item) {
            return Err(invalid());
        }
        if local_array(item)
            && let Some(id) = item.str("name")
        {
            locals.insert(id.to_owned());
        }
        if producer && item.is("Return") {
            // Forward an owned result directly without copying or freeing it here.
            if item
                .node("value")
                .and_then(|v| v.str("callee"))
                .is_some_and(|id| producers.owned.contains(id))
            {
                return Ok(());
            }
            let value = restore_result(
                item.node("value").ok_or_else(invalid)?,
                &format!("{prefix}{}_", producers.suffix(owner.str("name"))),
                &arrays,
                &locals,
            )?;
            item.set("value", value);
            return Ok(());
        }
        if !item.is("Evaluate") {
            return Ok(());
        }
        let Some(expr) = item.node("expression").filter(|expr| expr.is("Call")) else {
            return Ok(());
        };
        let kind = match expr.str("callee").and_then(|id| id.strip_prefix(&base)) {
            Some(op @ ("strings" | "reals" | "empty_strings" | "empty_reals")) if state.typed => {
                let mut args = expr.node_list("arguments").into_iter();
                let array = args.next().ok_or_else(invalid)?;
                let id = array
                    .str("name")
                    .filter(|_| array.is("Name"))
                    .ok_or_else(invalid)?;
                let elements: Vec<_> = args.collect();
                if locals.contains(id)
                    || !arrays.insert(id.to_owned())
                    || op.starts_with("empty_") != elements.is_empty()
                {
                    return Err(invalid());
                }
                let (kind, _) = TYPED
                    .into_iter()
                    .find(|(_, suffix)| op.ends_with(*suffix))
                    .ok_or_else(invalid)?;
                results.insert(id.to_owned());
                locals.insert(id.to_owned());
                let value = Node::new("ArrayLiteral")
                    .with("elements", elements)
                    .with("type", kind);
                *item = Node::new("Declaration")
                    .with("name", id.to_owned())
                    .with("type", kind)
                    .with("value", value);
                return Ok(());
            }
            Some("borrow") if state.replacing => {
                let args = expr.nodes("arguments");
                let [array, value, count] = args.as_slice() else {
                    return Err(invalid());
                };
                let id = array
                    .str("name")
                    .filter(|_| array.is("Name"))
                    .ok_or_else(invalid)?;
                if locals.contains(id) || !count.is_name(input_count(owner, value)?) {
                    return Err(invalid());
                }
                borrowed.insert(id.to_owned());
                replaceable.insert(id.to_owned());
                locals.insert(id.to_owned());
                arrays.insert(id.to_owned());
                results.insert(id.to_owned());
                *item = Node::new("Declaration")
                    .with("name", id.to_owned())
                    .with("type", "array")
                    .with("value", (*value).clone());
                return Ok(());
            }
            Some("replace") if state.replacing => {
                let args = expr.nodes("arguments");
                let [array, value] = args.as_slice() else {
                    return Err(invalid());
                };
                let id = array
                    .str("name")
                    .filter(|_| array.is("Name"))
                    .ok_or_else(invalid)?;
                if !replaceable.contains(id)
                    || !value.is("Call")
                    || !value
                        .str("callee")
                        .is_some_and(|callee| producers.owned.contains(callee))
                {
                    return Err(invalid());
                }
                state.replaced = true;
                *item = Node::new("Assignment")
                    .with("name", id.to_owned())
                    .with("operator", "=")
                    .with("value", (*value).clone());
                return Ok(());
            }
            Some(op @ ("take" | "real_take")) => {
                let args = expr.nodes("arguments");
                let [array, value] = args.as_slice() else {
                    return Err(invalid());
                };
                let id = array
                    .str("name")
                    .filter(|_| array.is("Name"))
                    .ok_or_else(invalid)?;
                if locals.contains(id) || !arrays.insert(id.to_owned()) || !value.is("Call") {
                    return Err(invalid());
                }
                let real = op == "real_take";
                let initial = if value
                    .str("callee")
                    .is_some_and(|callee| producers.owned.contains(callee))
                {
                    if real
                        != value
                            .str("callee")
                            .is_some_and(|id| producers.real.contains(id))
                    {
                        return Err(invalid());
                    }
                    (*value).clone()
                } else if (state.growth && !real)
                    || (state.replacing && (!real || !producers.real.is_empty()))
                {
                    let literal_base = if real {
                        format!("{base}real_")
                    } else {
                        base.clone()
                    };
                    let literal = restore_result(value, &literal_base, &arrays, &locals)?;
                    if !literal.is("ArrayLiteral") {
                        return Err(invalid());
                    }
                    literal
                } else {
                    return Err(invalid());
                };
                replaceable.insert(id.to_owned());
                results.insert(id.to_owned());
                locals.insert(id.to_owned());
                *item = Node::new("Declaration")
                    .with("name", id.to_owned())
                    .with(
                        "type",
                        if real {
                            "array<real>"
                        } else {
                            state.result_kind
                        },
                    )
                    .with("value", initial);
                return Ok(());
            }
            Some("push") if state.growth => {
                let args = expr.nodes("arguments");
                let [array, value] = args.as_slice() else {
                    return Err(invalid());
                };
                if !array.is("Name") || !array.str("name").is_some_and(|id| results.contains(id)) {
                    return Err(invalid());
                }
                state.pushed = true;
                *item = Node::new("ArrayAppend")
                    .with("array", (*array).clone())
                    .with("value", (*value).clone());
                return Ok(());
            }
            Some("i32" | "i64") => "array",
            Some("text") => "array<text>",
            Some("real") => "array<real>",
            _ => return Ok(()),
        };
        let args = expr.nodes("arguments");
        let [array, length, pad] = args.as_slice() else {
            return Err(invalid());
        };
        let id = array
            .str("name")
            .filter(|_| array.is("Name"))
            .ok_or_else(invalid)?;
        if locals.contains(id) || !arrays.insert(id.to_owned()) {
            return Err(invalid());
        }
        locals.insert(id.to_owned());
        let bound = if pad.is_number(0.0)
            && length.is("Number")
            && length.number("value").unwrap_or(f64::INFINITY) > 16384.0
        {
            (*length).clone()
        } else if storage.is_some_and(|id| pad.is_name(id)) {
            add((*length).clone(), (*pad).clone())
        } else {
            return Err(invalid());
        };
        let fill = if kind == "array<text>" {
            text("")
        } else if kind == "array<real>" {
            number(0.0).with("type", "real")
        } else {
            number(0.0)
        };
        let value = Node::new("NewArray")
            .with("length", bound)
            .with("fill", fill);
        *item = Node::new("Declaration")
            .with("name", id.to_owned())
            .with("type", kind)
            .with("value", value);
        state.found = true;
        Ok(())
    })?;
    if state.replacing && !borrowed.is_subset(&producers.replaced_locals(&declared, owner)?) {
        return Err(invalid());
    }
    let local = |n: &Node| n.is("Name") && n.str("name").is_some_and(|id| arrays.contains(id));
    rewrite_checked(&declared, |item| {
        if item.is("SizeOf") && item.node("operand").is_some_and(local) {
            return Err(invalid());
        }
        if !item.is("Call") {
            return Ok(());
        }
        let args = item.nodes("arguments");
        let callee = item.str("callee").unwrap_or_default();
        match (callee.strip_prefix(&base), args.as_slice()) {
            (Some(op @ ("size" | "length")), [array]) if local(array) => {
                let logical =
                    state.growth && array.str("name").is_some_and(|id| results.contains(id));
                if logical != (op == "length") {
                    return Err(invalid());
                }
                *item = measured(array);
            }
            (Some("write"), [_, array]) if local(array) => item.set("callee", "ut_write_array"),
            (Some(_), _) => return Err(invalid()),
            (None, [_, array]) if callee == "ut_write_array" && local(array) => {
                return Err(invalid());
            }
            _ => {}
        }
        Ok(())
    })
}

pub(super) fn read(tree: Node, bindings: &[String]) -> Result<(Node, &[String])> {
    let Some((prefix, rest)) = bindings.split_last().filter(|(id, _)| id.starts_with(BASE)) else {
        return Ok((tree, bindings));
    };
    let growth = prefix.ends_with("-grow");
    let prefix = prefix.strip_suffix("-grow").unwrap_or(prefix);
    let typed = prefix.ends_with("-typed");
    let prefix = prefix.strip_suffix("-typed").unwrap_or(prefix);
    let replacing = prefix.ends_with("-replace");
    let prefix = prefix.strip_suffix("-replace").unwrap_or(prefix);
    let owned = prefix.ends_with("-results");
    let prefix = prefix.strip_suffix("-results").unwrap_or(prefix);
    let result_kind = if prefix.ends_with("-real") {
        "array<real>"
    } else {
        "array"
    };
    let prefix = prefix.strip_suffix("-real").unwrap_or(prefix);
    let mixed = prefix.ends_with("-mixed");
    let prefix = prefix.strip_suffix("-mixed").unwrap_or(prefix);
    let real_type = format!("source:{prefix}_real_result");
    let real: HashSet<_> = tree
        .nodes("items")
        .into_iter()
        .filter(|item| {
            mixed && item.is("Function") && item.str("returnType") == Some(real_type.as_str())
        })
        .filter_map(|item| item.str("name"))
        .collect();
    let result_type = format!("source:{prefix}_result");
    let producers: HashSet<_> = tree
        .nodes("items")
        .into_iter()
        .filter(|item| item.is("Function") && item.str("returnType") == Some(result_type.as_str()))
        .filter_map(|item| item.str("name"))
        .chain(real.iter().copied())
        .collect();
    if owned != (growth || !producers.is_empty()) {
        return Err(invalid());
    }
    let mut producers = Producers::new(producers, tree.nodes("items"));
    producers.real = real;
    let mut state = Storage {
        result_kind,
        found: owned,
        growth,
        typed,
        pushed: false,
        replacing,
        replaced: false,
    };
    let storage = rest.get(1).map(String::as_str);
    let mut items = Vec::new();
    for item in tree.nodes("items") {
        items.push(
            if item.is("Function")
                && let Some(body) = item.node("body")
            {
                let producer = item
                    .str("name")
                    .is_some_and(|id| producers.owned.contains(id));
                let mut function = item.clone().with(
                    "body",
                    read_body(
                        body, item, prefix, storage, &mut state, &producers, producer,
                    )?,
                );
                if producer {
                    function.set(
                        "returnType",
                        if item
                            .str("name")
                            .is_some_and(|id| producers.real.contains(id))
                        {
                            "array<real>"
                        } else {
                            state.result_kind
                        },
                    );
                }
                function
            } else {
                read_body(item, item, prefix, storage, &mut state, &producers, false)?
            },
        );
    }
    if !state.found || (growth && !state.pushed) || (replacing && !state.replaced) {
        return Err(invalid());
    }
    Ok((tree.with("items", items), rest))
}
