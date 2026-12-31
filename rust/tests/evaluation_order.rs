//! C-family evaluation ordering and guarded temporary recognition.
use universal_translator::meta::{Node, same_meaning, walk};
use universal_translator::{Mode, Options, Translator, check_equivalence};
const SOURCE: &str = include_str!("../../examples/arithmetic/evaluation.py");
fn contains(tree: &Node, kind: &str) -> bool {
    let mut found = false;
    walk(tree, |n| found |= n.is(kind));
    found
}
#[test]
fn sequences_scalar_calls_and_arithmetic_at_original_expression_sites() {
    let t = Translator::new();
    let meta = t.to_meta(SOURCE, "python").unwrap();
    for to in ["c", "cpp", "objc"] {
        let written = t
            .from_meta(&meta, to, Some("python"), Mode::default())
            .unwrap();
        assert!(written.contains(" = first()"));
        assert!(written.contains(" = second()"));
        let read = t.to_meta(&written, to).unwrap();
        assert!(contains(&read, "ExpressionSequence"));
        let rebuilt = t.from_meta(&read, "cpp", None, Mode::default()).unwrap();
        assert!(rebuilt.contains("ut_evaluation1 = first()"));
        let round_trip = t.from_meta(&read, "python", None, Mode::default()).unwrap();
        assert!(same_meaning(
            &meta,
            &t.to_meta(&round_trip, "python").unwrap()
        ));
    }
}
#[test]
fn keeps_user_comma_expressions_and_assignments() {
    let t = Translator::new();
    let meta = t
        .to_meta(
            "int main(void) { int x = 0; printf(\"%d\\n\", (x = 2, x + 1)); return 0; }",
            "c",
        )
        .unwrap();
    assert!(contains(&meta, "ExpressionSequence"));
    assert!(contains(&meta, "AssignmentExpression"));
    let written = t
        .from_meta(&meta, "c", Some("python"), Mode::default())
        .unwrap();
    assert!(written.contains("((x = 2), x + 1)"));
}
#[test]
fn preserves_escaping_rebound_reordered_and_changed_temporaries() {
    let t = Translator::new();
    let written=t.translate("def first():\n    return 7\n\ndef second():\n    return 3\n\nprint(first() // second())\n","python","c",Mode::default()).unwrap();
    for invalid in [
        written.replace("int ut_evaluation1 = 0;", "int ut_evaluation1 = 9;"),
        written.replace(
            "ut_integer_floor_divide(ut_evaluation1, ut_evaluation2)",
            "ut_integer_floor_divide(ut_evaluation2, ut_evaluation1)",
        ),
        written.replace(
            "int ut_evaluation1 = 0;",
            "int ut_evaluation1 = 0; printf(\"%d\\n\", ut_evaluation1);",
        ),
        written
            .replace("ut_evaluation1 = first()", "ut_evaluation1 = second()")
            .replace("ut_evaluation2 = second()", "ut_evaluation1 = second()"),
    ] {
        let read = t.to_meta(&invalid, "c").unwrap();
        assert!(contains(&read, "ExpressionSequence"), "{invalid}");
        let refusals = t
            .unsupported_concepts_of_meta(&read, "python", None, Default::default())
            .unwrap();
        let (concept, reason) = &refusals[0];
        assert_eq!(concept, "native-c-expression");
        assert_eq!(
            t.from_meta(&read, "python", None, Mode::default())
                .unwrap_err()
                .message,
            format!("python does not support {concept}: {reason}")
        );
    }
}
#[test]
fn avoids_collisions_and_preserves_nested_returns() {
    let t = Translator::new();
    let meta=t.to_meta("def first():\n    return 7\n\ndef combine(left, right):\n    ut_evaluation1 = 8\n    return first() - ut_evaluation1\n\nprint(combine(first(), 3))\n","python").unwrap();
    let written = t
        .from_meta(&meta, "c", Some("python"), Mode::default())
        .unwrap();
    assert!(written.contains("int ut_evaluation2 = 0;"));
    let round_trip = t
        .translate(&written, "c", "python", Mode::default())
        .unwrap();
    assert!(same_meaning(
        &meta,
        &t.to_meta(&round_trip, "python").unwrap()
    ));
}

