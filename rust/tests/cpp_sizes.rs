//! Portable C++ string byte counts.
use universal_translator::{Mode, Translator};

#[test]
fn measures_utf8_code_units_through_both_string_methods() {
    let source = r#"#include <iostream>
#include <string>
int main() {
    std::string word = "🐦a";
    std::cout << word.length() << " " << word.size() * sizeof(std::string::value_type);
}"#;
    let python = Translator::new()
        .translate(source, "cpp", "python", Mode::default())
        .unwrap();
    assert_eq!(python.matches("ut_utf8_length(word)").count(), 2);
    assert!(python.contains("* 1"));
}

const SOURCE: &str = include_str!("../../examples/programs/library/cpp-string-length.cpp");

#[test]
fn keeps_native_widths_and_never_runs_an_unevaluated_state_change() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    let native = translator
        .translate(SOURCE, "cpp", "cpp", Mode::default())
        .unwrap();
    assert!(native.contains("s.length()"));
    assert!(native.contains("sizeof(next())"));
    for to in [
        "javascript",
        "rust",
        "python",
        "c",
        "gml",
        "wat",
        "bash",
        "llvm",
    ] {
        let check = check_equivalence(&translator, (SOURCE, "cpp"), (None, to), Options::default())
            .unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
        assert!(!check.translation.contains("string::size_type"));
    }
    let python = translator
        .translate(SOURCE, "cpp", "python", Mode::default())
        .unwrap();
    assert!(!python.contains("calls = next("));
    assert!(python.contains("{1} {calls}"));
}

#[test]
fn keeps_a_separate_evaluated_call_and_reverses_comparisons() {
    let changed = SOURCE
        .replace("next", "advance")
        .replace("水a", "🍊β")
        .replace(
            "sizeof(advance()) == sizeof(int)",
            "sizeof(int) != sizeof(advance())",
        )
        .replace("string s =", "int result = advance();\n    string s =");
    let python = Translator::new()
        .translate(&changed, "cpp", "python", Mode::default())
        .unwrap();
    assert_eq!(python.matches("calls = advance(calls)").count(), 1);
    assert!(python.contains("{0} {calls}"));
}

#[test]
fn requires_exact_return_type_unambiguous_name_and_matching_arity() {
    let translator = Translator::new();
    for unsupported in [
        SOURCE.replace("int next", "long next"),
        SOURCE.replace("int next", "int next(int n) { return n; }\nint next"),
        SOURCE.replace("sizeof(next())", "sizeof(next(1))"),
        SOURCE.replace("sizeof(next())", "sizeof(other())"),
    ] {
        assert!(
            translator
                .translate(&unsupported, "cpp", "python", Mode::default())
                .unwrap_err()
                .message
                .contains("native-c-expression")
        );
    }
}

#[test]
fn keeps_calls_between_stream_writes_and_respects_each_newline() {
    let source = r#"#include <iostream>
int read() { return 3; }
int main() {
    std::cout << "first";
    std::cout << read();
    std::cout << "last" << std::endl;
    std::cout << "another";
    std::cout << " line" << std::endl;
}"#;
    let python = Translator::new()
        .translate(source, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains(
        r#"print("first", end="")
print(read(), end="")
print("last")
print("another line")"#
    ));
}
