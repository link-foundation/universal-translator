use super::read_jvm_class;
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

const PARAMETERS: &str = "function bit(enabled) {
  if (enabled) { return 1; }
  return 0;
}
const on = true;
const off = false;
console.log(bit(on));
console.log(bit(off));
console.log(bit(!on));
console.log(bit(!off));
console.log(bit(true));
console.log(bit(false));";

const FORWARDED: &str = "function echo(value) { console.log(7); return value; }
function pass(value) { return echo(value); }
const result = pass(false) && echo(true);
if (result) { console.log(1); }";

const NESTED: &str = "function probe(x) { console.log(x); return x > 0; }
if ((probe(1) || (probe(2) && probe(3))) && probe(4)) { console.log(5); }
if (((probe(6) && probe(7)) || (probe(8) && probe(9))) && probe(10)) { console.log(11); }";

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
        for source in [LITERALS, SHORT_CIRCUIT, PARAMETERS, FORWARDED, NESTED] {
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

// This assembled Jasmin program prints false then true on the JVM.
#[test]
fn reads_boolean_value_joins_and_rejects_a_changed_false_arm() {
    let translator = Translator::new();
    let bytes = include_bytes!("../fixtures/jvm/boolean.class");
    let source = "const flag = true; console.log(flag === false); console.log(flag || false);";
    assert_eq!(
        translator
            .translate_jvm_class(bytes, "javascript", Options::default())
            .unwrap(),
        translator
            .translate(source, "javascript", "javascript", Mode::default())
            .unwrap()
    );
    let mut altered = bytes.to_vec();
    let branch = altered
        .windows(6)
        .position(|b| b == [0xa7, 0, 6, 0x14, 0, 4])
        .unwrap();
    altered[branch + 5] = 2;
    let error = read_jvm_class(&altered).unwrap_err().to_string();
    assert!(error.contains("invalid typed Boolean join"), "{error}");
}

#[test]
fn reads_discarded_llvm_branch_results_literals_and_initialized_arrays() {
    let translator = Translator::new();
    let source = "const x = 2; x === 0; [5, 3]; [1.5, 2.5]; 41; 0.25; console.log(x);";
    let llvm = translator
        .translate(source, "javascript", "llvm", Mode::default())
        .unwrap();
    assert_eq!(
        translator
            .translate(&llvm, "llvm", "javascript", Mode::default())
            .unwrap(),
        translator
            .translate(source, "javascript", "javascript", Mode::default())
            .unwrap()
    );
}

#[test]
fn refuses_a_used_llvm_freeze_result() {
    let translator = Translator::new();
    let llvm = translator
        .translate("console.log(41);", "javascript", "llvm", Mode::default())
        .unwrap()
        .replace("entry.0:", "entry.0:\n  %kept = freeze i64 41")
        .replace("i64 41)", "i64 %kept)");
    let error = translator
        .translate(&llvm, "llvm", "javascript", Mode::default())
        .unwrap_err()
        .to_string();
    assert!(error.contains("used freeze result"), "{error}");
}

#[test]
fn keeps_isolated_returns_and_discarded_boolean_literals() {
    let translator = Translator::new();
    for target in machine_target_ids() {
        for source in [
            "function choose(x) { if (x < 2) { return false; } return true; }",
            "false; true; 0; 1;",
            "function stop() { return; }",
            "return;",
        ] {
            let code = translator
                .translate(source, "javascript", target, Mode::default())
                .unwrap();
            assert_eq!(
                translator
                    .translate(&code, target, "javascript", Mode::default())
                    .unwrap(),
                translator
                    .translate(source, "javascript", "javascript", Mode::default())
                    .unwrap(),
                "{target}: {source}"
            );
        }
    }
}