#[test]
fn preserves_stream_assignment_declaration_and_header() {
    let t = Translator::new();
    let stream = include_str!("../../examples/programs/library/c-stdio-stream.c");
    for to in ["c", "cpp", "objc"] {
        for declaration in ["int byte;", "int byte = 0;"] {
            let input = stream.replace("int byte;", declaration);
            let output = t.translate(&input, "c", to, Mode::default()).unwrap();
            assert!(output.contains(declaration));
            assert_eq!(output.matches("<stdio.h>").count(), 1);
            assert!(same_meaning(
                &t.to_meta(&input, "c").unwrap(),
                &t.to_meta(&output, to).unwrap()
            ));
        }
    }
    let local = stream.replace("<stdio.h>", "\"stdio.h\"");
    assert!(
        !t.translate(&local, "c", "cpp", Mode::default())
            .unwrap()
            .contains("stdio.h")
    );
    assert!(
        t.from_meta(
            &t.to_meta(&local, "c").unwrap(),
            "rust",
            Some("c"),
            Mode::default()
        )
        .unwrap_err()
        .message
        .contains("native-c-expression")
    );
}

#[test]
fn lowers_standard_byte_streams_to_explicit_reads_and_writes() {
    let t = Translator::new();
    let stream = include_str!("../../examples/programs/library/c-stdio-stream.c");
    for to in [
        "javascript",
        "javascript@es5",
        "typescript",
        "python",
        "python@2",
        "rust",
        "ruby",
        "java",
        "java@1.4",
        "php",
        "perl",
        "lua",
        "kotlin",
        "scala",
        "groovy",
        "csharp",
        "go",
        "swift",
        "swift@1",
        "swift@2",
        "dart",
        "fortran",
        "pascal",
        "ada",
        "bash",
        "vb",
        "r",
        "zig",
        "gml",
        "lean",
        "matlab",
        "julia",
        "nim",
        "d",
        "crystal",
        "nasm",
        "gas",
        "arm64",
        "llvm",
        "jvm",
        "cil",
        "wat",
        "english",
        "minimal-arabic",
        "chinese",
    ] {
        let check = check_equivalence(&t, (stream, "c"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
    let ada = t.translate(stream, "c", "ada", Mode::default()).unwrap();
    assert_eq!(ada.matches(":= ut_read_byte;").count(), 2);
    let python = t.translate(stream, "c", "python", Mode::default()).unwrap();
    let changed = python.replace("    byte = ut_read_byte()", "    byte = -1");
    assert!(
        !check_equivalence(
            &t,
            (stream, "c"),
            (Some(&changed), "python"),
            Options::default()
        )
        .unwrap()
        .equivalent
    );
    let filtered = stream
        .replace("byte", "octet")
        .replace("getchar()", "fgetc(stdin)")
        .replace(
            "putchar(octet);",
            "if (octet != 13) { fputc(octet + 1, stdout); }",
        );
    let js = t
        .translate(&filtered, "c", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("ut_write_byte(octet + 1)"));
    assert_eq!(js.matches("octet = ut_read_byte()").count(), 2);
}

#[test]
fn writes_independent_byte_operations_in_c_family_targets() {
    let t = Translator::new();
    let stream = include_str!("../../examples/programs/library/c-stdio-stream.c");
    let english = t
        .translate(stream, "c", "english", Mode::default())
        .unwrap();
    for to in ["c", "cpp", "objc"] {
        let report =
            check_equivalence(&t, (&english, "english"), (None, to), Options::default()).unwrap();
        assert!(report.equivalent, "{to}: {:?}", report.differences);
        let code = t
            .translate(&english, "english", to, Mode::default())
            .unwrap();
        assert!(code.contains("static int ut_read_byte(void)"));
        assert!(code.contains("putchar((unsigned char)value)"));
    }
}

#[test]
fn refuses_unproven_byte_streams() {
    let t = Translator::new();
    let stream = include_str!("../../examples/programs/library/c-stdio-stream.c");
    for source in [
        stream.replace("<stdio.h>", "<stdio.h>\n#include \"other.h\""),
        stream.replace("int byte;", "unsigned int byte;"),
        stream.replace("int byte;", "int byte = setup();"),
        stream.replace("putchar(byte);", "continue;"),
        stream.replace("putchar(byte);", "putc(byte, stderr);"),
        stream.replace("getchar()", "getc(other)"),
        stream.replace("putchar(byte);", "consume(byte);"),
        stream.replace("!= EOF", "== EOF"),
    ] {
        assert!(
            t.translate(&source, "c", "python", Mode::default())
                .unwrap_err()
                .message
                .contains("native-c-expression"),
            "{source}"
        );
    }
}

#[test]
fn extracts_cpp_words_and_signed_ints_before_a_guarded_throw() {
    let t = Translator::new();
    let source = include_str!("../../examples/programs/library/cpp-stream-extraction.cpp");
    for to in [
        "javascript",
        "java",
        "java@1.4",
        "python",
        "rust",
        "go",
        "c",
        "r",
        "zig",
        "bash",
        "english",
        "chinese",
        "nasm",
        "gas",
        "arm64",
        "llvm",
        "wat",
        "cil",
        "jvm",
    ] {
        let report =
            check_equivalence(&t, (source, "cpp"), (None, to), Options::default()).unwrap();
        assert!(report.equivalent, "{to}: {:?}", report.differences);
    }
    let native = t.translate(source, "cpp", "cpp", Mode::default()).unwrap();
    assert!(native.contains("std::cin >> label >> count"));
    assert!(native.contains("error.what()"));
    for changed in [
        source.replace("label >> count", "count >> label"),
        source.replace("int count", "long count"),
        source.replace("int count = 0", "int count = 42"),
        source.replace("throw std::invalid_argument", "throw std::runtime_error"),
        source.replace("error.what()", "error.other()"),
        source.replace("std::cin", "custom"),
    ] {
        for target in ["javascript", "c"] {
            assert!(
                t.translate(&changed, "cpp", target, Mode::default())
                    .is_err(),
                "{target}: {changed}"
            );
        }
    }
}

#[test]
fn pure_nested_arithmetic_needs_no_c_evaluation_temporaries() {
    let t = Translator::new();
    let source = "rank = 7\nstep = 3\nrank += (rank - 1) // (step - 1)\nprint(rank)\n";
    let meta = t.to_meta(source, "python").unwrap();
    for to in ["c", "cpp", "objc"] {
        let out = t.translate(source, "python", to, Mode::default()).unwrap();
        let read = t.to_meta(&out, to).unwrap();
        assert!(!contains(&read, "ExpressionSequence"));
        assert!(same_meaning(&meta, &read));
        let calls = t.translate("def step():\n    print(2)\n    return 3\nrank = 7\nprint(rank + (rank - 1) // step())\n", "python", to, Mode::default()).unwrap();
        assert!(contains(
            &t.to_meta(&calls, to).unwrap(),
            "ExpressionSequence"
        ));
    }
}

#[test]
fn guards_fortran_calls_in_logical_assignments_and_returns() {
    let t = Translator::new();
    let source = "function echo(value) { console.log(7); return value; }
        function trial(i, j) {
            let x = echo(i) && echo(j);
            x = x || echo(j);
            return x && (i || echo(j));
        }
        console.log(trial(false, true));";
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "fortran"),
        Options::default(),
    )
    .unwrap();
    let code = result.translation;
    assert_eq!(code.matches("if (ut_guard .eqv.").count(), 4, "{code}");
    assert_eq!(code.matches("x = ut_guard").count(), 2, "{code}");
    assert!(code.contains("trial_result = ut_guard"), "{code}");
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(
        t.to_meta(&code.replace("x = ut_guard", "x = i"), "fortran")
            .is_err()
    );
}

#[test]
fn runs_bash_logical_calls_only_in_the_selected_branch_of_a_value() {
    let t = Translator::new();
    let source = "function probe(value) { console.log(7); return value; }
        function trial(i, j) {
            const x = probe(i) && probe(j);
            const y = probe(i) || probe(j);
            return x || (y && probe(j));
        }
        if (trial(false, true)) { console.log(1); }";
    let result = check_equivalence(
        &t,
        (source, "javascript"),
        (None, "bash"),
        Options::default(),
    )
    .unwrap();
    let code = result.translation;
    assert_eq!(code.matches("} && REPLY=1 || REPLY=0").count(), 3, "{code}");
    assert!(result.equivalent, "{:?}", result.differences);
    assert!(
        t.to_meta(&code.replace("|| REPLY=0", "|| REPLY=1"), "bash")
            .is_err()
    );
}

#[test]
fn restores_bash_logical_arguments_before_testing_outer_calls() {
    let source = "function probe(value) { console.log(7); return value; }
        if (probe(probe(false) && probe(true)) && probe(true)) { console.log(1); }
        if (probe(probe(true) || probe(false)) || probe(false)) { console.log(2); }";
    let result = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "bash"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent, "{:?}", result.differences);
}
