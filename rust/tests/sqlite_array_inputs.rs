use universal_translator::{Mode, Options, Translator, check_equivalence};

fn check_array_calls(translator: &Translator, source: &str) {
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarraydata,"));
    }
}

#[test]
fn sqlite_packs_byte_rows_and_keeps_scalar_arguments_private_to_each_call() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/20085.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    check_array_calls(&translator, source);
    for changed in [
        source.replacen("encode([11, 22", "encode([256, 22", 1),
        source.replace(
            "encode([], 0)",
            &format!("encode([{}0], 0)", "0, ".repeat(1024)),
        ),
    ] {
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_nested_scans_and_checks_each_subscript() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10052.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    check_array_calls(&translator, source);
    let invalid = source.replacen("a[symbol]", "a[symbol + width]", 1);
    assert_ne!(invalid, source);
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_passes_a_fresh_vector_to_a_read_only_helper() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13386.json")).unwrap();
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
        source.replace("return counts;", "return data;"),
        source.replace("let pos = 0;", "data[i] = 1; let pos = 0;"),
        source.replace("let low =", "counts[0] = 2; let low ="),
        source.replace("let pos = 0;", "if (i > 0) { return counts; } let pos = 0;"),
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
fn sqlite_shares_increasing_prefixes_only_after_proving_each_original_bound() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12412.json")).unwrap();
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
        source.replace("prior = last[term]", "prior = last[3]"),
        source.replace("i - prior", "n - prior"),
        source.replace("i - prior", "last.length - prior"),
        source.replace("van_eck(2)", "van_eck(12)"),
        source.replace("term", "utarrayrow"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_specializes_shared_csv_delimiters_across_distinct_word_arrays() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/18312.json")).unwrap();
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
        source.replace("cells[j] === cr", "cells[j] === \"!\""),
        source.replacen("\"\\r\"));", "\"!\"));", 1),
        source.replace("const n =", "cr = \"!\"; const n ="),
        source.replace(
            "let begin = i;",
            "if (i === 0) { cr = \"!\"; } let begin = i;",
        ),
    ] {
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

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

#[test]
fn sqlite_batches_mixed_arguments_and_preserves_helper_exits() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/8727.json"),
        include_str!("../../examples/rosetta/10078.json"),
        include_str!("../../examples/rosetta/11965.json"),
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
            assert!(
                checked
                    .translation
                    .contains("json_extract(v_utarrayscalars,")
            );
        }
        let changed = source
            .replace("values[k]", "values[k + 1]")
            .replace("shift[pivot] ===", "shift[pivot - 1] ===")
            .replace("return items", "i++;\n  return items");
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_batches_two_arrays_and_checks_the_second_arrays_bounds() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/11579.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarraydata2,"));
    }
    for index in ["edges.length", "-1"] {
        let changed = source.replace("edges[cursor[v]]", &format!("edges[{index}]"));
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_checks_guarded_reads_text_accumulators_and_predicate_exits() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/13943.json"),
        include_str!("../../examples/rosetta/11503.json"),
        include_str!("../../examples/rosetta/2998.json"),
        include_str!("../../examples/rosetta/9920.json"),
        include_str!("../../examples/rosetta/10834.json"),
        include_str!("../../examples/rosetta/889.json"),
        include_str!("../../examples/rosetta/1778.json"),
        include_str!("../../examples/rosetta/5320.json"),
        include_str!("../../examples/rosetta/5859.json"),
        include_str!("../../examples/rosetta/8892.json"),
        include_str!("../../examples/rosetta/11581.json"),
        include_str!("../../examples/rosetta/20632.json"),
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
            assert!(checked.translation.contains("json_extract(v_utarraydata,"));
        }
    }
}

#[test]
fn sqlite_checks_the_third_array_independently_of_scalar_columns() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2564.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let mixed = "function combine(left, scale, right) {
  left[0] = left[0] * scale;
  return left[0] + right[0];
}

console.log(combine([5], 4, [2, 3]));
console.log(combine([1, 6], 3, [7]));
";
    for (input, suffix) in [(source, "3"), (mixed, "2")] {
        let rust = translator
            .translate(input, "javascript", "rust", Mode::default())
            .unwrap();
        for program in [(input, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, program, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(
                checked
                    .translation
                    .contains(&format!("json_extract(v_utarraydata{suffix},"))
            );
        }
    }
    let invalid = source.replace("values[node]", "values[values.length]");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_checks_all_rows_before_pruning_guards_and_dividing() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/5428.json"),
        include_str!("../../examples/rosetta/10176.json"),
        include_str!("../../examples/rosetta/12398.json"),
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
            assert!(
                checked
                    .translation
                    .contains("json_extract(v_utarrayscalars2,")
            );
        }
    }
}

