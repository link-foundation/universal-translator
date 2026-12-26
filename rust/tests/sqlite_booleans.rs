use universal_translator::{Options, Translator, check_equivalence};

#[test]
fn closed_sqlite_predicates_render_boolean_text_and_preserve_the_expression() {
    let source = r#"
console.log(7 < 9);
console.log(true);
console.log(false);
console.log((4 + 3) >= 8 || !true);
console.log((2 !== 3) && (6 % 4 === 2));
console.log((7 <= 9) === (8 > 9));
"#;
    let result = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(
        result
            .translation
            .contains("SELECT iif((7 < 9), 'true', 'false');")
    );
}

#[test]
fn sqlite_boolean_output_requires_exact_text_branches_and_safe_operands() {
    let translator = Translator::new();
    for projection in [
        "7 < 9",
        "TRUE",
        "iif(7 < 9, 'false', 'true')",
        "iif(NULL = 1, 'true', 'false')",
        "iif(3 % 0 = 0, 'true', 'false')",
        "iif(9007199254740991 + 1 > 0, 'true', 'false')",
        "iif(3, 'true', 'false')",
    ] {
        assert!(
            translator
                .to_meta(&format!("SELECT {projection};"), "sql")
                .is_err(),
            "{projection}"
        );
    }
}
