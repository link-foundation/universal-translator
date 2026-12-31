use universal_translator::{Mode, Translator};

#[test]
fn keeps_fortran_text_array_results_writable_at_different_widths() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"function make(n) { return new Array(n).fill("a"); } const words = make(2); words[0] = "longer"; console.log(words[0] + words[1]);"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(written.contains("ut_fill_text(n, 'a')"), "{written}");
    for name in ["make_result", "words"] {
        assert!(
            written.contains(&format!(
                "type(ut_key), allocatable, dimension(:) :: {name}"
            )),
            "{written}"
        );
    }
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn boxes_filled_fortran_text_arrays_before_wider_assignments() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"function first(n) { const words = new Array(n).fill(""); words[0] = label("one"); return words[0]; } function label(s) { return s + "!"; } console.log(first(2));"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(
        written.contains("type(ut_key), allocatable, dimension(:) :: words"),
        "{written}"
    );
    assert!(written.contains("ut_make_key(label('one'))"), "{written}");
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}

#[test]
fn preserves_variable_width_fortran_text_arrays_and_nested_output() {
    use universal_translator::translator::meaning_difference;
    let translator = Translator::new();
    let source = r#"function pick(labels) {
  console.log(labels.length);
  if (labels.length > 0) { return labels[0]; }
  return "";
}
console.log(pick([]));
console.log(pick(["a  ", "longer"]));"#;
    let written = translator
        .translate(source, "javascript", "fortran", Mode::default())
        .unwrap();
    assert!(
        written.contains("type(ut_key), dimension(:) :: labels"),
        "{written}"
    );
    assert!(
        written.contains("call print_line(pick([ut_key ::]))"),
        "{written}"
    );
    assert!(written.contains("ut_key('a  ')"), "{written}");
    let expected = translator.to_meta(source, "javascript").unwrap();
    let actual = translator.to_meta(&written, "fortran").unwrap();
    assert_eq!(meaning_difference(&expected, &actual), None, "{written}");
}
