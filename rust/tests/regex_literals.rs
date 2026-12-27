//! Paired with js/tests/regex-literals.test.js.
use universal_translator::{Mode, translate};

const LITERAL: &str = "/^[A-Za-z0-9_-]+$/u";
const SIGIL: &str = r"~r/\A[A-Za-z0-9_-]+\z/u";

fn elixir(source: &str) -> String {
    translate(source, "typescript", "elixir", Mode::default()).unwrap()
}

fn reverse(output: &str) -> String {
    translate(output, "elixir", "typescript", Mode::default()).unwrap()
}

#[test]
fn round_trips_regex_with_strict_end_of_input() {
    let source = format!("const pattern = {LITERAL};");
    let identity = translate(&source, "typescript", "typescript", Mode::default()).unwrap();
    assert_eq!(identity.trim(), source);
    let output = elixir(&source);
    assert_eq!(output.trim(), format!("pattern = {SIGIL}"));
    assert!(reverse(&output).contains(LITERAL));
}

#[test]
fn translates_local_module_and_inline_regex_tests() {
    let declaration = format!("const pattern = {LITERAL};");
    let header = "function valid(value: string): boolean {";
    let body = "return pattern.test(value);\n}";
    for source in [
        format!("{header}\n{declaration}\n{body}"),
        format!("{declaration}\n{header}\n{body}"),
        format!("{header}\nreturn {LITERAL}.test(value);\n}}"),
    ] {
        let output = elixir(&source);
        assert!(output.contains(SIGIL), "{output}");
        assert!(output.contains("Regex.match?("), "{output}");
        assert!(reverse(&output).contains(".test(value)"));
    }
}

#[test]
fn reports_unsupported_regex_and_source_line() {
    let error = translate(
        "const n = 1;\nconst pattern = /a/g;",
        "typescript",
        "elixir",
        Mode::default(),
    )
    .unwrap_err()
    .to_string();
    assert!(
        error.contains("Unsupported regex literal /a/g") && error.contains("line 2"),
        "{error}"
    );
}

#[test]
fn still_parses_chained_division() {
    assert!(elixir("const ratio = 18 / 3 / 2;").contains("18 / 3 / 2"));
}
