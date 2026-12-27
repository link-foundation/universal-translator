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
