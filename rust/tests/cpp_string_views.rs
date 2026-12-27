//! Immutable literal-backed C++ string views.
use universal_translator::{Mode, Options, Translator, check_equivalence};

const SOURCE: &str = include_str!("../../examples/programs/library/cpp-direct-initialization.cpp");

#[test]
fn lowers_direct_constructors_and_preserves_cpp_re_emission() {
    let t = Translator::new();
    for to in ["python", "javascript", "c", "rust", "llvm", "arm64", "gml"] {
        let check = check_equivalence(&t, (SOURCE, "cpp"), (None, to), Options::default()).unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
    let original = t.translate(SOURCE, "cpp", "cpp", Mode::default()).unwrap();
    assert!(original.contains("suffix(message.substr(1))"));
    assert!(original.contains(r#"escaped("\x61")"#));
    let python = t
        .translate(SOURCE, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains("suffix = \"eady)\"\nescaped = \"a\"\ncount = 2"));
}

fn variant(literal: &str, range: &str) -> String {
    SOURCE
        .replace("\"ready)\"", literal)
        .replace("substr(1)", &format!("substr({range})"))
}

#[test]
fn uses_utf8_byte_ranges_c_string_termination_and_counted_prefixes() {
    let t = Translator::new();
    for (literal, range, expected) in [
        (r#""éclair""#, "2, 64", "clair"),
        (r#""A😀B""#, "1, 4", "😀"),
        (r#""AB\0hidden""#, "1", "B"),
        (r#""abc", 2"#, "0", "ab"),
        (r#""\101\x62""#, "0", "Ab"),
        (r#""ab""#, "2", ""),
    ] {
        let python = t
            .translate(&variant(literal, range), "cpp", "python", Mode::default())
            .unwrap();
        assert!(
            python.contains(&format!("suffix = \"{expected}\"")),
            "{python}"
        );
    }
}

#[test]
fn rejects_split_scalars_invalid_ranges_escapes_and_effects() {
    let t = Translator::new();
    for (literal, range) in [
        (r#""é""#, "1"),
        (r#""é""#, "0, 1"),
        (r#""ab""#, "3"),
        (r#""ab""#, "effect()"),
        (r#""abc", 4"#, "0"),
        (r#""A\0B", 3"#, "0"),
        (r#""\x61B""#, "0"),
    ] {
        let message = t
            .translate(&variant(literal, range), "cpp", "python", Mode::default())
            .unwrap_err()
            .message;
        assert!(
            message.contains("cpp-character-operation")
                || message.contains("cpp-direct-initialization"),
            "{message}"
        );
    }
}
