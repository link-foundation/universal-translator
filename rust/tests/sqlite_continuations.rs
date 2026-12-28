mod sqlite_mutual;
mod sqlite_nested_calls;
mod sqlite_recursive_text;

use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_saves_the_callers_arguments_before_recursing() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/14340.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("json_extract(v_utframestack0,"));
    }
    let changed = source
        .replace("sudan", "recur")
        .replace("previous + y", "previous");
    let sql = translator
        .translate(&changed, "javascript", "sql", Mode::default())
        .unwrap();
    assert!(sql.contains("json_extract(v_utframestack0,"));
    for bad in [
        source.replace("previous", "utframedepth"),
        source.replace("1, 2, 4", "1, 2, 65"),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
