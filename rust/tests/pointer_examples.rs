use universal_translator::{Mode, Translator, meta::ontology::terms_of};
#[test]
fn shared_c_pointer_operations() {
    let code = include_str!("../../experiments/issue-81/key-path.c");
    let translator = Translator::new();
    let meta = translator.to_meta(code, "c").unwrap();
    let used = terms_of(&meta);
    assert!(used.contains("find-character"));
    assert!(!used.contains("find-string"));
    let result = translator
        .from_meta(&meta, "cpp", Some("c"), Mode::default())
        .unwrap();
    assert!(result.contains("std::strchr(word, '.')"));
    assert!(result.contains("static_cast<std::size_t>(dot - word)"));
    assert!(result.contains("*prev_matched_key = key;"));
    assert!(result.contains("key->parser(word + key_len, tmp)"));
}
#[test]
fn cpp_chains_preserve_the_storage_location() {
    let code = include_str!("../../experiments/issue-81/pointers.cpp");
    let t = Translator::new();
    let meta = t.to_meta(code, "cpp").unwrap();
    assert_eq!(meta.nodes("pointerBindings").len(), 10);
    let result = t
        .from_meta(&meta, "javascript", Some("cpp"), Mode::default())
        .unwrap();
    assert!(result.contains("value += value + value;"));
    assert!(result.contains("value *= value;"));
    assert_eq!(result.matches("console.log(value);").count(), 6);
    for (source, expected) in [
        ("int* ptr = &value;", "return value;"),
        ("**ptr += *other;", "ptr.value.value += other.value;"),
    ] {
        let out = t
            .translate_fragment(source, "cpp", "javascript", Default::default())
            .unwrap();
        assert!(out.contains(expected));
    }
}
