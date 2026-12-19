use universal_translator::translator::meaning_difference;
use universal_translator::{Mode, Translator};

#[test]
fn python_repetition_preserves_typed_meaning_across_targets() {
    let mut cases: Vec<serde_json::Value> =
        serde_json::from_str(include_str!("../../data/text-repetition-cases.json")).unwrap();
    cases.push(serde_json::json!({
        "name": "independent Python example",
        "source": include_str!("../../examples/programs/independent/repeat-a-string.py")
    }));
    let translator = Translator::new();
    for case in cases {
        let source = case["source"].as_str().unwrap();
        let meta = translator.to_meta(source, "python").unwrap();
        for target in ["javascript", "python", "rust", "cpp", "english"] {
            let written = translator
                .from_meta(&meta, target, Some("python"), Mode::default())
                .unwrap_or_else(|error| panic!("{} -> {target}: {error}", case["name"]));
            let read = translator.to_meta(&written, target).unwrap();
            // Ordered-language adaptation raises the verified C++ operand
            // temporaries before recursive ontology comparison.
            let recursive = translator
                .from_meta(&read, "javascript", Some(target), Mode::default())
                .unwrap();
            let back = translator.to_meta(&recursive, "javascript").unwrap();
            assert_eq!(
                meaning_difference(&meta, &back),
                None,
                "{} -> {target}: {written}",
                case["name"]
            );
        }
    }
}

#[test]
fn preserves_sequential_typed_rocq_bindings_with_the_same_name() {
    let source = r#"Definition main : Action unit unit := (
  let word : string := "ha" in
  print_line (show word) ;;
  let word : string := show word ++ show "!" in
  print_line (show word) ;;
  pure tt).

Eval vm_compute in run main.
"#;
    let translator = Translator::new();
    let written = translator
        .translate(source, "rocq", "javascript", Mode::default())
        .unwrap();
    assert!(written.starts_with("let word = \"ha\";\nconsole.log(word);\nword = "));
    let changed = source.replace(r#"string := show word ++ show "!""#, "Z := 7");
    assert!(
        translator
            .to_meta(&changed, "rocq")
            .unwrap_err()
            .to_string()
            .contains("changes type")
    );
}
