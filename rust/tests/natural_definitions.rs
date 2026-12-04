use universal_translator::natural::{
    compile_natural_language, read_natural, read_natural_with, write_natural_with,
};

const SOURCE: &str = include_str!("../../examples/natural-definitions/recursive-english.lino");

#[test]
fn reads_left_and_right_recursion_with_typed_captures() {
    let language = compile_natural_language(SOURCE).unwrap();
    let actual =
        read_natural_with("please please Write 1 plus 2 now again again.", &language).unwrap();
    let expected = read_natural("Write 1 plus 2 and end the line.", "english").unwrap();
    assert_eq!(actual, expected);
    assert_eq!(
        write_natural_with(&actual, &language).unwrap(),
        "Write 1 plus 2 now.\n"
    );
    assert!(read_natural_with("please Write now again.", &language).is_err());
}

#[test]
fn reads_mutual_recursion_and_capture_aliases() {
    let language = compile_natural_language("natural:\n  id: recursive-english\n  extends: english\n  definitions:\n    terms:\n      message: (choice: (sequence: (literal: 'Tell ') (capture: content)) (sequence: (literal: 'please ') (reference: delivery)))\n      delivery: (reference: message)\n    productions:\n      print-line: (reference: delivery (content: value))\n").unwrap();
    assert_eq!(
        read_natural_with("please please Tell 7.", &language).unwrap(),
        read_natural("Write 7 and end the line.", "english").unwrap()
    );
}

#[test]
fn rejects_unproductive_and_undefined_rules() {
    for rule in [
        "(reference: print-line)",
        "(reference: missing)",
        "(choice: (literal: 'Tell {value}') (sequence: (literal: 'Write ') (capture: value)))",
    ] {
        let source = format!(
            "natural:\n  id: recursive-english\n  extends: english\n  definitions:\n    productions:\n      print-line: {rule}\n"
        );
        assert!(compile_natural_language(&source).is_err());
    }
}

#[test]
fn reads_ontology_defined_operations_and_checks_literal_numbers() {
    let language = compile_natural_language("natural:\n  id: recursive-english\n  extends: english\n  definitions:\n    productions:\n      read-file: (sequence: (literal: 'Read ') (capture: path) (literal: ' with mode 7'))\n").unwrap();
    assert!(
        read_natural_with(
            "Write Read “input.txt” with mode 7 and end the line.",
            &language
        )
        .is_ok()
    );
    assert!(
        read_natural_with(
            "Write Read “input.txt” with mode 8 and end the line.",
            &language
        )
        .is_err()
    );
}
