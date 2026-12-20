//! Runtime-sized and large local C arrays. Keep the physical count separate
//! from the logical length used for byte buffers and verify both on input.
use super::{
    emitter::Result, languages::Syntax, objpak_reader::LibrarySource, real_printing::names_of,
};
use crate::meta::{GrammarError, Node, add, binary, name, number, rewrite, text, walk};
use std::collections::HashSet;
use std::sync::LazyLock;

const WIDE_BYTES: &str = "#define UT_WIDE_FILE_BYTES 1";
const BASE: &str = "ut_heap";
const MARKER: &str = "/* Checked storage for local arrays. */";
static ROUTINE: LazyLock<String> = LazyLock::new(|| {
    serde_json::from_str::<Vec<String>>(include_str!("../../../data/runtime/c-array.json"))
        .expect("C array storage runtime")
        .join("\n")
});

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

fn write_body(body: &Node, prefix: &str, integer: &str) -> Node {
    let mut arrays = HashSet::new();
    walk(body, |item| {
        if allocation(item).is_some()
            && let Some(id) = item.str("name")
        {
            arrays.insert(id.to_owned());
        }
    });
    rewrite(body.clone(), |mut item| {
        if let Some(bound) = allocation(&item) {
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
            return Node::new("Evaluate")
                .with("expression", call(format!("{prefix}_{kind}"), args));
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
            return call(format!("{prefix}_size"), vec![array.clone()]).with("type", "integer");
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
        item
    })
}

pub(super) fn store(program: &Node, syntax: &Syntax, files: bool) -> Option<(Node, String)> {
    if !matches!(syntax.id, "c" | "objc") {
        return None;
    }
    let mut needed = false;
    walk(program, |item| {
        needed |= allocation(item).is_some();
    });
    let wide = syntax.types.is_some_and(|t| t.integer == "long long");
    let bytes = if files && wide {
        format!("{WIDE_BYTES}\n")
    } else {
        String::new()
    };
    if !needed {
        return (!bytes.is_empty()).then(|| (program.clone(), bytes));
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
                f.clone().with("body", write_body(body, &prefix, integer))
            } else {
                f.clone()
            }
        })
        .collect::<Vec<_>>();
    let main = write_body(program.node("main")?, &prefix, integer);
    let header = bytes + &ROUTINE.replace("$HEAP$", &prefix) + "\n\n";
    Some((
        program
            .clone()
            .with("functions", functions)
            .with("main", main),
        header,
    ))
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
    if !tail
        .strip_prefix(&header)
        .is_some_and(|s| s.starts_with('\n') || s.starts_with("\r\n"))
    {
        return Err(invalid());
    }
    library.bindings.push(prefix);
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

fn read_body(body: &Node, prefix: &str, storage: Option<&str>, found: &mut bool) -> Result<Node> {
    let mut arrays = HashSet::new();
    let base = format!("{prefix}_");
    let declared = super::c_array_lengths::rewrite_checked(body, |item| {
        if !item.is("Evaluate") {
            return Ok(());
        }
        let Some(expr) = item.node("expression").filter(|expr| expr.is("Call")) else {
            return Ok(());
        };
        let kind = match expr.str("callee").and_then(|id| id.strip_prefix(&base)) {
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
        if !arrays.insert(id.to_owned()) {
            return Err(invalid());
        }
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
        *found = true;
        Ok(())
    })?;
    let local = |n: &Node| n.is("Name") && n.str("name").is_some_and(|id| arrays.contains(id));
    super::c_array_lengths::rewrite_checked(&declared, |item| {
        if item.is("SizeOf") && item.node("operand").is_some_and(local) {
            return Err(invalid());
        }
        if !item.is("Call") {
            return Ok(());
        }
        let args = item.nodes("arguments");
        let callee = item.str("callee").unwrap_or_default();
        match (callee.strip_prefix(&base), args.as_slice()) {
            (Some("size"), [array]) if local(array) => *item = measured(array),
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
    let mut found = false;
    let storage = rest.get(1).map(String::as_str);
    let mut items = Vec::new();
    for item in tree.nodes("items") {
        items.push(
            if item.is("Function")
                && let Some(body) = item.node("body")
            {
                item.clone()
                    .with("body", read_body(body, prefix, storage, &mut found)?)
            } else {
                read_body(item, prefix, storage, &mut found)?
            },
        );
    }
    if !found {
        return Err(invalid());
    }
    Ok((tree.with("items", items), rest))
}
