use universal_translator::{Mode, Translator};

#[test]
fn scripts_keep_their_main_function_and_call() {
    let source = "def main():\n    a = 10\n    b = 20\n\nmain()\n";
    let result = Translator::new()
        .translate(source, "python", "javascript", Mode::default())
        .unwrap();
    assert!(result.contains("function main()"));
    assert!(result.contains("main();"));
}

#[test]
fn caller_observes_index_writes() {
    let code = "function zeroFirst(list) { list[0] = 0; } const values = [5,6]; zeroFirst(values); console.log(values[0]);";
    let translator = Translator::new();
    for mode in [Mode::default(), Mode::SameEffect] {
        let written = translator
            .translate(code, "javascript", "rust", mode)
            .unwrap();
        assert!(written.contains("zero_first(list: &mut Vec<i64>)"));
        assert!(written.contains("let mut values"));
        assert!(written.contains("zero_first(&mut values);"));
        assert!(!written.contains("clone()"));
        let read = translator.to_meta(&written, "rust").unwrap();
        assert_eq!(
            read.nodes("functions")[0].nodes("parameters")[0].str("passing"),
            Some("mutable-reference")
        );
    }
}

#[test]
fn replacing_a_binding_preserves_ownership() {
    let code = "function touch(v) { v[0] = 4; return v; } let data = [1]; data = touch(data);";
    let written = Translator::new()
        .translate(code, "javascript", "rust", Mode::default())
        .unwrap();
    assert!(written.contains("fn touch(v: Vec<i64>)"));
    assert!(!written.contains("&mut"));
}

#[test]
fn isolated_writes_infer_the_vector_element_type() {
    let output = Translator::new()
        .translate_fragment(
            "function zeroFirst(list){list[0]=0;}",
            "javascript",
            "rust",
            Default::default(),
        )
        .unwrap();
    assert!(output.contains("zero_first(list: &mut Vec<i64>)"));
}
