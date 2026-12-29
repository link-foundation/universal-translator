//! The equivalence check: a translation does what its source does when both
//! read into the same meta program, comments, imports, blank lines, types
//! and mutability left out. The same cases as js/tests/equivalence.test.js.

use std::fs;
use std::path::Path;
use universal_translator::meta::notation::format_meta;
use universal_translator::{
    Difference, Mode, Options, Translator, check_binary_equivalence, check_equivalence, effect_of,
    translate,
};

const SUM: &str = "let total = 0;
for (let i = 1; i <= 3; i++) {
  total = total + i;
}
console.log(total);
";

fn check(translation: Option<&str>, to: &str) -> universal_translator::Equivalence {
    check_equivalence(
        &Translator::new(),
        (SUM, "javascript"),
        (translation, to),
        Options::default(),
    )
    .expect("both texts read")
}

#[test]
fn reads_back_webassembly_array_arguments_with_their_element_types() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/sum-of-squares/sum-of-squares.js");
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "wat"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("(param $values i64)"));
    assert!(result.translation.contains("f64.load"));
    let incompatible = "function first(items) { return items[0]; } const ints = [1, 2]; console.log(first(ints)); const reals = [1.5, 2.5]; console.log(first(reals));";
    let error = translator
        .translate_with(incompatible, "javascript", "wat", Options::default())
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("argument 1 of \"first\" as array")
    );
}

#[test]
fn preserves_evaluation_of_the_fill_expression_for_an_empty_array() {
    let translator = Translator::new();
    let source = "function fill() { console.log(7); return 1; } const xs = Array(0).fill(fill()); console.log(xs.length);";
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "wat"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let dropped_effect = source.replace("Array(0).fill(fill())", "[]");
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&dropped_effect), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(!result.equivalent);
}

