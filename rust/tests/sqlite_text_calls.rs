use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn sqlite_keeps_closed_batches_ordered_and_helper_arguments_guarded() {
    let source = "function count(n) {
  let r = 0;
  while (n > 0) { r += n; n--; }
  return r;
}
function add(n) {
  let r = 0;
  if (n > 0) {
    const k = count(Math.trunc(6 / n));
    r = k + n;
  }
  return r;
}
console.log(count(2));
console.log(count(3));
console.log(add(0));
console.log(add(2));";
    let translator = Translator::new();
    let compile = |code: &str| translator.translate(code, "javascript", "sql", Mode::default());
    let sql = compile(source).unwrap();
    assert!(sql.contains("v_utbatch0xutarg0"));
    assert!(sql.contains("v_utbatch1xutarg0"));
    translator
        .translate(&sql, "sql", "javascript", Mode::default())
        .unwrap();
    for invalid in [
        source.replace("if (n > 0)", "if (n >= 0)"),
        source.replace("r += n", "r += k"),
        source.replace("6 / n", "6 / utresult"),
        source.replace("count(3)", "count(3, 2)"),
    ] {
        assert!(compile(&invalid).is_err());
    }
}

#[test]
fn sqlite_preserves_ordered_text_results() {
    let translator = Translator::new();
    for fixture in [
        include_str!("../../examples/rosetta/1018.json"),
        include_str!("../../examples/rosetta/1090.json"),
        include_str!("../../examples/rosetta/1141.json"),
        include_str!("../../examples/rosetta/6441.json"),
        include_str!("../../examples/rosetta/6636.json"),
        include_str!("../../examples/rosetta/13556.json"),
        include_str!("../../examples/rosetta/13299.json"),
        include_str!("../../examples/rosetta/10666.json"),
        include_str!("../../examples/rosetta/12040.json"),
        include_str!("../../examples/rosetta/18063.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(fixture).unwrap();
        let source = task["source"].as_str().unwrap();
        let rust = translator
            .translate(source, "javascript", "rust", Mode::default())
            .unwrap();
        for input in [(source, "javascript"), (rust.as_str(), "rust")] {
            let checked =
                check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
            assert!(checked.equivalent);
            assert!(checked.translation.contains("json_extract(v_utarg0,"));
            assert!(checked.translation.contains("ORDER BY ut_tick"));
        }
    }
}

#[test]
fn sqlite_preserves_signed_floor_division_and_rejects_zero_or_changed_arguments() {
    let translator = Translator::new();
    let source = "function show(a,b) { const n = Math.floor(a / b); return `value=${n}`; } console.log(show(-7,3)); console.log(show(7,-3));";
    let check = |input: &str, translation: Option<&str>| {
        check_equivalence(
            &translator,
            (input, "javascript"),
            (translation, "sql"),
            Options::default(),
        )
    };
    let result = check(source, None).unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("v_a % v_b"));
    let changed = result
        .translation
        .replace("json_array(-7, 7)", "json_array(-10, 7)");
    assert!(!check(source, Some(&changed)).unwrap().equivalent);
    assert!(check(&source.replace("7,-3", "7,0"), None).is_err());
    let computed = source.replace("a / b", "a / (b + 1)");
    assert!(check(&computed, None).unwrap().equivalent);
    assert!(check(&computed.replace("7,-3", "7,-1"), None).is_err());
}

#[test]
fn sqlite_evaluates_a_predicate_with_early_loop_exits_per_literal_call() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/657.json")).unwrap();
    let translator = Translator::new();
    let source = task["source"].as_str().unwrap();
    for input in [
        (source, "javascript"),
        (task["sources"]["rust"].as_str().unwrap(), "rust"),
    ] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(checked.translation.contains("json_extract(v_utarg0,"));
    }
    let changed = source.replace("prime(value)", "prime(value + 1)");
    assert!(
        check_equivalence(
            &translator,
            (&changed, "javascript"),
            (None, "sql"),
            Options::default()
        )
        .is_err()
    );
}

