//! A printed real in Fortran, Pascal, Ada and Lean: the routine the writer
//! emits and the reader drops. The JavaScript twin is
//! js/tests/real-printing.test.js.

use std::path::{Path, PathBuf};
use universal_translator::{Mode, Options, Translator};

/// Each target with its file extension, the name of its routine and a real
/// printed through it.
const TARGETS: [(&str, &str, &str, &str); 4] = [
    ("fortran", "f90", "real_text", "real_text(ratio)"),
    ("pascal", "pas", "RealText", "RealText(Ratio)"),
    ("ada", "adb", "Real_Text", "Real_Text (Ratio)"),
    ("lean", "lean", "realText", "realText ratio"),
];
const PROGRAM: &str = "let ratio = 98.6;\nratio = ratio / 3;\nconsole.log(ratio);\n";

fn translate(source: &str, from: &str, to: &str) -> String {
    Translator::new()
        .translate(source, from, to, Mode::default())
        .unwrap_or_else(|error| panic!("{from} to {to}: {error}"))
}

fn write(source: &str, target: &str) -> String {
    translate(source, "javascript", target)
}

fn read(source: &str, language: &str) -> String {
    translate(source, language, "javascript")
}

fn examples() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("examples")
}

fn text(path: &Path) -> String {
    std::fs::read_to_string(path).unwrap_or_else(|error| panic!("{}: {error}", path.display()))
}

/// The sample programs of examples/printing/reals.
fn samples() -> Vec<PathBuf> {
    let mut samples: Vec<_> = std::fs::read_dir(examples().join("printing/reals"))
        .expect("the sample programs")
        .map(|entry| entry.expect("a sample").path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "js"))
        .collect();
    samples.sort();
    samples
}

