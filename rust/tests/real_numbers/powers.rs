use super::{Mode, Translator, read_back, translate};

#[test]
fn library_powers_preserve_operand_types() {
    for target in [
        "c",
        "cpp",
        "objc",
        "java",
        "go",
        "nim",
        "swift",
        "csharp",
        "kotlin",
        "scala",
        "dart",
        "pascal",
        "gml",
        "javascript@es5",
        "elixir",
        "rust",
    ] {
        for expression in ["7 ** 2", "7.5 ** 2", "7 ** 2.5", "7.5 ** 2.5"] {
            read_back(&format!("console.log({expression});"), target);
        }
    }
}

#[test]
fn runtime_powers_keep_integer_operands_under_real_conversions() {
    let source = "const factor = 2; const degree = -3; console.log(factor ** degree);";
    for target in [
        "go", "kotlin", "swift", "swift@1", "nim", "lean", "blood", "kova",
    ] {
        read_back(source, target);
    }
}

#[test]
fn pascal_uses_nested_math_calls_for_real_powers() {
    let source = "console.log(2.5 ** (3.25 ** 0.5));";
    let written = translate(source, "javascript", "pascal");
    assert!(written.contains("uses Math;"), "{written}");
    assert!(
        written.contains("power(2.5, power(3.25, 0.5))"),
        "{written}"
    );
    read_back(source, "pascal");
}

#[test]
fn bash_named_integer_powers_preserve_both_signs_and_reject_unsafe_results() {
    let source = |factor, degree| {
        format!("const factor = {factor}; const degree = {degree}; console.log(factor ** degree);")
    };
    let translator = Translator::new();
    for (base, degree) in [(0, 0), (0, 3), (2, 3), (2, -3), (-2, -3)] {
        let input = source(base, degree);
        read_back(&input, "bash");
        let written = translate(&input, "javascript", "bash");
        let program = translator.to_meta(&written, "bash").unwrap();
        let result = program
            .node("main")
            .unwrap()
            .nodes("statements")
            .last()
            .unwrap()
            .node("value")
            .unwrap();
        assert_eq!(result.str("operator"), Some("power"));
        assert_eq!(result.str("type"), Some("real"));
        for side in ["left", "right"] {
            assert_eq!(result.node(side).unwrap().str("type"), Some("integer"));
        }
    }
    for (base, degree) in [(0, -1), (2, 54), (2, -2000)] {
        assert!(
            translator
                .translate(&source(base, degree), "javascript", "bash", Mode::default())
                .is_err()
        );
    }
    assert!(translate("console.log(2 ** 3);", "javascript", "bash").contains("2 ** 3"));
    read_back("console.log(2 ** -3);", "bash");
}

#[test]
fn runtime_powers_use_required_imports_and_operand_types() {
    let source = "const factor = 0; const degree = 0; console.log(factor ** degree);";
    for target in ["csharp", "csharp@5", "fortran"] {
        read_back(source, target);
        let written = translate(source, "javascript", target);
        if target == "fortran" {
            assert!(written.contains("real(factor, 8) ** degree"));
        } else {
            assert!(written.contains("System.Math.Pow(factor, degree)"));
        }
    }
}

#[test]
fn generated_csharp_powers_translate_to_targets_without_imports() {
    for profile in ["csharp", "csharp@5", "csharp@6"] {
        let source = "const factor = 7; console.log(factor ** 2.5);";
        let written = translate(source, "javascript", profile);
        for target in ["agda", "sql"] {
            assert!(!translate(&written, profile, target).is_empty());
        }
    }
}

#[test]
fn nested_powers_preserve_the_default_and_explicit_groupings() {
    let source =
        "console.log(5 ** 3 ** 2);\nconsole.log((5 ** 3) ** 2);\nconsole.log(5 ** (3 ** 2));";
    for target in ["python@2", "bash", "llvm", "sql"] {
        read_back(source, target);
        let output = translate(source, "javascript", target);
        let restored = translate(&output, target, "javascript");
        assert_eq!(
            restored.trim(),
            source.replace("5 ** (3 ** 2)", "5 ** 3 ** 2")
        );
    }
}

#[test]
fn refuses_out_of_range_nested_powers_and_truncating_sql_casts() {
    let translator = Translator::new();
    for target in ["bash", "sql"] {
        for expr in ["2 ** 8 ** 2", "0 ** 2 ** 54"] {
            assert!(
                translator
                    .translate(
                        &format!("console.log({expr});"),
                        "javascript",
                        target,
                        Mode::default()
                    )
                    .is_err()
            );
        }
    }
    for expr in [
        "pow(2, 3)",
        "CAST(pow(2, -1) AS INTEGER)",
        "CAST(pow(2, 54) AS INTEGER)",
    ] {
        assert!(
            translator
                .to_meta(&format!("SELECT {expr};"), "sql")
                .is_err()
        );
    }
}
