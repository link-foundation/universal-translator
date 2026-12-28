use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_preserves_closed_unicode_inputs() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/117.json"),
        include_str!("../../examples/rosetta/424.json"),
        include_str!("../../examples/rosetta/1454.json"),
        include_str!("../../examples/rosetta/9861.json"),
        include_str!("../../examples/rosetta/14162.json"),
        include_str!("../../examples/rosetta/20283.json"),
        include_str!("../../examples/rosetta/6120.json"),
        include_str!("../../examples/rosetta/6990.json"),
        include_str!("../../examples/rosetta/7241.json"),
        include_str!("../../examples/rosetta/7293.json"),
        include_str!("../../examples/rosetta/9670.json"),
        include_str!("../../examples/rosetta/9740.json"),
        include_str!("../../examples/rosetta/11937.json"),
        include_str!("../../examples/rosetta/13641.json"),
        include_str!("../../examples/rosetta/13823.json"),
        include_str!("../../examples/rosetta/14323.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let rust = translator
            .translate(source, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(source, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("json_extract(v_utinput0,"));
            assert!(checked.translation.contains("ORDER BY ut_tick"));
        }
    }
}

#[test]
fn sqlite_rejects_rank_collisions_and_cross_input_reads() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/6990.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for changed in [
        source.replace("previous", "utinputrow"),
        source.replace("ut_scalar_at(text, i)", "ut_scalar_at(text, i + 2)"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_does_not_narrow_multi_character_arguments_to_scalar_ranks() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9670.json")).unwrap();
    let source = task["source"]
        .as_str()
        .unwrap()
        .replacen(r#""a", "z""#, r#""aa", "z""#, 1);
    assert!(
        Translator::new()
            .translate(&source, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_text_inputs_reject_nested_output() {
    let source = include_str!("../../examples/programs/palindrome-detection.js")
        .replace("return 'no';", "console.log(3); return 'no';");
    assert!(
        Translator::new()
            .translate(&source, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_text_predicates_require_matching_arms() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/117.json")).unwrap();
    let changed = task["source"]
        .as_str()
        .unwrap()
        .replacen("console.log(1)", "console.log(0)", 1);
    assert!(
        Translator::new()
            .translate(&changed, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_text_inputs_validate_empty_vector_initialization() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/14162.json")).unwrap();
    let translator = Translator::new();
    let sql = translator
        .translate(
            task["source"].as_str().unwrap(),
            "javascript",
            "sql",
            Mode::default(),
        )
        .unwrap();
    assert!(sql.contains("rtrim(replace"));
    assert!(
        translator
            .translate(
                &sql.replace("rtrim(", "ltrim("),
                "sql",
                "javascript",
                Mode::default()
            )
            .is_err()
    );
}
