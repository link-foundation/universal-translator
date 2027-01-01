use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_preserves_character_reads_early_returns_and_literal_bounded_searches() {
    let translator = Translator::new();
    for task in [
        include_str!("../../examples/rosetta/6102.json"),
        include_str!("../../examples/rosetta/6114.json"),
        include_str!("../../examples/rosetta/6833.json"),
    ] {
        let fixture: serde_json::Value = serde_json::from_str(task).unwrap();
        let checked = check_equivalence(
            &translator,
            (fixture["source"].as_str().unwrap(), "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent);
        let sql = checked.translation;
        assert!(sql.contains("ut_read_character()"));
        let read = check_equivalence(
            &translator,
            (&sql, "sql"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(read.equivalent);
    }
}

#[test]
fn sqlite_rejects_loops_that_continue_on_empty_input_and_private_column_collisions() {
    let fixture: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/6102.json")).unwrap();
    let source = fixture["source"].as_str().unwrap();
    for changed in [
        source.replace("return -1;", "return 0;"),
        source.replace("guess >= 0", "guess >= -1"),
        source.replace("secret", "utscan1result"),
    ] {
        assert_ne!(changed, source);
        assert!(
            Translator::new()
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
