// Run with clippy-driver --emit=metadata -D clippy::manual_unwrap_or
// Run with rustc and execute the binary to compare all three expressions.
fn selected(input: Option<&str>) -> String {
    let kind = match input {
        Some(kind @ ("array<text>" | "array<real>")) => kind,
        _ => "array",
    };
    kind.to_string()
}

fn filtered(input: Option<&str>) -> &str {
    input
        .filter(|kind| matches!(*kind, "array<text>" | "array<real>"))
        .unwrap_or("array")
}

fn suggested(input: Option<&str>) -> &str {
    input.unwrap_or("array")
}

fn main() {
    for input in [None, Some("array<text>"), Some("array<real>"), Some("text")] {
        assert_eq!(selected(input), filtered(input));
    }
    let input = Some("text");
    assert_eq!(selected(input), "array");
    assert_eq!(suggested(input), "text");
}
