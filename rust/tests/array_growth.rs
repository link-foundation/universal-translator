use universal_translator::{Mode, Translator};

#[test]
fn appends_to_list_results_and_file_bytes() {
    let translator = Translator::new();
    for (language, source) in [
        (
            "javascript",
            "function make() { const a = []; return a; } const xs = make(); xs.push(7);",
        ),
        (
            "python",
            "def make():\n    a = []\n    return a\nxs = make()\nxs.append(7)",
        ),
        (
            "go",
            "func makeList() []int { return []int{1} }\nfunc main() { xs := makeList()\n xs = append(xs, 7) }",
        ),
        (
            "rust",
            "fn make() -> Vec<i64> { let a = vec![1]; return a; } fn main() { let mut xs = make(); xs.push(7); }",
        ),
        (
            "javascript",
            "import { readFileBytes } from \"./common-library.mjs\";\nconst xs = readFileBytes(\"bytes.bin\"); xs.push(7);",
        ),
    ] {
        let (target, call) = if language == "python" {
            ("javascript", "xs.push(7)")
        } else {
            ("python", "xs.append(7)")
        };
        let output = translator
            .translate(source, language, target, Mode::default())
            .unwrap();
        assert!(output.contains(call), "{output}");
    }
}

#[test]
fn leaves_uncertain_results_unresolved() {
    let translator = Translator::new();
    for body in [
        "if (true) return [];",
        "return 1;",
        "if (true) return []; return 1;",
        "let a = []; a = 1; return a;",
        "let a = []; if (true) { let a = 1; return a; } return a;",
    ] {
        let source = format!("function make() {{ {body} }} const xs = make(); xs.push(7);");
        let err = translator
            .translate(&source, "javascript", "python", Mode::default())
            .unwrap_err();
        assert!(
            err.to_string().contains("does not support unknown-member"),
            "{err}"
        );
    }
}

#[test]
fn copies_a_rust_vector_before_a_local_mutation() {
    let source = r#"fn main() {
        let index = 0;
        let a = vec![5, 8];
        let mut b = a.clone();
        b[index] = 9;
        b.push(11);
        println!("{}", a[index]);
        println!("{}", b[index]);
    }"#;
    let translator = Translator::new();
    let meta = translator.to_meta(source, "rust").unwrap();
    let statements = meta.node("main").unwrap().nodes("statements");
    assert!(statements[2].node("value").unwrap().is("NewArray"));
    assert_ne!(statements[3].str("variable"), Some("index"));
    for to in ["python", "go", "javascript", "rust"] {
        let output = translator
            .translate(source, "rust", to, Mode::default())
            .unwrap();
        let reread = translator.to_meta(&output, to).unwrap();
        assert_eq!(
            universal_translator::translator::meaning_difference(&meta, &reread),
            None,
            "{output}"
        );
    }
    let scalar =
        r#"fn main() { let s = String::from("a"); let b = s.clone(); println!("{}", b); }"#;
    assert!(
        translator
            .translate(scalar, "rust", "python", Mode::default())
            .unwrap()
            .contains("b = s")
    );
}

#[test]
fn copies_empty_text_and_real_vectors_without_shadowing_a_local() {
    let translator = Translator::new();
    for (items, vector, kind) in [
        ("", "Vec<i64>", "array"),
        (r#"String::from("Hi")"#, "Vec<String>", "array<text>"),
        ("1.5, 2.7", "Vec<f64>", "array<real>"),
    ] {
        let source = format!(
            r#"fn main() {{
            let copyindex0 = 0;
            let a: {vector} = vec![{items}];
            let b = a.clone();
            println!("{{}}", b.len());
            println!("{{}}", copyindex0);
        }}"#
        );
        let meta = translator.to_meta(&source, "rust").unwrap();
        let statements = meta.node("main").unwrap().nodes("statements");
        assert_eq!(statements[2].node("value").unwrap().str("type"), Some(kind));
        assert_ne!(statements[3].str("variable"), Some("copyindex0"));
        for to in ["python", "go", "javascript", "rust"] {
            let output = translator
                .translate(&source, "rust", to, Mode::default())
                .unwrap();
            let reread = translator.to_meta(&output, to).unwrap();
            assert_eq!(
                universal_translator::translator::meaning_difference(&meta, &reread),
                None,
                "{output}"
            );
        }
    }
}
