//! Ordered pointer projections for the LP64 C ABI. The extra index argument
//! selects a single record. In both modes the result counts cells written.
use regex::Regex;
use std::{collections::BTreeMap, sync::LazyLock};
type Parts = BTreeMap<String, Vec<String>>;
static SYNTAX: LazyLock<BTreeMap<String, Parts>> = LazyLock::new(|| {
    serde_json::from_str(include_str!(
        "../../../data/runtime/assembly-selections.json"
    ))
    .expect("assembly projection grammar")
});
static INPUT: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"project_([a-zA-Z][a-zA-Z_0-9]*)[:(]").unwrap());
static ROW: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?m)^(?:\.L?)?row_([a-zA-Z][a-zA-Z_0-9]*):").unwrap());
static KEY: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r#""([a-zA-Z_][a-zA-Z_0-9 ]*)(?:\\00)?""#).unwrap());

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool, id: &str) -> String {
    let profile = &SYNTAX[id];
    [
        "header",
        if eager { "loop" } else { "index" },
        "lookup",
        if eager { "append" } else { "yield" },
        "footer",
    ]
    .map(|part| profile[part].join("\n"))
    .join("\n")
    .replace("@input", input)
    .replace("@row", row)
    .replace("@key", key)
    .replace("@length", &(key.len() + 1).to_string())
}

pub(super) fn read<'a>(source: &'a str, id: &str) -> Option<(&'a str, &'a str, &'a str, bool)> {
    let (_, [input]) = INPUT.captures(source)?.extract();
    let (_, [row]) = ROW.captures(source)?.extract();
    let (_, [key]) = KEY.captures(source)?.extract();
    let append = SYNTAX[id]["append"].join("\n").replace("@row", row);
    let eager = source.contains(append.as_str());
    (render(input, row, key, eager, id) == source).then_some((input, row, key, eager))
}

#[cfg(test)]
mod tests {
    use super::{read, render};
    #[test]
    fn bounds_and_lookup_are_part_of_the_projection() {
        for id in ["nasm", "gas", "arm64", "llvm"] {
            for eager in [true, false] {
                let source = render("people", "person", "Name", eager, id);
                assert_eq!(read(&source, id), Some(("people", "person", "Name", eager)));
                let altered =
                    source.replace(super::SYNTAX[id]["lookup"].last().unwrap().as_str(), "");
                assert!(read(&altered, id).is_none());
            }
        }
    }
}
