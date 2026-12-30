use universal_translator::{Options, Translator, check_equivalence};

#[test]
fn retains_signed_real_remainders_in_mixed_expressions_and_assignments() {
    let source = "const n = -3;
const a = 7.5;
console.log(-7.5 % 3);
console.log(a % n);
console.log(n % 2.5);
console.log(-9 % 4);
let y = -5.75;
y = y % n;
console.log(y);";
    let translator = Translator::new();
    for to in ["php", "php@5", "c", "cpp", "objc", "go", "swift", "swift@1"] {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, to),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{to}: {:?}", report.differences);
        let written = report.translation;
        assert_eq!(written.matches("ut_real_remainder(").count(), 5, "{to}");
        assert!(!written.contains("%="), "{to}");
        assert!(written.contains("-9 % 4"), "{to}");
    }
}
