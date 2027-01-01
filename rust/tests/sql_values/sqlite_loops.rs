use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn closed_loops_round_trip_through_sqlite() {
    let translator = Translator::new();
    for (file, from) in [
        ("hand-written/fizz-buzz.pl", "perl"),
        ("hand-written/fizz-buzz.rb", "ruby"),
        ("hand-written/greatest-common-divisor.py", "python"),
        ("hand-written/sum-of-squares.go", "go"),
        ("independent/repeat-a-string.py", "python"),
    ] {
        let path = format!("{}/examples/programs/{file}", env!("CARGO_MANIFEST_DIR"));
        let source = std::fs::read_to_string(path).unwrap();
        let report = check_equivalence(
            &translator,
            (&source, from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{file} {:?}", report.differences);
    }
}

#[test]
fn repetition_forwarding_preserves_parameter_order_and_effects() {
    let translator = Translator::new();
    let source =
        "def copies(n, token):\n    return token * n\n\nprint(copies(2, 'ab'))\nprint(3 * 'z')\n";
    let report = check_equivalence(
        &translator,
        (source, "python"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(
        translator
            .translate(
                &source.replace("return", "print(token)\n    return"),
                "python",
                "sql",
                Mode::Literal
            )
            .is_err()
    );
}

#[test]
fn sqlite_initializers_and_repeated_operands_exclude_state_copies() {
    use universal_translator::{ByteRange, TextLayout};
    let translator = Translator::new();
    let translate = |text: &str, from: &str, to: &str| {
        let options = Options {
            layout: TextLayout::Target,
            ..Options::default()
        };
        translator
            .translate_partial(text, from, to, options, false)
            .unwrap()
    };
    let source = "const alpha = 17;\nconsole.log(alpha - alpha);\n";
    let sql = translate(source, "javascript", "sql");
    let back = translate(&sql.text, "sql", "javascript");
    assert_eq!(back.text, source);
    let range = |start: usize, length: usize| ByteRange {
        start,
        end: start + length,
    };
    let value = sql.text.find("v_alpha - v_alpha").unwrap();
    for (left, right) in [
        (
            range(source.find("17").unwrap(), 2),
            range(sql.text.find("17").unwrap(), 2),
        ),
        (range(source.find("alpha -").unwrap(), 5), range(value, 7)),
        (
            range(source.rfind("alpha").unwrap(), 5),
            range(value + 10, 7),
        ),
    ] {
        let forward = sql
            .region_map
            .iter()
            .filter(|p| p.source == left)
            .map(|p| p.target);
        let inverse = back
            .region_map
            .iter()
            .filter(|p| p.target == left)
            .map(|p| p.source);
        assert!(forward.eq([right]));
        assert!(inverse.eq([right]));
    }
}

#[test]
fn repeated_pure_calls_keep_distinct_sql_transitions() {
    use universal_translator::TextLayout;
    let source = "function delta(a, b) { return a - b; }
const alpha = 17;
const beta = 23;
console.log(delta(beta, alpha));
console.log(delta(alpha, beta));
console.log(delta(beta, alpha));
console.log(delta(alpha, alpha));
";
    let translator = Translator::new();
    let options = Options {
        layout: TextLayout::Target,
        ..Options::default()
    };
    let sql = translator
        .translate_partial(source, "javascript", "sql", options, false)
        .unwrap();
    assert!(sql.complete);
    let mut cursor = 0;
    for (offset, _) in source.match_indices("console.log(delta(") {
        let start = offset + "console.log(delta(".len();
        let (left, right) = source[start..]
            .split_once(')')
            .unwrap()
            .0
            .split_once(", ")
            .unwrap();
        let expr = format!("(v_{left} - v_{right})");
        let column = cursor + sql.text[cursor..].find(&expr).unwrap() + 1;
        for (name, from, to) in [
            (left, start, column),
            (right, start + left.len() + 2, column + left.len() + 5),
        ] {
            let targets = sql
                .region_map
                .iter()
                .filter(|p| p.source.start == from && p.source.end == from + name.len())
                .map(|p| (p.target.start, p.target.end));
            assert!(targets.eq([(to, to + 2 + name.len())]));
        }
        cursor = column + expr.len() - 1;
    }
    for invalid in [
        source.replace("a - b", "a - alpha"),
        source.replace("a - b", "a"),
        source.replace("delta(beta, alpha)", "delta(beta, delta(beta, readByte()))"),
        source.replace("delta(beta, alpha)", "delta(beta, Math.trunc(1 / alpha))"),
        format!(
            "{source}{}",
            "console.log(delta(beta, alpha));\n".repeat(61)
        ),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn bounded_nested_helpers_preserve_each_argument_site_in_sqlite() {
    let source = "function delta(a, b) { return a - b; }
const alpha = 17;
const beta = 23;
console.log(delta(beta, delta(beta, alpha)));
";
    let translator = Translator::new();
    let options = Options {
        layout: universal_translator::TextLayout::Target,
        ..Options::default()
    };
    let sql = translator
        .translate_partial(source, "javascript", "sql", options, false)
        .unwrap();
    assert!(sql.complete);
    let expr = "(v_beta - (v_beta - v_alpha))";
    let start = sql.text.find(expr).unwrap();
    for name in ["alpha", "beta"] {
        let column = format!("v_{name}");
        let inputs = source.match_indices(name).skip(1).map(|(at, _)| at);
        let targets = expr.match_indices(&column).map(|(at, _)| start + at);
        let links = inputs.map(|at| {
            sql.region_map
                .iter()
                .filter(|p| p.source.start == at && p.source.end == at + name.len())
                .map(|p| p.target.start)
                .collect::<Vec<_>>()
        });
        assert!(links.eq(targets.map(|at| vec![at])));
    }
    let doubled = |n| {
        format!(
            "function twice(n) {{ return n + n; }}\nconst x = 1;\nconsole.log({}x{});\n",
            "twice(".repeat(n),
            ")".repeat(n)
        )
    };
    for program in [
        source.to_owned(),
        source.replace("delta(beta, alpha)", "2 * delta(beta + 1, alpha)"),
        doubled(5),
    ] {
        let result = check_equivalence(
            &translator,
            (&program, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    assert!(
        translator
            .translate(&doubled(6), "javascript", "sql", Mode::Literal)
            .is_err()
    );
}

#[test]
fn recursive_rows_bound_text_accumulators_independently_from_integers() {
    let translator = Translator::new();
    let source = r#"let word = "it's 100%";
for (let n = 1; n < 4; n++) { word = `${word} ${n}`; }
console.log(word);"#;
    let report = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    let sql = report.translation;
    assert!(sql.contains("printf('%s%s%s', v_word, ' ', v_n)"));
    for changed in [
        sql.replace("%s%s%s", "%d%s%s"),
        sql.replace("'it''s 100%'", "0"),
        sql.replace("v_n < 4", "v_word < 4"),
    ] {
        assert_ne!(changed, sql);
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
    let growing = source
        .replace("n < 4", "n < 32")
        .replace(" ${n}", "${word}");
    assert!(
        translator
            .translate(&growing, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_specializes_named_callbacks_inside_independent_counted_loops() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/10163.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let check = |source: &str, sql: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (sql, "sql"),
            Options::default(),
        )
        .unwrap()
    };
    let result = check(source, None);
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE"));
    let changed = source.replace("pong, 0", "pong, 2");
    assert!(!check(&changed, Some(&result.translation)).equivalent);
}

#[test]
fn sqlite_preserves_callback_argument_order_for_static_array_reads() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/22236.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let check = |source: &str, sql: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (sql, "sql"),
            Options::default(),
        )
    };
    let result = check(source, None).unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("(11 - 3)") && sql.contains("(3 - 11)"));
    let swapped = sql.replace("(3 - 11)", "(11 - 3)");
    assert!(!check(source, Some(&swapped)).unwrap().equivalent);
    assert!(check(&source.replace("inputs[1]", "inputs[2]"), None).is_err());
}

#[test]
fn computed_negative_zero_is_printable_inside_integer_interpolation() {
    let translator = Translator::new();
    let source = "let n = -1;\nwhile (n < 1) { console.log(`${Math.trunc(n / 2)}`); n++; }";
    let report = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    let sql = report.translation;
    let formatted = "printf('%s', (v_n / 2))";
    assert!(sql.contains(formatted));
    for changed in [
        sql.replace(formatted, "(v_n / 2)"),
        sql.replace("v_n / 2", "v_n / 0"),
    ] {
        assert!(translator.to_meta(&changed, "sql").is_err());
    }
}

#[test]
fn sqlite_sizes_unobserved_append_loops_and_runs_their_consumers() {
    let translator = Translator::new();
    for json in [
        include_str!("../../../examples/rosetta/1219.json"),
        include_str!("../../../examples/rosetta/7461.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(json).unwrap();
        let source = task["source"].as_str().unwrap();
        let check = |sql: Option<&str>| {
            check_equivalence(
                &translator,
                (source, "javascript"),
                (sql, "sql"),
                Options::default(),
            )
        };
        let report = check(None).unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        let sql = report.translation;
        assert!(sql.contains("json_set("));
        let changed = sql.replacen(" * ", " + ", 1);
        assert_ne!(changed, sql);
        assert!(!check(Some(&changed)).unwrap().equivalent);
        if source.contains("squares.push") {
            let overflow = sql.replace(" < 5)", " < 6)");
            assert_ne!(overflow, sql);
            assert!(translator.to_meta(&overflow, "sql").is_err());
            for invalid in [
                source.replace("<= 4", "<= 65"),
                source.replace("n++", "n += 2"),
                source.replace("n * n", "squares.length"),
                source.replace("n * n", "squares[0]"),
            ] {
                assert!(
                    translator
                        .translate(&invalid, "javascript", "sql", Mode::default())
                        .is_err()
                );
            }
        }
    }
}
