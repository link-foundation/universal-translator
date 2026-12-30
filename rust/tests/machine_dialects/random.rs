use super::{Mode, Translator, meaning_difference};

#[test]
fn llvm_draws_stay_next_to_their_single_arithmetic_or_array_assignment() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../../examples/rosetta/6102.json"),
        include_str!("../../../examples/rosetta/6114.json"),
        include_str!("../../../examples/rosetta/7373.json"),
        include_str!("../../../examples/rosetta/8935.json"),
        include_str!("../../../examples/rosetta/9651.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        for (from, source) in [
            ("javascript", &task["source"]),
            ("rust", &task["sources"]["rust"]),
        ] {
            let input = source.as_str().unwrap();
            let llvm = translator
                .translate(input, from, "llvm", Mode::default())
                .unwrap();
            let expected = translator.to_meta(input, from).unwrap();
            let actual = translator.to_meta(&llvm, "llvm").unwrap();
            assert_eq!(meaning_difference(&expected, &actual), None);
        }
    }
}

#[test]
fn rejects_repeated_or_delayed_llvm_draw_results() {
    let translator = Translator::new();
    let source = "const secret = 1 + Math.floor(Math.random() * 10); console.log(secret);";
    let llvm = translator
        .translate(source, "javascript", "llvm", Mode::default())
        .unwrap();
    let store = llvm
        .lines()
        .find(|line| line.contains("store i64") && line.ends_with("ptr %secret.addr"))
        .unwrap();
    for replacement in [
        format!("{store}\n{store}"),
        format!("  store i64 0, ptr %secret.addr\n{store}"),
    ] {
        let error = translator
            .to_meta(&llvm.replace(store, &replacement), "llvm")
            .unwrap_err();
        assert!(error.to_string().contains("immediate consumer"), "{error}");
    }
}
