use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_preserves_closed_unicode_inputs() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/10558.json"),
        include_str!("../../examples/rosetta/11633.json"),
        include_str!("../../examples/rosetta/12606.json"),
        include_str!("../../examples/rosetta/12980.json"),
        include_str!("../../examples/rosetta/21333.json"),
        include_str!("../../examples/rosetta/1304.json"),
        include_str!("../../examples/rosetta/6436.json"),
        include_str!("../../examples/rosetta/6821.json"),
        include_str!("../../examples/rosetta/6183.json"),
        include_str!("../../examples/rosetta/20278.json"),
        include_str!("../../examples/rosetta/117.json"),
        include_str!("../../examples/rosetta/377.json"),
        include_str!("../../examples/rosetta/401.json"),
        include_str!("../../examples/rosetta/402.json"),
        include_str!("../../examples/rosetta/424.json"),
        include_str!("../../examples/rosetta/1454.json"),
        include_str!("../../examples/rosetta/1952.json"),
        include_str!("../../examples/rosetta/2051.json"),
        include_str!("../../examples/rosetta/9861.json"),
        include_str!("../../examples/rosetta/10608.json"),
        include_str!("../../examples/rosetta/14162.json"),
        include_str!("../../examples/rosetta/14298.json"),
        include_str!("../../examples/rosetta/20283.json"),
        include_str!("../../examples/rosetta/21357.json"),
        include_str!("../../examples/rosetta/21361.json"),
        include_str!("../../examples/rosetta/6120.json"),
        include_str!("../../examples/rosetta/6124.json"),
        include_str!("../../examples/rosetta/6730.json"),
        include_str!("../../examples/rosetta/6990.json"),
        include_str!("../../examples/rosetta/7241.json"),
        include_str!("../../examples/rosetta/7293.json"),
        include_str!("../../examples/rosetta/9670.json"),
        include_str!("../../examples/rosetta/9740.json"),
        include_str!("../../examples/rosetta/10038.json"),
        include_str!("../../examples/rosetta/10065.json"),
        include_str!("../../examples/rosetta/10271.json"),
        include_str!("../../examples/rosetta/11753.json"),
        include_str!("../../examples/rosetta/11937.json"),
        include_str!("../../examples/rosetta/12579.json"),
        include_str!("../../examples/rosetta/12615.json"),
        include_str!("../../examples/rosetta/12617.json"),
        include_str!("../../examples/rosetta/12639.json"),
        include_str!("../../examples/rosetta/12643.json"),
        include_str!("../../examples/rosetta/12990.json"),
        include_str!("../../examples/rosetta/13563.json"),
        include_str!("../../examples/rosetta/13607.json"),
        include_str!("../../examples/rosetta/13614.json"),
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
fn sqlite_snapshots_only_slices_of_one_immutable_input() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/377.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let translator = Translator::new();
    let extended = source.replace("(text, start, i)", "(text, start - 1, i + 1)");
    let checked = check_equivalence(
        &translator,
        (&extended, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert!(checked.translation.contains("v_utslicestarts"));
    for input in [
        source.replace("count++;", r#"words[count] = "other"; count++;"#),
        source.replace("count++;", r#"text = ""; count++;"#),
        source.replace("(text, start, i)", r#"("other", start, i)"#),
        source.replace(r#"fill("")"#, r#"fill("other")"#),
    ] {
        assert_ne!(input, source);
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_compares_a_filtered_prefix_to_a_literal() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9399.json")).unwrap();
    let source = task["sources"]["python"].as_str().unwrap();
    let checked = check_equivalence(
        &Translator::new(),
        (source, "python"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert!(checked.translation.contains("v_utinputcmp"));
}

#[test]
fn sqlite_rejects_mutable_views_of_a_scalar_slice() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13563.json")).unwrap();
    let input = task["source"]
        .as_str()
        .unwrap()
        .replace("const word =", "let word =")
        .replace("let previous =", r#"word = ""; let previous ="#);
    assert!(
        translator
            .translate(&input, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_requires_a_stable_word_count_and_distinguishes_measured_length() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12990.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        source.replace("words.length;", "words.length + 1;"),
        source.replace(
            "const count = words.length;",
            "let count = words.length; count++;",
        ),
        source.replace(r#"if (out !== "")"#, "if (ut_scalar_length(out) > 1)"),
    ] {
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_rejects_unproven_second_passes_and_non_scalar_writes() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13607.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        source.replace("words[j]", "words[j + 1]"),
        source.replace("j < words", "j <= words"),
        source.replace("next = c;", r#"next = "ab";"#),
        source.replace("previous = next;", "previous = output;"),
    ] {
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_requires_a_pure_first_match_helper_and_full_pairs() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/14298.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        source.replace("i < 52", "i < 51"),
        source.replace("return i;", "return i + 1;"),
        source.replace("2 * j + 2", "2 * j + 1"),
        source.replace("j < 9", "j < 10"),
        source
            .replace("const key =", "let key =")
            .replace("j++) {", r#"j++) { key = "th";"#),
    ] {
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_rejects_unbounded_or_shifted_word_scans() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/6730.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        source.replace("separators[j]", "separators[j + 1]"),
        source.replace("j < separators", "j <= separators"),
        source.replace("let j = 0", "let j = -1"),
        source.replace("j++;", "j = 0; j++;"),
    ] {
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_paired_reads_within_their_own_list() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/11753.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        source.replace("words[j]", "words[j + 1]"),
        source.replace("j < i", "j <= i + 1"),
        source.replace("const b = words[j];", "let b = words[j]; b = a;"),
    ] {
        assert!(
            translator
                .translate(&input, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_retains_word_list_comments_and_requires_the_current_element() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10271.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let compile = |input: &str| translator.translate(input, "javascript", "sql", Mode::default());
    assert!(
        compile(source)
            .unwrap()
            .contains("Dotted extensions are supported.")
    );
    assert!(
        compile(&source.replace("ut_scalar_length(exts[i])", "ut_scalar_length(exts[i + 1])"))
            .is_err()
    );
}

#[test]
fn sqlite_checks_guards_and_scalar_appends_for_indexed_text() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1952.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for changed in [
        source.replace("best < 0 || ", ""),
        source.replace("letters += c;", r#"letters += "ab";"#),
        source.replace(r#"let letters = "";"#, r#"let letters = "z";"#),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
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
    let translator = Translator::new();
    let check = |query| {
        check_equivalence(
            &translator,
            (source.as_str(), "javascript"),
            (query, "sql"),
            Options::default(),
        )
        .unwrap()
    };
    let result = check(None);
    assert!(result.equivalent, "{:?}", result.differences);
    let narrowed = result.translation.replace("'aa', 'z'", "'a', 'z'");
    assert_ne!(narrowed, result.translation);
    assert!(!check(Some(narrowed.as_str())).equivalent);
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

#[test]
fn sqlite_preserves_computed_empty_lengths_and_rejects_negative_sizes() {
    let translator = Translator::new();
    let source =
        "const count = 2; const data = new Array(count - 2).fill(7); console.log(data.length);";
    let current =
        "printf('[%s]', rtrim(replace(hex(zeroblob((v_count - 2))), '00', printf('%d,', 7)), ','))";
    let previous =
        "printf('[%s%d]', replace(hex(zeroblob((v_count - 2) - 1)), '00', printf('%d,', 7)), 7)";
    let sql = translator
        .translate(source, "javascript", "sql", Mode::default())
        .unwrap();
    assert!(sql.contains(current));
    assert!(
        check_equivalence(
            &translator,
            (source, "javascript"),
            (Some(sql.as_str()), "sql"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    assert!(
        translator
            .translate(
                &sql.replace(current, previous),
                "sql",
                "javascript",
                Mode::default()
            )
            .is_err()
    );
    assert!(
        translator
            .translate(
                &source.replace("= 2", "= 1"),
                "javascript",
                "sql",
                Mode::default()
            )
            .is_err()
    );
}

#[test]
fn sqlite_reads_previous_filled_vectors_only_for_nonempty_allocations() {
    let source =
        "const count = 3; const data = new Array(count).fill(7); console.log(data.length);";
    let current =
        "printf('[%s]', rtrim(replace(hex(zeroblob(v_count)), '00', printf('%d,', 7)), ','))";
    let previous =
        "printf('[%s%d]', replace(hex(zeroblob(v_count - 1)), '00', printf('%d,', 7)), 7)";
    let translator = Translator::new();
    let legacy = |input: &str| {
        translator
            .translate(input, "javascript", "sql", Mode::default())
            .unwrap()
            .replace(current, previous)
    };
    let sql = legacy(source);
    assert!(sql.contains(previous));
    assert!(
        translator
            .translate(
                &sql.replace("printf('%d,', 7)", "printf('%d,', 8)"),
                "sql",
                "javascript",
                Mode::default()
            )
            .is_err()
    );
    assert!(
        check_equivalence(
            &translator,
            (source, "javascript"),
            (Some(sql.as_str()), "sql"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    assert!(
        translator
            .translate(
                &legacy(&source.replace("= 3", "= 0")),
                "sql",
                "javascript",
                Mode::default()
            )
            .is_err()
    );
}

#[test]
fn sqlite_rejects_multi_scalar_writes_to_a_copy_of_a_scalar() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/401.json")).unwrap();
    let changed = task["source"]
        .as_str()
        .unwrap()
        .replace("flip = hi;", "flip = hi + lo;");
    assert!(
        Translator::new()
            .translate(&changed, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_line_filters_reuse_the_current_row() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/13289.json"),
        include_str!("../../examples/rosetta/13291.json"),
        include_str!("../../examples/rosetta/13296.json"),
        include_str!("../../examples/rosetta/13394.json"),
        include_str!("../../examples/rosetta/13399.json"),
        include_str!("../../examples/rosetta/13412.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent);
        let seed = "ut_stream.t_entry";
        let sql = result.translation;
        assert!(sql.contains(seed));
        for changed in ["ut_stream.i_entry", "ut_stream.t_unknown", "ut_read_line()"] {
            assert!(
                translator
                    .to_meta(&sql.replace(seed, changed), "sql")
                    .is_err()
            );
        }
        assert!(
            translator
                .to_meta(&sql.replace("ut_read_line()", "''"), "sql")
                .is_err()
        );
    }
}

#[test]
fn sqlite_stream_scans_digits_and_correlates_repeated_reads() {
    let translator = Translator::new();
    let seed = "CASE WHEN ut_stream.ut_pc >= 0 THEN ut_read_line() END";
    for (fixture, repeated) in [
        (include_str!("../../examples/rosetta/4486.json"), false),
        (include_str!("../../examples/rosetta/9809.json"), true),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let rust = translator
            .translate(source, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(source, "javascript"), (rust.as_str(), "rust")] {
            let result =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(result.equivalent);
            let sql = result.translation;
            assert_eq!(sql.contains(seed), repeated);
            assert!(sql.contains("i_digit + 1"));
            let skipped = sql.replace("i_digit + 1", "i_digit + 2");
            assert!(translator.to_meta(&skipped, "sql").is_err());
            if repeated {
                let cached = sql.replace(seed, "ut_read_line()");
                assert!(translator.to_meta(&cached, "sql").is_err());
            }
        }
    }
}

#[test]
fn sqlite_text_helpers_reject_captures_early_returns_and_output() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12579.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let formatter_case: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12639.json")).unwrap();
    let formatter = formatter_case["source"].as_str().unwrap();
    for changed in [
        formatter.replace("line", "utleaf0xplace"),
        formatter.replace(
            "place *= 10;",
            r#"if (value === 10) return ""; place *= 10;"#,
        ),
        source.replace("delta", "utleaf0xyear"),
        source.replace("let day = 0;", "if (year === 0) return 1; let day = 0;"),
        source.replace("let day = 0;", "console.log(year); let day = 0;"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_preserves_character_streams() {
    let translator = Translator::new();
    for (fixture, output) in [
        (
            include_str!("../../examples/rosetta/12142.json"),
            "ut_write(",
        ),
        (include_str!("../../examples/rosetta/9350.json"), "ut_emit("),
        (include_str!("../../examples/rosetta/955.json"), "ut_emit("),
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
            let sql = checked.translation;
            assert_eq!(sql.matches("ut_read_character()").count(), 2);
            assert!(sql.contains(output));
            assert!(
                translator
                    .to_meta(&sql.replace("ut_read_character()", "''"), "sql")
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_proves_interactive_exits_and_preserves_ranked_lines() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/6116.json"),
        include_str!("../../examples/rosetta/6175.json"),
        include_str!("../../examples/rosetta/12055.json"),
        include_str!("../../examples/rosetta/12312.json"),
        include_str!("../../examples/rosetta/13411.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent);
        let sql = report.translation;
        assert!(sql.contains("ut_read_line()"));
        if source.contains("last = 100;") {
            let wide = source.replace("last = 100;", "last = 9007199254740991;");
            assert!(
                translator
                    .translate(&wide, "javascript", "sql", Mode::default())
                    .is_err()
            );
        }
        if sql.contains("ut_floor_divide(") {
            assert!(
                translator
                    .to_meta(&sql.replace(", 2)", ", 0)"), "sql")
                    .is_err()
            );
        } else {
            assert!(sql.contains("ut_join("));
        }
    }
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12055.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for changed in [
        source.replacen("active = 0;", "active = 1;", 1),
        source.replacen("active = 0;", "active = 0; active = 1;", 1),
        source.replace("choice === \"\"", "choice === \"stop\""),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_checks_file_scans_and_histogram_ranges() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/7423.json"),
        include_str!("../../examples/rosetta/7826.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent);
        let sql = report.translation;
        assert!(sql.contains("CAST(readfile('input.txt') AS TEXT)"));
        let mut edited = vec![sql.replace("readfile('input.txt')", "readfile(t_input)")];
        let invalid = if source.contains("seventh(") {
            vec![
                source.replace("end++;", "end--;"),
                source.replace("size = ut_scalar_length(text)", "size = 99"),
            ]
        } else {
            edited.push(sql.replace("i_k < 26", "i_k < 27"));
            edited.push(sql.replace("$[%d]", "$[%s]"));
            vec![
                source.replace("k < 26", "k < 27"),
                source.replace("counts[k]++", "counts[26]++"),
                source.replace("fill(0)", "fill(2)"),
            ]
        };
        for change in edited {
            assert_ne!(change, sql);
            assert!(translator.to_meta(&change, "sql").is_err());
        }
        for change in invalid {
            assert_ne!(change, source);
            assert!(
                translator
                    .translate(&change, "javascript", "sql", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_resolves_symlink_chains_before_backing_up_a_file() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/8068.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("ut_real_path('original')"));
    let other = result.translation.replace("'original'", "'other'");
    let edited = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&other), "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(!edited.equivalent);
}

#[test]
fn sqlite_preserves_argument_vectors_and_standalone_filesystem_effects() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/475.json"),
        include_str!("../../examples/rosetta/476.json"),
        include_str!("../../examples/rosetta/477.json"),
        include_str!("../../examples/rosetta/478.json"),
        include_str!("../../examples/rosetta/479.json"),
        include_str!("../../examples/rosetta/8307.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent);
        let sql = report.translation;
        assert!(sql.contains("coalesce(:ut_arguments, '[]')"));
        let mut edited = vec![
            sql.replace(":ut_arguments", ":other"),
            sql.replace("printf('$[%d]', 0)", "printf('$[%d]', 64)"),
        ];
        if sql.contains("ut_write(") {
            edited.push(sql.replace("ut_write(", "ut_emit("));
        }
        for change in edited {
            assert_ne!(change, sql);
            assert!(translator.to_meta(&change, "sql").is_err());
        }
    }
    let mixed = r#"import { writeFile, fileSize } from './common-library.mjs';
writeFile("out", "A");
console.log(fileSize("out"));"#;
    let report = check_equivalence(
        &translator,
        (mixed, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent);
    assert!(
        translator
            .to_meta(&format!("{}\nSELECT 1;", report.translation), "sql")
            .is_err()
    );
}

#[test]
fn sqlite_round_trips_file_lines_in_nested_conditions() {
    let translator = Translator::new();
    for (fixture, path, other) in [
        (
            include_str!("../../examples/rosetta/1404.json"),
            "mlijobs.txt",
            "i_peak",
        ),
        (
            include_str!("../../examples/rosetta/9630.json"),
            "table.csv",
            "i_total",
        ),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let sql = result.translation;
        assert!(sql.contains(&format!("ut_read_file_lines('{path}')")));
        let access = "json_extract(v_lines, printf('$[%d]', i_i))";
        assert!(sql.contains(access));
        let mut edits = ["0", other]
            .map(|index| sql.replace(access, &access.replace("i_i", index)))
            .to_vec();
        if path == "table.csv" {
            edits.extend([
                sql.replace(
                    "json_array_length(v_lines) > 0",
                    "json_array_length(v_lines) >= 0",
                ),
                sql.replace("char(10)", "char(11)"),
                sql.replace("char(44, 83, 85, 77, 10)", "char(44, 83, 85, 77, 11)"),
                sql.replace("char(44,", "char(55296,"),
                sql.replace("char(44,", &format!("char({}", "44, ".repeat(61))),
            ]);
        }
        for bad in edits {
            assert_ne!(bad, sql);
            assert!(
                translator
                    .translate(&bad, "sql", "javascript", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_path_procedures_keep_local_bindings_and_negated_file_checks() {
    let translator = Translator::new();
    for (fixture, operation) in [
        (
            include_str!("../../examples/rosetta/252.json"),
            "NOT ut_is_symlink(",
        ),
        (
            include_str!("../../examples/rosetta/10265.json"),
            "ut_make_directory(",
        ),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains(operation));
        let back = check_equivalence(
            &translator,
            (&result.translation, "sql"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(back.equivalent, "{:?}", back.differences);
        let invalid = source
            .replace("makeDirectory(path);", "mkdirs(path);")
            .replace("listDirectory(folder)", "listDirectory(args[0])");
        assert_ne!(source, invalid);
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_record_appends_ordered_and_requires_a_nonempty_last_line() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/7796.json")).unwrap();
    let result = check_equivalence(
        &translator,
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    for source in [sql.as_str(), task["sources"]["sql"].as_str().unwrap()] {
        let reverse = check_equivalence(
            &translator,
            (source, "sql"),
            (None, "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(reverse.equivalent, "{:?}", reverse.differences);
    }
    for edit in [
        sql.replace("ut_append_file('passwd'", "ut_append_file('other'"),
        sql.replace(
            "json_array_length(v_records) - 1",
            "json_array_length(v_records) - 2",
        ),
    ] {
        assert_ne!(edit, sql);
        assert!(translator.to_meta(&edit, "sql").is_err());
    }
    let source = r#"import { appendFile, readFileLines } from './common-library.mjs';
appendFile("a", "");
const rows = readFileLines("a");
console.log(rows[rows.length - 1]);"#;
    assert!(
        translator
            .translate(source, "javascript", "sql", Mode::default())
            .unwrap_err()
            .to_string()
            .contains("file-append: The SQLite stream planner")
    );
}

#[test]
fn sqlite_round_trips_directory_enumeration_with_a_private_counter() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10192.json")).unwrap();
    let result = check_equivalence(
        &translator,
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("ut_list_directory('.')"));
    assert!(sql.contains("json_array_length(v_names)"));
    let exposed = sql.replace("ut_emit(t_name)", "ut_emit(i_uteach__name)");
    assert_ne!(exposed, sql);
    assert!(translator.to_meta(&exposed, "sql").is_err());
}

#[test]
fn sqlite_bounds_per_line_calls_by_an_unchanged_count_of_the_same_file() {
    let translator = Translator::new();
    let source = r#"import { readFileLines } from './common-library.mjs';
function echo(line) { return line; }
const words = readFileLines("words.txt");
const size = words.length;
for (let i = 0; i < size; i++) {
  const word = words[i];
  console.log(echo(word));
}"#;
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("ut_read_file_lines"));
    assert!(sql.contains("i_i < i_size"));
    for change in [
        source
            .replace("const size", "let size")
            .replace("for (", "size = 9; for ("),
        source.replace(
            "const size = words",
            r#"const other = readFileLines("other"); const size = other"#,
        ),
    ] {
        assert!(
            translator
                .translate(&change, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
    assert!(
        translator
            .to_meta(&sql.replace("i_i < i_size", "i_i < 10"), "sql")
            .is_err()
    );
}

#[test]
fn sqlite_preserves_binary_search_on_file_lines() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/8931.json"),
        include_str!("../../examples/rosetta/13402.json"),
        include_str!("../../examples/rosetta/13269.json"),
        include_str!("../../examples/rosetta/12469.json"),
        include_str!("../../examples/rosetta/13292.json"),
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
            assert!(checked.translation.contains("ut_integer_divide("));
        }
    }
}

#[test]
fn sqlite_requires_shrinking_search_and_guarded_final_probe() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13402.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for (before, after) in [
        ("candidateLow = 0", "candidateLow = -1"),
        ("candidateHigh = size", "candidateHigh = size + 1"),
        (
            "candidateHigh = candidateMid;",
            "candidateHigh = candidateMid + 1;",
        ),
        (
            "candidateLow = candidateMid + 1;",
            "candidateLow = candidateMid;",
        ),
        ("candidateLow < size &&", "candidateLow <= size &&"),
        ("candidateLow < size &&", "candidateLow < size ||"),
        (
            "candidateLow + candidateHigh",
            "candidateHigh + candidateHigh",
        ),
        ("words[candidateMid]", "words[candidateHigh]"),
        (
            "} else {\n          candidateHigh",
            "} else {\n          candidateLow = 0; candidateHigh",
        ),
    ] {
        let invalid = source.replacen(before, after, 1);
        assert_ne!(invalid, source);
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_stride_needs_a_stable_scalar_bound_and_a_unique_back_edge_update() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13402.json")).unwrap();
    let prefix = task["source"]
        .as_str()
        .unwrap()
        .split_once("  if (ut_scalar_length(word)")
        .unwrap()
        .0;
    let input = prefix.to_owned()
        + r#"  let count = ut_scalar_length(word);
  let pos = 0;
  while (pos < count) {
    console.log(ut_scalar_at(word, pos));
    pos = pos + 2;
  }
}
"#;
    let query = translator
        .translate(&input, "javascript", "sql", Mode::default())
        .unwrap();
    assert!(query.contains("ut_scalar_length("));
    for (before, after) in [
        ("pos = 0", "pos = -1"),
        ("pos = pos + 2", "pos = pos + 0"),
        ("pos = pos + 2", "if (pos > 0) { pos = pos + 2; }"),
        ("pos = pos + 2", "pos = 0; pos = pos + 2"),
        ("pos = pos + 2", "count = count + 2; pos = pos + 2"),
    ] {
        let invalid = input.replacen(before, after, 1);
        assert_ne!(invalid, input);
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_rejects_unstable_inline_lengths_and_nonprogressing_branches() {
    let t = Translator::new();
    let rotate = include_str!("../../examples/rosetta/12469.json");
    let alternate = include_str!("../../examples/rosetta/13292.json");
    for (task, before, after) in [
        (rotate, "offset = n;", "offset = 1;"),
        (rotate, "offset++;", "offset = 1; offset++;"),
        (rotate, "offset++;", "valid = 1;"),
        (alternate, "i += 2;", r#"word += "a"; i += 2;"#),
    ] {
        let data: serde_json::Value = serde_json::from_str(task).unwrap();
        let input = data["source"]
            .as_str()
            .unwrap()
            .replace("const word =", "let word =");
        let invalid = input.replacen(before, after, 1);
        assert_ne!(invalid, input);
        assert!(
            t.translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_requires_a_single_reverse_step_through_zero() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/8931.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for (before, after) in [
        ("length(word) - 1", "length(word) + 1"),
        ("i >= 0", "i >= -1"),
        ("i--", "i++"),
        ("candidate +=", "i = 1; candidate +="),
    ] {
        let change = source.replace(before, after);
        assert_ne!(change, source);
        assert!(
            translator
                .translate(&change, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_compares_literal_word_keys_with_constant_text_tables() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/18523.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(
            checked
                .translation
                .contains("json_extract(v_utarrayscalars,")
        );
        assert!(checked.translation.contains("ORDER BY ut_tick"));
    }
    let ordered = source.replace("names[i] === query", "names[i] < query");
    assert!(
        translator
            .translate(&ordered, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_counts_input_lines_without_repeating_the_read() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9863.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for from in ["javascript", "python", "go", "rust"] {
        let input = if from == "javascript" {
            source
        } else {
            task["sources"][from].as_str().unwrap()
        };
        let result = check_equivalence(
            &translator,
            (input, from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{from}");
        assert_eq!(result.translation.matches("ut_read_line()").count(), 2);
    }
    for changed in [
        source.replace("remaining--;", "remaining++;"),
        source.replace("remaining--;", "remaining = 2; remaining--;"),
        source.replace(
            "console.log(text);",
            "console.log(text); console.log(text);",
        ),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_literal_path_and_size_for_each_file_status_call() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/7456.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("ut_try_truncate_file(t_path, i_size)"));
    for bad in [
        sql.replace("'data.bin', 3", "3, 'data.bin'"),
        sql.replace("'erase.bin', 0", "'erase.bin', NULL"),
        sql.replacen("t_path, i_size)", "t_path, t_path)", 1),
        sql.replace(
            "ut_try_truncate_file(t_path, i_size)",
            "(ut_try_truncate_file(t_path, i_size) AND (i_size >= 0))",
        ),
    ] {
        assert_ne!(sql, bad);
        assert!(
            translator
                .translate(&bad, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_whole_file_writes_separate_from_helper_results() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/6122.json"),
        include_str!("../../examples/rosetta/7424.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let sql = result.translation;
        assert!(sql.contains("ut_read_file(t_path)"));
        assert!(sql.contains("ut_write(ut_write_file("));
        for bad in [
            sql.replace("ut_write(ut_write_file(", "ut_emit(ut_write_file("),
            sql.replace("ut_read_file(t_path)", "ut_read_file(t_result)"),
        ] {
            assert!(
                translator
                    .translate(&bad, "sql", "javascript", Mode::default())
                    .is_err()
            );
        }
        if source.contains("i += 15;") {
            for changed in [
                source.replace("i += 15;", "i += 0;"),
                source.replace("start = i;", "i = 0;"),
                source.replace("readFile(path)", "readFile(\"other.txt\")"),
            ] {
                assert_ne!(source, changed);
                assert!(
                    translator
                        .translate(&changed, "javascript", "sql", Mode::default())
                        .is_err()
                );
            }
        } else {
            let bad = sql.replace("'middle.txt', 2, 1", "'middle.txt', 2, NULL");
            assert_ne!(sql, bad);
            assert!(
                translator
                    .translate(&bad, "sql", "javascript", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_checks_fixed_word_indices_and_direct_scans_in_each_row() {
    let translator = Translator::new();
    let selected = include_str!("../../examples/rosetta/21333.json");
    let first = include_str!("../../examples/rosetta/10558.json");
    let direct = include_str!("../../examples/rosetta/11633.json");
    for (fixture, before, after) in [
        (selected, r#"["xxyyzzz"], 0"#, r#"["xxyyzzz"], 1"#),
        (selected, "let total = 0;", "index++; let total = 0;"),
        (first, "words.length === 0", "words.length === 1"),
        (first, "const n =", r#"words[0] = ""; const n ="#),
        (direct, "j++;", "j += 2;"),
        (direct, "j < words.length", "j <= words.length"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let changed = source.replacen(before, after, 1);
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_checks_dictionary_indices_and_rejects_mutation() {
    let translator = Translator::new();
    let fixture = include_str!("../../examples/rosetta/2051.json");
    let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
    let source = task["source"].as_str().unwrap();
    for (before, after) in [
        ("months[month - 1]", "months[month + 12]"),
        ("months[month - 1]", "months[month - 2]"),
        ("let edge = 0;", r#"months[0] = "other"; let edge = 0;"#),
    ] {
        let changed = source.replacen(before, after, 1);
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_checks_every_literal_text_call_before_emitting_a_recursive_query() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/2758.json"),
        include_str!("../../examples/rosetta/5321.json"),
        include_str!("../../examples/rosetta/9295.json"),
        include_str!("../../examples/rosetta/7853.json"),
        include_str!("../../examples/rosetta/7988.json"),
        include_str!("../../examples/rosetta/8194.json"),
        include_str!("../../examples/rosetta/9625.json"),
        include_str!("../../examples/rosetta/10165.json"),
        include_str!("../../examples/rosetta/12027.json"),
        include_str!("../../examples/rosetta/10203.json"),
        include_str!("../../examples/rosetta/11844.json"),
        include_str!("../../examples/rosetta/11893.json"),
        include_str!("../../examples/rosetta/13886.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let sql = result.translation;
        assert!(sql.contains("WITH RECURSIVE ut_stream"));
        assert!(!sql.contains("ut_read_line"));
        let reject = |invalid: String| {
            assert_ne!(source, invalid);
            assert!(
                translator
                    .translate(&invalid, "javascript", "sql", Mode::default())
                    .is_err()
            );
        };
        if source.contains("function postfix(") {
            reject(source.replace("top > 0 &&", "top >= 0 &&"));
        }
        if source.contains("function move_front(") {
            let long = "a".repeat(65);
            reject(source.replace("codes[i] = pos;", "codes[size] = pos;"));
            reject(source.replace("let pos = codes[i]", "let pos = codes[size]"));
            reject(format!("{source}\nconsole.log(move_front(\"{long}\"));\n"));
            for invalid in [
                sql.replace("'broood'", &format!("'{long}'")),
                sql.replace("'0,'", "'1,'"),
            ] {
                assert_ne!(sql, invalid);
                assert!(
                    translator
                        .translate(&invalid, "sql", "javascript", Mode::default())
                        .is_err()
                );
            }
        }
        if source.contains("function transform(") {
            reject(source.replace("% n;", "% (n - n);"));
        }
        if source.contains("function between(") {
            for seed in ["0", "NULL"] {
                let invalid = sql.replace("'Hello ', ' world'", &format!("{seed}, ' world'"));
                assert_ne!(sql, invalid);
                assert!(
                    translator
                        .translate(&invalid, "sql", "javascript", Mode::default())
                        .is_err()
                );
            }
        }
        if source.contains("function soundex(") {
            let invalid = sql.replace("'Ashcraft'", "'!'");
            assert_ne!(sql, invalid);
            assert!(
                translator
                    .translate(&invalid, "sql", "javascript", Mode::default())
                    .is_err()
            );
            let changed = format!("{source}\nconsole.log(soundex(\"!\"));\n");
            assert!(
                translator
                    .translate(&changed, "javascript", "sql", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_bounds_resumed_scans_and_extra_rows_after_eof() {
    let translator = Translator::new();
    for (fixture, before, after) in [
        (
            include_str!("../../examples/rosetta/6683.json"),
            "while (p <= n) {",
            "while (p <= n) { p = 0;",
        ),
        (
            include_str!("../../examples/rosetta/7117.json"),
            "j + width <= size",
            "j + width <= known",
        ),
        (
            include_str!("../../examples/rosetta/14165.json"),
            "if (i < lines.length)",
            "if (i <= lines.length)",
        ),
        (
            include_str!("../../examples/rosetta/20589.json"),
            "readFileLines(path)",
            "readFileLines(letters)",
        ),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let changed = source.replacen(before, after, 1);
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
