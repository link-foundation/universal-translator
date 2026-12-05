use universal_translator::translator::meaning_difference;
use universal_translator::{Mode, Translator};

#[test]
fn python_repetition_preserves_typed_meaning_across_targets() {
    let cases: serde_json::Value =
        serde_json::from_str(include_str!("../../data/text-repetition-cases.json")).unwrap();
    let translator = Translator::new();
    for case in cases.as_array().unwrap() {
        let source = case["source"].as_str().unwrap();
        let meta = translator.to_meta(source, "python").unwrap();
        for target in ["javascript", "python", "rust", "cpp", "english"] {
            let written = translator
                .from_meta(&meta, target, Some("python"), Mode::default())
                .unwrap_or_else(|error| panic!("{} -> {target}: {error}", case["name"]));
            let read = translator.to_meta(&written, target).unwrap();
            assert_eq!(
                meaning_difference(&meta, &read),
                None,
                "{} -> {target}: {written}",
                case["name"]
            );
        }
    }
}
