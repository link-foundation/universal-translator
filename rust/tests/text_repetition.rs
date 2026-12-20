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

#[test]
fn python_scalar_slice_bounds_and_negative_indices() {
    let source = r#"word = "a😀é"
print(word[1:-1])
print(word[-60:])
print(word[:-2:1])
print(word[::1])
print(word[1::])
print(word[3:1])
print(word[-3])
print("x😀y"[1:-1])
"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "python").unwrap();
    let mut slices = 0;
    universal_translator::meta::walk(&meta, |node| {
        if node.is("TextSlice") {
            slices += 1;
        }
    });
    assert_eq!(slices, 7);
    let written = translator
        .translate(source, "python", "javascript", Mode::default())
        .unwrap();
    let back = translator.to_meta(&written, "javascript").unwrap();
    assert_eq!(meaning_difference(&meta, &back), None);
}

#[test]
fn python_scalar_slice_uses_the_runtime_sign_of_each_bound() {
    let source = r#"def section(word: str, left: int, right: int) -> str:
    return word[left:right]

print(section("a😀é", 1, -1))
print(section("a😀é", -2, 4))
print(section("a😀é", -9, 20))
print(section("a😀é", 3, 0))
"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "python").unwrap();
    for target in ["javascript", "rust", "go", "python", "cpp", "c", "objc"] {
        let written = translator
            .translate(source, "python", target, Mode::default())
            .unwrap();
        let back = translator.to_meta(&written, target).unwrap();
        assert_eq!(meaning_difference(&meta, &back), None, "{target}");
        if target == "cpp" {
            for changed in [
                written.replacen("[=]", "[&]", 1),
                written.replacen("})()", "})", 1),
                written.replacen("-> int", "-> float", 1),
            ] {
                assert!(translator.to_meta(&changed, target).is_err(), "{changed}");
            }
        }
    }
}

#[test]
fn python_slicing_rejects_non_text_and_unsupported_steps() {
    let translator = Translator::new();
    for (source, language) in [
        ("xs = [1,2]\nprint(xs[:])", "python"),
        (r#"print("a"[::0])"#, "python"),
        (r#"print("a"[::-1])"#, "python"),
        (r#"print("a"[1.5:])"#, "python"),
        (r#"print("a"[:f()])"#, "python"),
        (r#"print("a"[:record.limit])"#, "python"),
        ("n = 1.5\nprint(\"a\"[n:])", "python"),
        ("n = \"1\"\nprint(\"a\"[:n])", "python"),
        (r#"print("a"[:1])"#, "python@2"),
        (r#"print("a"[:1]);"#, "javascript"),
    ] {
        assert!(translator.to_meta(source, language).is_err(), "{source}");
    }
}
