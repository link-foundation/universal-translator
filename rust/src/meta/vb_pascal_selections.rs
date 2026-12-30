//! Eager nullable field copies and deferred row lookups.
use regex::Regex;
use std::{collections::BTreeMap, sync::LazyLock};
static SYNTAX: LazyLock<BTreeMap<String, Vec<String>>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/vb-pascal-selections.json"
    ))
    .expect("selection syntax")
});
static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"Project\(table_([a-zA-Z][a-zA-Z_0-9]*)").unwrap());
static VB: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"record_([a-zA-Z][a-zA-Z_0-9]*)\("([A-Za-z_][A-Za-z_0-9 ]*)"\)"#).unwrap()
});
static PASCAL: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"record_([a-zA-Z][a-zA-Z_0-9]*)\.Lookup\('([A-Za-z_][A-Za-z_0-9 ]*)'\)").unwrap()
});

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> String {
    let mut code = SYNTAX[id].join("\n");
    if id == "pascal" {
        code.push('\n');
        code.push_str(&SYNTAX[if eager { "eager" } else { "deferred" }].join("\n"));
    }
    code.replace("@input", input)
        .replace("@row", row)
        .replace("@key", key)
        .replace("@materialize", if eager { ".ToArray()" } else { "" })
}
pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let (_, [input]) = INPUT.captures(source)?.extract();
    let (lookup, operation) = if id == "vb" {
        (&VB, ".ToArray()")
    } else {
        (&PASCAL, "SetLength(Result,")
    };
    let (_, [row, key]) = lookup.captures(source)?.extract();
    let eager = source.contains(operation);
    (render(input, row, key, eager, id) == source).then_some((input, row, key, eager))
}

#[cfg(test)]
mod tests {
    use super::{read, render};
    #[test]
    fn nullable_projection_binds_its_row_and_field() {
        for id in ["vb", "pascal"] {
            for eager in [true, false] {
                let source = render("people", "Person", "Name", eager, id);
                assert_eq!(read(&source, id), Some(("people", "Person", "Name", eager)));
                assert!(read(&source.replacen("record_", "other_", 1), id).is_none());
                let changed = source.replace("Name", "Title");
                assert_eq!(
                    read(&changed, id),
                    Some(("people", "Person", "Title", eager))
                );
            }
        }
    }
}
