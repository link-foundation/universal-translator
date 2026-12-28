use universal_translator::{Mode, Translator};

#[test]
fn keeps_subtraction_signed_in_lean_output_and_interpolation() {
    let translator = Translator::new();
    let source = "console.log(0 - 190);\nconsole.log(`value ${0 - 1}`);\n";
    let lean = translator
        .translate(source, "javascript", "lean", Mode::default())
        .unwrap();
    assert!(lean.contains("IO.println (0 - 190 : Int)"));
    assert!(lean.contains("s!\"value {(0 - 1 : Int)}\""));
    let restored = translator
        .translate(&lean, "lean", "javascript", Mode::default())
        .unwrap();
    assert_eq!(restored, source);
}
