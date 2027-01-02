#[path = "sql_values/sqlite_actions.rs"]
mod sqlite_actions;
#[path = "sql_values/sqlite_loops.rs"]
mod sqlite_loops;
#[path = "sql_values/sqlite_native.rs"]
mod sqlite_native;

use universal_translator::formal::{
    emitter::emit_program, languages::language_syntax, parser::parse_program,
};
use universal_translator::meta::{rewrite, same_meaning};
use universal_translator::natural::{check_text, natural_language_ids};
use universal_translator::{Mode, Options, Translator, check_equivalence, reconstruct_concrete};

const COUNTDOWN: &str = include_str!("../../experiments/issue-57-session/sqlite-recursive-sum.js");
const CONDITIONAL_RANGE: &str =
    include_str!("../../experiments/issue-57-session/sqlite-conditional-range.js");
const FIBONACCI: &str = include_str!("../../examples/rosetta/fibonacci/fibonacci.js");

#[test]
fn sqlite_counted_integer_function_keeps_sequential_scoped_updates() {
    let translator = Translator::new();
    let checked = check_equivalence(
        &translator,
        (FIBONACCI, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    assert!(checked.translation.contains("WITH RECURSIVE"));
}

#[test]
fn sqlite_counted_integer_function_retests_a_shrinking_parameter_bound() {
    let translator = Translator::new();
    for step in [
        "index = index - 1;",
        "index = index - 1; previous = current;",
    ] {
        let source = FIBONACCI.replace("previous = current;", step);
        let checked = check_equivalence(
            &translator,
            (&source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{:?}", checked.differences);
        assert!(checked.translation.contains("WITH RECURSIVE ut_run"));
    }
}

#[test]
fn sqlite_counted_integer_function_requires_scoped_and_safe_state() {
    let translator = Translator::new();
    for (before, after) in [
        ("return previous;", "return next;"),
        (
            "const next = previous + current;",
            "const next = next + current;",
        ),
        ("previous = current;", "index = index + 1;"),
        (
            "previous + current",
            "previous * 9007199254740991 + current",
        ),
        ("previous + current", "previous % 0"),
    ] {
        let source = FIBONACCI.replace(before, after);
        assert_ne!(source, FIBONACCI);
        assert!(
            translator
                .translate(&source, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn sqlite_conditional_range_keeps_text_and_integer_rows() {
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (CONDITIONAL_RANGE, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains(" THEN 'it''s 🌍'"));
    assert!(result.translation.contains("ORDER BY sqlite_index ASC"));
    let unordered = result
        .translation
        .replace("sqlite_index ASC", "sqlite_index DESC");
    assert!(translator.to_meta(&unordered, "sql").is_err());
}

#[test]
fn sqlite_conditional_range_requires_safe_complete_lines() {
    let translator = Translator::new();
    for source in [
        CONDITIONAL_RANGE.replace("item < 6", "item < 20001"),
        CONDITIONAL_RANGE.replace("item * 2", "item % 0"),
        CONDITIONAL_RANGE.replace("item * 2", "item / 2"),
        CONDITIONAL_RANGE.replace("item * 2", "item * 9007199254740991"),
        CONDITIONAL_RANGE.replace("console.log('');", "process.stdout.write('');"),
    ] {
        assert!(
            translator
                .translate(&source, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn sqlite_recursive_reduction_keeps_base_case_and_independent_arguments() {
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (COUNTDOWN, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE"));
    assert!(result.translation.contains("sqlite_state1 + sqlite_state2"));
}

#[test]
fn sqlite_recursive_reduction_rejects_unsafe_countdowns() {
    let translator = Translator::new();
    for source in [
        COUNTDOWN.replace("score(value - 1)", "score(value + 1)"),
        COUNTDOWN.replace("score(5)", "score(515)"),
        COUNTDOWN.replace("return 7", "return 9007199254740991"),
        COUNTDOWN.replace("return 7", "return -0"),
        COUNTDOWN.replace("value <= 2", "value <= -2"),
        COUNTDOWN.replace("value", "score"),
    ] {
        assert!(
            translator
                .translate(&source, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

const INDEXED: &str = include_str!("../../experiments/issue-57-session/sqlite-indexed-array.js");

#[test]
fn sqlite_indexed_recurrence_recovers_array_updates_and_ordered_selection() {
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (INDEXED, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("json_insert("));
    assert!(result.translation.contains("json_set("));
    for invalid in [
        result
            .translation
            .replace("ORDER BY \"item\" ASC", "ORDER BY \"item\" DESC"),
        result
            .translation
            .replacen("\"cell\" < 4", "\"cell\" < 3", 1),
        format!("{}SELECT 99;", result.translation),
    ] {
        assert_ne!(invalid, result.translation);
        assert!(
            translator
                .to_meta(&invalid, "sql")
                .unwrap_err()
                .to_string()
                .to_lowercase()
                .contains("indexed")
        );
    }
}

#[test]
fn sqlite_indexed_recurrence_needs_safe_indices_values_and_termination() {
    let translator = Translator::new();
    for (old, new) in [
        ("while (cell < 4)", "while (cell < 5)"),
        ("cell = cell - 4 + pass", "cell = pass - 1"),
        ("cell = cell + 1", "cell = cell + 0"),
        ("cells[cell] * 2", "cells[cell] * 9007199254740991"),
        ("cell = cell + 1", "cell = cells[cell]"),
    ] {
        let unsafe_source = INDEXED.replace(old, new);
        assert!(
            translator
                .translate(&unsafe_source, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn sqlite_scalar_recurrences_keep_independent_state_and_script_order() {
    let translator = Translator::new();
    let sql = include_str!("../../examples/rosetta/loops-for-step/progression.sql");
    let source = "let term = -4;
        while (term <= 7) {
            console.log(term);
            term = term + 3;
        }
        let multiple = 0;
        while (multiple <= 10) {
            console.log(multiple);
            multiple = multiple + 5;
        }";
    let compare = |translation| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (translation, "sql"),
            Options::default(),
        )
        .unwrap()
    };
    for translation in [None, Some(sql)] {
        let result = compare(translation);
        assert!(result.equivalent, "{:?}", result.differences);
        assert_eq!(result.translation.matches("WITH RECURSIVE").count(), 2);
    }
    let (first, second) = sql.split_once(';').unwrap();
    let reversed = format!("{second}\n{first};");
    assert!(!compare(Some(&reversed)).equivalent);
    let linked = source.replace("let multiple = 0;", "let multiple = term;");
    assert_linked_state(&translator, &linked);
}

fn assert_linked_state(translator: &Translator, source: &str) {
    let result = check_equivalence(
        translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE ut_run"));
}

#[test]
fn sqlite_parallel_recurrence_reads_one_prior_row_and_partitions_bindings() {
    let translator = Translator::new();
    let source = "let a = 0;
        let b = 1;
        while (a < 3) {
            console.log(b);
            const nextA = b;
            const nextB = a + b;
            a = nextA;
            b = nextB;
        }
        let remaining = 2;
        while (remaining > 0) {
            console.log(remaining);
            remaining = remaining - 1;
        }";
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for update in [
        "SELECT ut_key + 1, sqlite_state2, (sqlite_state1 + sqlite_state2)",
        "SELECT ut_key + 1, (sqlite_state3 - 1)",
    ] {
        assert!(
            result.translation.contains(update),
            "{}",
            result.translation
        );
    }
    let formatted = result.translation.replace(
        "SELECT sqlite_state2 FROM ut_step WHERE (sqlite_state1 < 3) ORDER",
        "SELECT sqlite_state2\nFROM ut_step\nWHERE (sqlite_state1 < 3)\nORDER",
    );
    assert_ne!(formatted, result.translation);
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&formatted), "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);

    for (before, after) in [
        ("const nextB = a + b;", "const nextB = nextA + b;"),
        ("a = nextA;", "a = b;"),
    ] {
        assert_linked_state(&translator, &source.replace(before, after));
    }
    for (before, after) in [
        ("const nextA = b;", "const a = b;"),
        ("let b = 1;", "let b = -0;"),
    ] {
        assert!(
            translator
                .translate(
                    &source.replace(before, after),
                    "javascript",
                    "sql",
                    Mode::Literal
                )
                .is_err(),
            "expected rejection of {after}"
        );
    }
}

#[test]
fn sqlite_counted_output_preserves_nested_loops_and_complete_rows() {
    let translator = Translator::new();
    let sql = include_str!("../../examples/rosetta/loops-for/triangle.sql");
    let source = "for (let width = 1; width < 6; width++) {
        for (let position = 0; position < width; position++) {
            process.stdout.write('*');
        }
        console.log('');
    }";
    let fixed = source.replace("position < width", "position < 3");
    for (from, to, input, translation) in [
        ("sql", "javascript", sql, Some(source)),
        ("javascript", "sql", source, None),
        ("javascript", "sql", fixed.as_str(), None),
    ] {
        let result = check_equivalence(
            &translator,
            (input, from),
            (translation, to),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    for (before, after) in [
        ("WHERE 1 < 6", "WHERE 2 < 6"),
        ("WHERE width + 1 < 6", "WHERE width + 1 < 7"),
        ("position + 1", "position + 2"),
        ("WHERE position >= width", "WHERE position > width"),
        ("ORDER BY width ASC", "ORDER BY width DESC"),
        ("SELECT width, 0, ''", "SELECT width, 0, '*'"),
    ] {
        assert!(
            translator
                .to_meta(&sql.replace(before, after), "sql")
                .is_err()
        );
    }
    assert!(
        translator
            .to_meta(&sql.replace("< 6", "< 10000000"), "sql")
            .is_err()
    );
    for changed in [
        source.replace("width < 6", "width < 10000000"),
        source.replace("console.log('');", ""),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn sqlite_recursive_cte_preserves_simultaneous_updates_and_output_order() {
    let translator = Translator::new();
    let sql = include_str!("../../experiments/issue-57-session/sqlite-recursive-state.sql");
    let result = check_equivalence(
        &translator,
        (sql, "sql"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let tree = translator.to_meta(sql, "sql").unwrap();
    let body = tree.nodes("functions")[0].node("body").unwrap();
    let loop_ = body.nodes("statements")[0];
    assert!(loop_.is("While"));
    let updates = loop_.node("body").unwrap().nodes("statements");
    let kinds = updates
        .iter()
        .map(|item| item.kind.as_str())
        .collect::<Vec<_>>();
    assert_eq!(
        kinds,
        ["Declaration", "Declaration", "Assignment", "Assignment"]
    );
    let statements = tree.node("main").unwrap().nodes("statements");
    let first_arguments = statements
        .iter()
        .map(|item| {
            item.node("value").unwrap().nodes("arguments")[0]
                .number("value")
                .unwrap()
        })
        .collect::<Vec<_>>();
    assert_eq!(first_arguments, [1.0, 10.0]);
}

#[test]
fn sqlite_recursive_cte_checks_order_cardinality_arithmetic_and_termination() {
    let translator = Translator::new();
    let sql = include_str!("../../experiments/issue-57-session/sqlite-recursive-state.sql");
    for (old, value, reason) in [
        ("(2, 1, 3)", "(7, 1, 3)", "distinct seed key"),
        ("steps <= 0", "steps < 0", "complement"),
        ("-value + steps", "value % 0", "zero divisor"),
        (
            "-value + steps",
            "9007199254740991 + steps",
            "integer overflow",
        ),
        ("steps - 1", "steps", "termination"),
        ("-value + steps", "output_key", "over the recursion state"),
    ] {
        let error = translator
            .to_meta(&sql.replace(old, value), "sql")
            .unwrap_err();
        assert!(error.to_string().contains(reason), "{error}");
    }
}

#[test]
fn sqlite_recursive_cte_preserves_output_before_each_scalar_update() {
    let translator = Translator::new();
    let sql = include_str!("../../examples/rosetta/loops-while/loops-while.sql");
    let source = "let value = 1024; while (1 <= value) { \
        console.log(value); value = Math.trunc(value / 2); }";
    let lifted = check_equivalence(
        &translator,
        (sql, "sql"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(lifted.equivalent, "{:?}", lifted.differences);
    let tree = translator.to_meta(sql, "sql").unwrap();
    let statements = tree.node("main").unwrap().nodes("statements");
    assert!(statements[1].is("While"));
    let body = statements[1].node("body").unwrap().nodes("statements");
    assert!(body[0].is("Print") && body[1].is("Assignment"));

    let emitted = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(emitted.equivalent, "{:?}", emitted.differences);
    assert!(emitted.translation.contains("SELECT ut_key + 1,"));
    assert!(emitted.translation.contains("ORDER BY ut_key;"));

    let changed = sql.replace("SELECT amount FROM", "SELECT amount + 1 FROM");
    for (translation, equivalent) in [(sql, true), (changed.as_str(), false)] {
        let read_back = check_equivalence(
            &translator,
            (source, "javascript"),
            (Some(translation), "sql"),
            Options::default(),
        )
        .unwrap();
        assert_eq!(
            read_back.equivalent, equivalent,
            "{:?}",
            read_back.differences
        );
    }
}

#[test]
fn sqlite_recursive_cte_checks_scalar_output_order_and_each_transition() {
    let translator = Translator::new();
    let sql = include_str!("../../examples/rosetta/loops-while/loops-while.sql");
    for (before, after, reason) in [
        ("(0, 1024)", "(0, 1024), (1, 16)", "one ordered seed"),
        ("visit + 1", "visit + 2", "row key increment of one"),
        (
            "WHERE 1 <= amount ORDER BY",
            "WHERE 0 <= amount ORDER BY",
            "match the recursive guard",
        ),
        (
            "ORDER BY visit",
            "ORDER BY amount",
            "ordered by the seed key",
        ),
        ("amount / 2", "amount / 0", "zero divisor"),
        ("amount / 2", "amount / 2.0", "portable integer arithmetic"),
        ("amount / 2", "amount", "termination"),
    ] {
        let error = translator
            .to_meta(&sql.replace(before, after), "sql")
            .unwrap_err();
        assert!(error.to_string().contains(reason), "{error}");
    }
    let real_division = "let value = 1024; while (1 <= value) { \
        console.log(value); value = value / 2; }";
    let error = translator
        .translate(real_division, "javascript", "sql", Mode::Literal)
        .unwrap_err();
    assert!(error.to_string().contains("non-query-program"), "{error}");
}

const SQLITE_FUNCTION: &str =
    include_str!("../../experiments/issue-57-session/sqlite-closed-integer-function.mjs");

#[test]
fn sqlite_recursive_compilation_preserves_order_loops_and_lazy_branches() {
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (SQLITE_FUNCTION, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE"));
    assert!(result.translation.contains("CASE WHEN"));
    let rewritten = check_equivalence(
        &translator,
        (&result.translation, "sql"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(rewritten.equivalent, "{:?}", rewritten.differences);
    let altered = result
        .translation
        .replace("SELECT sqlite_state3 FROM", "SELECT sqlite_state3 + 1 FROM");
    let changed = check_equivalence(
        &translator,
        (SQLITE_FUNCTION, "javascript"),
        (Some(&altered), "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(!changed.equivalent);
}

#[test]
fn sqlite_recursive_compilation_declines_unsafe_values_and_nontermination() {
    let translator = Translator::new();
    let plain = SQLITE_FUNCTION.replace("Math.abs(value)", "value");
    for (before, after) in [
        ("total(1, 2)", "total(1, 1)"),
        ("5 % (steps - 1)", "9007199254740991 + steps"),
        ("steps = steps - 1", "steps = steps"),
        ("return value", "return -value * 0"),
    ] {
        let error = translator
            .translate(
                &plain.replace(before, after),
                "javascript",
                "sql",
                Mode::Literal,
            )
            .unwrap_err();
        assert!(error.to_string().contains("non-query-program"), "{error}");
    }
}

#[test]
fn sqlite_preserves_output_fragments_and_restores_line_endings() {
    let translator = Translator::new();
    let sql = r#".separator "|" ""
SELECT 'café 😀';
SELECT '';
.separator "|" "\n"
SELECT '!';
"#;
    let source = r#"process.stdout.write("café 😀"); process.stdout.write(""); console.log("!");"#;
    let expected = translator.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(
        &expected,
        &translator.to_meta(sql, "sql").unwrap()
    ));
    let written = translator
        .translate(source, "javascript", "sql", Mode::Literal)
        .unwrap();
    assert!(same_meaning(
        &expected,
        &translator.to_meta(&written, "sql").unwrap()
    ));
    for invalid in [
        sql.replace("SELECT '';", "SELECT '' -- no semicolon"),
        sql.replace("SELECT '!';", "SELECT name FROM users;"),
        sql.replace(r#".separator "|" """#, r#".separator "," "!""#),
        format!(" {sql}"),
    ] {
        assert!(translator.to_meta(&invalid, "sql").is_err(), "{invalid}");
    }
}

#[test]
fn sqlite_round_trips_safe_integer_output_without_folding_arithmetic() {
    let translator = Translator::new();
    let source = "console.log(9007199254740991); console.log(-7 % 4); \
        console.log((3 + 2) * (8 - 1)); console.log(-(9 - 3)); \
        console.log(5 - (2 - 1)); console.log(0);";
    let sql = include_str!("../../experiments/issue-57-session/sqlite-integer-output.sql");
    let expected = translator.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(
        &expected,
        &translator.to_meta(sql, "sql").unwrap()
    ));
    let written = translator
        .translate(source, "javascript", "sql", Mode::Literal)
        .unwrap();
    assert!(written.contains("-7 % 4"), "{written}");
    assert!(same_meaning(
        &expected,
        &translator.to_meta(&written, "sql").unwrap()
    ));
}

#[test]
fn sqlite_specializes_text_output_without_changing_the_length_units() {
    let translator = Translator::new();
    let source = r#"function report(sample) {
        console.log(Array.from(sample).length);
        console.log(new TextEncoder().encode(sample).length);
    }
    report("\uFEFF\0é😀 ");
    report("it’s a test");"#;
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let read = translator.to_meta(&result.translation, "sql").unwrap();
    let statements = read.node("main").unwrap().nodes("statements");
    let actual = statements
        .iter()
        .map(|statement| {
            let value = statement.node("value").unwrap();
            (
                value.kind.as_str(),
                value.nodes("arguments")[0].str("value").unwrap(),
            )
        })
        .collect::<Vec<_>>();
    assert_eq!(
        actual,
        [
            ("TextLength", "\u{feff}\0é😀 "),
            ("TextUtf8Length", "\u{feff}\0é😀 "),
            ("TextLength", "it’s a test"),
            ("TextUtf8Length", "it’s a test"),
        ]
    );
    let changed = result.translation.replacen(" AS BLOB", " AS TEXT", 1);
    assert!(translator.to_meta(&changed, "sql").is_err());
}

#[test]
fn sqlite_rejects_unproven_length_and_effectful_output_procedures() {
    let translator = Translator::new();
    for sql in [
        "SELECT length(NULL);",
        "SELECT length(12);",
        "SELECT length(CAST(unhex('ff') AS TEXT));",
        "SELECT length(CAST(unhex('00') AS TEXT));",
        "SELECT length(hex('é')) / 2.0;",
        "SELECT length(CAST(unhex(replace(hex('é'), '00', '80')) AS TEXT));",
    ] {
        assert!(translator.to_meta(sql, "sql").is_err(), "{sql}");
    }
    let source = r#"function report(sample) {
        sample = "another value";
        console.log(Array.from(sample).length);
    }
    report("original value");"#;
    let error = translator
        .translate(source, "javascript", "sql", Mode::Literal)
        .unwrap_err();
    assert!(error.to_string().contains("non-query-program"), "{error}");
}

#[test]
fn nullable_operators_round_trip_all_query_grammars() {
    let t = Translator::new();
    let cases: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../examples/queries/nullable.json")).unwrap();
    for case in cases {
        let filter = case["condition"]
            .as_str()
            .map(|c| format!(" WHERE {c}"))
            .unwrap_or_default();
        let sql = format!(
            "SELECT {} FROM people AS p{filter};",
            case["projection"].as_str().unwrap()
        );
        let meta = t.to_meta(&sql, "sql").unwrap();
        for language in ["sql", "python", "javascript", "typescript", "csharp"] {
            let written = t
                .from_meta(&meta, language, None, Mode::ContextDependent)
                .unwrap();
            let read = t
                .to_meta(&written, language)
                .unwrap_or_else(|e| panic!("{sql}: {language}: {e:?}: {written}"));
            assert!(same_meaning(&meta, &read), "{sql}: {language}: {written}");
        }
    }
}

#[test]
fn nullable_operations_keep_their_own_meaning_and_natural_vocabulary() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "SELECT NULL + age FROM people WHERE NOT (age IS NULL) OR age IS NOT FALSE;",
            "sql",
        )
        .unwrap();
    let q = meta.node("main").unwrap().nodes("statements")[0]
        .node("expression")
        .unwrap();
    assert!(q.node("projection").unwrap().is("SqlBinary"));
    assert!(
        q.node("projection")
            .unwrap()
            .node("left")
            .unwrap()
            .is("Null")
    );
    assert!(q.node("condition").unwrap().is("SqlTruth"));
    for language in natural_language_ids() {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        for sql in [
            "SELECT NULL + 1 FROM people;",
            "SELECT NOT NULL FROM people;",
            "SELECT 1 FROM people WHERE NULL;",
            "SELECT 1 IS NOT FALSE FROM people;",
            "SELECT 1 BETWEEN 0 AND 2 FROM people;",
        ] {
            let simple = t
                .translate(sql, "sql", language, Mode::ContextDependent)
                .unwrap();
            assert!(
                check_text(&simple, language).unwrap().is_empty(),
                "{language}: {simple}"
            );
        }
        assert!(
            same_meaning(&meta, &t.to_meta(&written, language).unwrap()),
            "{language}: {written}"
        );
    }
}

#[test]
fn between_round_trips_through_each_natural_grammar() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "SELECT age FROM people WHERE age BETWEEN NULL AND 2;",
            "sql",
        )
        .unwrap();
    for language in natural_language_ids() {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        assert!(
            same_meaning(&meta, &t.to_meta(&written, language).unwrap()),
            "{language}: {written}"
        );
    }
}

#[test]
fn between_writers_use_each_scalar_operand_once() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "SELECT sample() BETWEEN lower() AND upper() FROM people;",
            "sql",
        )
        .unwrap();
    let projection = meta.node("main").unwrap().nodes("statements")[0]
        .node("expression")
        .unwrap()
        .node("projection")
        .unwrap();
    assert!(projection.is("SqlBetween"));
    assert_eq!(projection.str("type"), Some("object"));
    for language in ["sql", "python", "javascript", "typescript", "csharp"] {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let offsets = ["sample()", "lower()", "upper()"].map(|call| {
            let mut occurrences = written.match_indices(call);
            let first = occurrences.next().expect("operand call").0;
            assert!(occurrences.next().is_none(), "{language}: {written}");
            first
        });
        assert!(offsets.is_sorted(), "{language}: {written}");
    }
}

#[test]
fn in_choices_round_trip_all_controlled_grammars() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "SELECT age IN (NULL, 18) FROM people WHERE age NOT IN ();",
            "sql",
        )
        .unwrap();
    let projection = meta.node("main").unwrap().nodes("statements")[0]
        .node("expression")
        .unwrap()
        .node("projection")
        .unwrap();
    assert!(projection.is("SqlIn"));
    assert_eq!(projection.str("type"), Some("object"));
    let elements = projection.node("choices").unwrap().nodes("elements");
    assert_eq!(
        elements
            .iter()
            .map(|value| value.kind.as_str())
            .collect::<Vec<_>>(),
        ["Null", "Number"]
    );
    for language in natural_language_ids() {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        assert!(
            same_meaning(&meta, &t.to_meta(&written, language).unwrap()),
            "{language}: {written}"
        );
    }
}

#[test]
fn membership_helpers_require_a_verified_definition_and_nullary_operands() {
    let t = Translator::new();
    let methods: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/sql-in.json")).unwrap();
    let meta = t.to_meta("SELECT 1 IN (2) FROM people;", "sql").unwrap();
    for language in ["python", "javascript", "typescript", "csharp"] {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let method = methods[language]
            .as_str()
            .unwrap()
            .replace("$SQL$", "UtSqlValue");
        let choice = if language == "python" {
            "lambda: 2"
        } else {
            "() => 2"
        };
        assert!(
            written.contains(&method) && written.contains(choice),
            "{language}"
        );
        for invalid in [written.replace(&method, ""), written.replace(choice, "2")] {
            let error = t.to_meta(&invalid, language).unwrap_err();
            assert!(
                error.to_string().contains("SQL value library"),
                "{language}"
            );
        }
    }
}

#[test]
fn membership_requires_a_scalar_expression_list() {
    let t = Translator::new();
    for input in ["people", "(1,)", "(SELECT age FROM people)"] {
        let sql = format!("SELECT age IN {input} FROM people;");
        assert!(t.to_meta(&sql, "sql").is_err(), "{sql}");
    }
}

#[test]
fn legacy_sql_value_helpers_remain_readable_without_a_between_contract() {
    let t = Translator::new();
    let methods: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/sql-between.json")).unwrap();
    let meta = t.to_meta("SELECT NULL FROM people;", "sql").unwrap();
    for language in ["python", "javascript", "typescript", "csharp"] {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let method = methods[language]
            .as_str()
            .unwrap()
            .replace("$SQL$", "UtSqlValue");
        assert!(written.contains(&method), "{language}");
        let legacy = written.replacen(&method, "", 1);
        assert!(same_meaning(&meta, &t.to_meta(&legacy, language).unwrap()));
        let invalid = legacy.replace("UtSqlValue.nullValue()", "UtSqlValue.between(1, 0, 2)");
        let error = t.to_meta(&invalid, language).unwrap_err();
        assert!(
            error.to_string().contains("SQL value library"),
            "{language}"
        );
    }
}

#[test]
fn a_legacy_python_helper_cannot_hide_a_range_helper_at_the_same_binding() {
    let t = Translator::new();
    let generated = t
        .translate(
            "SELECT 1 BETWEEN 0 AND 2 FROM people;",
            "sql",
            "python",
            Mode::ContextDependent,
        )
        .unwrap();
    let (header, query) = generated.trim_end().rsplit_once('\n').unwrap();
    let legacy: serde_json::Value =
        serde_json::from_str(include_str!("../../data/runtime/sql-values.json")).unwrap();
    let legacy = legacy["python"]
        .as_str()
        .unwrap()
        .replace("$SQL$", "UtSqlValue");
    let error = t
        .to_meta(&format!("{header}\n\n{legacy}\n{query}\n"), "python")
        .unwrap_err();
    assert!(error.to_string().contains("SQL value library"));
}

#[test]
fn verified_sql_helpers_preserve_utf8_concrete_bytes_and_reject_changed_definitions() {
    let t = Translator::new();
    for language in ["python", "javascript", "typescript", "csharp"] {
        let written = t
            .translate(
                "SELECT 'é😀' FROM people WHERE age IS NULL;",
                "sql",
                language,
                Mode::ContextDependent,
            )
            .unwrap();
        let parsed = parse_program(&written, &language_syntax(language).unwrap()).unwrap();
        let syntax = parsed.node("syntax").unwrap();
        assert_eq!(reconstruct_concrete(syntax).unwrap(), written);
        for child in syntax.nodes("children") {
            assert_eq!(
                &written[child.number("start").unwrap() as usize
                    ..child.number("end").unwrap() as usize],
                child.str("text").unwrap()
            );
        }
        assert!(
            syntax
                .nodes("productions")
                .iter()
                .any(|n| n.str("rule") == Some("sqlValueLibrary"))
        );
        assert!(
            t.to_meta(
                &written.replace("numeric or NULL value", "changed value"),
                language
            )
            .is_err()
        );
    }
}

#[test]
fn helper_names_are_fresh_and_caller_contracts_are_checked() {
    let t = Translator::new();
    let meta = t
        .to_meta("SELECT NULL FROM UtSqlValue AS record;", "sql")
        .unwrap();
    for language in ["python", "javascript", "typescript", "csharp"] {
        let written = t
            .from_meta(&meta, language, None, Mode::ContextDependent)
            .unwrap();
        let raw = rewrite(meta.clone(), |part| {
            if part.is("Name") {
                part.with("name", "UtSqlValue")
            } else if part.is("Query") {
                part.with("variable", "UtSqlValue_")
            } else {
                part
            }
        });
        assert!(
            emit_program(&raw, language)
                .unwrap()
                .contains("class UtSqlValue__")
        );
        assert!(
            same_meaning(&meta, &t.to_meta(&written, language).unwrap()),
            "{language}"
        );
    }
    let written = t
        .translate(
            "SELECT NULL FROM people;",
            "sql",
            "javascript",
            Mode::ContextDependent,
        )
        .unwrap();
    let (prefix, expression) = written.trim_end().rsplit_once('\n').unwrap();
    for body in [
        format!("UtSqlValue = 1;\n{expression}"),
        format!("UtSqlValue.binary = other;\n{expression}"),
        format!("const alias = UtSqlValue;\n{expression}"),
        "UtSqlValue.unknown();".into(),
        "UtSqlValue.binary(\"wrong\",1,2);".into(),
        "people.map(UtSqlValue => UtSqlValue.nullValue());".into(),
    ] {
        assert!(
            t.to_meta(&format!("{prefix}\n{body}"), "javascript")
                .is_err(),
            "{body}"
        );
    }
    assert!(
        t.translate(
            "SELECT NULL FROM people;",
            "sql",
            "javascript@es5",
            Mode::ContextDependent
        )
        .is_err()
    );
}

#[test]
fn javascript_and_typescript_return_newlines_change_the_library_contract() {
    let t = Translator::new();
    for language in ["javascript", "typescript"] {
        let written = t
            .translate(
                "SELECT NULL FROM people;",
                "sql",
                language,
                Mode::ContextDependent,
            )
            .unwrap();
        for newline in ["\n", "\u{2028}", "\u{2029}", "/* é😀\n */"] {
            assert!(
                t.to_meta(
                    &written.replace("return null;", &format!("return{newline}null;")),
                    language
                )
                .is_err()
            );
        }
    }
}

#[test]
fn multiple_libraries_keep_original_ranges_with_unicode_whitespace() {
    let t = Translator::new();
    let sql = t
        .translate(
            "SELECT NULL FROM people;",
            "sql",
            "javascript",
            Mode::ContextDependent,
        )
        .unwrap();
    let (prefix, expression) = sql.trim_end().rsplit_once('\n').unwrap();
    let objpak = t
        .translate(
            "id values = [Set new];",
            "objc",
            "javascript",
            Mode::ContextDependent,
        )
        .unwrap();
    let objpak = objpak[..objpak.find("\n}\n").unwrap() + 3]
        .replace("static create", "/* é😀 */ static create");
    let source = format!(
        "{}\n{objpak}\n{}\n{expression}\n",
        prefix.replace("static nullValue", "/* é😀 */ static\u{a0}nullValue"),
        prefix.replace("UtSqlValue", "UtSqlValue_")
    );
    let parsed = parse_program(&source, &language_syntax("javascript").unwrap()).unwrap();
    let syntax = parsed.node("syntax").unwrap();
    assert_eq!(reconstruct_concrete(syntax).unwrap(), source);
    assert_eq!(
        syntax
            .nodes("productions")
            .iter()
            .filter(|p| p.str("concept") == Some("LibraryDefinition"))
            .count(),
        3
    );
    for child in syntax.nodes("children") {
        assert_eq!(
            &source[child.number("start").unwrap() as usize..child.number("end").unwrap() as usize],
            child.str("text").unwrap()
        );
    }
    assert!(
        t.to_meta(&source, "javascript")
            .unwrap()
            .node("main")
            .unwrap()
            .nodes("statements")[0]
            .node("expression")
            .unwrap()
            .node("projection")
            .unwrap()
            .is("Null")
    );
}

#[test]
fn sqlite_terminal_bytes_use_print_commands() {
    let translator = Translator::new();
    let source = r#"console.log("\x07é"); console.log("\x1b[2J");"#;
    let sql = r#".print "\007\303\251"
.print "\033\133\062\112"
"#;
    let expected = translator.to_meta(source, "javascript").unwrap();
    assert!(same_meaning(
        &expected,
        &translator.to_meta(sql, "sql").unwrap()
    ));
    assert_eq!(
        translator
            .translate(source, "javascript", "sql", Mode::Literal)
            .unwrap()
            .trim(),
        sql.trim()
    );
    for invalid in ["000", "377", "400", "777", "03", r#"033" "more"#] {
        assert!(
            translator
                .to_meta(&format!(r#".print "\{invalid}""#), "sql")
                .is_err()
        );
    }
    assert!(translator.to_meta("SELECT '\x1b[2J';", "sql").is_err());
}

#[test]
fn sqlite_bounds_wide_plans_by_total_state_cells() {
    let translator = Translator::new();
    for width in [32, 62] {
        let mut source = (0..width)
            .map(|i| format!("let x{i} = {i};\n"))
            .collect::<String>();
        source.push_str("while (x0 < x31) { x0++; }\nconsole.log(x0);");
        let result = check_equivalence(
            &translator,
            (&source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains("WITH RECURSIVE ut_run"));
        if width == 62 {
            source.insert_str(0, "let extra = 1;\n");
            assert!(
                translator
                    .translate(&source, "javascript", "sql", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_charges_decimal_storage_after_vector_writes() {
    let source = "const cells = new Array(1024).fill(0);
let i = 0;
while (i < 9000) {
  cells[i % 1024] = i % 2;
  i++;
}
console.log(cells[1]);";
    let translator = Translator::new();
    let compile = |code: &str| translator.translate(code, "javascript", "sql", Mode::default());
    assert!(compile(source).unwrap().contains("WITH RECURSIVE ut_run"));
    assert!(compile(&source.replace("i % 2;", "9007199254740991;")).is_err());
}

#[test]
fn sqlite_checks_tiny_vectors_through_the_final_transition_of_long_loops() {
    let source = "const cells = [1, 2];
let i = 0;
while (i < 40001) {
  cells[i % 2] = i;
  i++;
}
console.log(cells[0]);";
    let translator = Translator::new();
    let compile = |code: &str| translator.translate(code, "javascript", "sql", Mode::default());
    assert!(compile(source).unwrap().contains("WITH RECURSIVE ut_run"));
    assert!(compile(&source.replace("i % 2", "Math.trunc(i / 20000)")).is_err());
}

#[test]
fn sqlite_checks_late_arithmetic_in_bounded_loops() {
    let translator = Translator::new();
    let source =
        "let n = 0;\nlet sum = 0;\nwhile (n < 160000) {\n  n++;\n  sum += n;\n}\nconsole.log(sum);";
    let translate = |code: &str| translator.translate(code, "javascript", "sql", Mode::default());
    assert!(translate(source).unwrap().contains("WITH RECURSIVE ut_run"));
    assert!(
        translate(&source.replace("sum += n;", "sum += Math.trunc(1 / (159999 - n));")).is_err()
    );
    assert!(translate("let i = 0;\nwhile (i < 200001) { console.log(i); i++; }").is_err());
}

#[test]
fn sqlite_integer_flow_validates_nested_exits_and_counted_increments() {
    let source = "for (let outer = 0; outer < 3; outer++) {
  if (outer === 1) { continue; }
  let n = 0;
  while (true) {
    n++;
    if (n === 1) { continue; }
    if (n === 3) { break; }
    console.log(outer + n);
  }
}";
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    let js = translator
        .translate(&sql, "sql", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("continue;") && js.contains("break;"));
    let jump = "ut_tick + 1, 1, NULL, (v_outer + 1)";
    assert!(sql.contains(jump));
    let changed = sql.replacen(jump, "ut_tick + 1, 1, NULL, (v_outer + 2)", 1);
    assert!(
        translator
            .translate(&changed, "sql", "javascript", Mode::default())
            .is_err()
    );
    assert!(
        translator
            .translate(
                "let n = 0; while (true) { continue; } console.log(n);",
                "javascript",
                "sql",
                Mode::default()
            )
            .is_err()
    );
}

#[test]
fn sqlite_integer_flow_preserves_order_and_checks_control_edges() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/1175.json"),
        include_str!("../../examples/rosetta/14023.json"),
        include_str!("../../examples/rosetta/13317.json"),
        include_str!("../../examples/rosetta/14003.json"),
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
        let sql = &result.translation;
        assert!(sql.contains("WITH RECURSIVE ut_run"));
        if task["revision"] != 412795 {
            continue;
        }
        for (before, after) in [
            ("ut_tick + 1", "ut_tick + 2"),
            ("ut_pc = 0", "ut_pc = 1"),
            ("THEN 2", "THEN 1"),
            ("ORDER BY ut_tick", "ORDER BY ut_row"),
            ("(v_n + 1)", "(v_n + 0)"),
            ("(v_n + 1)", "(v_n / 0)"),
            ("(v_n + 1)", "(v_n + 9007199254740991)"),
            (";", "; SELECT 1;"),
        ] {
            assert!(sql.contains(before), "{before}");
            assert!(
                translator
                    .translate(
                        &sql.replace(before, after),
                        "sql",
                        "javascript",
                        Mode::default()
                    )
                    .is_err(),
                "{after}"
            );
        }
        assert!(
            !check_equivalence(
                &translator,
                (source, "javascript"),
                (Some(&sql.replace("1000", "995")), "sql"),
                Options::default()
            )
            .unwrap()
            .equivalent
        );
    }
}

#[test]
fn sqlite_search_keeps_helper_calls_inside_their_loop_and_guard() {
    let source = r#"function divide(n) { return Math.trunc(12 / n); }
for (let outer = 1; outer <= 2; outer++) {
  for (let inner = 0; inner < 3; inner++) {
    if (inner > 0) { console.log(divide(outer * inner)); }
  }
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let guarded = source.replace("divide(outer * inner)", "inner");
    let eager = guarded.replace("inner > 0", "divide(outer) === 6 && inner > 0");
    assert!(
        translator
            .translate(&eager, "javascript", "sql", Mode::default())
            .is_ok()
    );
    for invalid in [
        source.replace("inner > 0", "inner >= 0"),
        guarded.replace("inner > 0", "inner > 0 && divide(outer) === 6"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_search_inlines_nested_loops_with_a_terminal_return() {
    let source = r#"function powers(n) {
  let total = 0;
  let divisor = 2;
  while (divisor <= n) {
    while (n % divisor === 0) {
      n = Math.trunc(n / divisor);
      total++;
    }
    divisor++;
  }
  return total;
}
for (let base = 2; base < 10; base++) {
  console.log(powers(base));
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE ut_run"));
    let early = source.replace("total++;", "return total;");
    let result = check_equivalence(
        &translator,
        (&early, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    let invalid = source.replace("total++;", "return base;");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_search_resets_parameters_and_exits_the_helper_on_return() {
    let source = r#"function first(n) {
  let x = 2;
  while (x * x <= n) {
    if (n % x === 0) { return x; }
    x++;
  }
  return n;
}
for (let base = 2; base < 7; base++) {
  console.log(first(base));
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE ut_run"));
    for pair in ["first(base) + first(base)", "first(base) + first(base + 1)"] {
        let repeated = source.replace("first(base)", pair);
        let result = check_equivalence(
            &translator,
            (&repeated, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent);
    }
    for invalid in [
        source.replace("let x = 2;", "let x = base;"),
        source.replace("return x;", "console.log(x); return x;"),
        source.replace("return n;", "return first(n);"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err(),
            "{invalid}"
        );
    }
}

#[test]
fn sqlite_boolean_guards_preserve_grouping_and_validate_both_sides() {
    let source = r#"let stepCount = 0;
while ((stepCount < 2 || stepCount > 5) && stepCount < 4) {
  stepCount++;
  console.log(stepCount);
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("v_step_count"));
    let changed = result.translation.replace(" OR ", " AND ");
    assert!(
        !check_equivalence(
            &translator,
            (source, "javascript"),
            (Some(&changed), "sql"),
            Options::default(),
        )
        .unwrap()
        .equivalent
    );
    let unsafe_guard = source.replace("stepCount > 5", "stepCount % 0 > 5");
    assert!(
        translator
            .translate(&unsafe_guard, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn ordered_integer_lists_keep_duplicates_and_both_classification_results() {
    let source = "const numbers = [7, -4, 7, 0]; for (const n of numbers) { console.log(n); }";
    let labels = r#"function label(n) {
  if (n % 400 === 0 || (n % 4 === 0 && n % 100 !== 0)) { return "leap"; }
  return "common";
}
console.log(label(2000));
console.log(label(1900));
console.log(label(2004));"#;
    let translator = Translator::new();
    let check = |input: &str, sql: Option<&str>| {
        check_equivalence(
            &translator,
            (input, "javascript"),
            (sql, "sql"),
            Options::default(),
        )
    };
    let list = check(source, None).unwrap();
    assert!(list.equivalent, "{:?}", list.differences);
    let sql = list.translation;
    let changed = sql.replace("(0, 7)", "(0, 8)");
    assert!(!check(source, Some(&changed)).unwrap().equivalent);
    for invalid in [
        sql.replace("ORDER BY ut_index", "ORDER BY ut_value"),
        sql.replace("(2, 7)", "(0, 7)"),
        sql.replace("(0, 7)", "(0, 7.5)"),
        format!("{sql} SELECT 1;"),
    ] {
        assert!(check(source, Some(&invalid)).is_err(), "{invalid}");
    }
    let report = check(labels, None).unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    assert!(report.translation.contains("CASE WHEN"));
    for (from, to) in [("400", "200"), ("common", "unknown"), ("1900", "1904")] {
        let changed = report.translation.replace(from, to);
        assert!(!check(labels, Some(&changed)).unwrap().equivalent);
    }
    for invalid in [
        labels.replace("n % 4 ", "n % 0 "),
        labels.replace("return \"leap\"", "console.log(n); return \"leap\""),
        labels.replace("label(1900)", "label(other)"),
        labels.replace("n % 400", "other % 400"),
    ] {
        assert!(check(&invalid, None).is_err(), "{invalid}");
    }
}

#[test]
fn sqlite_initializes_locals_for_each_integer_call_in_order() {
    let translator = Translator::new();
    let source = "function digits(n, base) {
    let remaining = n;
    let total = 0;
    while (remaining > 0) {
        total += remaining % base;
        remaining = Math.trunc(remaining / base);
    }
    return total;
}
console.log(digits(3854, 16));
console.log(digits(0, 7));
console.log(digits(1234, 10));";
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    for (before, after) in [
        ("remaining = n", "remaining = total"),
        ("remaining = n", "remaining = remaining"),
        ("let total", "const total"),
        ("total = 0", "total = Math.trunc(n / 0)"),
        ("total = 0", "total = n * 9007199254740991"),
    ] {
        assert!(
            translator
                .translate(
                    &source.replace(before, after),
                    "javascript",
                    "sql",
                    Mode::Literal
                )
                .is_err()
        );
    }
}

#[test]
fn sqlite_factor_searches_preserve_loop_bounds_updates_and_short_circuit_guards() {
    let translator = Translator::new();
    let nested = "for (let n = 1; n < 4; n++) {
        for (let d = 1; d <= n; d++) {
            if (n % d === 0) { console.log(d); }
        }
    }";
    let local = "for (let n = 1; n <= 3; n++) {
        let limit = n % 3;
        for (let k = 0; k < limit + 1; k++) { console.log(k); }
    }";
    let consecutive = "let n = 1;
    let sum = 0;
    while (n < 5) { sum += n; n++; }
    while (sum > 8) { console.log(sum); sum--; }";
    let factors = "function count(n) {
        let total = 0;
        let divisor = 2;
        while (n > 1) {
            if (n % divisor === 0) {
                n = Math.trunc(n / divisor);
                divisor--;
                total++;
            }
            divisor++;
        }
        return total;
    }
    for (let i = 2; i < 6; i++) { console.log(count(i)); }";
    let multiples = "function multiples(n) {
        let sum = 0;
        while (n > 0) {
            if (n % 3 === 0 || n % 5 === 0) { sum += n; }
            n--;
        }
        return sum;
    }
    console.log(multiples(15));";
    let skipped = "function test(n) {
        if (n === 0 || (n > 0 && 5 % n === 0)) { return 1; }
        return 0;
    }
    console.log(test(0));
    console.log(test(2));";
    let moving = local.replace("console.log(k);", "if (k > 0) { limit--; } console.log(k);");
    for source in [
        nested,
        local,
        &moving,
        consecutive,
        factors,
        multiples,
        skipped,
    ] {
        let checked = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{:?}", checked.differences);
    }
    for source in [
        nested.replace("console.log(d);", "n++; console.log(d);"),
        moving.replace("limit--", "limit++"),
        consecutive.replace("sum--;", "sum = Math.trunc(sum / 0);"),
        factors.replace("total++;", "console.log(total); total++;"),
        multiples.replace("n % 5", "n % 0"),
        skipped.replace("n === 0 || (n > 0", "n !== 0 || (n === 0"),
    ] {
        assert!(
            translator
                .translate(&source, "javascript", "sql", Mode::Literal)
                .is_err(),
            "{source}"
        );
    }
}

#[test]
fn sqlite_reconstructs_bounded_repetition_in_key_order() {
    let source = r#"function copy(token, amount) {
        let output = '';
        for (let i = 0; i < amount; i++) {
            output += token;
        }
        return output;
    }
    console.log(copy("🍎's", 2));
    console.log(copy("ok", 0));
    console.log(copy("🍎's", 1));"#;
    let translator = Translator::new();
    let check = |source: &str, translation: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (translation, "sql"),
            Options::default(),
        )
    };
    let report = check(source, None).unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    let sql = report.translation;
    assert!(sql.contains("ut_line || ut_text"));
    assert!(sql.contains("🍎''s"));
    assert!(
        !check(source, Some(&sql.replace("ok", "xy")))
            .unwrap()
            .equivalent
    );
    for invalid in [
        sql.replace("ut_line || ut_text", "ut_line || ut_line"),
        sql.replace("ut_left - 1", "ut_left + 1"),
        sql.replace("1, 'ok'", "0, 'ok'"),
        sql.replace("ut_left = 0", "ut_left = 1"),
        sql.replace("ORDER BY ut_key", "ORDER BY ut_line"),
        sql.replace("2, ''", "50000, ''"),
        format!("{sql} SELECT 1;"),
    ] {
        assert_ne!(invalid, sql);
        assert!(translator.to_meta(&invalid, "sql").is_err(), "{invalid}");
    }
    for invalid in [
        source.replace("output += token;", "output += output;"),
        source.replace("output += token;", "console.log(token); output += token;"),
        source.replace("i < amount", "i <= amount"),
        source.replace("ok\", 0", "ok\", 1000000000"),
        source.replace("ok\", 0", "ok\", 4096"),
        source.replace("ok\", 0", "ok\", 1.5"),
    ] {
        assert!(check(&invalid, None).is_err(), "{invalid}");
    }
}

#[test]
fn sqlite_round_trips_straight_line_arithmetic() {
    let source = r#"let x = Math.trunc((0 - 19 - 3) / (2 + 3 * 3));
let y = 0 - 1 - 3 * x;
console.log(x);
console.log(y);"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE ut_run"));
    let invalid = source.replace("2 + 3 * 3", "0");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_round_trips_composed_integer_calls() {
    let source = r#"function half(x) { return Math.trunc(x / 2); }
function twice(x) { return x + x; }
function odd(n) {
  let left = half(n);
  return n - twice(left);
}
for (let i = 0; i < 4; i++) {
  console.log(odd(i));
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("WITH RECURSIVE ut_run"));
    for invalid in [
        source.replace("x + x", "x + n"),
        source.replace("x + x", "twice(x)"),
        source.replace("x + x", "half(x)"),
        source.replace("twice(left)", "twice(left + 1)"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_scopes_counted_loops_inside_helpers() {
    let source = r#"function series(n) {
  let total = 0;
  for (let k = 1; k <= n; k++) {
    total += k;
  }
  return total;
}
for (let i = 0; i < 5; i++) {
  console.log(series(i));
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let early = source.replace("total += k;", "return k;");
    let result = check_equivalence(
        &translator,
        (early.as_str(), "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for invalid in [
        source.replace("total += k;", "while (k < n) { return k; }"),
        source.replace("return total;", "return k;"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_reuses_columns_for_separate_lexical_lifetimes() {
    let translator = Translator::new();
    for source in [
        "let n = 0;
while (n < 2) {
  let slot = n + 4;
  console.log(slot);
  n++;
}
if (n === 2) {
  let slot = n + 6;
  console.log(slot);
}",
        "let total = 0;
for (let i = 0; i < 2; i++) {
  let value = i + 1;
  total += value;
}
for (let i = 0; i < 3; i++) {
  let value = i + 2;
  total += value;
}
console.log(total);",
    ] {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    let outside = "let n = 0;\nif (n === 0) { let slot = 4; }\nconsole.log(slot);";
    assert!(
        check_equivalence(
            &translator,
            (outside, "javascript"),
            (None, "sql"),
            Options::default()
        )
        .is_err()
    );
}

#[test]
fn sqlite_copies_mutated_parameters_for_top_level_calls() {
    let source = r#"function previousTriangle(n) {
  n -= 1;
  let next = n + 1;
  n = Math.trunc(n * next / 2);
  return n;
}
let bound = 10;
console.log(previousTriangle(bound));
console.log(bound);"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let invalid = source.replace("let next = n + 1;", "const next = n; next += 1;");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_keeps_loop_output_text_separate_from_format() {
    let source = r#"let n = 0;
console.log("start");
while (n < 3) {
  n += 1;
  console.log(`it's 100%: ${n} / ${n * n}`);
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("printf('%s%s%s%s', 'it''s 100%: '"));
    for format in ["%d%s", "%s"] {
        let changed = sql.replacen("%s%s", format, 1);
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
    let invalid = source.replace("n * n", "Math.trunc(n / (n - 2))");
    assert!(
        translator
            .translate(&invalid, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_recovers_alternate_branches_inside_loops() {
    let source = r#"let n = 0;
let total = 0;
while (n < 4) {
  if (n < 2) {
    total += n;
  } else if (n > 2) {
    total += 5;
  } else {
    total += 6;
  }
  n += 1;
}
console.log(total);"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let sql = result.translation;
    assert!(sql.contains("ut_tick + 1, 10, NULL"));
    // The actual loop exit is valid SQL for a different program.
    let exit = sql.replacen("1, 10, NULL", "1, 12, NULL", 1);
    assert!(
        translator
            .translate(&exit, "sql", "javascript", Mode::default())
            .unwrap()
            .contains("break;")
    );
    let changed = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&exit), "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(!changed.equivalent);
    for jump in [5, 6, 13, 96] {
        let changed = sql.replacen("1, 10, NULL", &format!("1, {jump}, NULL"), 1);
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_isolates_helper_bindings_from_the_caller() {
    let source = r#"function series(n, base) {
  let total = base;
  for (let i = 0; i < n; i++) {
    total += i;
  }
  return total;
}
let total = 100;
let n = 3;
let utbinding0 = 5;
for (let i = 1; i < 4; i++) {
  console.log(series(i, n) + total + utbinding0);
}"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("utbinding1"));
    let capture = source.replace("total = base;", "total = utbinding0;");
    assert!(
        translator
            .translate(&capture, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_preserves_output_from_direct_helper_initializers() {
    let source = r#"function emit(value) {
  console.log(value);
  let i = value;
  while (i > 0) {
    console.log(i * 2);
    i--;
  }
  return value + 10;
}
for (let value = 0; value < 3; value++) {
  const size = emit(value);
  console.log(size);
}"#;
    let translator = Translator::new();
    let assignment = source.replace(
        "const size = emit(value)",
        "let size = value; size = emit(size)",
    );
    for input in [source, assignment.as_str()] {
        let result = check_equivalence(
            &translator,
            (input, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let call = if input == source {
            "emit(value)"
        } else {
            "emit(size)"
        };
        for expression in [format!("1 + {call}"), format!("value > 0 && {call} > 0")] {
            let nested = input.replace(&format!("= {call}"), &format!("= {expression}"));
            assert!(
                translator
                    .translate(&nested, "javascript", "sql", Mode::default())
                    .is_err()
            );
        }
    }
}

#[test]
fn sqlite_rebuilds_a_private_accumulator_at_each_call_site() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2312.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for update in ["local += saved;", "local = 1;", "console.log(local);"] {
        let changed = source.replace("local += 1;", update);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_specializes_several_pure_arithmetic_helpers_at_their_original_call_sites() {
    let source = "function add(a,b){return a+b;}\nfunction diff(a,b){return a-b;}\nfor(let i=0;i<2;i++){console.log(add(i,3));console.log(diff(i,0-i));}";
    let t = Translator::new();
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for invalid in [
        source.replace("return a+b;", "console.log(a);return a+b;"),
        source.replace("return a+b;", "return a+x;"),
        source.replace("add(i,3)", "add(i, Math.trunc(1 / i))"),
        source.replace("return a+b;", "return add(a,b);"),
    ] {
        assert!(
            t.translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_roundtrips_128_integer_steps_but_rejects_a_129th_step() {
    let source = format!("let x = 1;\n{}console.log(x);", "x = x + 1;\n".repeat(126));
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (&source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("FROM ut_run WHERE ut_pc = 127"));
    let longer = format!("{source}\nconsole.log(x);");
    assert!(
        translator
            .translate(&longer, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn closed_decisions_do_not_need_a_dummy_sqlite_binding() {
    let t = Translator::new();
    for op in ["<", ">"] {
        let source =
            format!(r#"if (1 {op} 2) {{ console.log("yes"); }} else {{ console.log("no"); }}"#);
        let result = check_equivalence(
            &t,
            (&source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(
            result
                .translation
                .contains("ut_run(ut_tick, ut_pc, ut_row) AS")
        );
    }
}

#[test]
fn closed_sqlite_predicates_render_boolean_text_and_preserve_the_expression() {
    let source = r#"
console.log(7 < 9);
console.log(true);
console.log(false);
console.log((4 + 3) >= 8 || !true);
console.log((2 !== 3) && (6 % 4 === 2));
console.log((7 <= 9) === (8 > 9));
"#;
    let result = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(
        result
            .translation
            .contains("SELECT iif((7 < 9), 'true', 'false');")
    );
}

#[test]
fn sqlite_boolean_output_requires_exact_text_branches_and_safe_operands() {
    let translator = Translator::new();
    for projection in [
        "7 < 9",
        "TRUE",
        "iif(7 < 9, 'false', 'true')",
        "iif(NULL = 1, 'true', 'false')",
        "iif(3 % 0 = 0, 'true', 'false')",
        "iif(9007199254740991 + 1 > 0, 'true', 'false')",
        "iif(3, 'true', 'false')",
    ] {
        assert!(
            translator
                .to_meta(&format!("SELECT {projection};"), "sql")
                .is_err(),
            "{projection}"
        );
    }
}