#[test]
fn reads_back_the_generated_carrier_of_a_thrown_text_literal() {
    let translator = Translator::new();
    let source = ("int main() { throw \"failure\"; }", "cpp");
    for to in ["javascript", "python"] {
        let result =
            check_equivalence(&translator, source, (None, to), Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let different_tag = result.translation.replace("\"text\"", "\"integer\"");
        let different = check_equivalence(
            &translator,
            source,
            (Some(&different_tag), to),
            Options::default(),
        )
        .unwrap();
        assert!(!different.equivalent);
    }
}

#[test]
fn compares_binary_inputs_with_their_own_decoded_programs() {
    use std::sync::Arc;
    use std::sync::atomic::{AtomicUsize, Ordering};
    let seen = Arc::new(AtomicUsize::new(0));
    let count = seen.clone();
    let translator = Translator::new().with_trace(move |stage, _| {
        if stage == "lifted" {
            count.fetch_add(1, Ordering::Relaxed);
        }
    });
    let wat = translate(SUM, "javascript", "wat", Mode::Literal).unwrap();
    let checked = check_equivalence(
        &translator,
        (&wat, "wat"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent);
    assert_eq!(seen.swap(0, Ordering::Relaxed), 1, "wat");
    let fixtures: [(&[u8], &str); 2] = [
        (
            include_bytes!("../../examples/programs/binary/wasm-stack.wasm"),
            "wasm",
        ),
        (
            include_bytes!("../../examples/programs/binary/StackArithmetic.class"),
            "jvm-class",
        ),
    ];
    for (source, from) in fixtures {
        let translated = check_binary_equivalence(
            &translator,
            (source, from),
            (None, "javascript"),
            Options::default(),
        )
        .expect("read both programs");
        assert!(
            translated.equivalent,
            "{from}: {:?}",
            translated.differences
        );
        assert_eq!(seen.swap(0, Ordering::Relaxed), 1, "{from}");
        let changed = check_binary_equivalence(
            &translator,
            (source, from),
            (Some("console.log(0);"), "javascript"),
            Options::default(),
        )
        .expect("read both programs");
        assert!(!changed.equivalent, "{from}");
        assert_eq!(seen.swap(0, Ordering::Relaxed), 1, "{from}");
    }
}

#[test]
fn holds_for_what_the_translator_writes() {
    let result = check(None, "python");
    assert!(result.equivalent);
    assert!(result.differences.is_empty());
    assert!(result.translation.contains("range(1, 4)"));
    assert_eq!(result.meta_lines, 23);
}

#[test]
fn leaves_out_comments_blank_lines_and_the_spelling_of_an_update() {
    let python = "# sum\ntotal = 0\n\nfor i in range(1, 4):\n    total += i  # add\nprint(total)\n";
    assert!(check(Some(python), "python").equivalent);
}

#[test]
fn leaves_out_types_and_mutability() {
    let rust = "fn main() {\n    let mut total: i64 = 0;\n    for i in 1..=3 {\n        total += i;\n    }\n    println!(\"{}\", total);\n}\n";
    assert!(check(Some(rust), "rust").equivalent);
}

#[test]
fn finds_a_bound_that_is_one_off() {
    let result = check(
        Some("total = 0\nfor i in range(1, 3):\n    total += i\nprint(total)\n"),
        "python",
    );
    assert!(!result.equivalent);
    assert_eq!(
        result.differences,
        vec![Difference {
            line: 10,
            source: "number 4".into(),
            target: "number 3".into(),
        }]
    );
}

#[test]
fn finds_another_operator() {
    let result = check(
        Some("total = 0\nfor i in range(1, 4):\n    total = total * i\nprint(total)\n"),
        "python",
    );
    let pairs: Vec<(&str, &str)> = result
        .differences
        .iter()
        .map(|it| (it.source.as_str(), it.target.as_str()))
        .collect();
    assert_eq!(pairs, vec![("binary add", "binary multiply")]);
}

#[test]
fn keeps_what_a_program_does_in_the_meta_program() {
    let program = Translator::new()
        .to_meta(
            "// note\nlet x: number = 1;\n\nconsole.log(x);\n",
            "typescript",
        )
        .expect("reads");
    let effect = format_meta(&effect_of(&program));
    for left in ["note", "type", "mutable", "blank", "comments"] {
        assert!(!effect.contains(left), "{left} in {effect}");
    }
    assert!(effect.contains("declaration x"), "{effect}");
}

fn example_programs() -> Vec<std::path::PathBuf> {
    let directory = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs");
    let mut files: Vec<_> = fs::read_dir(&directory)
        .expect("examples")
        .filter_map(|entry| entry.ok().map(|entry| entry.path()))
        .filter(|path| path.extension().is_some_and(|it| it == "js"))
        .collect();
    files.sort();
    files
}

#[test]
fn holds_for_the_example_programs() {
    let files = example_programs();
    let translator = Translator::new();
    for to in ["python", "rust", "wat"] {
        for file in &files {
            let source = fs::read_to_string(file).expect("program");
            // A pair the support declarations decline is refused, not written.
            if !translator
                .unsupported_concepts(&source, "javascript", to, Options::default())
                .unwrap()
                .is_empty()
            {
                let error = translator
                    .translate(&source, "javascript", to, Mode::default())
                    .expect_err("declined");
                assert!(
                    error
                        .to_string()
                        .contains(&format!("{to} does not support")),
                    "{error}"
                );
                continue;
            }
            let result = check_equivalence(
                &translator,
                (&source, "javascript"),
                (None, to),
                Options::default(),
            )
            .expect("both texts read");
            assert_eq!(result.differences, vec![], "{} -> {to}", file.display());
        }
    }
}

/// The language id and file extension of every committed translation, as
/// examples/programs/native-programs.mjs lists them (`  python: '.py',`).
fn committed_extensions(root: &Path) -> Vec<(String, String)> {
    let script = fs::read_to_string(root.join("examples/programs/native-programs.mjs")).unwrap();
    let start = script.find("export const extensions = {").unwrap();
    let end = start + script[start..].find("};").unwrap();
    script[start..end]
        .lines()
        .filter_map(|line| {
            let (id, extension) = line.trim().trim_end_matches(',').split_once(": '")?;
            Some((id.to_owned(), extension.trim_end_matches('\'').to_owned()))
        })
        .collect()
}

#[test]
fn holds_for_every_committed_translation_of_two_tasks() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR"));
    let extensions = committed_extensions(root);
    assert!(extensions.len() > 30, "{extensions:?}");
    let translator = Translator::new();
    for task in ["factorial", "greatest-common-divisor"] {
        let programs = root.join("examples/programs");
        let source = fs::read_to_string(programs.join(format!("{task}.js"))).unwrap();
        for (to, extension) in &extensions {
            let file = programs.join(format!("translated/{task}/{task}{extension}"));
            let translation = fs::read_to_string(&file).unwrap();
            let result = check_equivalence(
                &translator,
                (&source, "javascript"),
                (Some(&translation), to),
                Options::default(),
            )
            .unwrap_or_else(|error| panic!("{}: {error}", file.display()));
            assert_eq!(result.differences, vec![], "{}", file.display());
        }
    }
}

/// JavaScript -> Rust -> JavaScript: the Rosetta tasks keep what they do,
/// and writing the read-back JavaScript in Rust again gives the same Rust.
#[test]
fn keeps_the_example_programs_through_a_round_trip_in_rust() {
    let translator = Translator::new();
    let write = |text: &str, from: &str, to: &str| {
        translate(text, from, to, Mode::default()).unwrap_or_else(|error| panic!("{error}"))
    };
    for file in example_programs() {
        let source = fs::read_to_string(&file).expect("program");
        if !translator
            .unsupported_concepts(&source, "javascript", "rust", Options::default())
            .unwrap()
            .is_empty()
        {
            // Declined by the support declarations: refused, not written.
            assert!(translate(&source, "javascript", "rust", Mode::default()).is_err());
            continue;
        }
        let rust = write(&source, "javascript", "rust");
        let back = write(&rust, "rust", "javascript");
        let result = check_equivalence(
            &translator,
            (&source, "javascript"),
            (Some(&back), "javascript"),
            Options::default(),
        )
        .expect("both texts read");
        assert_eq!(result.differences, vec![], "{}", file.display());
        assert_eq!(
            write(&back, "javascript", "rust"),
            rust,
            "{}",
            file.display()
        );
    }
}

#[test]
fn keeps_implicit_bindings_visible_outside_their_initializing_branches() {
    let source = "def pick(index):
    if index == 1:
        first = 21
    if index == 2:
        first = 17
    return first
print(pick(1))
print(pick(2))
";
    let translator = Translator::new();
    for to in ["javascript", "typescript"] {
        let report = check_equivalence(
            &translator,
            (source, "python"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{:?}", report.differences);
        assert_eq!(report.translation.matches("var first =").count(), 2);
    }
    let lexical = "if (true) { const local = 1; } console.log(local);";
    assert!(
        translate(lexical, "javascript", "typescript", Mode::default())
            .unwrap()
            .contains("const local =")
    );
}

#[test]
fn declares_reused_implicit_locals_in_sibling_loops_without_shadowing_the_accumulator() {
    let python = "total = 0
while total < 2:
    scratch = total + 1
    total = scratch
while total < 5:
    scratch = total + 1
    total = scratch
print(total)
";
    let result = translate(python, "python", "javascript", Mode::default()).unwrap();
    assert_eq!(
        result.matches("const scratch =").count() + result.matches("let scratch =").count(),
        2
    );
    assert_eq!(result.matches("let total =").count(), 1);
}

#[test]
fn compares_short_circuit_chains_in_evaluation_order_across_machine_branches() {
    let translator = Translator::new();
    for (op, other) in [("||", "&&"), ("&&", "||")] {
        let source =
            format!("let x = 1; if (x === 1 {op} x === 2 {op} x === 3) {{ console.log(x); }}");
        let compare = |text: Option<&str>, to: &str| {
            check_equivalence(
                &translator,
                (&source, "javascript"),
                (text, to),
                Options::default(),
            )
            .unwrap()
            .equivalent
        };
        assert!(compare(None, "wat"));
        assert!(compare(
            Some(&source.replace("x === 2", "(x === 2").replace("3)", "3))")),
            "javascript"
        ));
        assert!(!compare(
            Some(&source.replace(&format!("1 {op} x === 2"), &format!("2 {op} x === 1"))),
            "javascript"
        ));
        assert!(!compare(Some(&source.replacen(op, other, 1)), "javascript"));
    }
}

#[test]
fn cli_outputs_only_a_complete_checked_translation() {
    use std::io::Write;
    use std::process::{Command, Stdio};
    let checked = |source: &str, flags: &[&str]| {
        let mut child = Command::new(env!("CARGO_BIN_EXE_universal-translator"))
            .args([
                "translate",
                "javascript",
                "python",
                "-",
                "--mode",
                "literal",
                "--check-equivalence",
            ])
            .args(flags)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(source.as_bytes())
            .unwrap();
        child.wait_with_output().unwrap()
    };
    let output = checked(SUM, &[]);
    assert!(output.status.success(), "{:?}", output.stderr);
    assert_eq!(
        String::from_utf8(output.stdout).unwrap(),
        translate(SUM, "javascript", "python", Mode::Literal).unwrap()
    );
    for result in [
        checked("", &["--fragment"]),
        checked("", &["--candidates"]),
        checked(&format!("{SUM}const broken = ;"), &[]),
    ] {
        assert!(!result.status.success());
        assert!(result.stdout.is_empty());
    }
}

#[test]
fn materializes_pairs_of_draws_and_checks_the_complete_sqlite_recurrence() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/quarter-square/product.js");
    let other = source
        .replace("511", "21")
        .replace("256", "11")
        .replace("trial < 10", "trial < 3")
        .replace("quarters", "values")
        .replace("fill(0)", "fill(7)")
        .replace("+ index - 1", "+ index - 4");
    let check = |input: &str, written: Option<&str>| {
        check_equivalence(
            &translator,
            (input, "javascript"),
            (written, "sql"),
            Options::default(),
        )
        .unwrap()
    };
    for program in [source, &other] {
        let result = check(program, None);
        assert!(result.equivalent, "{:?}", result.differences);
        let sql = result.translation;
        assert!(sql.contains(" AS MATERIALIZED"));
        assert_eq!(sql.matches("ut_random_below").count(), 2);
        let changed = sql.replace("ut_index + 2 - ", "ut_index + 2 - 9");
        assert!(!check(program, Some(&changed)).equivalent);
        for broken in [
            sql.replace(" AS MATERIALIZED", " AS"),
            sql.replace("a.ut_serial + 1", "a.ut_serial + 2"),
            sql.replace("abs(", "round("),
            sql.replace("ORDER BY a.ut_serial", "ORDER BY b.ut_draw"),
            sql.replace("ut_random_below(", "ut_random_below(1 + "),
        ] {
            assert!(translator.to_meta(&broken, "sql").is_err());
        }
    }
    let alternate = include_str!("../../examples/rosetta/quarter-square/product.sql");
    assert!(check(source, Some(alternate)).equivalent);
    for broken in [
        source.replace("511", "510"),
        source.replace("index < 511", "index < 510"),
        source.replace("trial < 10", "trial < 0"),
        source.replace("trial < 10", "trial < 999999"),
        source.replace("index - 2", "index - 3"),
        source.replace("gap < 0", "gap > 0"),
        source.replace("return table", "console.log(gap); return table"),
        source.replace(
            "const direct = left * right",
            "const direct = right * right",
        ),
        source.replacen("256", "255", 1),
    ] {
        assert!(
            translator
                .translate(&broken, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn integer_predicates_compare_as_booleans_only_for_zero_tests() {
    let translator = Translator::new();
    let predicate = "function flag(n) { if (n < 3) { return 0; } return 1; }\n";
    let source = format!("{predicate}if (flag(1) === 0) {{ console.log(7); }}\n");
    let compare = |source: &str, to: &str, output: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (output, to),
            Options::default(),
        )
        .unwrap()
        .equivalent
    };
    for to in [
        "perl", "bash", "wat", "arm64", "jvm", "cil", "llvm", "gas", "nasm",
    ] {
        assert!(compare(&source, to, None), "{to}");
        let opposite = translate(
            &source.replace("===", "!=="),
            "javascript",
            to,
            Mode::default(),
        )
        .unwrap();
        assert!(!compare(&source, to, Some(&opposite)), "{to}");
    }
    let changed = translate(
        &source.replace("return 0", "return 1"),
        "javascript",
        "perl",
        Mode::default(),
    )
    .unwrap();
    assert!(!compare(&source, "perl", Some(&changed)));
    let number = format!("{predicate}console.log(flag(1));\n");
    assert!(compare(&number, "wat", None));
    let changed = translate(
        &number.replace("flag(1)", "flag(1) + 1"),
        "javascript",
        "perl",
        Mode::default(),
    )
    .unwrap();
    assert!(!compare(&number, "perl", Some(&changed)));
}

#[test]
fn cli_keeps_checked_batches_in_order_across_a_read_failure() {
    check_batch_order("translate-checked-batch", Mode::Literal);
}

#[test]
fn cli_keeps_strict_batches_in_order_across_a_read_failure() {
    check_batch_order("translate-batch", Mode::default());
}

fn check_batch_order(command: &str, mode: Mode) {
    use serde_json::{Value, json};
    use std::io::Write;
    use std::process::{Command, Stdio};
    let checked = |tasks: Value| {
        let mut child = Command::new(env!("CARGO_BIN_EXE_universal-translator"))
            .args([command, "-"])
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        child
            .stdin
            .take()
            .unwrap()
            .write_all(tasks.to_string().as_bytes())
            .unwrap();
        child.wait_with_output().unwrap()
    };
    let task = json!({"from": "javascript", "to": "python", "source": SUM});
    let reverse = json!({"from": "python", "to": "javascript", "source": "print(3)\n"});
    let mut broken = task.clone();
    broken["source"] = json!("const x = ;");
    let output = checked(json!([task, broken, reverse]));
    assert!(output.status.success(), "{:?}", output.stderr);
    let rows: Vec<Value> = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(rows.len(), 3);
    for (index, source, from, to) in [
        (0, SUM, "javascript", "python"),
        (2, "print(3)\n", "python", "javascript"),
    ] {
        assert_eq!(
            rows[index],
            json!({"translation": translate(source, from, to, mode).unwrap()})
        );
    }
    assert!(rows[1]["error"].is_string());
    assert!(rows[1].get("translation").is_none());
    for input in [
        task.clone(),
        json!([task, {"to": "python"}]),
        json!([[SUM, "javascript", "python"]]),
        json!([{"from": "go", "to": "python", "source": 1}]),
    ] {
        let bad = checked(input);
        assert!(!bad.status.success());
        assert!(bad.stdout.is_empty());
    }
}

#[test]
fn rust_scalar_literals_keep_their_value_after_character_casts() {
    let translator = Translator::new();
    let source = r#"fn main(){println!("{}", 'π');}"#;
    for (translation, expected) in [
        (r#"print("π")"#, true),
        (r#"print("p")"#, false),
        ("print(960)", false),
    ] {
        let result = check_equivalence(
            &translator,
            (source, "rust"),
            (Some(translation), "python"),
            Options::default(),
        )
        .unwrap();
        assert_eq!(result.equivalent, expected, "{translation}");
    }
    let cast = r#"fn main(){println!("{}", 'π' as i64);}"#;
    assert_eq!(
        translator
            .translate(cast, "rust", "python", Mode::default())
            .unwrap(),
        "print(960)\n"
    );
}
