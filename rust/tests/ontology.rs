//! The ontology of the meta language and the declared support of the
//! targets, as the translator applies them. The same cases as
//! js/tests/ontology.test.js.

use std::fs;
use std::path::Path;

use universal_translator::meta::Value;
use universal_translator::meta::ontology::{
    COMMON_LIBRARY_ROUTE, Route, ontology, terms_of, unsupported_concepts, unsupported_reason,
    validate_support,
};
use universal_translator::translator::{languages, meaning_difference, support_groups};
use universal_translator::{Mode, Options, Translator, check_equivalence};

fn example(task: &str) -> String {
    let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("examples/programs/{task}.js"));
    fs::read_to_string(&path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

#[test]
fn preserves_literal_writes_to_stdout_and_stderr_independently() {
    let translator = Translator::new();
    let source = r#"
console.log("out");
console.error("error");
process.stderr.write("café {raw}");
"#;
    let terms = terms_of(&translator.to_meta(source, "javascript").unwrap());
    for term in [
        "Print",
        "PrintError",
        "library-print-line",
        "library-print-error-line",
        "library-print-error",
    ] {
        assert!(terms.contains(term), "{term}");
    }
    let controlled = universal_translator::natural::natural_language_ids();
    for target in ["python", "rust", "java", "csharp", "dart", "wat", "jvm"]
        .into_iter()
        .chain(controlled)
    {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{target}: {:?}", result.differences);
    }
    let wrong_stream = source.replace("console.error", "console.log");
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (Some(&wrong_stream), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(!result.equivalent);
}

#[test]
fn ignores_stderr_names_bound_to_local_parameters() {
    let translator = Translator::new();
    for (root, call) in [
        ("console", "console.error"),
        ("process", "process.stderr.write"),
    ] {
        let source = format!("function write({root}) {{ {call}(\"custom\"); }}");
        let meta = translator.to_meta(&source, "javascript").unwrap();
        assert!(!terms_of(&meta).contains("PrintError"), "{call}");
    }
}

#[test]
fn preserves_explicit_python_print_destinations() {
    let translator = Translator::new();
    let source = r#"import sys
print("error", file=sys.stderr)
print("café", "{raw}", sep=": ", end="", file=sys.stderr)
print("out", file=sys.stdout)
print("default", file=None)
"#;
    let translation = r#"console.error("error");
process.stderr.write("café: {raw}");
console.log("out");
console.log("default");
"#;
    let result = check_equivalence(
        &translator,
        (source, "python"),
        (Some(translation), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    for program in [
        "print(\"elsewhere\", file=handle)\n",
        "import sys\ndef f(sys):\n  print(\"custom\", file=sys.stderr)\n",
    ] {
        let terms = terms_of(&translator.to_meta(program, "python").unwrap());
        assert!(!terms.contains("Print"), "{program}");
        assert!(!terms.contains("PrintError"), "{program}");
    }
}

#[test]
fn preserves_standard_error_through_dialect_specific_destinations() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let mixed = r#"process.stdout.write("out");
console.error("err");
process.stderr.write("café 'raw'%\\n");"#;
    for language in ["ada", "bash", "matlab"] {
        let source = task["sources"][language].as_str().unwrap();
        for (input, output) in [
            ((source, language), (task["source"].as_str(), "javascript")),
            ((mixed, "javascript"), (None, language)),
        ] {
            let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
            assert!(result.equivalent, "{language}: {:?}", result.differences);
        }
    }
    for (language, input) in [
        ("bash", "printf '%s' \"$value\" >&2\n"),
        (
            "bash",
            "printf() { echo different; }\nprintf '%s' 'literal' >&2\n",
        ),
        ("matlab", "fprintf(2, '%d', 'text');\n"),
    ] {
        let error = translator.to_meta(input, language).unwrap_err();
        assert!(error.to_string().contains("standard error"), "{error}");
    }
}

#[test]
fn preserves_pascal_and_fortran_diagnostic_text_streams() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    for (language, mixed) in [
        (
            "fortran",
            "let ut_error_unit = 7;\nconsole.log(\"out\");\nprocess.stderr.write(\"café {raw}\");",
        ),
        (
            "pascal",
            "console.log(\"out\");\nprocess.stderr.write(\"café {raw}\\r\\n\\0\");",
        ),
    ] {
        let source = task["sources"][language].as_str().unwrap();
        for (input, output) in [
            ((source, language), (task["source"].as_str(), "javascript")),
            ((mixed, "javascript"), (None, language)),
        ] {
            let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
            assert!(result.equivalent, "{language}: {:?}", result.differences);
        }
    }
    let unsupported = task["sources"]["fortran"]
        .as_str()
        .unwrap()
        .replace("(A)", "(I0)");
    let error = translator.to_meta(&unsupported, "fortran").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("standard error requires the (A) text format"),
        "{error}"
    );
}

#[test]
fn preserves_literal_standard_error_in_lean_zig_and_cil() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let mixed = "console.log(\"out\");\nconsole.error(\"err\");\nprocess.stderr.write(\"café {raw} 😃\\0\");\n";
    for language in ["lean", "zig", "cil"] {
        let source = task["sources"][language].as_str().unwrap();
        for (input, output) in [
            ((source, language), (task["source"].as_str(), "javascript")),
            ((mixed, "javascript"), (None, language)),
        ] {
            let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
            assert!(result.equivalent, "{language}: {:?}", result.differences);
        }
    }
    for (language, original, replacement, expected) in [
        (
            "zig",
            "Goodbye, World!",
            "{d}",
            "standard error requires a literal text format",
        ),
        ("cil", "get_Error", "get_Out", "unknown instruction"),
    ] {
        let source = task["sources"][language]
            .as_str()
            .unwrap()
            .replace(original, replacement);
        let error = translator.to_meta(&source, language).unwrap_err();
        assert!(error.to_string().contains(expected), "{error}");
    }
}

#[test]
fn preserves_standard_error_through_the_rocq_host_runtime() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let source = task["sources"]["rocq"].as_str().unwrap();
    let mixed = r#"function report() { console.error("error"); }
process.stdout.write("out");
report();
process.stderr.write("café {raw} 😃\0");
console.log("tail");"#;
    for (input, output) in [
        ((source, "rocq"), (task["source"].as_str(), "javascript")),
        ((mixed, "javascript"), (None, "rocq")),
    ] {
        let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    let without_library = source.replace("Load common_library_io.\n", "");
    let error = translator.to_meta(&without_library, "rocq").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("standard error requires Load common_library_io"),
        "{error}"
    );
}

#[test]
fn preserves_literal_standard_error_through_opengml_console_file_handles() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let source = task["sources"]["gml"].as_str().unwrap();
    let mixed = r#"process.stdout.write("out");
console.error("error");
process.stderr.write("café 'quoted' \"text\" \\n");
console.log("tail");"#;
    for (input, output) in [
        ((source, "gml"), (task["source"].as_str(), "javascript")),
        ((mixed, "javascript"), (None, "gml")),
    ] {
        let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    let changed_handle = source.replace("file_text_close(err)", "file_text_close(other)");
    let parsed = translator.to_meta(&changed_handle, "gml").unwrap();
    assert!(!terms_of(&parsed).contains("PrintError"));
}

#[test]
fn preserves_literal_standard_error_scoped_by_sqlite_output_directives() {
    let translator = Translator::new();
    let source = r#"SELECT 'out';
.output stderr
SELECT 'error'; SELECT 'again';
.separator "|" ""
SELECT 'café ''quoted''';
.output stdout
SELECT 'tail';"#;
    let reference = r#"console.log("out");
console.error("error");
console.error("again");
process.stderr.write("café 'quoted'");
process.stdout.write("tail");"#;
    for (input, output) in [
        ((source, "sql"), (Some(reference), "javascript")),
        ((reference, "javascript"), (None, "sql")),
    ] {
        let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    for unsupported in [
        ".output log.txt\nSELECT 'error';",
        ".output stderr\nSELECT 'error'\n.output stdout",
        ".output stderr\nSELECT * FROM named_table;",
        ".output stderr\nSELECT 1;",
    ] {
        let error = translator.to_meta(unsupported, "sql").unwrap_err();
        assert!(error.to_string().contains("SQL"), "{error}");
    }
}

#[test]
fn preserves_literal_standard_error_in_perl_r_and_swift() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    for language in ["perl", "r", "swift"] {
        let fragment = if language == "r" {
            "café {raw} 😃"
        } else {
            "café {raw} 😃\\0"
        };
        let mixed = format!(
            "console.log(\"out\");\nconsole.error(\"err\");\nprocess.stderr.write(\"{fragment}\");\n"
        );
        let source = task["sources"][language].as_str().unwrap();
        for (input, output) in [
            ((source, language), (task["source"].as_str(), "javascript")),
            ((mixed.as_str(), "javascript"), (None, language)),
        ] {
            let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
            assert!(result.equivalent, "{language}: {:?}", result.differences);
        }
    }
    let r_file = translator
        .to_meta("cat(\"file body\", file = dest)\n", "r")
        .unwrap();
    assert!(!terms_of(&r_file).contains("Print"));
    assert!(!terms_of(&r_file).contains("PrintError"));
    let error = translator
        .to_meta("CORE::print STDERR CORE::pack(\"H*\", \"ff\");\n", "perl")
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("standard error requires literal UTF-8"),
        "{error}"
    );
}

#[test]
fn preserves_literal_standard_error_through_native_stream_arguments() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1623.json")).unwrap();
    let mixed = "console.log(\"out\");\nprocess.stderr.write(\"café {raw}\");\n";
    for language in ["c", "cpp", "go", "julia", "lua", "objc", "php", "ruby"] {
        let source = task["sources"][language].as_str().unwrap();
        for (input, output) in [
            ((source, language), (task["source"].as_str(), "javascript")),
            ((mixed, "javascript"), (None, language)),
        ] {
            let result = check_equivalence(&translator, input, output, Options::default()).unwrap();
            assert!(result.equivalent, "{language}: {:?}", result.differences);
        }
    }
    let stdout = task["sources"]["c"]
        .as_str()
        .unwrap()
        .replace("stderr", "stdout");
    let meta = translator.to_meta(&stdout, "c").unwrap();
    assert!(!terms_of(&meta).contains("PrintError"));
}

