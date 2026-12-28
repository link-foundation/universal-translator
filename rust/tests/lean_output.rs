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

#[test]
fn reads_quoted_lean_arguments_inside_interpolation_fields() {
    let lean = r#"def main : IO Unit := do
  let text : String := "digits"
  IO.println s!"{text}{(String.length "012{345")}"
"#;
    let restored = Translator::new()
        .translate(lean, "lean", "javascript", Mode::default())
        .unwrap();
    assert!(restored.contains(r#"${text}${ut_scalar_length("012{345")}"#));
}
