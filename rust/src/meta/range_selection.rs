//! Generic rows can hold Option[T] or Nullable!T. Neither form consumes a
//! nullable field as the iterator's end marker.
use regex::Regex;
use std::sync::LazyLock;

static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"table_([a-z][a-zA-Z_0-9]*)").unwrap());
static LOOKUP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"record_([a-z][a-zA-Z_0-9]*)\["([A-Za-z_][a-zA-Z_0-9 ]*)"\]"#).unwrap()
});

pub(super) fn supports(id: &str) -> bool {
    matches!(id, "nim" | "d")
}

fn nim_selection(table: &str, record: &str, lookup: &str, eager: bool) -> String {
    let (signature, result, project) = if eager {
        ("proc", "seq[T]", format!("result.add({lookup})"))
    } else {
        ("iterator", "T", format!("yield {lookup}"))
    };
    format!(
        "import std/tables

{signature} select*[T]({table}: seq[TableRef[string, T]]): {result} =
  for {record} in {table}:
    {project}
"
    )
}

fn d_selection(table: &str, record: &str, lookup: &str, eager: bool) -> String {
    let array = if eager {
        "import std.array : array;\n"
    } else {
        ""
    };
    let result = if eager { "view.array" } else { "view" };
    format!(
        "import std.algorithm.iteration : map;
{array}
auto select(T)(T[string][] {table}) {{
    auto view = {table}.map!({record} => {lookup});
    return {result};
}}
"
    )
}

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> Option<String> {
    let identifier = |s: &str| {
        s.starts_with(|c: char| c.is_ascii_lowercase())
            && s.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
            && (id != "nim" || !(s.ends_with('_') || s.contains("__")))
    };
    if !identifier(input)
        || !identifier(row)
        || !key.starts_with(|c: char| c.is_ascii_alphabetic() || c == '_')
        || !key
            .bytes()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b' '))
    {
        return None;
    }
    let table = format!("table_{input}");
    let record = format!("record_{row}");
    let lookup = format!("{record}[\"{key}\"]");
    let render = match id {
        "nim" => nim_selection,
        "d" => d_selection,
        _ => return None,
    };
    Some(render(&table, &record, &lookup, eager))
}

pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let (prefix, snapshot) = match id {
        "nim" => ("import std/tables\n", "result.add("),
        "d" => (
            "import std.algorithm.iteration : map;\n",
            "return view.array;",
        ),
        _ => return None,
    };
    let code = source.strip_prefix(prefix)?;
    let (_, [input]) = INPUT.captures(code)?.extract();
    let (_, [row, key]) = LOOKUP.captures(code)?.extract();
    let eager = code.contains(snapshot);
    (render(input, row, key, eager, id)? == source).then_some((input, row, key, eager))
}
