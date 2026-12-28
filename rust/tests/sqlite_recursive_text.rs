use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_resumes_recursive_text_after_each_call() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/250.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("json_extract(v_utframestack4,"));
        let readback = check_equivalence(
            &translator,
            (&result.translation, "sql"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(readback.equivalent);
    }
    for bad in [
        source.replace("hanoi(5,", "hanoi(65,"),
        source.replace("output += hanoi", "output = hanoi"),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_copies_text_through_loop_temporaries() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/20284.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        let changed = result.translation.replace("'0'", "0");
        assert_ne!(changed, result.translation);
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_buffers_one_terminated_line_across_loop_exits() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1180.json")).unwrap();
    let source = task["source"]
        .as_str()
        .unwrap()
        .replace("let n ", "let utline ")
        .replace("(n)", "(utline)")
        .replace("(n ===", "(utline ===")
        .replace("n++", "utline++");
    let result = check_equivalence(
        &translator,
        (&source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("v_utline1"));
    assert!(
        check_equivalence(
            &translator,
            (&result.translation, "sql"),
            (None, "javascript"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    for bad in [
        source.replace("console.log('');", ""),
        source.replace("process.stdout.write(', ')", "console.log(', ')"),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
