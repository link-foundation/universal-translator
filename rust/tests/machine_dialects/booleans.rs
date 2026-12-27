use super::{Mode, Options, Translator, check_equivalence, machine_target_ids};

const LITERALS: &str = "const flag = true;
console.log(flag === false);
console.log(flag !== true);
console.log(true === flag);
console.log(false !== flag);
console.log(flag && false);
console.log(flag || true);
console.log(!flag);
console.log(0 === 1);
console.log(1 !== 0);";

const SHORT_CIRCUIT: &str = "function probe() {
  console.log(44);
  return 1 < 2;
}
if (false && probe()) { console.log(0); }
if (true || probe()) { console.log(1); }
const flag = true;
if (flag === false) { console.log(2); }
if (flag !== false) { console.log(3); }";

#[test]
fn distinguishes_boolean_literals_from_numeric_and_implicit_truth_tests() {
    let translator = Translator::new();
    for target in machine_target_ids() {
        for source in [LITERALS, SHORT_CIRCUIT] {
            let report = check_equivalence(
                &translator,
                (source, "javascript"),
                (None, target),
                Options::default(),
            )
            .unwrap();
            assert!(report.equivalent, "{target}: {:?}", report.differences);
        }
    }
}

#[test]
fn keeps_reassigned_boolean_slots_even_with_the_private_spelling() {
    let translator = Translator::new();
    let source = "let flag = true; flag = false; console.log(flag);";
    let written = translator
        .translate(source, "javascript", "jvm", Mode::default())
        .unwrap();
    let altered = written.replace(" is flag J", " is utid_bool0 J");
    assert_ne!(written, altered);
    let tree = translator.to_meta(&altered, "jvm").unwrap();
    let statements = tree.node("main").unwrap().nodes("statements");
    assert_eq!(statements.len(), 3);
    assert!(statements[0].is("Declaration"));
    assert!(statements[1].is("Assignment"));
    assert!(statements[2].is("Print"));
    assert!(statements[2].node("value").unwrap().is("Name"));
}
