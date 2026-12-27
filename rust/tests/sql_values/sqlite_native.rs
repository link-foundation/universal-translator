use universal_translator::{Options, Translator, check_equivalence};

fn check(translator: &Translator, source: &str, language: &str) -> String {
    let checked = check_equivalence(
        translator,
        (source, language),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(checked.equivalent, "{:?}", checked.differences);
    checked.translation
}

#[test]
fn sqlite_native_library_round_trips() {
    let translator = Translator::new();
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/examples/programs/library");
    for entry in std::fs::read_dir(root).unwrap() {
        let path = entry.unwrap().path();
        let language = match path.extension().and_then(|ext| ext.to_str()) {
            Some(language @ ("c" | "cpp")) => language,
            _ => continue,
        };
        let source = std::fs::read_to_string(&path).unwrap();
        let sql = check(&translator, &source, language);
        assert!(!sql.is_empty(), "{}", path.display());
    }
}

#[test]
fn sqlite_native_values_and_repeated_slots() {
    let translator = Translator::new();
    let source = include_str!("../../../examples/programs/library/cpp-string-initialization.cpp")
        .replace('3', "9")
        .replace("Hello", "It's");
    let sql = check(&translator, &source, "cpp");
    assert!(sql.contains("zeroblob(9)") && sql.contains("'It''s'"));
    let inconsistent = sql.replace("zeroblob(9)", "zeroblob(2)");
    assert!(translator.to_meta(&inconsistent, "sql").is_err());

    let source =
        include_str!("../../../examples/programs/library/cpp-template.cpp").replace("-2", "-15");
    let sql = check(&translator, &source, "cpp");
    assert!(sql.contains("-15 & 4294967295"));
}
