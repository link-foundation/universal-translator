use universal_translator::{Mode, Options, Translator, check_equivalence};

fn task() -> serde_json::Value {
    serde_json::from_str(include_str!("../../examples/rosetta/11500.json")).unwrap()
}

#[test]
fn sqlite_keeps_reads_and_draws_in_order_through_automatic_turns() {
    let translator = Translator::new();
    let task = task();
    for (from, source) in [
        ("javascript", &task["source"]),
        ("rust", &task["sources"]["rust"]),
    ] {
        let checked = check_equivalence(
            &translator,
            (source.as_str().unwrap(), from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent);
        let sql = checked.translation;
        assert!(sql.contains("ut_random_below(6)"));
        assert!(sql.contains("json_extract(a_board"));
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
fn sqlite_rejects_unsafe_array_paths_stalled_turns_and_duplicate_draws() {
    let translator = Translator::new();
    let task = task();
    let source = task["source"].as_str().unwrap();
    for changed in [
        source.replace("roll <= 30", "roll <= 31"),
        source.replace("1 - side", "2 - side"),
        source.replace("1 - side", "1"),
        source.replace("command === \"\"", "command === \"end\""),
        source.replace("* 6) + 1", "* 6) + Math.floor(Math.random() * 2)"),
    ] {
        assert_ne!(source, changed);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_revalidates_the_index_guard_and_draw_bound_on_sql_input() {
    let translator = Translator::new();
    let task = task();
    let source = task["source"].as_str().unwrap();
    let sql = translator
        .translate(source, "javascript", "sql", Mode::default())
        .unwrap();
    for changed in [
        sql.replace("<= 30", "<= 31"),
        sql.replace("ut_random_below(6)", "ut_random_below(0)"),
    ] {
        assert_ne!(sql, changed);
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
}
