use universal_translator::{Mode, Options, Translator, check_equivalence};

#[test]
fn batches_repeated_integer_calls_with_early_exits_and_fresh_locals() {
    let translator = Translator::new();
    let mut source = String::from(
        "function distance(n) {
           let steps = 0;
           while (n > 0) {
             if (n === 2) return steps;
             let delta = 1;
             while (delta > 0) {
               steps++;
               delta--;
             }
             n--;
           }
           return 0;
         }\n",
    );
    for i in -10..=10 {
        source.push_str(&format!("console.log(distance({i}));\n"));
    }
    let convert = |text: &str| translator.translate(text, "javascript", "sql", Mode::default());
    let sql = convert(&source).unwrap();
    translator
        .translate(&sql, "sql", "javascript", Mode::default())
        .unwrap();
    assert!(convert(&source.replace("n--;", "n = Math.trunc(n / 0);")).is_err());
}

#[test]
fn indexes_dense_helper_tables_without_rescanning_fixed_records() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/12109.json")).unwrap();
    let result = check_equivalence(
        &translator,
        (task["source"].as_str().unwrap(), "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    translator
        .translate(&result.translation, "sql", "javascript", Mode::default())
        .unwrap();
}

#[test]
fn sqlite_resumes_nested_arguments_across_guarded_tail_calls() {
    let translator = Translator::new();
    let task: serde_json::Value =
        serde_json::from_str(include_str!("../../examples/rosetta/1390.json")).unwrap();
    let source = task["source"].as_str().unwrap();
    let rust = translator
        .translate(source, "javascript", "rust", Mode::default())
        .unwrap();
    for input in [(source, "javascript"), (rust.as_str(), "rust")] {
        let result =
            check_equivalence(&translator, input, (None, "sql"), Options::default()).unwrap();
        assert!(result.equivalent);
        assert!(result.translation.contains("json_extract(v_utframestack1,"));
    }
    let reversed = r#"function grow(x, y) {
  if (y === 0) {
    return x + 2;
  }
  if (x === 0) {
    return grow(1, y - 1);
  }
  return grow(grow(x - 1, y), y - 1);
}

console.log(grow(2, 1));
console.log(grow(0, 2));
"#;
    let result = check_equivalence(
        &translator,
        (reversed, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    for bad in [
        reversed.replace("grow(2, 1)", "grow(65, 1)"),
        reversed.replace("y), y - 1", "y), grow(0, 0)"),
    ] {
        assert!(
            translator
                .translate(&bad, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_isolates_and_bounds_consecutive_integer_procedures() {
    let translator = Translator::new();
    let source = r#"function sequence(bits) {
  let limit = 1;
  for (let bit = 0; bit < bits; bit++) {
    limit *= 2;
  }
  for (let n = 1; n < limit; n++) {
    console.log(n);
  }
}
sequence(2);
sequence(1);
"#;
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    for invalid in [
        source.replace("sequence(1);", "sequence(54);"),
        source.replace("console.log(n);", "sequence(n);"),
        source.replace("limit *= 2;", "limit = Math.trunc(limit / bit);"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_resets_conditional_helper_locals_at_every_call_site() {
    let translator = Translator::new();
    let source = r#"function either(a, b) {
  let greatest = a;
  if (b > a) {
    greatest = b;
  }
  return greatest;
}
for (let a = 0; a < 3; a++) {
  for (let b = 0; b < 3; b++) {
    let forward = either(2 - a, b);
    let backward = either(2 - b, a);
    console.log(2 - either(2 - forward, 2 - backward));
    if (a > 0) {
      console.log(either(a, Math.trunc(b / a)));
    }
  }
}"#;
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    let back = check_equivalence(
        &translator,
        (result.translation.as_str(), "sql"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(back.equivalent);
    for invalid in [
        source.replace("a > 0", "a >= 0"),
        source.replace("a > 0", "a > 0 && either(a, b) > 1"),
        source.replace("greatest = b;", "greatest = forward;"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn sqlite_preserves_defaults_and_the_last_matching_write_in_nested_calls() {
    let source = r#"function lookup(i) {
  let v = 11;
  if (i === 2) { v = 3; }
  if (i === 3) { v = 0; }
  if (i === 7) { v = 1; }
  if (i === 1) { v = 8; }
  if (i === 1) { v = 2; }
  return v;
}
function pair(i) {
  let v = lookup(lookup(i)) + lookup(i);
  return v;
}
for (let i = 0; i < 4; i++) {
  if (i > 0) {
    console.log(pair(Math.trunc(3 / i)));
  }
}
console.log(pair(0));"#;
    let translator = Translator::new();
    let result = check_equivalence(
        &translator,
        (source, "javascript"),
        (None, "sql"),
        Options::default(),
    )
    .unwrap();
    assert!(result.equivalent);
    assert!(result.translation.contains("json_extract(v_utcalltable"));
    for invalid in [
        source.replace("i > 0", "i >= 0"),
        source.replacen("return v;", "return pair(v);", 1),
        source.replace("v = 8;", "v = outside;"),
        source.replacen("return v;", "console.log(v); return v;", 1),
        source.replace("i > 0", "i > 0 && pair(i) > 1"),
    ] {
        assert!(
            translator
                .translate(&invalid, "javascript", "sql", Mode::default())
                .is_err()
        );
    }
}

#[test]
fn preserves_counted_returns_and_conditional_calls() {
    let translator = Translator::new();
    for json in [
        include_str!("../../examples/rosetta/2006.json"),
        include_str!("../../examples/rosetta/9910.json"),
        include_str!("../../examples/rosetta/13784.json"),
        include_str!("../../examples/rosetta/18580.json"),
        include_str!("../../examples/rosetta/18638.json"),
    ] {
        let task: serde_json::Value = serde_json::from_str(json).unwrap();
        let source = task["source"].as_str().unwrap();
        let result = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, "sql"),
            Options::default(),
        )
        .unwrap();
        assert!(result.equivalent);
        translator
            .translate(&result.translation, "sql", "javascript", Mode::default())
            .unwrap();
    }
}
