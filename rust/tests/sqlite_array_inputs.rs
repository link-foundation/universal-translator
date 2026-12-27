use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_isolates_writable_arrays_and_preserves_empty_rows() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2337.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarraydata,"));
    }
    for changed in [
        source.replace("a[k]", "a[k + 1]"),
        source.replace("a[k]", "a[k - 1]"),
        source.replace("root", "utarrayrow"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
