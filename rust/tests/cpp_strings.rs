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
