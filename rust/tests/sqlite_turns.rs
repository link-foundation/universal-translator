use universal_translator::{Mode, Options, Translator, check_equivalence};

fn task() -> serde_json::Value {
    serde_json::from_str(include_str!("../../examples/rosetta/11500.json")).unwrap()
}

fn check_turns(task: &serde_json::Value, bound: u32) {
    let translator = Translator::new();
    for (from, source) in [
        ("javascript", &task["source"]),
        ("python", &task["sources"]["python"]),
        ("go", &task["sources"]["go"]),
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
        assert!(sql.contains(&format!("ut_random_below({bound})")));
        assert!(sql.contains("json_extract("));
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
fn sqlite_keeps_reads_and_draws_in_order_through_automatic_turns() {
    check_turns(&task(), 6);
}

#[test]
fn sqlite_checks_direct_and_saved_draws_into_text_arrays() {
    let replies: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/11933.json")).unwrap();
    check_turns(&replies, 20);
    let source = replies["source"].as_str().unwrap();
    let overrun = source.replace("* 20", "* 21");
    assert_ne!(overrun, source);
    assert!(
        Translator::new()
            .translate(&overrun, "javascript", "sql", Mode::default())
            .is_err()
    );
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
