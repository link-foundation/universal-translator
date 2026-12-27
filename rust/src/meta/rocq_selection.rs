//! A table supplies ordered rows with nullable fields. LINQ traverses them
//! only when the caller forces the projection by supplying tt.
use regex::Regex;
use std::sync::LazyLock;

const PREFIX: &str = "From Stdlib Require Import List String.\nOpen Scope string_scope.\n";
static MAP: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r#"List\.map \(fun record_([a-z][a-zA-Z_0-9]*) => record_[a-z][a-zA-Z_0-9]* "([A-Za-z_][A-Za-z_0-9 ]*)"\) table_([a-z][a-zA-Z_0-9]*)\.\n$"#).unwrap()
});

pub(super) fn render(input: &str, row: &str, key: &str, eager: bool) -> String {
    let table = format!("(table_{input} : list (string -> option A))");
    let lookup = format!("(fun record_{row} => record_{row} \"{key}\")");
    let projection = format!("List.map {lookup} table_{input}");
    let force = if eager { "" } else { " (_ : unit)" };
    format!(
        "{PREFIX}Definition select {{A : Type}} {table}{force} : list (option A) :=\n  {projection}.\n"
    )
}

pub(super) fn read(source: &str) -> Option<(&str, &str, &str, bool)> {
    let captures = MAP.captures(source.strip_prefix(PREFIX)?)?;
    let (_, [row, key, input]) = captures.extract();
    let eager = !source.contains("(_ : unit)");
    (render(input, row, key, eager) == source).then_some((input, row, key, eager))
}
