use universal_translator::{Mode, Options, Translator, check_equivalence};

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
fn script_main_does_not_replace_the_target_entry_point() {
    let translator = Translator::new();
    let source = "function main() { console.log(\"started\"); }\nmain();\n";
    for target in [
        "julia",
        "java",
        "scala",
        "scala@2.9",
        "kotlin",
        "csharp",
        "go",
        "rust",
    ] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
        let output = report.translation;
        assert!(
            output.to_ascii_lowercase().contains("main_("),
            "{target}: {output}"
        );
        let script = translator
            .translate(&output, target, "javascript", Mode::default())
            .unwrap();
        assert!(script.contains("function main()"), "{target}: {script}");
    }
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

#[test]
fn shared_and_explicit_reference_arrays_survive_round_trips() {
    let t = Translator::new();
    let script = "function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); console.log(values[0]);";
    for target in [
        "javascript",
        "typescript",
        "python",
        "ruby",
        "java",
        "csharp",
        "go",
        "lua",
        "julia",
        "dart",
        "kotlin",
        "scala",
        "rust",
        "cpp",
        "swift",
        "swift@1",
        "vb",
        "d",
        "nim",
        "gml",
        "php",
        "zig",
        "groovy",
        "c",
        "objc",
        "pascal",
        "fortran",
    ] {
        let text = t
            .translate(script, "javascript", target, Mode::default())
            .unwrap();
        let meta = t.to_meta(&text, target).unwrap();
        assert_eq!(
            meta.nodes("functions")[0].nodes("parameters")[0].str("passing"),
            Some("mutable-reference"),
            "{target}: {text}"
        );
        let rust = t
            .from_meta(&meta, "rust", Some(target), Mode::default())
            .unwrap();
        assert!(rust.contains("zero_first(&mut values)"), "{target}: {rust}");
        if target.starts_with("swift") {
            assert!(text.contains("zeroFirst(&values)"));
        }
        if target.starts_with("swift") || target == "nim" {
            assert!(text.contains("var values"));
            assert!(!text.contains("var list = list"));
        }
    }
}

#[test]
fn indexed_writes_constrain_forwarders_without_an_outer_caller() {
    let functions = "function forward(values) { relay(values); }
function relay(batch) { reset(batch); }
function reset(items) { items[0] = 0; }";
    for mode in [Mode::default(), Mode::SameEffect] {
        let rust = Translator::new()
            .translate_fragment(
                functions,
                "javascript",
                "rust",
                Options {
                    mode,
                    ..Options::default()
                },
            )
            .unwrap();
        assert_eq!(rust.matches("&mut Vec<i64>").count(), 3);
        assert!(rust.contains("relay(values);"));
        assert!(rust.contains("reset(batch);"));
        assert!(!rust.contains(".clone()"));
    }
}

#[test]
fn mutable_vector_parameters_accept_named_and_fresh_inputs() {
    let source = "function zeroFirst(list) { list[0] = 0; } const values = [5, 6]; zeroFirst(values); zeroFirst([8]);";
    let t = Translator::new();
    let rust = t
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    assert!(rust.contains("zero_first(&mut values);"));
    assert!(rust.contains("zero_first(&mut vec![8]);"));
    let js = t
        .translate(&rust, "rust", "javascript", Mode::default())
        .unwrap();
    assert!(js.contains("zeroFirst([8]);"));
}

#[test]
fn local_aliases_borrow_the_original_vector() {
    let source = "function reset(items) { items[0] = 0; }
const numbers = [5, 6];
const second = numbers;
const third = second;
reset(third);
console.log(numbers[0]);";
    for mode in [Mode::default(), Mode::SameEffect] {
        let rust = Translator::new()
            .translate(source, "javascript", "rust", mode)
            .unwrap();
        assert!(rust.contains("let mut numbers: Vec<i64>"));
        assert!(rust.contains("reset(&mut numbers);"));
        assert!(rust.contains("println!(\"{}\", numbers[0]);"));
        assert!(!rust.contains("= numbers;"));
    }
}

#[test]
fn captured_and_reassigned_bindings_stay_in_meta() {
    for body in [
        "function read() { return alias[0]; } const alias = numbers; reset(alias); console.log(read());",
        "let alias = numbers; alias = [2]; reset(alias); console.log(numbers[0]);",
    ] {
        let script =
            format!("function reset(items) {{ items[0] = 0; }} const numbers = [1]; {body}");
        let meta = Translator::new().to_meta(&script, "javascript").unwrap();
        assert!(
            meta.node("main")
                .unwrap()
                .nodes("statements")
                .iter()
                .any(|s| s.kind == "Declaration" && s.str("name") == Some("alias"))
        );
    }
}
