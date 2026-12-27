use universal_translator::{Options, Translator, check_equivalence};

#[test]
fn preserves_javascript_nullish_tests_aliases_and_explicit_comparisons() {
    let source = r#"function fallback(a, i) {
    const x = a[i];
    const y = x;
    return y ? y : 7;
}
function first(a) { return a[0] ? a[0] : 5; }
function present(a, i) { return a[i] !== 0; }
function scalar() {
    const x = 3;
    if (x) { return 1; }
    return 0;
}
function lengthOrZero(s) {
    const hits = s.match(new RegExp("x", "g"));
    return hits ? hits.length : 0;
}"#;
    let report = check_equivalence(
        &Translator::new(),
        (source, "javascript"),
        (None, "javascript"),
        Options::default(),
    )
    .unwrap();
    assert!(report.equivalent, "{:?}", report.differences);
    let written = report.translation;
    for predicate in [
        "if (y)",
        "if (a[0])",
        "if (hits)",
        "if (x !== 0)",
        "return a[i] !== 0;",
    ] {
        assert!(written.contains(predicate), "{predicate} in {written}");
    }
}