#[test]
fn distinguishes_kotlin_and_dart_writes_from_line_output() {
    let translator = Translator::new();
    let expected = "process.stdout.write(\"*\");\nconsole.log(\"\");\n";
    for (language, source) in [
        ("kotlin", "fun main() {\n  print(\"*\")\n  println()\n}\n"),
        (
            "dart",
            "import \"dart:io\";\nvoid main() {\n  stdout.write(\"*\");\n  stdout.writeln();\n}\n",
        ),
    ] {
        let result = check_equivalence(
            &translator,
            (source, language),
            (Some(expected), "javascript"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{language}: {:?}", result.differences);
    }
}

#[test]
fn reads_nested_zig_ranges_with_an_exclusive_upper_bound() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/loops-for/triangle.zig");
    let expected = r#"
for (let length = 1; length < 6; length++) {
    for (let zigUnused0 = 0; zigUnused0 < length; zigUnused0++) {
        process.stdout.write("*");
    }
    console.log("");
}
"#;
    let result = check_equivalence(
        &translator,
        (source, "zig"),
        (Some(expected), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);

    for bounds in ["6..1", "0..limit", "1..length"] {
        let source = format!("for (0..5) |length| {{ for ({bounds}) |_| {{}} }}");
        let error = translator
            .translate(&source, "zig", "javascript", Mode::Literal)
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Zig for requires an ordered portable integer range"),
            "{error}"
        );
    }

    let collision = r#"const zig_unused0: i64 = 3;
for (0..2) |_| { out.print("{d}\n", .{zig_unused0}) catch {}; }"#;
    let output = translator
        .translate(collision, "zig", "javascript", Mode::Literal)
        .unwrap();
    assert!(output.contains("for (let zigUnused1 = 0; zigUnused1 < 2; zigUnused1++)"));
}

#[test]
fn preserves_both_gamemaker_remainder_spellings_at_native_precedence() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/gml-remainder.gml");
    let expected = r#"
console.log(3 + -8 % (3 * 2));
console.log(3 + -8 % (3 * 2));
console.log(3 + (-8 % 3) * 2);"#;
    let result = check_equivalence(
        &translator,
        (source, "gml"),
        (Some(expected), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let round_trip = check_equivalence(
        &translator,
        (expected, "javascript"),
        (None, "gml"),
        Options::default(),
    )
    .unwrap();
    assert!(round_trip.equivalent, "{:?}", round_trip.differences);
}

#[test]
fn avoids_the_opengml_choose_builtin_for_user_functions() {
    let source = "function choose(n, k) { return n + k; }\nconsole.log(choose(4, 2));\n";
    let written = Translator::new()
        .translate(source, "javascript", "gml", Mode::default())
        .unwrap();
    assert!(written.contains("function choose_(n, k)"));
    assert!(written.contains("show_debug_message(choose_(4, 2));"));
}

#[test]
fn writes_gamemaker_templates_as_opengml_string_expressions() {
    let translator = Translator::new();
    let source = "const first = 12;\nconst second = 45;\nconsole.log(`${first} ${second}`);\n";
    let written = translator
        .translate(source, "javascript", "gml", Mode::default())
        .unwrap();
    let line = r#"string(first) + " " + string(second)"#;
    assert!(written.contains(line));
    let existing = written.replace(line, r#"$"{first} {second}""#);
    let read = |s: &str| {
        translator
            .translate(s, "gml", "javascript", Mode::default())
            .unwrap()
    };
    assert_eq!(read(&existing), read(&written));
}

#[test]
fn keeps_literal_separators_between_gamemaker_integer_writes() {
    let translator = Translator::new();
    let page: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1180.json")).unwrap();
    let result = universal_translator::check_equivalence(
        &translator,
        (page["source"].as_str().unwrap(), "javascript"),
        (None, "gml"),
        universal_translator::Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains(r#"ut_print_integer(", ");"#));
}

#[test]
fn preserves_the_numeric_file_status_without_a_gamemaker_newline() {
    let translator = Translator::new();
    let status = "process.stdout.write(String(0));";
    let gml = translator
        .translate(status, "javascript", "gml", Mode::default())
        .unwrap();
    assert!(gml.contains("ut_print_integer(0);"));
    let recovered = translator
        .translate(&gml, "gml", "javascript", Mode::default())
        .unwrap();
    assert_eq!(recovered.trim(), status);
}

#[test]
fn round_trips_bounded_gamemaker_loops_that_build_a_line() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/loops-for/triangle.gml");
    let canonical = r#"
for (let width = 1; width < 6; width++) {
    for (let column = 0; column < width; column++) {
        process.stdout.write("*");
    }
    console.log("");
}
"#;
    for (input, from, expected, to) in [
        (source, "gml", Some(canonical), "javascript"),
        (canonical, "javascript", None, "gml"),
    ] {
        let result = check_equivalence(
            &translator,
            (input, from),
            (expected, to),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
    }
    let collision = format!("const utLine0 = \"keep\";\n{canonical}\nconsole.log(utLine0);");
    let output = translator
        .translate(&collision, "javascript", "gml", Mode::Literal)
        .unwrap();
    assert!(output.contains("var utLine1 = \"\";"));
    let reused = format!("{source}\nshow_debug_message(row);");
    let output = translator
        .translate(&reused, "gml", "javascript", Mode::Literal)
        .unwrap();
    assert!(output.contains("console.log(row);"));
    for input in [
        canonical.replace("width < 6", "width < 9007199254740991"),
        canonical.replace("write(\"*\")", "write(compute())"),
        canonical.replace("console.log(\"\");", ""),
    ] {
        let error = translator
            .translate(&input, "javascript", "gml", Mode::Literal)
            .unwrap_err();
        assert!(error.to_string().contains("writes whole lines only"));
    }
}

#[test]
fn preserves_gamemaker_stdout_fragments_and_leaves_other_file_writes_intact() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/hello-no-newline/greeting.gml");
    let canonical = r#"process.stdout.write("Goodbye, World!");"#;
    let mixed = r#"process.stdout.write("café"); console.log("😀"); process.stdout.write("end");"#;
    for (input, from, translation, to) in [
        (source, "gml", Some(canonical), "javascript"),
        (mixed, "javascript", None, "gml"),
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
    for other in [
        source.replace("/dev/stdout", "other.txt"),
        source.replace(
            "file_text_write_string(destination",
            "file_text_write_string(other",
        ),
        source.replace("file_text_close(destination);", ""),
    ] {
        let output = translator
            .translate(&other, "gml", "javascript", Mode::Literal)
            .unwrap();
        assert!(output.contains("file_text_write_string"));
    }
}

#[test]
fn round_trips_ada_fragments_with_explicit_standard_output() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/hello-no-newline/main.adb");
    let canonical = r#"process.stdout.write("Goodbye, World!");"#;
    let mixed =
        r#"process.stdout.write("start"); console.log("middle"); process.stdout.write("end");"#;
    for (input, from, translation, to) in [
        (source, "ada", Some(canonical), "javascript"),
        (mixed, "javascript", None, "ada"),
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
    let other_stream = source.replace("Standard_Output", "Other_Stream");
    let status = translator
        .translate(
            "process.stdout.write(String(0));",
            "javascript",
            "ada",
            Mode::Literal,
        )
        .unwrap();
    assert!(status.contains("GNAT.IO.Put (GNAT.IO.Standard_Output, 0);"));
    let output = translator
        .translate(&other_stream, "ada", "javascript", Mode::Literal)
        .unwrap();
    assert!(output.contains("Other_Stream"));
}

#[test]
fn reads_pure_conditional_rocq_definitions_and_fixpoints() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/rocq-conditional-result.v");
    let expected = r#"
function identity(value) { return value; }
function absolute(value) { if (value < 0) { return -value; } else { return value; } }
function countDown(value) { if (value <= 0) { return absolute(value); } else { return 1 + countDown(value - 1); } }
console.log(identity(7));
console.log(countDown(4));
console.log(countDown(-2));"#;
    let result = check_equivalence(
        &translator,
        (source, "rocq"),
        (Some(expected), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn sqlite_round_trips_exact_fractional_literals() {
    let translator = Translator::new();
    let decimals: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/6131.json")).unwrap();
    for source in [
        decimals["source"].as_str().unwrap(),
        "console.log(1.5);",
        "// Print in JavaScript.\nconsole.log(1.5);",
    ] {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        let changed = result
            .translation
            .replace("SELECT 8 AS", "SELECT 25 AS")
            .replace("SELECT 24 AS", "SELECT 25 AS");
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (Some(&changed), "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(!result.equivalent);
    }
}

#[test]
fn sqlite_script_output_preserves_literal_lines() {
    let translator = Translator::new();
    let sql = ".separator \"|\" \"\"\nSELECT 'part';\n.separator \"|\" \"\\n\"\nSELECT 'it''s café 🌍 | C:\\tmp';\nSELECT 'a\tb\nc';\nSELECT '';";
    let javascript = r#"process.stdout.write("part");
console.log("it's café 🌍 | C:\\tmp");
console.log("a\tb\nc");
console.log("");"#;
    let expected = translator.to_meta(javascript, "javascript").unwrap();
    let read = translator.to_meta(sql, "sql").unwrap();
    assert_eq!(meaning_difference(&expected, &read), None);
    let written = translator
        .translate(javascript, "javascript", "sql", Mode::default())
        .unwrap();
    assert_eq!(
        meaning_difference(&expected, &translator.to_meta(&written, "sql").unwrap()),
        None
    );
    for sql in [
        "SELECT 1.0;",
        "SELECT 9007199254740992;",
        "SELECT 9007199254740991 + 1 - 1;",
        "SELECT 1 % 0;",
        "SELECT 3 / 2;",
        "SELECT 'left', 'right';",
        "SELECT 'text' WHERE 0;",
        "SELECT 'a\u{1b}b';",
        "SELECT 'text'; SELECT 'one' FROM people;",
    ] {
        assert!(translator.to_meta(sql, "sql").is_err(), "{sql}");
    }
    for javascript in [
        r#"console.log("a\x00b");"#,
        r#"console.log("a\rb");"#,
        "console.log(1.51);",
        "console.log(100000000.0625);",
        "console.log(1.5); console.log(1.0);",
        "console.log(1.5); console.log(-0);",
        "console.log(-0);",
        "console.log(-4 % 2);",
        "console.log(-1 * 0);",
        "console.log(9007199254740991 + 1 - 1);",
    ] {
        assert!(
            translator
                .translate(javascript, "javascript", "sql", Mode::default())
                .unwrap_err()
                .to_string()
                .contains("non-query-program"),
            "{javascript}"
        );
    }
}

#[test]
fn preserves_increment_and_decrement_in_c_style_prefix_loop_updates() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/for-prefix-updates.c");
    let postfix = source.replace("++i", "i++").replace("--i", "i--");
    let meta = translator.to_meta(source, "c").unwrap();
    let other = translator.to_meta(&postfix, "c").unwrap();
    assert_eq!(meaning_difference(&meta, &other), None);
    assert!(terms_of(&meta).contains("CountingLoop"));
    assert!(terms_of(&meta).contains("While"));
}

#[test]
fn reads_consecutive_bash_positional_declarations_as_one_function_signature() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/bash-positional-bindings.sh");
    let expected = "function weightedSum(first, second, third) { return first * 100 + second * 10 + third; }\nconsole.log(weightedSum(3, 1, 4));";
    let result = check_equivalence(
        &translator,
        (source, "bash"),
        (Some(expected), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let translated = translator
        .translate(source, "bash", "javascript", Mode::default())
        .unwrap();
    assert!(translated.contains("Keep the second and third arguments"));
    let reordered = source.replace("second=$2", "second=$3");
    assert!(
        translator
            .to_meta(&reordered, "bash")
            .unwrap_err()
            .to_string()
            .contains("Expected Bash positional argument $2")
    );
}

#[test]
fn evaluates_ada_object_initializers_in_declaration_order_before_begin() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/ada_initialized_locals.adb");
    let translation = "function scale(input) { let shifted = input + 2; const doubled = shifted * 2; shifted = doubled + 1; return shifted; }\nconst bonus = 3;\nconsole.log(scale(4) + bonus);";
    let result = check_equivalence(
        &translator,
        (source, "ada"),
        (Some(translation), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn preserves_pascal_function_results_across_writes_and_bare_exit() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/pascal_named_result.pas");
    let translation = "function score(input, pascalResult) { let pascalResult2 = 0; pascalResult2 = input + pascalResult; if (input === 3) { return pascalResult2; } console.log(input); pascalResult2 += input; return pascalResult2; }\nconsole.log(score(3, 2));\nconsole.log(score(7, 2));";
    let result = check_equivalence(
        &translator,
        (source, "pascal"),
        (Some(translation), "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
}

#[test]
fn preserves_the_first_match_and_fallback_of_an_expressionless_go_switch() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/go-switch.go");
    let result = check_equivalence(
        &translator,
        (source, "go"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let javascript = result.translation;
    assert!(javascript.contains("else if (matches(\"later case\", true))"));
    let invalid = "package main\nfunc main() { switch { case true: fallthrough; case false: } }";
    let found = translator.to_meta(invalid, "go").unwrap_err().to_string();
    assert!(
        found.contains("Unsupported Go statement \"fallthrough\""),
        "{found}"
    );
}

#[test]
fn lowers_fortran_logical_if_actions_to_the_same_branches_as_block_if() {
    let translator = Translator::new();
    let source = include_str!("../../examples/rosetta/100-doors/doors.f90");
    let expanded = source
        .replace(
            ") is_open = .not. is_open",
            ") then\n        is_open = .not. is_open\n      end if",
        )
        .replace(
            ") print '(i0)', door",
            ") then\n      print '(i0)', door\n    end if",
        );
    let meta = translator.to_meta(source, "fortran").unwrap();
    let other = translator.to_meta(&expanded, "fortran").unwrap();
    assert_eq!(meaning_difference(&meta, &other), None);
    assert!(terms_of(&meta).contains("If"));
}

#[test]
fn keeps_then_mandatory_after_fortran_else_if() {
    let source = "program main\n\
      if (.false.) then\n\
        print '(i0)', 1\n\
      else if (.true.) print '(i0)', 2\n\
      end if\n\
    end program main\n";
    let error = Translator::new().to_meta(source, "fortran").unwrap_err();
    assert!(error.to_string().contains("Expected \"then\""), "{error}");
}

#[test]
fn preserves_the_visible_fortran_do_variable_on_normal_completion() {
    let translator = Translator::new();
    let source = "program progression\n  implicit none\n  integer :: term\n\
      do term = 7, 0, -2\n    print '(i0)', term\n  end do\n\
      print '(i0)', term\nend program progression\n";
    let expanded = source
        .replace("do term = 7, 0, -2", "term = 7\n  do while (term >= 0)")
        .replace("  end do", "    term = term - 2\n  end do");
    let meta = translator.to_meta(source, "fortran").unwrap();
    let expanded = translator.to_meta(&expanded, "fortran").unwrap();
    assert_eq!(meaning_difference(&meta, &expanded), None);
    for invalid in ["7, 0, 0", "7, 0, term", "2147483646, 2147483647, 2"] {
        let error = translator
            .to_meta(&source.replace("7, 0, -2", invalid), "fortran")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("nonzero default-integer literal controls"),
            "{error}"
        );
    }
}

#[test]
fn round_trips_signed_literal_julia_ranges_and_rejects_unsafe_bounds() {
    let translator = Translator::new();
    let source = "for term in 7:-2:0\n    println(term)\nend\n";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let left = translator.to_meta(source, "julia").unwrap();
    let right = translator.to_meta(python, "python").unwrap();
    assert_eq!(meaning_difference(&left, &right), None);
    let written = check_equivalence(
        &translator,
        (python, "python"),
        (None, "julia"),
        Options::default(),
    )
    .unwrap();
    assert!(written.equivalent, "{:?}", written.differences);
    assert!(written.translation.contains("7:-2:0"));
    for invalid in ["7:0:0", "7:-2.0:0", "7:stride:0", "0:2:9007199254740991"] {
        let error = translator
            .to_meta(&source.replace("7:-2:0", invalid), "julia")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Julia stepped ranges require literal safe integer bounds"),
            "{error}"
        );
    }
}

#[test]
fn round_trips_kotlin_down_to_progressions_with_a_positive_step_magnitude() {
    let translator = Translator::new();
    let source = "fun main() { for (term in 7 downTo 0 step 2) { println(term) } }";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let left = translator.to_meta(source, "kotlin").unwrap();
    let right = translator.to_meta(python, "python").unwrap();
    assert_eq!(meaning_difference(&left, &right), None);
    let written = check_equivalence(
        &translator,
        (python, "python"),
        (None, "kotlin"),
        Options::default(),
    )
    .unwrap();
    assert!(written.equivalent, "{:?}", written.differences);
    assert!(written.translation.contains("7 downTo 0 step 2"));
    for invalid in ["0", "-2", "2.0", "stride", "2147483648"] {
        let error = translator
            .to_meta(
                &source.replace("step 2", &format!("step {invalid}")),
                "kotlin",
            )
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Kotlin stepped ranges require literal Int bounds"),
            "{error}"
        );
    }
}

#[test]
fn round_trips_signed_scala_steps_in_both_editions_and_enforces_range_size() {
    let translator = Translator::new();
    let source = "object Main { def main(args: Array[String]): Unit = {\n\
        for (term <- 7 to 0 by -2) { println(term) } } }";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let expected = translator.to_meta(python, "python").unwrap();
    for edition in ["scala", "scala@2.9"] {
        let actual = translator.to_meta(source, edition).unwrap();
        assert_eq!(meaning_difference(&expected, &actual), None);
        let written = check_equivalence(
            &translator,
            (python, "python"),
            (None, edition),
            Options::default(),
        )
        .unwrap();
        assert!(written.equivalent, "{:?}", written.differences);
        assert!(written.translation.contains("7L until -1L by -2L"));
        for invalid in ["7 to 0 by 0", "7 to 0 by stride", "0L to 4294967294L by 2L"] {
            let error = translator
                .to_meta(&source.replace("7 to 0 by -2", invalid), edition)
                .unwrap_err();
            assert!(
                error
                    .to_string()
                    .contains("Scala stepped ranges require literal safe integer controls"),
                "{error}"
            );
        }
    }
}

#[test]
fn preserves_empty_and_dynamic_half_open_ranges_in_swift_and_groovy() {
    let translator = Translator::new();
    let source = "limit = 0\nfor term in range(1, limit):\n    print(term)\nfor term in range(3, 1):\n    print(term)\n";
    for edition in ["swift", "swift@1", "groovy"] {
        let result = check_equivalence(
            &translator,
            (source, "python"),
            (None, edition),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert_eq!(result.translation.matches(".max").count(), 2);
        assert!(
            translator
                .to_meta(&result.translation.replace(".max", ".min"), edition)
                .is_err()
        );
    }
}

#[test]
fn round_trips_swift_stride_calls_and_validates_the_integer_controls() {
    let translator = Translator::new();
    let swift = "for term in Swift.stride(from: 7, through: 0, by: -2) { print(term) }";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let source = translator.to_meta(python, "python").unwrap();
    let target = translator.to_meta(swift, "swift").unwrap();
    assert_eq!(meaning_difference(&source, &target), None);
    let written = check_equivalence(
        &translator,
        (python, "python"),
        (None, "swift"),
        Options::default(),
    )
    .unwrap();
    assert!(written.equivalent, "{:?}", written.differences);
    assert!(
        written
            .translation
            .contains("Swift.stride(from: 7, to: -1, by: -2)")
    );
    for invalid in ["0", "sideEffect()", "0.5"] {
        let error = translator
            .to_meta(&swift.replace("by: -2", &format!("by: {invalid}")), "swift")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Swift stepped ranges require literal safe integer bounds")
        );
    }
    let error = check_equivalence(
        &translator,
        (python, "python"),
        (None, "swift@1"),
        Options::default(),
    )
    .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("swift@1 does not support stepped-range")
    );
}

#[test]
fn round_trips_signed_ruby_numeric_steps_and_preserves_ordinary_range_each() {
    let translator = Translator::new();
    let ruby = "(-4...8).step(3) do |term|\n  puts term\nend";
    let python = "for term in range(-4, 8, 3):\n    print(term)\n";
    let source = translator.to_meta(python, "python").unwrap();
    let written = translator.to_meta(ruby, "ruby").unwrap();
    assert_eq!(meaning_difference(&source, &written), None);
    let descending = check_equivalence(
        &translator,
        ("for term in range(7, 0, -2):\n    print(term)\n", "python"),
        (None, "ruby"),
        Options::default(),
    )
    .unwrap();
    assert!(descending.equivalent, "{:?}", descending.differences);
    assert!(descending.translation.contains("(7).step(1, -2) do |term|"));
    let each = translator
        .to_meta(&ruby.replace("step(3)", "each"), "ruby")
        .unwrap();
    let ordinary = translator
        .to_meta("for term in range(-4, 8):\n    print(term)\n", "python")
        .unwrap();
    assert_eq!(meaning_difference(&ordinary, &each), None);
    for invalid in ["0", "-3", "3.0", "size()"] {
        let error = translator
            .to_meta(
                &ruby.replace("step(3)", &format!("step({invalid})")),
                "ruby",
            )
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Ruby numeric steps require literal safe integer controls")
        );
    }
}

#[test]
fn round_trips_reversed_rust_integer_ranges_and_checks_step_by_controls() {
    let translator = Translator::new();
    let rust = "fn main() { for term in (0..8).rev().step_by(2usize) { println!(\"{}\", term); } }";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let source = translator.to_meta(python, "python").unwrap();
    let written = translator.to_meta(rust, "rust").unwrap();
    assert_eq!(meaning_difference(&source, &written), None);
    let result = check_equivalence(
        &translator,
        (python, "python"),
        (None, "rust"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(result.translation.contains("(0i64..=7).rev().step_by(2)"));
    for invalid in ["0", "-2", "2i64", "size()", "4294967296"] {
        let error = translator
            .to_meta(&rust.replace("2usize", invalid), "rust")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("Rust stepped ranges require literal safe integer bounds")
        );
    }
}

#[test]
fn round_trips_signed_matlab_colon_ranges_and_checks_integer_controls() {
    let translator = Translator::new();
    let matlab = "for term = 7:-2:0\n    fprintf('%d\\n', term);\nend\n";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let result = check_equivalence(
        &translator,
        (python, "python"),
        (Some(matlab), "matlab"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let generated = check_equivalence(
        &translator,
        (python, "python"),
        (None, "matlab"),
        Options::default(),
    )
    .unwrap();
    assert!(generated.equivalent, "{:?}", generated.differences);
    assert!(generated.translation.contains("for term = 7:-2:0"));
    for invalid in ["0", "2.0", "n", "2147483648"] {
        let error = translator
            .to_meta(&matlab.replace(":-2:", &format!(":{invalid}:")), "matlab")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("MATLAB stepped ranges require literal 32-bit integer controls")
        );
    }
}

#[test]
fn round_trips_signed_r_sequences_and_gives_empty_ranges_an_empty_vector() {
    let translator = Translator::new();
    let r =
        "for (term in base::seq.int(7L, 0L, by = -2L)) {\n    cat(term, \"\\n\", sep = \"\")\n}\n";
    let python = "for term in range(7, -1, -2):\n    print(term)\n";
    let result = check_equivalence(
        &translator,
        (python, "python"),
        (Some(r), "r"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
    let empty = check_equivalence(
        &translator,
        ("for term in range(7, 8, -2):\n    print(term)\n", "python"),
        (None, "r"),
        Options::default(),
    )
    .unwrap();
    assert!(empty.equivalent, "{:?}", empty.differences);
    assert!(
        empty
            .translation
            .contains("if (FALSE) base::seq.int(7L, 9L, by = -2L) else base::integer()")
    );
    let wide = check_equivalence(
        &translator,
        (
            "for k in range(150, 155, 2):\n    print(k*k*k*k*k)\n",
            "python",
        ),
        (None, "r"),
        Options::default(),
    )
    .unwrap();
    assert!(wide.equivalent, "{:?}", wide.differences);
    assert!(wide.translation.contains("base::as.double(base::seq.int("));
    for invalid in ["0L", "2L", "-2.0", "size()", "-2147483648L"] {
        let error = translator
            .to_meta(&r.replace("-2L", invalid), "r")
            .unwrap_err();
        assert!(
            error
                .to_string()
                .contains("R stepped sequences require integer controls")
        );
    }
}

#[test]
fn defines_every_term_by_links_to_other_terms() {
    assert_eq!(ontology().validate(), Vec::<String>::new());
    assert!(ontology().terms().count() > 150);
    for term in ontology().terms() {
        assert!(ontology().reaches(term, "concept"), "{term}");
    }
}

#[test]
fn derives_whole_program_refusals_with_their_declared_reasons() {
    let translator = Translator::new();
    let point = "class Point { constructor(x) { this.x = x; } }";
    let duplicate_record = format!("{point}\n{point}");
    let unresolved_record = format!("{point}\nconsole.log(Point);");
    for (source, from, to, concept) in [
        (
            "// Print in JavaScript.\nconsole.log(1.51);",
            "javascript",
            "sql",
            "non-query-program",
        ),
        (
            "function f() { return 1; }",
            "javascript",
            "sql",
            "non-query-program",
        ),
        (
            "throw new Error(\"failed\");",
            "javascript",
            "rust",
            "exception",
        ),
        (
            "[row for row in rows]\nprint(7)",
            "python",
            "sql",
            "non-query-program",
        ),
        ("(row for row in rows)", "python", "sql", "deferred-query"),
        (
            "[row + 1 for row in rows]",
            "python",
            "javascript@es5",
            "query",
        ),
        (
            "[[row[\"age\"]] for row in rows]",
            "python",
            "sql",
            "single-value-row-projection",
        ),
        (
            "[[row, row[\"age\"]] for row in rows]",
            "python",
            "sql",
            "non-scalar-query-projection",
        ),
        (point, "javascript", "ruby", "record"),
        (
            &duplicate_record,
            "javascript",
            "rust",
            "duplicate-record-definition",
        ),
        (
            &unresolved_record,
            "javascript",
            "javascript",
            "unresolved-record-reference",
        ),
        (
            "#include <stdio.h>\nint main(int n, char **v) { puts(v[0]); }",
            "c",
            "english",
            "native-entry",
        ),
    ] {
        let meta = translator.to_meta(source, from).unwrap();
        assert!(terms_of(&meta).contains(concept), "{concept}");
        let reason = unsupported_reason(
            concept,
            to,
            support_groups(),
            Route {
                read_back: from == to,
                ..Default::default()
            },
        )
        .unwrap();
        assert_eq!(
            translator
                .unsupported_concepts(source, from, to, Options::default())
                .unwrap(),
            [(concept.to_owned(), reason.to_owned())]
        );
        assert_eq!(
            translator
                .translate(source, from, to, Mode::default())
                .unwrap_err()
                .message,
            format!("{to} does not support {concept}: {reason}")
        );
    }
}

#[test]
fn reports_an_invalid_c_entry_signature_on_an_authored_program() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/library/c-command-line.c");
    let mut meta = translator.to_meta(source, "c").unwrap();
    let Some(Value::List(parameters)) = meta.fields.get_mut("mainParameters") else {
        panic!("expected native entry parameters");
    };
    parameters.truncate(1);
    let concept = "native-entry-signature";
    assert!(terms_of(&meta).contains(concept));
    let reason = unsupported_reason(
        concept,
        "c",
        support_groups(),
        Route {
            read_back: true,
            ..Default::default()
        },
    )
    .unwrap();
    assert_eq!(
        translator
            .unsupported_concepts_of_meta(&meta, "c", Some("c"), Options::default())
            .unwrap(),
        [(concept.to_owned(), reason.to_owned())]
    );
    assert_eq!(
        translator
            .from_meta(&meta, "c", Some("c"), Mode::default())
            .unwrap_err()
            .message,
        format!("c does not support {concept}: {reason}")
    );
}

#[test]
fn can_lower_a_file_scope_value_used_only_by_main_to_a_machine_local() {
    let translator = Translator::new();
    let source = "int value = 7; int main() { return value; }";
    assert!(
        translator
            .unsupported_concepts(source, "cpp", "wat", Options::default())
            .unwrap()
            .is_empty()
    );
    assert!(
        translator
            .translate(source, "cpp", "wat", Mode::default())
            .unwrap()
            .contains("local.get $value")
    );
}

#[test]
fn distinguishes_a_cpp_loop_binding_from_a_file_scope_reference() {
    let translator = Translator::new();
    let source = |result| {
        format!(
            "int value = 7;
int sum() {{
  int total = 0;
  for (int value = 0; value < 3; value++) {{ total += value; }}
  return {result};
}}
int main() {{ return sum(); }}"
        )
    };
    let local = source("total");
    assert!(
        translator
            .unsupported_concepts(&local, "cpp", "wat", Options::default())
            .unwrap()
            .is_empty()
    );
    assert!(
        translator
            .translate(&local, "cpp", "wat", Mode::default())
            .unwrap()
            .contains("local.get $value")
    );
    let global = source("value");
    let refusals = translator
        .unsupported_concepts(&global, "cpp", "wat", Options::default())
        .unwrap();
    let (concept, reason) = &refusals[0];
    assert_eq!(concept, "cpp-file-scope-state");
    assert_eq!(
        translator
            .translate(&global, "cpp", "wat", Mode::default())
            .unwrap_err()
            .message,
        format!("wat does not support {concept}: {reason}")
    );
}

#[test]
fn reporting_matches_whole_example_translations() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs");
    let mut examples = Vec::new();
    for folder in [
        "",
        "hand-written",
        "callables",
        "collections",
        "library",
        "objects-and-concurrency",
    ] {
        for entry in fs::read_dir(root.join(folder)).unwrap() {
            let path = entry.unwrap().path();
            let from = match path.extension().and_then(|ext| ext.to_str()) {
                Some("js") => "javascript",
                Some("rs") => "rust",
                Some("c") => "c",
                Some("cpp") => "cpp",
                Some("cs") => "csharp",
                Some("go") => "go",
                Some("jl") => "julia",
                Some("pl") => "perl",
                Some("py") => "python",
                Some("rb") => "ruby",
                _ => continue,
            };
            examples.push((
                path.strip_prefix(&root).unwrap().display().to_string(),
                fs::read_to_string(path).unwrap(),
                from,
            ));
        }
    }
    examples.extend([
        (
            "SQL selection".into(),
            "-- Selection\nSELECT age FROM people;".into(),
            "sql",
        ),
        (
            "LINQ selection".into(),
            "from person in people select person.Name;".into(),
            "csharp",
        ),
    ]);

    let translator = Translator::new();
    let targets: Vec<_> = languages()
        .into_iter()
        .flat_map(|language| {
            let id = language.id;
            std::iter::once(id.to_owned()).chain(
                language
                    .versions
                    .into_iter()
                    .map(move |version| format!("{id}@{}", version.version)),
            )
        })
        .chain(
            universal_translator::natural::natural_language_ids()
                .into_iter()
                .map(str::to_owned),
        )
        .collect();
    let contract: serde_json::Value =
        serde_json::from_str(include_str!("../../data/conformance/reference.json")).unwrap();
    let programs = contract["programs"].as_object().unwrap();
    let mut remaining: std::collections::BTreeSet<_> = programs.keys().cloned().collect();
    let mut expected: Vec<String> = serde_json::from_value(contract["profiles"].clone()).unwrap();
    let mut actual = targets.clone();
    actual.sort();
    expected.sort();
    assert_eq!(actual, expected);
    let mut failures = Vec::new();
    examples.sort_by(|a, b| a.0.cmp(&b.0));
    for (example, source, from) in examples {
        let file = example.replace('\\', "/");
        let reference = programs.get(&file);
        if let Some(case) = reference {
            assert_eq!(case["language"], from);
            remaining.remove(&file);
        }
        // Ask about the original typed tree. Replaying it through a parser
        // with inference disabled leaves memberLanguage in the program and
        // breaks whole-program matches such as SQLite recursive queries.
        let meta = translator
            .to_meta(&source, from)
            .unwrap_or_else(|error| panic!("{example}: {error}"));
        let before = failures.len();
        for to in &targets {
            let pair = format!("{example} ({from} → {to})");
            // The Rust module reader can translate records directly to
            // Python. Only the source API can consult that fallback.
            let support = if from == "rust" && to == "python" {
                translator.unsupported_concepts(&source, from, to, Options::default())
            } else {
                translator.unsupported_concepts_of_meta(&meta, to, Some(from), Options::default())
            };
            let refusals = match support {
                Ok(value) => value,
                Err(error) => {
                    failures.push(format!("{pair} support check failed: {error}"));
                    continue;
                }
            };
            if let Some(case) = reference {
                let expected =
                    case["refusals"]
                        .as_object()
                        .unwrap()
                        .iter()
                        .find_map(|(concept, ids)| {
                            ids.as_array()
                                .unwrap()
                                .iter()
                                .any(|id| id.as_str() == Some(to.as_str()))
                                .then_some(concept)
                        });
                let reported = refusals.first().map(|(name, _)| name);
                if reported != expected {
                    failures.push(format!(
                        "{pair} reported {reported:?}, expected {expected:?}"
                    ));
                }
            }
            let translated = translator.translate(&source, from, to, Mode::default());
            if let Some((concept, reason)) = refusals.first() {
                let message = format!("{to} does not support {concept}: {reason}");
                if translated.as_ref().err().map(|err| &err.message) != Some(&message) {
                    failures.push(format!(
                        "{pair} expected translation to refuse with {message}, got {translated:?}"
                    ));
                }
                continue;
            }
            let translation = match translated {
                Ok(value) => value,
                Err(error) => {
                    failures.push(format!("{pair} translation failed: {error}"));
                    continue;
                }
            };
            if reference.is_some() {
                match check_equivalence(
                    &translator,
                    (&source, from),
                    (Some(&translation), to),
                    Options::default(),
                ) {
                    Ok(result) if result.equivalent => {}
                    Ok(result) => {
                        failures.push(format!("{pair} differences: {:?}", result.differences))
                    }
                    Err(error) => failures.push(format!("{pair} readback failed: {error}")),
                }
            }
        }
        // Keep the typed input for the first broken example. A mismatch in
        // one target must not hide independent failures in later pairs.
        if before == 0 && !failures.is_empty() {
            eprintln!(
                "{example} typed input: {}",
                universal_translator::meta::to_json(Some(&Value::Node(meta)))
            );
        }
    }
    assert!(
        failures.is_empty(),
        "{} conformance failures:\n{}",
        failures.len(),
        failures.join("\n")
    );
    assert!(remaining.is_empty(), "missing examples: {remaining:?}");
}

#[test]
fn covers_every_term_the_example_programs_use() {
    let translator = Translator::new();
    let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("examples/programs");
    let mut undefined = Vec::new();
    for entry in fs::read_dir(folder).expect("examples") {
        let path = entry.expect("entry").path();
        if path.extension().and_then(|it| it.to_str()) != Some("js") {
            continue;
        }
        let text = fs::read_to_string(&path).expect("read");
        let meta = translator.to_meta(&text, "javascript").expect("meta");
        for term in terms_of(&meta) {
            if !ontology().has(&term) {
                undefined.push(format!("{}: {term}", path.display()));
            }
        }
    }
    assert_eq!(undefined, Vec::<String>::new());
}

#[test]
fn input_and_files_keep_their_meaning_in_compiled_and_controlled_languages() {
    let translator = Translator::new();
    for (task, capability) in [
        ("user-input-text", "standard-input"),
        ("read-a-file-line-by-line", "file-lines"),
        ("write-entire-file", "file-io"),
        ("command-line-arguments", "process-arguments"),
    ] {
        let meta = translator.to_meta(&example(task), "javascript").unwrap();
        assert!(terms_of(&meta).contains(capability), "{task}");
        for language in [
            "lean", "rocq", "wat", "nasm", "gas", "arm64", "llvm", "cil", "jvm", "english",
            "japanese", "spanish", "go",
        ] {
            let written = translator
                .from_meta(&meta, language, Some("javascript"), Mode::default())
                .unwrap();
            let back = translator.to_meta(&written, language).unwrap();
            assert_eq!(
                meaning_difference(&meta, &back),
                None,
                "{task} in {language}"
            );
        }
    }
}

#[test]
fn whole_text_file_io_is_independent_of_reading_lines() {
    let translator = Translator::new();
    let source = "import { readFile } from './common-library.mjs';\nconst text = readFile('input.txt');\nconsole.log(text);";
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert!(terms_of(&meta).contains("file-io"));
    let copy = translator
        .to_meta(&example("write-entire-file"), "javascript")
        .unwrap();
    let lines = translator
        .to_meta(&example("read-a-file-line-by-line"), "javascript")
        .unwrap();
    for language in [
        "ada",
        "pascal",
        "d",
        "nim",
        "julia",
        "dart",
        "zig",
        "go",
        "php",
        "php@5",
        "cpp",
        "c",
        "java",
        "java@1.4",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "swift",
        "swift@1",
        "perl",
        "javascript@es5",
    ] {
        let written = translator
            .from_meta(&meta, language, Some("javascript"), Mode::default())
            .unwrap();
        if language == "c" {
            assert!(written.contains("print_line(text)"), "{written}");
        }
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{language}");
        let written = translator
            .from_meta(&copy, language, Some("javascript"), Mode::default())
            .unwrap();
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(meaning_difference(&copy, &back), None, "{language}");
        let written = translator
            .from_meta(&lines, language, Some("javascript"), Mode::default())
            .unwrap();
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(meaning_difference(&lines, &back), None, "{language}");
    }
}

#[test]
fn rocq_round_trips_host_actions_across_branches_loops_and_calls() {
    let translator = Translator::new();
    for source in [
        include_str!("../../experiments/lean-io-short-circuit.js"),
        include_str!("../../experiments/rocq-io-flow.js"),
        "function report(n) { console.log(n); return n; }
function outer(n) { return report(n); }
console.log(outer(2));",
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let rocq = translator
            .from_meta(&meta, "rocq", Some("javascript"), Mode::default())
            .unwrap();
        assert!(rocq.contains("Extraction \"extracted.ml\" main."));
        let back = translator.to_meta(&rocq, "rocq").unwrap();
        assert_eq!(meaning_difference(&meta, &back), None);
    }
}

#[test]
fn machine_targets_round_trip_text_array_parameters() {
    let translator = Translator::new();
    let source = r#"
function first(words) {
  if (words.length === 0) { return "-"; }
  return words[0];
}
console.log(first(["😀", "a"]));
console.log(first([]));
"#;
    let meta = translator.to_meta(source, "javascript").unwrap();
    for target in ["wat", "nasm", "gas", "arm64", "llvm", "cil", "jvm"] {
        let written = translator
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap_or_else(|error| panic!("{target}: {error}"));
        let back = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
    }
}

#[test]
fn machine_targets_round_trip_equality_of_host_io_text() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/rocq-io-flow.js");
    let meta = translator.to_meta(source, "javascript").unwrap();
    for language in ["wat", "nasm", "gas", "arm64", "llvm", "cil", "jvm"] {
        let written = translator
            .from_meta(&meta, language, Some("javascript"), Mode::default())
            .unwrap_or_else(|error| panic!("{language}: {error}"));
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{language}");
    }
}

#[test]
fn reads_independent_rosetta_contracts_in_every_pinned_controlled_profile() {
    let translator = Translator::new();
    for contract in [
        include_str!("../../examples/rosetta/19.json"),
        include_str!("../../examples/rosetta/96.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(contract).unwrap();
        let expected = translator
            .to_meta(task["source"].as_str().unwrap(), "javascript")
            .unwrap();
        let order = links_notation::parse_lino_to_links(include_str!(
            "../../examples/rosetta/priority/controlled-profiles.lino"
        ))
        .unwrap();
        let [
            links_notation::LiNo::Link {
                id: Some(name),
                values,
            },
        ] = order.as_slice()
        else {
            panic!("Expected an ordered list of profiles");
        };
        assert_eq!(name, "controlled-profiles");
        assert_eq!(values.len(), 71);
        for item in values {
            let links_notation::LiNo::Ref(profile) = item else {
                panic!("Expected a profile reference");
            };
            let source = task["sources"][profile.as_str()].as_str().unwrap();
            let meta = translator
                .to_meta(source, profile)
                .unwrap_or_else(|error| panic!("{profile}: {error}"));
            assert_eq!(meaning_difference(&expected, &meta), None, "{profile}");
        }
    }
}

#[test]
fn preserves_independent_rocq_literal_evaluation_as_exact_output() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/issue-57-session/RocqLiteralOutput.v");
    let expected = r#"console.log("He said \"café\". C:\\my folder\\new.\n");
process.stdout.write("without newline");"#;
    let actual = translator.to_meta(source, "rocq").unwrap();
    let expected = translator.to_meta(expected, "javascript").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None);
}

#[test]
fn reads_lean_unit_actions_outside_do_syntax() {
    let translator = Translator::new();
    for (action, line) in [
        (
            "IO.println \"Hello world!\"",
            "console.log(\"Hello world!\");",
        ),
        (
            "IO.print \"Hello world!\"",
            "process.stdout.write(\"Hello world!\");",
        ),
        ("pure ()", ""),
    ] {
        let direct = format!("def main : IO Unit := {action}\n");
        let block = format!("def main : IO Unit := do\n  {action}\n");
        let emit = |source| {
            translator
                .translate(source, "lean", "javascript", Mode::default())
                .unwrap()
        };
        let output = emit(&direct);
        assert_eq!(output, emit(&block));
        assert_eq!(output.trim(), line);
    }
}

#[test]
fn lean_propagates_output_effects_through_value_returning_calls() {
    let translator = Translator::new();
    for output in ["console.log(n)", r#"console.error("hello")"#] {
        let source = format!(
            "function report(n) {{ {output}; return n; }}
function outer(n) {{ return report(n); }}
console.log(outer(2));"
        );
        let meta = translator.to_meta(&source, "javascript").unwrap();
        let lean = translator
            .from_meta(&meta, "lean", Some("javascript"), Mode::default())
            .unwrap();
        assert!(
            lean.contains("def report (n : Int) : IO Int := do"),
            "{lean}"
        );
        assert!(
            lean.contains("def outer (n : Int) : IO Int := do"),
            "{lean}"
        );
        assert!(lean.contains("return (← report n)"), "{lean}");
        assert!(lean.contains("IO.println (← outer 2)"), "{lean}");
        let back = translator.to_meta(&lean, "lean").unwrap();
        assert_eq!(meaning_difference(&meta, &back), None);
    }
}

#[test]
fn lean_keeps_the_right_side_of_boolean_operators_conditional() {
    let translator = Translator::new();
    let source = include_str!("../../experiments/lean-io-short-circuit.js");
    let meta = translator.to_meta(source, "javascript").unwrap();
    let lean = translator
        .from_meta(&meta, "lean", Some("javascript"), Mode::default())
        .unwrap();
    assert!(
        lean.contains("_root_.andM (do return (shouldRead : Bool))"),
        "{lean}"
    );
    assert!(
        lean.contains("_root_.orM (do return (!shouldRead : Bool))"),
        "{lean}"
    );
    let back = translator.to_meta(&lean, "lean").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn names_only_capabilities_targets_groups_and_ways_each_with_a_reason() {
    let targets: Vec<&str> = languages().iter().map(|language| language.id).collect();
    assert_eq!(
        validate_support(&targets, support_groups()),
        Vec::<String>::new()
    );
    assert!(
        validate_support(&[], support_groups())
            .contains(&"real-number: bash is not a target, a group or a way".to_owned())
    );
}

#[test]
fn declares_what_a_way_of_translating_cannot_write() {
    let route = COMMON_LIBRARY_ROUTE;
    assert!(
        unsupported_reason("real-printing", "javascript", support_groups(), route)
            .is_some_and(|reason| reason.contains("no write for a real"))
    );
    assert_eq!(
        unsupported_reason(
            "real-printing",
            "javascript",
            support_groups(),
            Route::default()
        ),
        None
    );
    assert_eq!(
        unsupported_reason("real-number", "bash", support_groups(), route),
        None
    );
}

#[test]
fn refuses_division_with_a_dynamic_denominator_in_bash() {
    let translator = Translator::new();
    let source = "const denominator = 2;\nconst half = 7 / denominator;\nconsole.log(half);\n";
    assert!(
        unsupported_reason("real-number", "bash", support_groups(), Route::default())
            .is_some_and(|reason| reason.contains("integers"))
    );
    assert_eq!(
        unsupported_reason("real-number", "python", support_groups(), Route::default()),
        None
    );
    let error = translator
        .translate(source, "javascript", "bash", Mode::default())
        .expect_err("declined");
    assert!(
        error
            .to_string()
            .starts_with("bash does not support real-number"),
        "{error}"
    );
    assert!(
        translator
            .translate(source, "javascript", "python", Mode::default())
            .unwrap()
            .contains("half = 7 / denominator")
    );
}

#[test]
fn refuses_a_fragment_as_it_refuses_a_program_by_the_first_name() {
    let translator = Translator::new();
    let declined = |source: &str, from: &str, to: &str| {
        translator
            .unsupported_concepts(source, from, to, Options::default())
            .unwrap()
            .into_iter()
            .map(|(concept, _)| concept)
            .collect::<Vec<_>>()
    };
    // A statement fragment: the same refusal as the whole program.
    let real = "x = 3.75\nprint(7 / x)\n";
    let error = translator
        .translate_fragment(real, "python", "bash", Options::default())
        .expect_err("declined");
    assert!(
        error
            .to_string()
            .starts_with("bash does not support real-number: "),
        "{error}"
    );
    let error = translator
        .translate(real, "python", "bash", Mode::default())
        .expect_err("declined");
    assert!(
        error
            .to_string()
            .starts_with("bash does not support real-number: "),
        "{error}"
    );
    // Several declined capabilities are listed by name, so both engines
    // refuse with the same first one.
    let text = "word = \"ab\\u0000c\"\nprint(len(word))\nprint(word[0])\nprint(word.foo)\nfor letter in word:\n    print(letter)\n";
    assert_eq!(
        declined(text, "python", "bash"),
        ["text-embedded-nul", "unknown-member"]
    );
    let error = translator
        .translate(text, "python", "bash", Mode::default())
        .expect_err("declined");
    assert!(
        error
            .to_string()
            .starts_with("bash does not support text-embedded-nul: "),
        "{error}"
    );
    // A language writes back what was read from it, and words describe
    // any program: nothing is declined, as a program or as a fragment.
    let member = "values = [1, 2]\nprint(values.foo)\n";
    assert_eq!(declined(member, "python", "python"), Vec::<String>::new());
    assert_eq!(declined(member, "python", "english"), Vec::<String>::new());
    assert!(
        translator
            .translate_fragment(member, "python", "python", Options::default())
            .unwrap()
            .contains("values.foo")
    );
    let error = translator
        .translate(member, "python", "ruby", Mode::default())
        .expect_err("declined");
    assert!(
        error
            .to_string()
            .starts_with("ruby does not support unknown-member: "),
        "{error}"
    );
}

#[test]
fn refuses_a_member_of_a_declared_value_no_reading_resolved() {
    let translator = Translator::new();
    let source = "const someItems = [1];\nsomeItems.unresolved(2);\nMath.max(1, 2);\nsomeItems.unresolved(3);\n";
    let members = "\"Math.max\", \"someItems.unresolved\"";
    let reason = unsupported_reason(
        "unknown-member",
        "python",
        support_groups(),
        Route::default(),
    )
    .unwrap();
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert_eq!(
        unsupported_concepts(&meta, "python", support_groups(), Route::default()),
        vec![("unknown-member".to_owned(), format!("{reason}: {members}"))]
    );
    let error = translator
        .translate(source, "javascript", "python", Mode::default())
        .expect_err("declined");
    assert!(error.to_string().ends_with(members), "{error}");
    let error = translator
        .translate_fragment(
            "Math.max(1, 2);",
            "javascript",
            "python",
            Options::default(),
        )
        .expect_err("declined");
    assert!(error.to_string().ends_with("\"Math.max\""), "{error}");
    // A language writes back what was read from it.
    assert!(
        translator
            .translate(source, "javascript", "javascript", Mode::default())
            .unwrap()
            .contains("someItems.unresolved(2);")
    );
}

#[test]
fn resolves_array_length_text_length_and_absolute_value_by_meaning() {
    let translator = Translator::new();
    let source = example("library-member-resolution");
    let terms = terms_of(&translator.to_meta(&source, "javascript").unwrap());
    for term in [
        "library-array-length",
        "library-utf16-length",
        "library-absolute-value",
        "library-print-line",
    ] {
        assert!(terms.contains(term), "{term}");
    }
    let python = translator
        .translate(&source, "javascript", "python", Mode::default())
        .unwrap();
    for spelling in ["abs(signed_value)", "len(items)", "ut_utf16_length(text)"] {
        assert!(python.contains(spelling), "{python}");
    }
    let read_back = translator.to_meta(&python, "python").unwrap();
    assert!(terms_of(&read_back).contains("library-utf16-length"));
    let scalar = translator.to_meta("print(len(\"a😀\"))", "python").unwrap();
    assert!(terms_of(&scalar).contains("library-scalar-length"));
    let declined = translator
        .unsupported_concepts("print(abs(-4))", "python", "bash", Options::default())
        .unwrap();
    assert!(declined.is_empty(), "{declined:?}");
    assert!(
        translator
            .translate("print(abs(-4))", "python", "bash", Mode::default())
            .unwrap()
            .contains("ut_integer_abs")
    );
}

#[test]
fn resolved_array_length_keeps_the_receivers_inferred_type() {
    let translator = Translator::new();
    let meta = translator
        .to_meta(
            "const items = [1];\nconst count = items.length;",
            "javascript",
        )
        .unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    let length = statements[1].node("value").unwrap();
    assert!(length.is("Length"));
    let receiver = length.node("array").unwrap();
    assert_eq!(receiver.str("name"), Some("items"));
    assert_eq!(receiver.str("type"), Some("array"));
}

#[test]
fn records_array_construction_division_wrappers_and_introspection_as_library_operations() {
    let translator = Translator::new();
    let source = r#"
const values = new Array(3).fill(0);
console.log(Math.trunc(7 / 2), Math.floor(-7 / 2));
console.log(Object.getPrototypeOf(values).constructor);
"#;
    let terms = terms_of(&translator.to_meta(source, "javascript").unwrap());
    for term in [
        "library-array-construction",
        "library-integer-division",
        "library-floor-division",
        "library-question-type",
    ] {
        assert!(terms.contains(term), "{term}: {terms:?}");
    }
    let issues = translator
        .unsupported_concepts(
            "import inspect as details\ndetails.getsource(meaning)\n",
            "python",
            "ruby",
            Options::default(),
        )
        .unwrap();
    assert_eq!(issues[0].0, "question");
    assert!(issues[0].1.ends_with("\"details.getsource\""), "{issues:?}");
}

#[test]
fn keeps_array_and_string_overloads_in_scope_and_honors_a_user_function() {
    let translator = Translator::new();
    let source = r#"
function arrayCount() {
  const values = [1];
  return values.length;
}
function stringCount() {
  const values = '😀';
  return values.length;
}
console.log(arrayCount(), stringCount());
"#;
    let python = translator
        .translate(source, "javascript", "python", Mode::default())
        .unwrap();
    assert!(python.contains("return len(values)"), "{python}");
    assert!(
        python.contains("return ut_utf16_length(values)"),
        "{python}"
    );
    let shadowed = "def len(items):\n    return 17\nitems = [1]\nprint(len(items))\n";
    assert!(
        !terms_of(&translator.to_meta(shadowed, "python").unwrap())
            .contains("library-array-length")
    );
}

#[test]
fn requires_the_array_length_member_form_used_by_the_source_language() {
    let translator = Translator::new();
    for (expression, member) in [
        ("values.length()", "values.length"),
        ("values.count", "values.count"),
    ] {
        let source = format!("const values = [1];\nconsole.log({expression});");
        let issues = translator
            .unsupported_concepts(&source, "javascript", "python", Options::default())
            .unwrap();
        assert!(
            issues[0].1.ends_with(&format!("\"{member}\"")),
            "{issues:?}"
        );
    }
}

#[test]
fn preserves_library_operations_when_python_names_shadow_builtins() {
    let translator = Translator::new();
    let source = r#"
function abs(value) { return value; }
function len(value) { return 12; }
const values = [1, 2, 3];
console.log(Math.abs(4), abs(-4), values.length, len(values));
"#;
    let python = translator
        .translate(source, "javascript", "python", Mode::default())
        .unwrap();
    assert!(python.contains("(4).__abs__()"), "{python}");
    assert!(python.contains("values.__len__()"), "{python}");
    let terms = terms_of(&translator.to_meta(&python, "python").unwrap());
    assert!(terms.contains("library-absolute-value"), "{terms:?}");
    assert!(terms.contains("library-array-length"), "{terms:?}");
}

#[test]
fn keeps_the_c_array_bound_and_fills_omitted_initializer_elements_with_zero() {
    let translator = Translator::new();
    let translate = |declaration, format| {
        let source = format!(
            r#"int main(void) {{ {declaration} printf("{format}\n", values[3]); return 0; }}"#
        );
        translator.translate(&source, "c", "javascript", Mode::default())
    };
    for (declaration, format, expected) in [
        (
            "int values[4] = {0};",
            "%d",
            "const values = new Array(4).fill(0);",
        ),
        (
            "int values[4] = {5, 0, 7};",
            "%d",
            "const values = new Array(4).fill(0);\nvalues[0] = 5;\nvalues[2] = 7;",
        ),
        (
            "int values[4] = {1, 2, 3, 4};",
            "%d",
            "const values = [1, 2, 3, 4];",
        ),
        (
            "int values[] = {1, 2, 3, 4};",
            "%d",
            "const values = [1, 2, 3, 4];",
        ),
        (
            "double values[4] = {-0.0, 2.5};",
            "%g",
            "const values = new Array(4).fill(0.0);\nvalues[0] = -0.0;\nvalues[1] = 2.5;",
        ),
    ] {
        let output = translate(declaration, format).unwrap();
        assert!(output.contains(expected), "{output}");
    }
    let error = translate("int values[2] = {1, 2, 3};", "%d").unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Too many elements in C array initializer"),
        "{error}"
    );
}

#[test]
fn reads_fixed_rust_repeat_arrays_and_preserves_vector_growth() {
    let translator = Translator::new();
    for (array, emitted) in [
        ("[\n7\n;\n3\n]", "new Array(3).fill(7)"),
        ("[-7; 0]", "new Array(0).fill(-7)"),
        ("[7,\n9,]", "[7, 9]"),
        ("[]", "[]"),
    ] {
        let source =
            format!(r#"fn main() {{ let values = {array}; println!("{{}}", values.len()); }}"#);
        let output = translator
            .translate(&source, "rust", "javascript", Mode::default())
            .unwrap();
        assert!(
            output.contains(&format!("const values = {emitted};")),
            "{output}"
        );
        assert!(output.contains("console.log(values.length);"), "{output}");
    }

    let vector =
        "fn main() { let count = 3; let mut values = vec![\n7; count\n]; values.push(8); }";
    let output = translator
        .translate(vector, "rust", "javascript", Mode::default())
        .unwrap();
    assert!(
        output.contains("const values = new Array(count).fill(7);"),
        "{output}"
    );
    assert!(output.contains("values.push(8);"), "{output}");
    let error = translator
        .translate(
            &vector.replace("vec![\n7; count\n]", "[7; 3]"),
            "rust",
            "javascript",
            Mode::default(),
        )
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("does not support unknown-member"),
        "{error}"
    );

    for array in [
        "[7; -1]",
        "[7; 2.0]",
        "[7; count]",
        "[effect(); 3]",
        "[\"x\"; 3]",
    ] {
        let error = translator
            .to_meta(&format!("fn main() {{ let values = {array}; }}"), "rust")
            .unwrap_err();
        assert!(
            error.to_string().contains(
                "Rust array repetition requires a numeric literal and a nonnegative literal length"
            ),
            "{error}"
        );
    }
}

#[test]
fn resolves_array_append_receivers_in_their_own_lexical_scope() {
    let translator = Translator::new();
    let source = r#"
function total() {
  const values = [1];
  if (true) { values.push(2); }
  return values.length;
}
function scalar() {
  const values = 4;
  return values;
}
console.log(total(), scalar());
"#;
    let output = translator
        .translate(source, "javascript", "python", Mode::default())
        .unwrap();
    assert!(output.contains("values.append(2)"), "{output}");
    let unresolved = source.replace("return values;", "values.push(3);");
    let error = translator
        .translate(&unresolved, "javascript", "python", Mode::default())
        .unwrap_err();
    assert!(
        error
            .to_string()
            .starts_with("python does not support unknown-member"),
        "{error}"
    );
}

#[test]
fn uses_the_same_array_growth_in_programs_and_fragments_with_declared_refusals() {
    let translator = Translator::new();
    let sources = [
        (
            "javascript",
            "const values = [1, 2];\nconsole.log(values.length);\nvalues.push(3);",
            "values.push(3);",
        ),
        (
            "python",
            "values = [1, 2]\nprint(len(values))\nvalues.append(3)",
            "values.append(3)",
        ),
        (
            "rust",
            "fn main() { let mut values = vec![1, 2]; println!(\"{}\", values.len()); values.push(3); }",
            "values.push(3);",
        ),
    ];
    for (language, program, fragment) in sources {
        let member = fragment.split_once('(').unwrap().0;
        assert!(terms_of(&translator.to_meta(program, language).unwrap()).contains("array-growth"));
        assert!(
            translator
                .translate(program, language, "python", Mode::default())
                .unwrap()
                .contains("values.append(3)")
        );
        assert!(
            translator
                .translate_fragment(fragment, language, "rust", Options::default())
                .unwrap()
                .contains("values.push(3);")
        );
        assert!(
            translator
                .unsupported_concepts(program, language, "c", Options::default())
                .unwrap()
                .is_empty()
        );
        assert!(
            translator
                .translate(program, language, "c", Mode::default())
                .unwrap()
                .contains("ut_heap_push(values, 3)")
        );
        assert!(
            translator
                .unsupported_concepts(program, language, "nasm", Options::default())
                .unwrap()
                .is_empty()
        );
        let machine = translator
            .translate(program, language, "nasm", Mode::default())
            .unwrap();
        assert!(universal_translator::meta::same_meaning(
            &translator.to_meta(program, language).unwrap(),
            &translator.to_meta(&machine, "nasm").unwrap()
        ));
        for target in ["c", "nasm"] {
            let error = translator
                .translate_fragment(fragment, language, target, Options::default())
                .unwrap_err();
            assert!(
                error.to_string().ends_with(&format!("\"{member}\"")),
                "{error}"
            );
        }
    }
}

#[test]
fn reports_the_declared_collection_capability_on_the_common_library_route() {
    let translator = Translator::new();
    let source = include_str!("../../examples/programs/stack.js");
    let options = Options {
        common_library: true,
        ..Options::default()
    };
    assert!(
        terms_of(&translator.to_meta(source, "javascript").unwrap()).contains("common-collections")
    );
    assert!(
        translator
            .unsupported_concepts(source, "javascript", "c", options)
            .unwrap()
            .is_empty()
    );
    let reported = translator
        .unsupported_concepts(source, "javascript", "javascript@es5", options)
        .unwrap();
    assert!(reported.is_empty());
    assert!(
        translator
            .unsupported_concepts(source, "javascript", "agda", Options::default())
            .unwrap()
            .is_empty()
    );
    let with_power = format!("{source}\nconsole.log(2 ** 3);");
    assert!(
        translator
            .unsupported_concepts(&with_power, "javascript", "agda", Options::default())
            .unwrap()
            .is_empty()
    );
    let unsupported = format!("{source}\nconsole.log(-0.0);");
    let reported = translator
        .unsupported_concepts(&unsupported, "javascript", "agda", Options::default())
        .unwrap()
        .into_iter()
        .filter(|(concept, _)| concept == "common-collections")
        .collect::<Vec<_>>();
    let reason = unsupported_reason(
        "common-collections",
        "agda",
        support_groups(),
        Route::default(),
    )
    .unwrap();
    assert_eq!(
        reported,
        [(
            "common-collections".to_owned(),
            format!(
                "{reason}: \"stackCreate\", \"stackPeek\", \"stackPop\", \"stackPush\", \"stackSize\""
            )
        )]
    );
}

#[test]
fn reports_the_standard_input_binding_in_a_refusal() {
    let translator = Translator::new();
    let unsupported = |source: &str| {
        translator
            .unsupported_concepts(source, "javascript", "sql", Options::default())
            .unwrap()
    };
    // A top-level read is a supported SQLite stream. A read inside a
    // helper still needs a binding, as in js/tests/io.test.js.
    assert!(unsupported(&example("user-input-text")).is_empty());
    let reported = unsupported(
        r#"import { readLine } from "./common-library.mjs";
function message() { return readLine(); }
console.log(message());"#,
    );
    assert!(
        reported
            .iter()
            .any(|(term, reason)| term == "standard-input" && reason.ends_with("\"readLine\"")),
        "{reported:?}"
    );
}

#[test]
fn lists_what_a_translation_would_refuse_with_the_reason() {
    let translator = Translator::new();
    let repeat = example("repeat-a-string");
    let declined = |to: &str| {
        translator
            .unsupported_concepts(&repeat, "javascript", to, Options::default())
            .unwrap()
            .into_iter()
            .map(|(concept, _)| concept)
            .collect::<Vec<_>>()
    };
    // A text built at run time and kept in a variable.
    for target in ["c", "objc", "fortran", "pascal", "ada", "zig"] {
        assert!(declined(target).is_empty(), "{target}");
        assert!(
            !translator
                .translate(&repeat, "javascript", target, Mode::default())
                .unwrap()
                .is_empty()
        );
    }
    assert_eq!(declined("rust"), Vec::<String>::new());
    assert_eq!(declined("cil"), Vec::<String>::new());
    assert_eq!(declined("python"), Vec::<String>::new());
    assert_eq!(declined("lean"), Vec::<String>::new());
    assert!(
        translator
            .translate(&repeat, "javascript", "cil", Mode::default())
            .unwrap()
            .contains("MachineHostIO::join_text")
    );
    assert!(
        translator
            .translate(&repeat, "javascript", "rust", Mode::default())
            .unwrap()
            .contains("result.push_str(text);")
    );
    assert!(
        translator
            .translate(&repeat, "javascript", "lean", Mode::default())
            .unwrap()
            .contains("repeat_ ")
    );

    // Real arithmetic is declined where a target has none or prints it
    // differently.
    let temperature = example("temperature-conversion");
    let declined = |to: &str| {
        translator
            .unsupported_concepts(&temperature, "javascript", to, Options::default())
            .unwrap()
            .into_iter()
            .map(|(concept, _)| concept)
            .collect::<Vec<_>>()
    };
    assert!(declined("bash").is_empty());
    // A target that prints a real through a routine of its own writes it.
    for target in [
        "fortran", "pascal", "ada", "lean", "rocq", "nasm", "gas", "arm64", "llvm", "wat", "cil",
        "jvm",
    ] {
        assert_eq!(declined(target), Vec::<String>::new(), "{target}");
    }
    assert_eq!(declined("rust"), Vec::<String>::new());
    assert_eq!(declined("c"), Vec::<String>::new());

    // A program read once is asked about every target with the same
    // answer, and writes back into its own language.
    let meta = translator.to_meta(&temperature, "javascript").unwrap();
    for to in ["nasm", "lean", "rust", "c", "javascript"] {
        assert_eq!(
            translator
                .unsupported_concepts_of_meta(&meta, to, Some("javascript"), Options::default())
                .unwrap(),
            translator
                .unsupported_concepts(&temperature, "javascript", to, Options::default())
                .unwrap(),
            "{to}"
        );
    }
    assert_eq!(
        translator
            .unsupported_concepts_of_meta(
                &meta,
                "javascript",
                Some("javascript"),
                Options::default()
            )
            .unwrap(),
        Vec::<(String, String)>::new()
    );
}

#[test]
fn scalar_operations_are_distinct_from_arrays_and_survive_fragments() {
    let translator = Translator::new();
    let source = "word = \"a😀é\"\nitems = [5, 6]\nprint(len(word))\nprint(word[1])\nprint(items[1])\nprint(\"😀\" > \"\u{e000}\")\n";
    let meta = translator.to_meta(source, "python").expect("read Python");
    let terms = terms_of(&meta);
    for term in ["text-length", "text-indexing", "Index", "text-comparison"] {
        assert!(terms.contains(term), "{term}");
    }
    let output = translator
        .translate_fragment(source, "python", "javascript", Options::default())
        .expect("translate fragment");
    let read_back = translator
        .to_meta(&output, "javascript")
        .expect("read helpers");
    assert!(terms_of(&read_back).contains("text-indexing"));
}

#[test]
fn scalar_sequence_parameters_use_the_managed_c_length() {
    let translator = Translator::new();
    let example = example("reverse-a-string");
    let (helper, _) = example.split_once("const input").unwrap();
    let source = format!(
        r#"{helper}
function count(chars) {{ return chars.length; }}
const letters = ut_scalar_characters("a😀");
console.log(count(letters));
"#
    );
    let written = translator
        .translate(&source, "javascript", "c", Mode::default())
        .unwrap();
    assert!(written.contains("count(letters, ut_file_length(letters))"));
    translator
        .translate(&written, "c", "javascript", Mode::default())
        .unwrap();
    assert!(
        translator
            .to_meta(&written.replace("ut_file_length(letters)", "1"), "c")
            .is_err()
    );
}

#[test]
fn scalar_operations_respect_target_text_storage() {
    let translator = Translator::new();
    let source = "word = \"a\\u0000😀\"\nprint(len(word))\n";
    let error = translator
        .translate(source, "python", "c", Mode::default())
        .expect_err("C cannot represent the literal");
    assert!(error.to_string().contains("NUL-terminated"), "{error}");
    for target in [
        "ada",
        "pascal",
        "objc",
        "c",
        "d",
        "nim",
        "zig",
        "julia",
        "perl",
        "javascript@es5",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "arm64",
        "nasm",
        "gas",
        "llvm",
        "jvm",
        "cil",
        "wat",
    ] {
        let written = translator
            .translate(
                &example("reverse-a-string"),
                "javascript",
                target,
                Mode::default(),
            )
            .expect("emit scalar sequence");
        let restored = translator
            .to_meta(&written, target)
            .expect("recover scalar sequence");
        assert!(
            terms_of(&restored).contains("text-character-iteration"),
            "{target}"
        );
        translator
            .translate(&written, target, "javascript", Mode::default())
            .expect("return scalar sequence");
    }
    for target in [
        "c",
        "objc",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "d",
        "nim",
        "pascal",
        "fortran",
        "bash",
        "ada",
        "zig",
        "julia",
        "matlab",
        "lean",
        "rocq",
        "gml",
        "wat",
        "jvm",
        "cil",
        "llvm",
        "arm64",
        "gas",
        "nasm",
    ] {
        let output = translator
            .translate(&example("substring"), "javascript", target, Mode::default())
            .expect("owned substring");
        let meta = translator.to_meta(&output, target).expect("read substring");
        assert!(terms_of(&meta).contains("text-substring"));
    }
    let fragment = translator
        .translate_fragment(
            "word = \"a😀é\"\nprint(word[1])\n",
            "python",
            "c",
            Options::default(),
        )
        .expect("write scalar indexing fragment");
    assert!(fragment.contains("static const char *ut_text("));
    let meta = translator
        .to_meta(&fragment, "c")
        .expect("read fragment with helpers");
    assert!(terms_of(&meta).contains("text-indexing"));
    let c = translator
        .translate(
            &example("string-length"),
            "javascript",
            "c",
            Mode::default(),
        )
        .expect("C supports UTF-8 scalar length");
    assert!(c.contains("0xC0"));
    assert!(terms_of(&translator.to_meta(&c, "c").expect("read C")).contains("text-length"));
}

#[test]
fn character_input_is_distinct_from_line_input() {
    let translator = Translator::new();
    let source = "import { readCharacter, readLine } from './common-library.mjs';\nconst first = readCharacter();\nconst second = readLine();\nconsole.log(first);\nconsole.log(second);\n";
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert!(terms_of(&meta).contains("character-input"));
    assert!(terms_of(&meta).contains("standard-input"));
    for target in [
        "bash",
        "lean",
        "rocq",
        "agda",
        "matlab",
        "fortran",
        "gml",
        "r",
        "lua",
        "lua@5.1",
        "javascript",
        "javascript@es5",
        "typescript",
        "python",
        "python@2",
        "ada",
        "pascal",
        "d",
        "nim",
        "julia",
        "dart",
        "zig",
        "go",
        "rust",
        "ruby",
        "c",
        "objc",
        "cpp",
        "java",
        "java@1.4",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "swift",
        "swift@1",
        "php",
        "php@5",
        "perl",
        "nasm",
        "gas",
        "arm64",
        "llvm",
        "jvm",
        "cil",
        "wat",
    ] {
        let written = translator
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap_or_else(|error| panic!("{target}: {error}"));
        let back = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
    }
    let only = source
        .replace("readCharacter, readLine", "readCharacter")
        .replace("readLine()", "readCharacter()");
    let written = translator
        .translate(&only, "javascript", "bash", Mode::default())
        .unwrap();
    assert!(written.contains("common_library.sh"));
    assert!(!written.contains("read_line"));
    let original = translator.to_meta(&only, "javascript").unwrap();
    let back = translator.to_meta(&written, "bash").unwrap();
    assert_eq!(meaning_difference(&original, &back), None);
}

#[test]
fn standard_input_preserves_order_independently_of_file_support() {
    let translator = Translator::new();
    let source = "import { readLine } from './common-library.mjs';\nconst first = readLine();\nconst second = readLine();\nconsole.log(first);\nconsole.log(second);\n";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let file = source
        .replace("readLine()", "readFile(\"input\")")
        .replace("readLine", "readFile");
    let file_meta = translator.to_meta(&file, "javascript").unwrap();
    for target in [
        "bash",
        "matlab",
        "gml",
        "zig",
        "php",
        "php@5",
        "python@2",
        "javascript@es5",
        "c",
        "objc",
        "cpp",
        "java",
        "java@1.4",
        "csharp",
        "csharp@5",
        "dart",
        "d",
        "nim",
        "julia",
        "go",
        "kotlin",
        "swift",
        "swift@1",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "perl",
        "fortran",
        "pascal",
        "ada",
        "r",
    ] {
        let written = translator
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap_or_else(|error| panic!("{target}: {error}"));
        let back = translator.to_meta(&written, target).unwrap();
        assert!(terms_of(&back).contains("standard-input"), "{target}");
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        let file_result =
            translator.from_meta(&file_meta, target, Some("javascript"), Mode::default());
        let recovered = translator.to_meta(&file_result.unwrap(), target).unwrap();
        assert!(terms_of(&recovered).contains("file-io"), "{target}");
        assert!(!terms_of(&recovered).contains("standard-input"), "{target}");
        assert_eq!(meaning_difference(&file_meta, &recovered), None, "{target}");
    }
    for (target, program) in [
        ("r", "cat(read_line())"),
        ("r", "source(\"other.R\")\ncat(read_line())"),
        ("javascript@es5", "console.log(utCommon.readLine());"),
        (
            "javascript@es5",
            "var utCommon = require('./other-common-library.cjs'); console.log(utCommon.readLine());",
        ),
        (
            "javascript@es5",
            "console.log(utCommon.readLine()); var utCommon = require('./common-library.cjs');",
        ),
        (
            "javascript@es5",
            "var utCommon = require('./common-library.cjs'); function f(utCommon) { return utCommon.readLine(); }",
        ),
        (
            "javascript@es5",
            "var utCommon = require('./common-library.cjs'); utCommon = other; console.log(utCommon.readLine());",
        ),
        ("php", "<?php\necho utReadLine(), \"\\n\";"),
        (
            "cpp",
            "int main() { std::cout << read_line() << \"\\n\"; return 0; }",
        ),
        (
            "java",
            "import example.CommonLibrary;\nclass Main { public static void main(String[] args) { System.out.println(CommonLibrary.readLine()); } }",
        ),
        (
            "csharp",
            "class Program { static void Main() { System.Console.WriteLine(CommonLibrary.ReadLine()); } }",
        ),
    ] {
        let back = translator.to_meta(program, target).unwrap();
        assert!(!terms_of(&back).contains("standard-input"), "{target}");
    }
}

#[test]
fn scalar_indexing_and_ordering_use_unicode_values() {
    let translator = Translator::new();
    let source =
        "word = \"a😀é\"\nprint(len(word))\nprint(word[1])\nprint(\"😀\" > \"\u{e000}\")\n";
    let meta = translator.to_meta(source, "python").unwrap();
    for target in ["nim", "julia", "d", "lean", "rocq"] {
        let written = translator
            .from_meta(&meta, target, Some("python"), Mode::default())
            .unwrap_or_else(|error| panic!("{target}: {error}"));
        let back = translator.to_meta(&written, target).unwrap();
        for term in ["text-length", "text-indexing", "text-comparison"] {
            assert!(terms_of(&back).contains(term), "{term} in {target}");
        }
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
    }
}

#[test]
fn bash_file_binding_requires_adjacent_library() {
    let translator = Translator::new();
    for (prefix, bound) in [
        (r#"source "$(dirname "$0")/common_library.sh""#, true),
        (r#"source "./common_library.sh""#, false),
        (r#"source '$(dirname "$0")/common_library.sh'"#, false),
        ("", false),
    ] {
        let meta = translator
            .to_meta(&format!("{prefix}\nread_file_bytes input\n"), "bash")
            .unwrap();
        assert_eq!(terms_of(&meta).contains("file-bytes"), bound, "{prefix}");
    }
}

#[test]
fn zig_file_slice_can_be_reassigned() {
    let translator = Translator::new();
    let source = "import { readFileBytes, writeFileBytes } from \"./common-library.mjs\";\nlet bytes = readFileBytes(\"in\");\nbytes = readFileBytes(\"more\");\nwriteFileBytes(\"out\", bytes);";
    let meta = translator.to_meta(source, "javascript").unwrap();
    let zig = translator
        .from_meta(&meta, "zig", Some("javascript"), Mode::default())
        .unwrap();
    assert!(zig.contains(r#"var bytes = common_library.readFileBytes("in");"#));
    let back = translator.to_meta(&zig, "zig").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn file_buffers_retain_lengths_across_aliases_and_mutations() {
    let translator = Translator::new();
    for body in [
        "writeFileBytes(\"out\", readFileBytes(\"in\"));",
        "const bytes = readFileBytes(\"in\");\nconsole.log(bytes.length);\nbytes[0] = 255;\nwriteFileBytes(\"out\", bytes);",
        "const bytes = [0, 128, 255];\nwriteFileBytes(\"out\", bytes);",
        "writeFileBytes(\"out\", [0, 128, 255]);",
        "writeFileBytes(\"out\", []);",
        "const bytes = [];\nwriteFileBytes(\"out\", bytes);",
        "const bytes = readFileBytes(\"in\");\nconst saved = bytes;\nwriteFileBytes(\"out\", saved);",
    ] {
        let source = format!(
            "import {{ readFileBytes, writeFileBytes }} from './common-library.mjs';\n{body}"
        );
        let meta = translator.to_meta(&source, "javascript").unwrap();
        for target in ["c", "objc", "bash", "matlab", "gml", "zig", "swift@1"] {
            let written = translator
                .from_meta(&meta, target, Some("javascript"), Mode::default())
                .unwrap();
            let back = translator.to_meta(&written, target).unwrap();
            assert_eq!(meaning_difference(&meta, &back), None, "{target} {written}");
        }
    }
}

#[test]
fn host_bindings_preserve_nested_and_named_byte_arrays() {
    let translator = Translator::new();
    for source in [
        include_str!("../../examples/programs/library/copy-file-bytes.js"),
        include_str!("../../examples/programs/palindrome-detection.js"),
        "import { readFileBytes, writeFileBytes } from './common-library.mjs';\nwriteFileBytes(\"out\", readFileBytes(\"in\"));",
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        for target in ["lean", "rocq", "fortran", "pascal", "ada"] {
            let written = translator
                .from_meta(&meta, target, Some("javascript"), Mode::default())
                .unwrap();
            let back = translator.to_meta(&written, target).unwrap();
            assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        }
    }
}

#[test]
fn integer_results_accumulated_from_text_keep_their_width() {
    let translator = Translator::new();
    let fold = "function fold(line) {\n  let value = 0;\n  for (let i = 0; i < line.length; i += 1) {\n    value = value * 10 + 3;\n  }\n  return value;\n}\nconst answer = fold('abcdefghij');\n";
    let source = format!("{fold}console.log(answer);\n");
    let meta = translator.to_meta(&source, "javascript").unwrap();
    for (target, binding) in [
        ("c", "long long answer"),
        ("objc", "long long answer"),
        ("cpp", "long long answer"),
        ("java", "long answer"),
        ("java@1.4", "long answer"),
        ("csharp", "long answer"),
        ("csharp@5", "long answer"),
        ("kotlin", "val answer: Long"),
        ("r", "value <- 0\n"),
    ] {
        let written = translator
            .from_meta(&meta, target, Some("javascript"), Mode::default())
            .unwrap();
        assert!(written.contains(binding), "{target}: {written}");
        let back = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
    }
    let indexed = format!(
        "{}const items = [1, 2, 3, 4];\nconsole.log(items[answer]);\n",
        fold.replace("abcdefghij", "a")
    );
    let meta = translator.to_meta(&indexed, "javascript").unwrap();
    let written = translator
        .from_meta(&meta, "java", Some("javascript"), Mode::default())
        .unwrap();
    assert!(written.contains("int answer = fold("));
    assert!(written.contains("int fold("));
}

#[test]
fn sqlite_blob_snapshots_keep_the_file_status_fragment() {
    let translator = Translator::new();
    let source = r#"import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const path = "in'put";
let fileData = readFileBytes(path);
const copy = fileData;
writeFileBytes(path, readFileBytes("other"));
process.stdout.write(String(0));
fileData = readFileBytes(path);
writeFileBytes("old", copy);
console.log(42);
writeFileBytes("new", fileData);"#;
    let meta = translator.to_meta(source, "javascript").unwrap();
    let sql = translator
        .translate(source, "javascript", "sql", Mode::default())
        .unwrap();
    assert!(sql.contains("'in''put'"));
    assert!(sql.contains("UPDATE v_file_data SET value = readfile("));
    assert_eq!(
        meaning_difference(&meta, &translator.to_meta(&sql, "sql").unwrap()),
        None
    );
    for invalid in [
        format!("SELECT 1;\n{sql}"),
        format!(".output stderr\n{sql}"),
        sql.replace("BLOB NOT NULL", "BLOB"),
        sql.replace("BLOB", "TEXT"),
        sql.replace("UPDATE v_file_data", "UPDATE v_missing"),
        sql.replace("INSERT INTO v_copy", "INSERT INTO v_file_data"),
        sql.replace("readfile(", "length("),
        sql.replace("SELECT 0;", "SELECT '0';"),
        sql.replace(r#".separator "|" """#, r#".separator "|" "x""#),
        sql.replace(r#".separator "|" "\n""#, ".output stdout"),
    ] {
        assert!(translator.to_meta(&invalid, "sql").is_err(), "{invalid}");
    }
}

#[test]
fn sqlite_stream_queries_preserve_comparisons_and_early_returns() {
    let translator = Translator::new();
    for contract in [
        include_str!("../../examples/rosetta/469.json"),
        include_str!("../../examples/rosetta/1541.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(contract).unwrap();
        for (from, to, source) in [
            ("javascript", "sql", task["source"].as_str().unwrap()),
            (
                "sql",
                "javascript",
                task["sources"]["sql"].as_str().unwrap(),
            ),
        ] {
            let input = translator.to_meta(source, from).unwrap();
            let output = translator
                .translate(source, from, to, Mode::default())
                .unwrap();
            let back = translator.to_meta(&output, to).unwrap();
            assert_eq!(meaning_difference(&input, &back), None, "{from}: {output}");
        }
    }
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/469.json")).unwrap();
    let sql = task["sources"]["sql"].as_str().unwrap();
    for (from, to) in [
        ("10 * i_value", "11 * i_value"),
        ("ut_read_line()", "'1'"),
        ("ut_emit(", "length("),
        ("i_digit + 1", "i_digit + 2"),
        ("ut_pc = 0", "ut_pc = 1"),
        ("WHERE ut_row IS NOT NULL", "WHERE ut_row IS NULL"),
        ("ut_compare(", "ut_emit("),
        ("CASE WHEN", "CASE WHEN ut_read_line() OR"),
        ("i_digit < 10", "i_digit < 9007199254740992"),
    ] {
        let changed = sql.replacen(from, to, 1);
        assert_ne!(sql, changed);
        assert!(translator.to_meta(&changed, "sql").is_err(), "{from}");
    }
}

#[test]
fn distinguishes_utf8_append_from_replacement_across_the_file_writers() {
    let source = r#"import { appendFile, writeFile } from './common-library.mjs';
writeFile("history.txt", "first");
appendFile("history.txt", "last");
"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert!(terms_of(&meta).contains("file-append"));
    for language in [
        "lean",
        "rocq",
        "agda",
        "bash",
        "blood",
        "kova",
        "rattle",
        "matlab",
        "fortran",
        "gml",
        "python",
        "ada",
        "pascal",
        "d",
        "nim",
        "julia",
        "dart",
        "zig",
        "go",
        "rust",
        "javascript@es5",
        "typescript",
        "ruby",
        "r",
        "lua",
        "c",
        "objc",
        "cpp",
        "php",
        "php@5",
        "perl",
        "java",
        "java@1.4",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "vb",
        "swift",
        "swift@1",
        "nasm",
        "gas",
        "arm64",
        "wat",
        "jvm",
        "cil",
        "llvm",
        "english",
    ] {
        let written = translator
            .from_meta(&meta, language, Some("javascript"), Mode::default())
            .unwrap();
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(
            meaning_difference(&meta, &back),
            None,
            "{language} {written}"
        );
    }
    let other = translator
        .to_meta(r#"appendFile("a", "b");"#, "javascript")
        .unwrap();
    assert!(!terms_of(&other).contains("file-append"));
}

#[test]
fn retains_path_operations_and_the_byte_count_in_both_directions() {
    let source = r#"import { isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile } from './common-library.mjs';
makeDirectory("docs");
const names = listDirectory("docs");
if (isDirectory("docs") && isFile("a") && !isSymlink("a")) {
  const target = realPath("a");
  const size = fileSize("a");
  if (tryTruncateFile("a", size - 1)) {
    renamePath("a", "b");
    removeFile("b");
  }
}
removeDirectory("docs");
"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "javascript").unwrap();
    assert!(terms_of(&meta).contains("filesystem"));
    for language in [
        "lean",
        "rocq",
        "agda",
        "bash",
        "blood",
        "kova",
        "rattle",
        "matlab",
        "gml",
        "r",
        "lua",
        "lua@5.1",
        "ada",
        "pascal",
        "fortran",
        "d",
        "nim",
        "julia",
        "dart",
        "zig",
        "c",
        "objc",
        "swift",
        "swift@1",
        "vb",
        "csharp",
        "csharp@5",
        "kotlin",
        "scala",
        "scala@2.9",
        "groovy",
        "cpp",
        "ruby",
        "java",
        "php",
        "php@5",
        "perl",
        "javascript@es5",
        "go",
        "python",
        "rust",
        "typescript",
        "nasm",
        "gas",
        "arm64",
        "wat",
        "jvm",
        "cil",
        "llvm",
        "english",
    ] {
        let written = translator
            .from_meta(&meta, language, Some("javascript"), Mode::default())
            .unwrap();
        if language == "java" {
            assert!(written.contains("long size = CommonLibrary.fileSize("));
        }
        if language == "perl" {
            assert!(written.contains("use utf8;"));
        }
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(
            meaning_difference(&meta, &back),
            None,
            "{language} {written}"
        );
    }
    let unrelated = translator
        .to_meta(
            "program main\n    call make_directory('docs')\nend program main\n",
            "fortran",
        )
        .unwrap();
    assert!(!terms_of(&unrelated).contains("filesystem"));
}

#[test]
fn wide_native_byte_arrays_random_bounds_and_literal_results() {
    let translator = Translator::new();
    let source = r#"import { readFileBytes, writeFileBytes } from "./common-library.mjs";
const bytes = readFileBytes("data");
console.log(bytes[0] + 4294967295);
writeFileBytes("copy", bytes);"#;
    let draw = r#"function draw(seed) {
  return [seed, seed + 1];
}
const pair = draw(Math.floor(Math.random() * 2147483646));
console.log(pair[0] + 4294967295);"#;
    for (code, language, spelling) in [
        (source, "java", "CommonLibrary.readWideFileBytes"),
        (source, "cpp", "read_wide_file_bytes"),
        (draw, "java", "ut_random_below(2147483646)"),
        (draw, "java", "return new long[]"),
    ] {
        let meta = translator.to_meta(code, "javascript").unwrap();
        let written = translator
            .from_meta(&meta, language, Some("javascript"), Mode::default())
            .unwrap();
        assert!(written.contains(spelling), "{written}");
        let back = translator.to_meta(&written, language).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{written}");
    }
}

#[test]
fn c_owns_array_results_and_checks_the_length_of_file_arguments() {
    let translator = Translator::new();
    let alias = "function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); const saved = a; a = pair(n + 1); return saved[1]; } console.log(run(3));";
    let meta = translator.to_meta(alias, "javascript").unwrap();
    assert!(
        translator
            .from_meta(&meta, "c", Some("javascript"), Mode::default())
            .is_err()
    );
    for (source, expected, invalid) in [
        (
            "function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(2); a = pair(3); return a[1]; } console.log(run(3));",
            "ut_heap_replace(a, pair(2))",
            "a = pair(2)",
        ),
        (
            "function pair(n) { return [n, n + 1]; } function run(n) { let a = [n]; a = pair(a[0]); return a.length; } console.log(run(3));",
            "ut_heap_replace(a, pair(a[0]))",
            "ut_heap_replace(b, pair(a[0]))",
        ),
        (
            "function pair(n) { return [n, n + 1]; } function run(n) { let a = pair(n); a = pair(n + 1); return a[1]; } console.log(run(3));",
            "ut_heap_replace(a, pair(n + 1))",
            "ut_heap_replace(a, other(n + 1))",
        ),
        (
            "function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));",
            "ut_heap_borrow(a, seed, ut_count2)",
            "ut_heap_borrow(a, seed, ut_count)",
        ),
        (
            "function next(data) { return [data[0] + 1]; } function run(seed) { let a = seed; a = next(a); return a[0] + a.length; } console.log(run([2, 4]));",
            "ut_heap_replace(a, next(a, ut_heap_size(a)))",
            "ut_heap_replace(a, next(a, 2))",
        ),
        (
            "function pair(n) { return [n, n + 1]; } const a = pair(3); console.log(a[0]);",
            "ut_heap_take(a, pair(3))",
            "ut_heap_take(a, other(3))",
        ),
        (
            "function make(n) { const data = new Array(n).fill(0); return data; } const a = make(3); console.log(a.length);",
            "ut_heap_from_heap(data)",
            "ut_heap_from_array(data)",
        ),
        (
            "function make(n) { const data = new Array(0).fill(0); return data; } const a = make(3); console.log(a.length);",
            "ut_heap_i32(data, 0, ut_empty_array)",
            "ut_heap_i32(data, 1, 0)",
        ),
        (
            "function make(n) { const data = new Array(3).fill(0); return data; } const a = make(3); console.log(a.length);",
            "ut_heap_from_array(data)",
            "ut_heap_from_heap(data)",
        ),
        (
            r#"import {readFileBytes} from "./common-library.mjs";
function count(bytes) { return bytes.length; } const data = readFileBytes("in"); console.log(count(data));"#,
            "count(data, ut_file_length(data))",
            "count(data, ut_file_length(other))",
        ),
        (
            r#"import {writeFileBytes} from "./common-library.mjs";
function make(n) { const data = new Array(n).fill(1); return data; } const a = make(0); writeFileBytes("out", a);"#,
            "ut_heap_write(\"out\", a)",
            "ut_heap_write(\"out\", data)",
        ),
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        let written = translator
            .from_meta(&meta, "c", Some("javascript"), Mode::default())
            .unwrap();
        assert!(written.contains(expected), "{written}");
        if expected.starts_with("ut_heap_replace(") {
            assert!(written.contains("ut_heap_element *ut_heap_adopt"));
        }
        let back = translator.to_meta(&written, "c").unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{written}");
        assert!(
            translator
                .to_meta(&written.replace(expected, invalid), "c")
                .is_err()
        );
    }
}

#[test]
fn machine_targets_round_trip_boolean_output_typed_collections_and_filesystem_calls() {
    let translator = Translator::new();
    for source in [
        r#"function main() { console.log("started"); } main();"#,
        "const flag = true; console.log(7 < 9); console.log(false); console.log(flag); console.log(9.2 < 8.5);",
        r#"
import { mapCreate, mapSet, mapGet, mapHas } from '../../common-library/common-library.mjs';
const items = mapCreate();
mapSet(items, "key", -3.5);
console.log(mapHas(items, "key"));
console.log(Math.abs(mapGet(items, "key")));
"#,
        r#"
import { appendFile, isFile, isDirectory, isSymlink, listDirectory, realPath, fileSize, makeDirectory, removeDirectory, removeFile, renamePath, tryTruncateFile } from './common-library.mjs';
makeDirectory("docs");
appendFile("docs/a", "abc");
const entries = listDirectory("docs");
console.log(entries[0]);
console.log(isDirectory("docs"));
console.log(isFile("docs/a"));
console.log(isSymlink("docs/a"));
console.log(realPath("docs/a"));
console.log(tryTruncateFile("docs/a", fileSize("docs/a") - 1));
renamePath("docs/a", "docs/b");
removeFile("docs/b");
removeDirectory("docs");
"#,
    ] {
        let meta = translator.to_meta(source, "javascript").unwrap();
        for target in ["wat", "nasm", "gas", "arm64", "llvm", "cil", "jvm"] {
            let written = translator
                .from_meta(&meta, target, Some("javascript"), Mode::default())
                .unwrap_or_else(|error| panic!("{target}: {error}"));
            let back = translator.to_meta(&written, target).unwrap();
            assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        }
    }
}

#[test]
fn round_trips_bash_array_growth_and_rejects_unsafe_words_and_bindings() {
    let translator = Translator::new();
    for source in [
        "const vals=[1,2]; let j=7; if(j>1) vals.push(j+1); console.log(vals[2]);",
        "const vals=[1]; let j=7; if(j>1) vals[0]=j; else vals.push(j); console.log(vals[0]);",
        r#"const vals=["seed"]; vals.push("two words"); console.log(vals[1]);"#,
    ] {
        let expected = translator.to_meta(source, "javascript").unwrap();
        let output = translator
            .from_meta(&expected, "bash", Some("javascript"), Mode::default())
            .unwrap();
        assert!(output.contains("vals+=("));
        let read = translator.to_meta(&output, "bash").unwrap();
        assert_eq!(meaning_difference(&expected, &read), None);
    }
    for bad in [
        "v+=(3)",
        "v=1\nv+=(3)",
        "v[0]=1\nv+=(3)",
        "v=(1)\nv+=(2 3)",
        "v=(1)\nv+=($x)",
        "v=(1)\nv+=((3))",
    ] {
        assert!(translator.to_meta(bad, "bash").is_err(), "{bad}");
    }
}

#[test]
fn recovers_bounded_array_growth_only_for_an_exact_capacity() {
    let translator = Translator::new();
    for target in ["objc", "fortran", "matlab", "gml"] {
        for source in [
            "const vals=[]; vals.push(5); vals.push(9); console.log(vals[1]);",
            "const vals=[2,3]; for(let i=0;i<3;i+=1) { vals.push(vals[i]+1); } console.log(vals[4]);",
        ] {
            let meta = translator.to_meta(source, "javascript").unwrap();
            let output = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            assert!(output.contains("ut_used_vals"));
            let read = translator.to_meta(&output, target).unwrap();
            assert_eq!(meaning_difference(&meta, &read), None, "{target}");
            let changed = output.replace("ut_used_vals", "unrelated");
            let ordinary = translator.to_meta(&changed, target).unwrap();
            assert!(!terms_of(&ordinary).contains("array-growth"));
        }
        let observed = "const vals=[2]; vals.push(3); console.log(vals.length); vals.push(4);";
        let written = translator
            .translate(observed, "javascript", target, Mode::default())
            .unwrap();
        if target == "objc" {
            assert!(written.contains("ut_heap_length(vals)"));
        }
        assert!(!written.contains("ut_used_vals"));
        let meta = translator.to_meta(observed, "javascript").unwrap();
        let read = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &read), None);
    }
}

#[test]
fn copies_characters_without_terminators_in_rattle_and_gamemaker() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12142.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for (target, writer) in [("rattle", "print!("), ("gml", "ut_print_integer(ch);")] {
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent, "{:?}", result.differences);
        assert!(result.translation.contains("read_character()"));
        assert!(result.translation.contains(writer));
    }
}
