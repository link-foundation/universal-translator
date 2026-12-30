//! Native eager projections and deferred views over externally supplied tables.
use crate::meta::{Node, name, text};
use regex::Regex;
use std::collections::BTreeMap;
use std::sync::LazyLock;

type Productions = BTreeMap<String, Vec<String>>;
static PATTERNS: LazyLock<BTreeMap<String, Productions>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/scalar-selections.json"))
        .expect("selection grammar")
});
static IDENT: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[a-z][a-zA-Z0-9_]*$").unwrap());
static MIXED_IDENT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new("^[a-zA-Z][a-zA-Z0-9_]*$").unwrap());
static FIELD: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[A-Za-z_][A-Za-z_0-9 ]*$").unwrap());

fn valid(id: &str, input: &str, row: &str, key: &str) -> bool {
    FIELD.is_match(key)
        && [input, row].into_iter().all(|x| {
            IDENT.is_match(x)
                && !x.starts_with("ut_")
                && !super::scalar_keywords::is_reserved(x, id)
        })
}

pub(crate) fn plan(program: &Node, id: &str) -> Option<String> {
    let mixed = matches!(
        id,
        "ada"
            | "zig"
            | "vb"
            | "pascal"
            | "lean"
            | "fortran"
            | "jvm"
            | "cil"
            | "wat"
            | "nasm"
            | "gas"
            | "arm64"
            | "llvm"
    );
    let native =
        mixed || matches!(id, "rocq" | "c" | "cpp" | "objc") || super::java_selection::supports(id);
    if !native
        && !super::indexed_selection::supports(id)
        && !super::range_selection::supports(id)
        && !PATTERNS.contains_key(id)
    {
        return None;
    }
    if !program.is("Program")
        || !program.nodes("functions").is_empty()
        || !program.nodes("definitions").is_empty()
        || !program.texts("imports").is_empty()
        || !program.nodes("imports").is_empty()
    {
        return None;
    }
    let statements = program.node("main")?.nodes("statements");
    let mut items = statements
        .into_iter()
        .filter(|s| !matches!(s.kind.as_str(), "Comment" | "Blank"));
    let item = items.next()?;
    if items.next().is_some() || !item.is("Evaluate") {
        return None;
    }
    let query = item.node("expression")?;
    let source = query.node("source")?;
    let variable = query.str("variable")?;
    let condition = query.node("condition")?;
    let projection = query.node("projection")?;
    if !query.is("Query")
        || !source.is("Name")
        || source.str("type").is_some()
        || !condition.is("Boolean")
        || condition.flag("value") != Some(true)
        || !projection.is("Index")
        || !projection.node("array")?.is_name(variable)
    {
        return None;
    }
    let key = projection
        .node("index")
        .filter(|x| x.is("Text"))?
        .str("value")?;
    let input = source.str("name")?.replace('-', "_");
    let row = variable.replace('-', "_");
    let eager = query.flag("eager") != Some(false);
    if super::indexed_selection::supports(id) {
        return super::indexed_selection::render(&input, &row, key, eager, id);
    }
    if super::range_selection::supports(id) {
        return super::range_selection::render(&input, &row, key, eager, id);
    }
    if native {
        let identifier = if mixed { &MIXED_IDENT } else { &IDENT };
        if !identifier.is_match(&input) || !identifier.is_match(&row) || !FIELD.is_match(key) {
            return None;
        }
        return Some(match id {
            "wat" => super::wasm_selection::render(&input, &row, key, eager)?,
            "c" | "cpp" | "objc" => super::c_selection::render(&input, &row, key, eager)?,
            "ada" | "zig" => super::ada_zig_selections::render(&input, &row, key, eager, id),
            "lean" | "fortran" => super::nullable_selection::render(&input, &row, key, eager, id)?,
            "nasm" | "gas" | "arm64" | "llvm" => {
                super::assembly_selection::render(&input, &row, key, eager, id)
            }
            "jvm" | "cil" => super::managed_selection::render(&input, &row, key, eager, id),
            "rocq" => super::rocq_selection::render(&input, &row, key, eager),
            "vb" | "pascal" => super::vb_pascal_selections::render(&input, &row, key, eager, id),
            _ => super::java_selection::render(&input, &row, key, eager, id == "java@1.4"),
        });
    }
    let grammar = PATTERNS.get(id)?;
    if !valid(id, &input, &row, key) {
        return None;
    }
    let mode = if eager { "eager" } else { "deferred" };
    Some(
        grammar
            .get(mode)?
            .join("\n")
            .replace("$input", &input)
            .replace("$row", &row)
            .replace("$key", key)
            + "\n",
    )
}

// Match literal spans, checking all uses against their first binding.
fn parse<'a>(code: &'a str, pattern: &str) -> Option<(&'a str, &'a str, &'a str)> {
    let mut parts = pattern.split('$');
    let mut rest = code.strip_prefix(parts.next()?)?;
    let mut slots = BTreeMap::new();
    for part in parts {
        let (slot, delimiter) = part.split_at(part.find(|c: char| !c.is_ascii_alphabetic())?);
        let (value, tail) = rest.split_once(delimiter)?;
        if slots
            .insert(slot, value)
            .is_some_and(|bound| bound != value)
        {
            return None;
        }
        rest = tail;
    }
    if !rest.is_empty() {
        return None;
    }
    Some((*slots.get("input")?, *slots.get("row")?, *slots.get("key")?))
}

pub(crate) fn read(source: &str, id: &str, version: Option<&str>) -> Option<Node> {
    let decoded;
    let (input, variable, key, eager) = if matches!(id, "ada" | "zig") {
        decoded = super::ada_zig_selections::read(source, id)?;
        (decoded.0.as_str(), decoded.1.as_str(), decoded.2, decoded.3)
    } else if id == "wat" {
        super::wasm_selection::read(source)?
    } else if matches!(id, "nasm" | "gas" | "arm64" | "llvm") {
        super::assembly_selection::read(source, id)?
    } else if matches!(id, "jvm" | "cil") {
        super::managed_selection::read(source, id)?
    } else if matches!(id, "lean" | "fortran") {
        super::nullable_selection::read(source, id)?
    } else if super::indexed_selection::supports(id) {
        super::indexed_selection::read(source, id)?
    } else if id == "rocq" {
        super::rocq_selection::read(source)?
    } else if id == "java" {
        super::java_selection::read(source, version)?
    } else if matches!(id, "c" | "cpp" | "objc") {
        super::c_selection::read(source)?
    } else if super::range_selection::supports(id) {
        super::range_selection::read(source, id)?
    } else if matches!(id, "vb" | "pascal") {
        super::vb_pascal_selections::read(source, id)?
    } else {
        PATTERNS.get(id)?.iter().find_map(|(mode, lines)| {
            let (input, row, key) = parse(source.trim(), &lines.join("\n"))?;
            valid(id, input, row, key).then_some((input, row, key, mode == "eager"))
        })?
    };
    let tree = Node::new("SourceProgram").with(
        "items",
        vec![selection_statement(input, variable, key, eager)],
    );
    Some(
        crate::source_syntax::source_tree(source, id, &tree).with("items", tree.node_list("items")),
    )
}

pub(crate) fn selection_statement(input: &str, variable: &str, key: &str, eager: bool) -> Node {
    let projection = Node::new("Index")
        .with("array", name(variable))
        .with("index", text(key));
    let query = Node::new("Query")
        .with("source", name(input))
        .with("variable", variable)
        .with("projection", projection)
        .with("condition", Node::new("Boolean").with("value", true))
        .with("eager", eager);
    Node::new("Evaluate").with("expression", query)
}
