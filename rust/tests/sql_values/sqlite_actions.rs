use std::collections::BTreeMap;
use universal_translator::{Mode, Options, Translator, check_equivalence};

fn scripts() -> BTreeMap<String, String> {
    serde_json::from_str(include_str!("../fixtures/sqlite-actions.json")).unwrap()
}

#[test]
fn sqlite_actions_agree_with_executed_scripts() {
    let translator = Translator::new();
    for (id, sql) in scripts() {
        let (source_language, extension) = match id.as_str() {
            "objects-and-concurrency/concurrent-computing" | "objects-and-concurrency/sockets" => {
                ("python", "py")
            }
            _ => ("javascript", "js"),
        };
        let path = format!(
            "{}/examples/programs/{id}.{extension}",
            env!("CARGO_MANIFEST_DIR")
        );
        let source = std::fs::read_to_string(path).unwrap();
        let checked = check_equivalence(
            &translator,
            (&source, source_language),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{id} {:?}", checked.differences);
        assert_eq!(checked.translation, sql, "{id}");
    }
}
#[test]
fn sqlite_actions_require_complete_consistent_statements() {
    let translator = Translator::new();
    let scripts = scripts();
    for (id, before, after) in [
        ("objects-and-concurrency/sockets", "1, 3)", "1, 2)"),
        (
            "objects-and-concurrency/concurrent-computing",
            "'multiply'",
            "'divide'",
        ),
        ("ackermann-function", "x + 1 < 4", "x + 1 < 5"),
        ("mutual-recursion", "i + 1 < 20", "i + 1 < 21"),
        ("count-occurrences-of-a-substring", "n + 1", "n + 2"),
        ("palindrome-detection", "'yes'", "'different'"),
        ("real-array", "%.14g", "%.1g"),
        ("real-array", "16.0", "16"),
        ("real-array", "16.0", "15.0"),
        (
            "sieve-of-eratosthenes",
            "printf('%d,', 1)",
            "printf('%d;', 1)",
        ),
        ("bubble-sort", "printf('$[%d]'", "printf('$[%s]'"),
        ("bubble-sort", "json_set(v_numbers", "json_set(v_count"),
        ("stack", "INSERT INTO stack_stack VALUES ( 1 ) ;", ""),
        ("stack", "max ( rowid )", "min ( rowid )"),
        ("stack", "FROM stack_stack )", "FROM stack_other )"),
        (
            "associative-array-creation",
            "key = 'blue'",
            "key = 'absent'",
        ),
        (
            "associative-array-iteration",
            "ORDER BY v_key",
            "ORDER BY value",
        ),
        ("string-comparison", "'😀' <", "'b' <"),
        ("substring", "max ( 0 , 1 ) +", "max ( 0 , 2 ) +"),
        ("library-member-resolution", "65535", "65534"),
        ("string-length", "SAVEPOINT", "SELECT 1;\nSAVEPOINT"),
        (
            "stack",
            "RELEASE ut_script;",
            "RELEASE ut_script;\nSELECT 1;",
        ),
    ] {
        let changed = scripts[id].replacen(before, after, 1);
        assert_ne!(changed, scripts[id]);
        assert!(translator.to_meta(&changed, "sql").is_err(), "{changed}");
    }
}

#[test]
fn sqlite_collection_programs_round_trip() {
    let translator = Translator::new();
    for file in [
        "array-growth.js",
        "empty-array-growth.rs",
        "empty-collections.js",
        "numeric-array-arguments.js",
        "numeric-array-assumed-shape.js",
        "numeric-array-counts.js",
        "numeric-array-lengths.js",
        "record-sorts.rs",
        "record-write.js",
        "stack-in-branch.js",
    ] {
        let path = format!(
            "{}/examples/programs/collections/{file}",
            env!("CARGO_MANIFEST_DIR")
        );
        let source = std::fs::read_to_string(path).unwrap();
        let from = if file.ends_with(".rs") {
            "rust"
        } else {
            "javascript"
        };
        let checked = check_equivalence(
            &translator,
            (&source, from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{file} {:?}", checked.differences);
        if file == "stack-in-branch.js" {
            let skipped = checked.translation.replace("= 0 ;", "= 1 ;");
            assert_ne!(skipped, checked.translation);
            assert!(translator.to_meta(&skipped, "sql").is_err());
        }
        if file == "numeric-array-counts.js" {
            assert!(checked.translation.contains("json_extract"));
            assert!(checked.translation.contains(" * "));
        }
    }
}

#[test]
fn sqlite_text_joins_check_each_binding_in_order() {
    let source =
        r#"const left = "it's"; const right = "😀"; console.log(`${right} || ${left}:${right}`);"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    let sql = result.translation;
    let changed = sql.replace("FROM v_left", "FROM v_missing");
    assert_ne!(changed, sql);
    assert!(translator.to_meta(&changed, "sql").is_err());
}

#[test]
fn sqlite_typed_scalar_operations_recheck_domains_and_repeated_operands() {
    let translator = Translator::new();
    for (language, source, before, after) in [
        (
            "python",
            "x = -7\nprint(x // 2)\nprint(x % 2)\n",
            "/ 2",
            "/ 3",
        ),
        (
            "javascript",
            "const x = true; console.log(x && false);",
            "AND FALSE",
            "AND 0",
        ),
        (
            "javascript",
            "const x = 7.5; console.log(x + 2.5); console.log(x % 2); console.log(x ** 2); console.log(x / 2); console.log(-x); console.log(x > 2);",
            "+ 2.5",
            "+ 2.25",
        ),
        (
            "javascript",
            "const x = 7.5; console.log(x / 2);",
            "/ 2",
            "/ 0",
        ),
        (
            "javascript",
            "const x = 7.5; console.log(x / 2);",
            "7.5",
            "7.5000000000000001",
        ),
        (
            "javascript",
            r#"const x = "007"; console.log(x === "7");"#,
            "= '7'",
            "= 7",
        ),
    ] {
        let checked = check_equivalence(
            &translator,
            (source, language),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{source} {:?}", checked.differences);
        let changed = checked.translation.replacen(before, after, 1);
        assert_ne!(changed, checked.translation);
        assert!(translator.to_meta(&changed, "sql").is_err());
    }
}

#[test]
fn named_powers_recheck_the_exponent_on_sqlite_readback() {
    let translator = Translator::new();
    for (base, exponent) in [(0, 0), (0, 3), (2, 3), (2, -3), (1, 32)] {
        let source = format!(
            "const factor = {base}; const degree = {exponent}; console.log(factor ** degree);"
        );
        let checked = check_equivalence(
            &translator,
            (&source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(checked.equivalent, "{source} {:?}", checked.differences);
        let sql = checked.translation;
        assert!(
            sql.contains("pow ( ( SELECT value FROM v_factor ) , ( SELECT value FROM v_degree )")
        );
        if matches!(exponent, 0 | 32) {
            let invalid = if exponent == 0 { -1 } else { 33 };
            let changed = sql.replace(
                &format!("v_degree AS SELECT {exponent}"),
                &format!("v_degree AS SELECT {invalid}"),
            );
            assert_ne!(changed, sql);
            assert!(translator.to_meta(&changed, "sql").is_err());
        }
    }
}

#[test]
fn array_initializers_capture_indexed_reads() {
    let translator = Translator::new();
    let source = r#"<?php
$xs = [1, 2];
if ($xs[0] === 1) { $xs[0] = 7; }
$ys = $xs;
$xs[0] = 5;
$zs = $ys;
$ys[1] = 3;
echo $zs[1] . "\n";
echo $ys[0] . "\n";"#;
    let checked = check_equivalence(
        &translator,
        (source, "php"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    let sql = checked.translation;
    let smaller = sql.replace("json_array(1, 2)", "json_array(1)");
    assert_ne!(sql, smaller);
    assert!(translator.to_meta(&smaller, "sql").is_err());
}

#[test]
fn array_rebinding_rechecks_bounds_on_the_new_allocation() {
    let translator = Translator::new();
    let source = "let xs = [1, 2];
console.log(xs[1]);
xs = [8, 9, 10];
xs[1] = 7;
console.log(xs[1]);
console.log(xs.length);
xs = [5];
console.log(xs[0]);";
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    let sql = checked.translation;
    let smaller = sql.replace("json_array(8, 9, 10)", "json_array(8)");
    assert_ne!(sql, smaller);
    assert!(translator.to_meta(&smaller, "sql").is_err());
}

#[test]
fn loop_local_arrays_and_read_only_cursor_lookups() {
    let translator = Translator::new();
    let source = "const next = [2, 3, 1];
let cursor = 0;
while (cursor < 3) {
  const seen = [7, 8, 9];
  console.log(seen[cursor]);
  seen[2] = 0;
  cursor = next[cursor];
}";
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    for changed in [
        source.replace("2, 3, 1", "2, 3, 0"),
        source.replace("7, 8, 9", "7, 8"),
        source.replace("seen[2] = 0;", "next[1] = 3;"),
        format!("{source}\nconsole.log(seen[0]);"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn zero_length_filled_arrays_have_no_trailing_element() {
    let translator = Translator::new();
    let source = "const xs = new Array(0).fill(7); console.log(xs.length);";
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    assert!(checked.translation.contains("json_array()"));
    for changed in [
        source.replace("xs.length", "xs[0]"),
        source.replace("(0)", "(-1)"),
        source.replace("(0)", "(1025)"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn budget_recursive_sqlite_rows_by_the_size_of_lookup_tables() {
    let source = "const size = 1;
const table = new Array(size).fill(7);
let n = 0;
let total = 0;
while (n < 6000) {
  total += table[0];
  n++;
}
console.log(total);";
    let translator = Translator::new();
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    let wide = source.replace("size = 1", "size = 1024");
    assert!(
        translator
            .translate(&wide, "javascript", "sql", Mode::Literal)
            .is_ok()
    );
    let long = source.replace("6000", "40000");
    assert!(
        translator
            .translate(&long, "javascript", "sql", Mode::Literal)
            .is_ok()
    );
    for changed in [
        wide.replace("fill(7)", "fill(9007199254740991)")
            .replace("total +=", "total ="),
        source.replace("table[0]", "table[Math.trunc(n / 5999)]"),
        long.replace("size = 1", "size = 1024")
            .replace("fill(7)", "fill(1234)"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn nested_vector_reads_in_indices_and_allocation_sizes() {
    let source = "const order = [1, 0];
const values = [3, 5];
const counts = new Array(order[0] + 1).fill(0);
counts[order[1]] = values[order[order[0]]];
console.log(counts[order[1]]);
console.log(values[order[1] + 1]);";
    let translator = Translator::new();
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    for changed in [
        source.replace("1, 0", "1, 2"),
        source.replace("order[order[0]]", "order[order[0] + 1]"),
        source.replace("order[0] + 1", "order[0] + 1024"),
        source.replace("order[1] + 1", "order[1] - 1"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
    let invalid = checked
        .translation
        .replace("json_array(1, 0)", "json_array(1, 2)");
    assert_ne!(invalid, checked.translation);
    assert!(translator.to_meta(&invalid, "sql").is_err());
}

#[test]
fn advances_a_sqlite_cursor_from_a_bounded_stack_pop() {
    let translator = Translator::new();
    let source = "const stack = [0, 0];
let top = 0;
let cursor = 1;
while (cursor > 0) {
  console.log(cursor);
  if (cursor < 3) {
    stack[top] = cursor + 1;
    top = top + 1;
  }
  cursor = 0;
  if (top > 0) {
    top = top - 1;
    cursor = stack[top];
  }
}";
    let checked = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    for changed in [
        source.replace("top = top - 1;", ""),
        source.replace("top = top + 1;", "top = top + 2;"),
        source.replace("stack[top] =", "stack[0] ="),
        source.replace("top > 0", "top >= 0"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::Literal)
                .is_err()
        );
    }
}

#[test]
fn sqlite_prints_whole_files_using_a_byte_counted_write() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/5191.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("ut_emit ( value )"));
        let changed = checked.translation.replace("ut_emit", "length");
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_reverses_only_a_complete_descending_line_traversal() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../../examples/rosetta/13766.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("ORDER BY i DESC"));
        let changed = checked.translation.replace("DESC", "ASC");
        assert!(
            translator
                .translate(&changed, "sql", "javascript", Mode::default())
                .is_err()
        );
    }
    for changed in [
        source.replace("remaining > 0", "remaining > 1"),
        source.replace("remaining--;", "remaining = remaining - 2;"),
        source.replace("lines[remaining]", "lines[0]"),
    ] {
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}
