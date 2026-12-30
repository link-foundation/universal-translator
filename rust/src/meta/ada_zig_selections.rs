//! Generic row lookup with caller-defined nullable values in Ada and ?Value in Zig.
use regex::Regex;
use std::{collections::BTreeMap, sync::LazyLock};
type Profile = BTreeMap<String, Vec<String>>;
static SYNTAX: LazyLock<BTreeMap<String, Profile>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/ada-zig-selections.json"
    ))
    .expect("selection syntax")
});
static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?:Table|table)_([a-zA-Z][a-zA-Z_0-9]*):? ").unwrap());
static ADA: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"Lookup \(Record_([a-zA-Z][a-zA-Z_0-9]*), "([A-Za-z_][A-Za-z_0-9 ]*)"\)"#).unwrap()
});
static ZIG: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"record_([a-zA-Z][a-zA-Z_0-9]*)\.lookup\("([A-Za-z_][A-Za-z_0-9 ]*)"\)"#).unwrap()
});

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> String {
    let profile = &SYNTAX[id];
    let mode = if eager { "eager" } else { "deferred" };
    // Ada forbids trailing and adjacent underscores.
    let spelling = |x: &str| {
        if id == "ada" {
            x.replace('_', "_u")
        } else {
            x.to_owned()
        }
    };
    ["header", mode, "footer"]
        .map(|part| profile[part].join("\n"))
        .join("\n")
        .replace("@input", &spelling(input))
        .replace("@row", &spelling(row))
        .replace("@key", key)
}
pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(String, String, &'a str, bool)> {
    let (_, [input]) = INPUT.captures(source)?.extract();
    let (lookup, operation) = if id == "ada" {
        (&ADA, "[for Index in ")
    } else {
        (&ZIG, "output: []?Value")
    };
    let (_, [row, key]) = lookup.captures(source)?.extract();
    let eager = source.contains(operation);
    let original = |x: &str| {
        if id == "ada" {
            x.replace("_u", "_")
        } else {
            x.to_owned()
        }
    };
    let (input, row) = (original(input), original(row));
    (render(&input, &row, key, eager, id) == source).then_some((input, row, key, eager))
}

#[cfg(test)]
mod tests {
    use super::{read, render};
    #[test]
    fn eager_and_deferred_projection_bindings() {
        for id in ["ada", "zig"] {
            for eager in [true, false] {
                let source = render("team__rows_", "team_member", "age", eager, id);
                assert_eq!(
                    read(&source, id),
                    Some(("team__rows_".into(), "team_member".into(), "age", eager))
                );
                assert!(read(&source.replacen("team", "other", 1), id).is_none());
            }
        }
    }
}