#[test]
fn escapes_literal_opening_braces_after_backslashes_in_lean_interpolation() {
    let source = include_str!("../../examples/printing/lean-braces.js");
    let lean = write(source, "lean");
    assert!(lean.contains(r#"s!"\{a} \\\{b} \\\\\{c} \"quoted\" {realText ratio}""#));
    assert_eq!(read(&lean, "lean"), source);
}

#[test]
fn writes_the_committed_translations_of_the_sample_programs() {
    let samples = samples();
    assert_eq!(samples.len(), 4);
    for sample in &samples {
        let source = text(sample);
        for (target, extension, ..) in TARGETS {
            let path = sample.with_extension(extension);
            assert_eq!(
                write(&source, target),
                text(&path),
                "{} is not what the translator writes",
                path.display()
            );
        }
    }
}

#[test]
fn reads_a_translation_back_without_the_routine() {
    for sample in samples() {
        let source = read(&text(&sample), "javascript");
        for (target, extension, ..) in TARGETS {
            let path = sample.with_extension(extension);
            let written = text(&path);
            // Written again in its own language, the text is the same text.
            assert_eq!(
                translate(&written, target, target),
                written,
                "{} is rewritten differently",
                path.display()
            );
            // Read back, it is the JavaScript program: no call of the routine left.
            assert_eq!(read(&written, target), source, "{}", path.display());
        }
    }
}

#[test]
fn writes_the_committed_translations_of_the_program_with_reals() {
    let programs = examples().join("programs");
    let source = text(&programs.join("temperature-conversion.js"));
    let translator = Translator::new();
    for (target, extension, ..) in TARGETS {
        let path = programs.join(format!(
            "translated/temperature-conversion/temperature-conversion.{extension}"
        ));
        assert!(
            write(&source, target) == text(&path),
            "{} is not what the translator writes",
            path.display()
        );
        assert_eq!(
            translator
                .unsupported_concepts(&source, "javascript", target, Options::default())
                .unwrap(),
            vec![],
            "{target}"
        );
    }
}

#[test]
fn prints_a_real_through_the_routine_and_an_integer_as_it_is() {
    for (target, _, name, call) in TARGETS {
        let written = write(PROGRAM, target);
        assert!(written.contains(call), "{target}: {written}");
        let definitions = match target {
            "lean" => 0,
            "fortran" => 2,
            _ => 1,
        };
        assert_eq!(
            written.matches(&format!("function {name}")).count(),
            definitions,
            "{target}"
        );
        let whole = write("const count = 3;\nconsole.log(count);\n", target);
        assert!(!whole.contains(name), "{target}: {whole}");
    }
    assert!(write(PROGRAM, "lean").contains("def realText (number : Float) : String := Id.run do"));
}

#[test]
fn prints_a_real_inside_a_text_and_beside_other_values_through_it() {
    let source = "const ratio = 98.6;\nconst count = 3;\nconsole.log(`ratio ${ratio} of ${count}`);\nconsole.log(ratio, count);\n";
    for (target, expected) in [
        (
            "fortran",
            "print '(*(g0))', 'ratio ', real_text(ratio), ' of ', count",
        ),
        (
            "pascal",
            "WriteLn('ratio ', RealText(Ratio), ' of ', Count);",
        ),
        ("ada", "Real_Text (Ratio)"),
        ("lean", "{realText ratio}"),
    ] {
        let written = write(source, target);
        assert!(written.contains(expected), "{target}: {written}");
        assert_eq!(
            read(&written, target),
            read(&write(source, "python"), "python"),
            "{target}"
        );
    }
}

#[test]
fn writes_the_routine_when_a_function_alone_prints_a_real() {
    let source = "function show(value) {\n  console.log(value / 4.0);\n}\nshow(98.6);\n";
    for (target, _, name, _) in TARGETS {
        let written = write(source, target);
        let definitions = match target {
            "lean" => 0,
            "fortran" => 2,
            _ => 1,
        };
        assert_eq!(
            written.matches(&format!("function {name}")).count(),
            definitions,
            "{target}: {written}"
        );
        assert_eq!(
            written.contains(&format!("def {name} ")),
            target == "lean",
            "{target}"
        );
    }
}

#[test]
fn names_the_routine_as_no_name_of_the_program_is_written() {
    let source =
        "function realText(number) {\n  return number / 4.0;\n}\nconsole.log(realText(2.5));\n";
    for (target, expected) in [
        ("fortran", "real_text2(real_text(2.5d0))"),
        ("pascal", "RealText2(RealText(2.5))"),
        ("ada", "Real_Text2 (Real_Text (2.5))"),
        ("lean", "realText2 (realText 2.5)"),
    ] {
        let written = write(source, target);
        assert!(written.contains(expected), "{target}: {written}");
        // The target lays the function out with a blank line after it.
        assert_eq!(
            read(&written, target).replacen("}\n\n", "}\n", 1),
            read(source, "javascript"),
            "{target}"
        );
    }
}

#[test]
fn refuses_the_routine_outside_a_printed_text() {
    for (target, line, changed) in [
        (
            "fortran",
            "    ratio = ratio / 3\n",
            "    ratio = len(real_text(ratio))\n",
        ),
        (
            "pascal",
            "    Ratio := Ratio / 3;\n",
            "    Ratio := Length(RealText(Ratio));\n",
        ),
        (
            "ada",
            "    Ratio := Ratio / 3.0;\n",
            "    Ratio := Long_Float (Length (Real_Text (Ratio)));\n",
        ),
        (
            "lean",
            "  ratio := ratio / 3.0\n",
            "  let shown := realText ratio\n",
        ),
    ] {
        let written = write(PROGRAM, target);
        assert!(written.contains(line), "{target}: {written}");
        let error = Translator::new()
            .translate(
                &written.replacen(line, changed, 1),
                target,
                "javascript",
                Mode::default(),
            )
            .expect_err("a refusal");
        assert_eq!(
            error.to_string(),
            "Real printing routine is redefined or used outside a printed text",
            "{target}"
        );
    }
}

#[test]
fn reads_the_call_in_any_case_where_the_language_does_not_tell_case() {
    for (target, _, _, call) in &TARGETS[..3] {
        let written = write(PROGRAM, target);
        let shouted = written.replacen(call, &call.to_uppercase(), 1);
        assert_ne!(shouted, written, "{target}");
        assert_eq!(
            read(&shouted, target),
            // Ada promotes the divisor to a real literal in the assignment.
            if *target == "ada" {
                "let ratio = 98.6;\nratio /= 3.0;\nconsole.log(RATIO);\n"
            } else {
                "let ratio = 98.6;\nratio /= 3;\nconsole.log(RATIO);\n"
            },
            "{target}"
        );
    }
}

#[test]
fn reads_the_exponent_fortran_writes_for_a_double_precision_real() {
    let fortran = [
        "program main",
        "    implicit none",
        "    real(8) :: ratio",
        "",
        "    ratio = 1.5d-7",
        "    print *, ratio * 2d0",
        "end program main",
        "",
    ]
    .join("\n");
    let back = read(&fortran, "fortran");
    assert!(back.contains("1.5e-7"), "{back}");
    assert!(back.contains("ratio * 2"), "{back}");
    // The real it read is printed through the routine again.
    assert!(translate(&fortran, "fortran", "fortran").contains("real_text(ratio * 2.0d0)"));
}

#[test]
fn reads_a_lean_float_as_a_real() {
    let lean = [
        "def half (value : Float) : Float := Id.run do",
        "  return value / 2.0",
        "",
        "def main : IO Unit := do",
        "  IO.println (half 7.5)",
        "",
    ]
    .join("\n");
    assert!(translate(&lean, "lean", "lean").contains("IO.println (realText (half 7.5))"));
}

#[test]
fn reads_the_previous_ada_real_printer() {
    let written = write(PROGRAM, "ada");
    let previous = written.replace("[others => '0']", "(others => '0')");
    assert_ne!(previous, written);
    assert_eq!(read(&previous, "ada"), read(&written, "ada"));
}

#[test]
fn writes_a_real_literal_ada_reads_as_a_real() {
    let ada = write("console.log(1e21);\nconsole.log(-40.0);\n", "ada");
    assert!(ada.contains("Real_Text (1.0e+21)"), "{ada}");
    assert!(ada.contains("Real_Text (-40.0)"), "{ada}");
}

#[test]
fn round_trips_reals_in_cpp_streams() {
    let source =
        "const ratio = 17.828125;\nconst count = 3;\nconsole.log(`ratio ${ratio} of ${count}`);\n";
    let cpp = write(source, "cpp");
    assert!(cpp.contains(
        "std::cout << \"ratio \" << ut_real_text(ratio) << \" of \" << count << std::endl;"
    ));
    assert_eq!(read(&cpp, "cpp"), read(source, "javascript"));
    assert_eq!(translate(&cpp, "cpp", "cpp"), cpp);
    assert!(!write("console.log(3);\n", "cpp").contains("ut_real_text"));
}

#[test]
fn rejects_the_cpp_real_formatter_outside_output() {
    let cpp = write(PROGRAM, "cpp");
    assert!(cpp.contains("std::cout << ut_real_text(ratio)"));
    let modified = cpp.replace("std::cout <<", "sink <<");
    let error = Translator::new()
        .translate(&modified, "cpp", "javascript", Mode::default())
        .unwrap_err();
    assert!(
        error
            .to_string()
            .contains("Real printing routine is redefined or used outside a printed text")
    );
}