#[test]
fn sqlite_checks_every_argument_before_deriving_long_consecutive_inputs() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/14299.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    for input in [
        (source, "javascript"),
        (task["sources"]["rust"].as_str().unwrap(), "rust"),
    ] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("v_utcall"));
        assert!(!result.translation.contains("v_utarg0"));
    }
    let changed = source.replace("position(87)", "position(86)");
    assert!(
        translator
            .translate(&changed, "javascript", "sql", Mode::default())
            .is_err()
    );
}

#[test]
fn sqlite_preserves_literal_text_calls_and_local_rebinding() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/9741.json")).unwrap();
    for input in [
        (task["source"].as_str().unwrap(), "javascript"),
        (task["sources"]["rust"].as_str().unwrap(), "rust"),
    ] {
        let check = |translation: Option<&str>| {
            check_equivalence(&translator, input, (translation, "sql"), Options::default())
        };
        let result = check(None).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("printf('%s%s', 'Hello ', v_"));
        let changed = result.translation.replacen("Hello ", "Goodbye ", 1);
        assert!(!check(Some(&changed)).unwrap().equivalent);
    }
}

#[test]
fn sqlite_takes_the_first_matching_text_return_and_skips_later_lookups() {
    let translator = Translator::new();
    let source = r#"function label(i) { if (i < 0) return `negative=${i}`; if (i < 1) return `zero=${i}`; const names = ["one", "two"]; return `name=${names[i - 1]}`; } console.log(label(-1)); console.log(label(0)); console.log(label(2));"#;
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
    let changed = result.translation.replace("negative=", "changed=");
    assert!(!check(Some(&changed)).equivalent);
}

#[test]
fn sqlite_checks_array_bounds_for_an_indexed_floor_dividend() {
    let translator = Translator::new();
    let source = "function show(i) { const values = [7, 17]; const n = Math.floor(values[i] / 3); return `n=${n}`; } console.log(show(0)); console.log(show(1));";
    let check = |input: &str| {
        check_equivalence(
            &translator,
            (input, "javascript"),
            (None, "sql"),
            Options::default(),
        )
    };
    let result = check(source).unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("json_extract(v_values,"));
    assert!(check(&source.replace("show(1)", "show(2)")).is_err());
}

#[test]
fn sqlite_preserves_guarded_calls_in_interpolated_results() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/5187.json")).unwrap();
    let translator = Translator::new();
    let source = task["source"].as_str().unwrap();
    for input in [
        (source, "javascript"),
        (task["sources"]["rust"].as_str().unwrap(), "rust"),
    ] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("v_utleafresult5"));
        assert!(result.translation.contains("json_extract(v_utarg0,"));
        assert!(result.translation.contains("json_extract(v_utarg1,"));
    }
    for changed in [
        source.replace("holidays(2076, 2)", "holidays(2077, 2)"),
        source.replace("holidays(2076, 2)", "holidays(2076, 3)"),
        source.replace("year", "utleafinput1"),
        source.replace("return 300 + day", "return 300 + year"),
    ] {
        assert_ne!(changed, source);
        assert!(
            translator
                .translate(&changed, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_uses_scalar_dispatch_for_small_batches_with_long_counted_loops() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/7255.json")).unwrap();
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(!result.translation.contains("v_utarg"));
}

#[test]
fn sqlite_preserves_interleaved_text_predicates() {
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/7375.json")).unwrap();
    let translator = Translator::new();
    let source = task["source"].as_str().unwrap();
    for input in [
        (source, "javascript"),
        (task["sources"]["rust"].as_str().unwrap(), "rust"),
    ] {
        let checked =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(checked.equivalent);
        assert!(
            checked
                .translation
                .contains("json_array(0, 0, 5, 5, 7, 7, 2, 2, 1, 1, 2, 2)")
        );
    }
    let changed = source.replace("const blank = \"\";", "const blank = \"x\";");
    assert!(
        translator
            .translate(&changed, "javascript", "sql", Mode::default())
            .is_err()
    );
}
