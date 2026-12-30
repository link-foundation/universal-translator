use universal_translator::{Options, Translator, check_equivalence};

#[test]
fn sqlite_preserves_ordered_boolean_calls() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/2330.json")).unwrap();
    for from in ["javascript", "python", "go", "rust"] {
        let source = if from == "javascript" {
            &task["source"]
        } else {
            &task["sources"][from]
        };
        let result = check_equivalence(
            &translator,
            (source.as_str().unwrap(), from),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("1 - v_utflag0"));
    }
}

#[test]
fn sqlite_checks_each_boolean_parameter_and_detects_a_changed_guard() {
    let translator = Translator::new();
    let source = "function choose(x,y){if(!x){return 9;} if(y){return 7;} return 4;} const ok=true; console.log(choose(ok,!ok)); console.log(choose(!ok,ok));";
    let check = |translation: Option<&str>| {
        check_equivalence(
            &translator,
            (source, "javascript"),
            (translation, "sql"),
            Options::default(),
        )
        .unwrap()
    };
    let result = check(None);
    assert!(result.equivalent);
    let changed = result
        .translation
        .replacen("1 - v_utflag0", "0 - v_utflag0", 1);
    assert!(!check(Some(&changed)).equivalent);
}

#[test]
fn sqlite_guards_predicate_output_in_short_circuit_calls() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/5351.json")).unwrap();
    for from in ["javascript", "python", "go", "rust"] {
        let source = if from == "javascript" {
            &task["source"]
        } else {
            &task["sources"][from]
        };
        let check = |translation: Option<&str>| {
            check_equivalence(
                &translator,
                (source.as_str().unwrap(), from),
                (translation, "sql"),
                Options::default(),
            )
            .unwrap()
        };
        let result = check(None);
        assert!(result.equivalent, "{from}");
        assert!(result.translation.contains("v_utflag1 = 0"));
        let changed = result
            .translation
            .replacen("v_utflag0 = 1", "v_utflag0 = 0", 1);
        assert!(!check(Some(&changed)).equivalent);
    }
}
