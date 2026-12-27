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