#[test]
fn sqlite_dispatches_interleaved_helpers_with_independent_local_variables() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/14232.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let (first, second) = source.split_once("function reset").unwrap();
    let renamed = format!("{first}function reset{}", second.replace("values", "items"));
    for program in [source, renamed.as_str()] {
        let rust = translator
            .translate(program, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(program, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(
                checked
                    .translation
                    .contains("json_extract(v_utarraytarget,")
            );
        }
    }
    let invalid = renamed.replacen("items[i]", "items[items.length]", 1);
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_binds_independent_literal_text_and_integer_vectors() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/9835.json"),
        include_str!("../../examples/rosetta/8192.json"),
        include_str!("../../examples/rosetta/2311.json"),
        include_str!("../../examples/rosetta/10147.json"),
        include_str!("../../examples/rosetta/10551.json"),
        include_str!("../../examples/rosetta/18956.json"),
        include_str!("../../examples/rosetta/10230.json"),
        include_str!("../../examples/rosetta/13953.json"),
        include_str!("../../examples/rosetta/7183.json"),
        include_str!("../../examples/rosetta/5919.json"),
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
        }
    }
}

#[test]
fn sqlite_checks_scalar_bounds_inside_a_word_list_formatter() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13953.json")).unwrap();
    let changed = task["source"]
        .as_str()
        .unwrap()
        .replace(", digit);", ", digit + 10);");
    assert!(
        Translator::new()
            .translate(&changed, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_only_folds_pure_ordered_forwarders() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10230.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let translator = Translator::new();
    for change in [
        "return leaderboard(scores, scores, 0);",
        "return leaderboard(names, scores, 0);",
        "console.log(1); return leaderboard(scores, names, 0);",
    ] {
        let changed = source.replace("return leaderboard(scores, names, 0);", change);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_exits_only_the_current_array_call_on_a_nested_return() {
    let source = "function first(values) {
  let i = 0;
  while (i < values.length) {
    if (values[i] > 0) { return values[i]; }
    i++;
  }
  return 0;
}
console.log(first([2, 1]));
console.log(first([0]));
console.log(first([0, 3]));";
    let translator = Translator::new();
    let compile = |code: &str| translator.translate(code, "javascript", "sql", Mode::default());
    let sql = compile(source).unwrap();
    assert!(sql.contains("v_utreturned"));
    translator
        .translate(&sql, "sql", "javascript", Mode::default())
        .unwrap();
    assert!(compile(&source.replace("values", "utreturned")).is_err());
}

#[test]
fn sqlite_counts_distinct_words_against_the_array_literal_limit() {
    let translator = Translator::new();
    let batch = |count| {
        let words = (0..count)
            .map(|i| format!("\"word{i}\""))
            .collect::<Vec<_>>()
            .join(",");
        format!(
            r#"function show(names, i) {{ let out = ""; out += names[i]; return out; }}
console.log(show([{words}], 99));
console.log(show([{words}], 0));"#
        )
    };
    let sql = translator
        .translate(&batch(100), "javascript", "sql", Mode::default())
        .unwrap();
    assert!(sql.contains("v_utarraywords"));
    let output = translator
        .translate(&sql, "sql", "javascript", Mode::default())
        .unwrap();
    assert!(output.contains("word99"));
    assert!(
        translator
            .translate(&batch(101), "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_checks_word_subscripts_inside_each_call() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/10147.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let translator = Translator::new();
    for changed in [
        source.replace("output += order[next]", "output += order[order.length]"),
        source.replace(
            "output += items[p]",
            "items[p] = \"new\"; output += items[p]",
        ),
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
fn sqlite_rejects_writes_and_out_of_bounds_reads_on_bound_vectors() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9835.json")).unwrap();
    let translator = Translator::new();
    let source = task["source"].as_str().unwrap();
    for changed in [
        source.replace("out += days[i];", "days[i] = gifts[0]; out += days[i];"),
        source.replace("out += gifts[j];", "out += gifts[j + 1];"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_inlines_repeated_updates_of_a_single_array_alias() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/18610.json")).unwrap();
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
        source.replace("values[k]", "data[k]"),
        source.replace("transform(values, 1)", "transform(values, mode)"),
        source.replace("items[j - 1]", "items[j + 1]"),
        source.replace("size", "utinline0xsize"),
        source.replace("return items;", "return [1];"),
        source.replace("j--;", "sign = 0; j--;"),
    ] {
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err(),
            "{changed}"
        );
    }
}

#[test]
fn sqlite_floors_local_divisors_and_fits_three_array_inputs_in_the_flow_budget() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9712.json")).unwrap();
    let source = "function position(values, widths) {
  const columns = widths.length;
  const offset = values[0] - 5;
  return Math.floor(offset / columns);
}

console.log(position([1], [1, 2, 3]));
console.log(position([9], [1, 2]));";
    let negative = source.replace("widths.length", "0 - widths.length");
    for input in [task["source"].as_str().unwrap(), source, negative.as_str()] {
        let rust = translator
            .translate(input, "javascript", "rust", Mode::default())
            .unwrap();
        for pair in [(input, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, pair, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("json_extract(v_utarraydata,"));
        }
    }
    let empty = source.replace("[1, 2]", "[]");
    assert!(
        translator
            .translate(&empty, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_binds_indexed_text_helper_arguments_before_appending_a_guarded_result() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/3847.json")).unwrap();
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
    let shadow = source.replace("top", "scale");
    let checked = check_equivalence(
        &translator,
        (&shadow, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    for changed in [
        source.replace("fraction(values[t]", "fraction(values[n]"),
        source.replace("let x = a;", "a = 0; let x = a;"),
        source.replace("let x = a;", "let x = scale;"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_batches_integer_arguments_with_shared_words_and_literal_scalars() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/11571.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert_eq!(checked.translation.matches("'Rat'").count(), 1);
        assert!(checked.translation.contains("json_array('甲', '乙'"));
    }
    let different = translator
        .translate(
            &source.replacen("\"Rat\"", "\"Mouse\"", 1),
            "javascript",
            "sql",
            Mode::default(),
        )
        .unwrap();
    assert!(different.contains("'Mouse'") && different.contains("'Rat'"));
    for changed in [
        source.replace("pos % 10", "10"),
        source.replace("const pos =", "animals[0] = \"Mouse\"; const pos ="),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_scopes_repeated_text_formatters_over_numeric_columns() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/13979.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = task["sources"]["rust"].as_str().unwrap();
    for input in [(source, "javascript"), (rust, "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarraydata,"));
    }
    let invalid = source.replace("decimal(c[i])", "decimal(c[c.length])");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_groups_append_only_lines_including_empty_lines_in_statement_order() {
    let translator = Translator::new();
    let source = r#"for (let row = 0; row < 3; row++) {
  let out = "";
  for (let i = 0; i < row * 4000; i++) {
    if (i % 2 === 0) out += "ω";
    else out += ".";
  }
  console.log(out);
}"#;
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    let sql = checked.translation;
    assert!(sql.contains("group_concat(ut_row, '' ORDER BY ut_tick)"));
    for (before, after) in [
        ("ut_line + 1", "ut_line"),
        ("ORDER BY ut_tick", "ORDER BY ut_pc"),
        ("GROUP BY ut_line", "GROUP BY ut_tick"),
        ("ut_row, ''", "ut_row, ':'"),
        ("v_out, 'ω'", "v_out, v_out"),
    ] {
        let changed = sql.replacen(before, after, 1);
        assert_ne!(changed, sql);
        assert!(translator.to_meta(&changed, "sql").is_err());
    }
    for extra in ["console.log(out);", "out = \"\";", "out += out;"] {
        let changed = source.replace(
            "  console.log(out);",
            &format!("  {extra}\n  console.log(out);"),
        );
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_formats_signed_integers_without_capturing_helper_names() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1658.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let header = source.split_once("function representations").unwrap().0;
    let dynamic = format!(
        "{header}function format(utradix0, base) {{
  const answer = ut_format_integer_radix(utradix0, base);
  return answer;
}}
console.log(format(-35, 36));
console.log(format(0, 2));
console.log(format(42, 1));
console.log(format(42, 37));
console.log(format(9007199254740991, 16));"
    );
    for program in [source, dynamic.as_str()] {
        let rust = translator
            .translate(program, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(program, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("json_extract(v_utradix"));
        }
    }
}

#[test]
fn sqlite_parses_signed_digits_only_in_forwarding_procedures() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2221.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let call = "return ut_parse_integer_radix(digits, base);";
    let binding = "const answer = ut_parse_integer_radix(digits, base);";
    let local = source.replace(call, &format!("{binding}\n  return answer;"));
    for program in [source, local.as_str()] {
        let rust = translator
            .translate(program, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(program, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("json_extract(v_utinput"));
        }
    }
    for changed in [
        source.replace(call, &format!("{binding}\n  return base;")),
        source.replace(call, "return ut_parse_integer_radix(digits, 10);"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_keeps_four_parallel_vector_arguments_separate_across_calls() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/20396.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarraydata4,"));
    }
    let invalid = source.replace("actions[word[index]]", "actions[actions.length]");
    assert_ne!(source, invalid);
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}
