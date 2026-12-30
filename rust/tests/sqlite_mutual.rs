use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_dispatches_nested_calls_between_functions() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1975.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("json_extract(v_utframestack1,"));
    }
    for bad in [
        source.replace("female(11)", "female(65)"),
        source
            .replace("(n)", "(utframevalue)")
            .replace("n ===", "utframevalue ===")
            .replace("n - ", "utframevalue - "),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
