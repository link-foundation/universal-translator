//! A row at index 1 is supplied by the loop or the caller. The host emits
//! opaque handles, so a null cell cannot be confused with an exhausted view.
use regex::Regex;
use std::fmt::Write;
use std::sync::LazyLock;

static GRAPH: LazyLock<serde_json::Value> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../../data/runtime/wasm-selection.json"))
        .expect("WebAssembly selection operations")
});

pub(crate) fn projection_ops(eager: bool) -> impl Iterator<Item = (&'static str, Option<u8>)> {
    let blocks: &'static [&str] = if eager {
        &[
            "iterate", "bounds", "count", "exit", "project", "advance", "count",
        ]
    } else {
        &["bounds", "exhausted", "exit", "project", "written"]
    };
    blocks
        .iter()
        .flat_map(|block| GRAPH[*block].as_array().unwrap())
        .map(|op| {
            (
                op[0].as_str().unwrap(),
                op.get(1).map(|v| v.as_u64().unwrap() as u8),
            )
        })
}

pub(crate) fn opcode(name: &str) -> u8 {
    GRAPH["opcodes"][name].as_u64().unwrap() as u8
}

static IDENT: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[a-zA-Z][a-zA-Z0-9_]*$").unwrap());
static KEY: LazyLock<Regex> = LazyLock::new(|| Regex::new("^[a-zA-Z_][a-zA-Z_0-9 ]*$").unwrap());
static TOKEN: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#""[^"]*"|[()]|[^\s()"]+|""#).unwrap());

pub(crate) fn valid_wasm_bindings(input: &str, row: &str, key: &str) -> bool {
    IDENT.is_match(input) && IDENT.is_match(row) && KEY.is_match(key)
}

pub(crate) fn render(input: &str, row: &str, key: &str, eager: bool) -> Option<String> {
    if !valid_wasm_bindings(input, row, key) {
        return None;
    }
    let params = if eager {
        "(param i32) (result i32) (local i32)"
    } else {
        "(param i32 i32) (result i32)"
    };
    let mut result = format!(
        r#"(module
  (import "table_{input}" "{key}" (func (param i32) (result i32)))
  (import "ut" "emit" (func (param i32)))
  (func (export "project_{row}") {params}
"#
    );
    let mut depth = 2;
    for (op, arg) in projection_ops(eager) {
        if op == "end" {
            depth -= 1;
        }
        result.push_str(&"  ".repeat(depth));
        result.push_str(op);
        if let Some(operand) = arg {
            write!(result, " {operand}").unwrap();
        }
        result.push('\n');
        if matches!(op, "loop" | "if") {
            depth += 1;
        }
    }
    result.push_str("  )\n)\n");
    Some(result)
}

fn tokens(source: &str) -> impl Iterator<Item = &str> {
    TOKEN.find_iter(source).map(|part| part.as_str())
}

pub(crate) fn read(source: &str) -> Option<(&str, &str, &str, bool)> {
    if !source.contains("\"table_") || !source.contains("\"project_") {
        return None;
    }
    let mut words = tokens(source);
    let input = words.nth(4)?.strip_prefix("\"table_")?.strip_suffix('"')?;
    let key = words.next()?.strip_prefix('"')?.strip_suffix('"')?;
    words.find(|&word| word == "export")?;
    let row = words
        .next()?
        .strip_prefix("\"project_")?
        .strip_suffix('"')?;
    let eager = words.any(|word| word == "local");
    let generated = render(input, row, key, eager)?;
    tokens(&generated)
        .eq(tokens(source))
        .then_some((input, row, key, eager))
}
