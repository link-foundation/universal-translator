use super::{read_back, translate};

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
