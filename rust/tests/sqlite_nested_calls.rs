use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_resumes_nested_arguments_across_guarded_tail_calls() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1390.json")).unwrap();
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
    let reversed = r#"function grow(x, y) {
  if (y === 0) {
    return x + 2;
  }
  if (x === 0) {
    return grow(1, y - 1);
  }
  return grow(grow(x - 1, y), y - 1);
}

console.log(grow(2, 1));
console.log(grow(0, 2));
"#;
    let result = check_equivalence(
        &translator,
        (reversed, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    for bad in [
        reversed.replace("grow(2, 1)", "grow(65, 1)"),
        reversed.replace("y), y - 1", "y), grow(0, 0)"),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
