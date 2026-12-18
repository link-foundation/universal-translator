use universal_translator::meta::meaning_difference;
use universal_translator::{Mode, Translator};

#[test]
fn escapes_terminal_controls_and_preserves_literal_backslashes() {
    let translator = Translator::new();
    let source = "console.log(\"\x07\x1b[H\x7f\\\\u{7}\");";
    let expected = translator.to_meta(source, "javascript").unwrap();
    for target in ["swift", "swift@1"] {
        let swift = translator
            .translate(source, "javascript", target, Mode::default())
            .unwrap();
        assert!(swift.contains(r#""\u{7}\u{1b}[H\u{7f}\\u{7}""#));
        let actual = translator.to_meta(&swift, target).unwrap();
        assert_eq!(meaning_difference(&expected, &actual), None);
    }
}
