//! C++ string constructors and initialized values.
use universal_translator::{Mode, Translator};

#[test]
fn materializes_portable_character_fills() {
    let source = "#include <string>\n#include <iostream>\nint main(){ std::string word(4, 'q'); std::cout << word; }";
    let python = Translator::new()
        .translate(source, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains("qqqq"));
}

#[test]
fn distinguishes_a_character_pointer_from_a_counted_string_in_a_copy_initializer() {
    let source = r#"#include <string>
int main() {
    const std::string a = "a\0b";
    std::string b = std::string("a\0b", 3);
}"#;
    let translator = Translator::new();
    let cpp = translator
        .translate(source, "cpp", "cpp", Mode::default())
        .unwrap();
    assert!(cpp.contains(r#"a = "a";"#));
    assert!(cpp.contains(r#"b = std::string("a\000b", 3);"#));
    assert!(
        translator
            .translate(
                &source.replacen(r"a\0b", r"a\07b", 1),
                "cpp",
                "cpp",
                Mode::default()
            )
            .is_err()
    );
}

const SOURCE: &str = include_str!("../../examples/programs/library/cpp-string-initialization.cpp");

#[test]
fn proves_dead_guards_and_leaves_an_initialized_variable_and_its_read() {
    use universal_translator::{Options, check_equivalence};
    let translator = Translator::new();
    for to in ["python", "javascript", "rust", "c", "llvm", "wat"] {
        let check = check_equivalence(&translator, (SOURCE, "cpp"), (None, to), Options::default())
            .unwrap();
        assert!(check.equivalent, "{to}: {:?}", check.differences);
    }
    let python = translator
        .translate(SOURCE, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains(r#"greeting = "Hello, world!""#));
    assert!(python.contains("print(greeting)"));
    assert!(
        translator
            .translate(SOURCE, "cpp", "cpp", Mode::default())
            .unwrap()
            .contains("repeated[1]")
    );
}

#[test]
fn uses_utf8_byte_positions_and_short_circuits_only_the_unevaluated_operand() {
    let variant = SOURCE
        .replace("greeting", "reply")
        .replace("Hello", "夜a")
        .replace(", world!", "🌟")
        .replace("!suffix.empty()", "!suffix.empty() && check(suffix)")
        .replace(
            r"std::string repeated(3, '\0');",
            r#"std::string repeated = "夜a";"#,
        )
        .replace(
            r"repeated.size() != 3 || repeated[1] != '\0'",
            "repeated.length() != 4 || repeated[3] != 'a'",
        );
    let python = Translator::new()
        .translate(&variant, "cpp", "python", Mode::default())
        .unwrap();
    assert!(python.contains(r#"reply = "夜a🌟""#));
    assert!(!python.contains("check("));
}

#[test]
fn preserves_observable_writes_unknown_effects_live_guards_and_uncertain_bytes() {
    let translator = Translator::new();
    for unsafe_case in [
        SOURCE.replace(
            "greeting.append",
            "std::cout << greeting;\n    greeting.append",
        ),
        SOURCE.replace("greeting.append", "consume(greeting);\n    greeting.append"),
        SOURCE.replace("!suffix.empty()", "!suffix.empty() || check(suffix)"),
        SOURCE.replace("repeated[1]", "repeated[99]"),
        SOURCE.replace("!= 3", "!= 4"),
        SOURCE.replace(", world!", r"a\0b"),
        SOURCE.replace("repeated(3", "repeated(40000"),
    ] {
        assert!(
            translator
                .translate(&unsafe_case, "cpp", "python", Mode::default())
                .unwrap_err()
                .message
                .contains("cpp-character-operation")
        );
    }
}
