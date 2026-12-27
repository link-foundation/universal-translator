use super::{
    Instruction, Mode, Options, Translator, check_equivalence, machine_target_ids, read_jvm,
};

const SOURCE: &str = "function base() { console.log(17); return -2; }
console.log(base() ** 5);
console.log(1.25 ** 3);
console.log(3 ** 1);
console.log(2 ** 13);";

#[test]
fn round_trips_positive_integer_powers_of_integer_and_real_bases() {
    let translator = Translator::new();
    for target in machine_target_ids() {
        let report = check_equivalence(
            &translator,
            (SOURCE, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
    }
}

#[test]
fn round_trips_real_exponents_with_distinct_base_types() {
    let translator = Translator::new();
    let source = "const degree = 0.5;
console.log(9 ** degree);
console.log(2.25 ** degree);
console.log(4 ** 2.5);
console.log(0.25 ** 1.5);";
    for target in machine_target_ids() {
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

#[test]
fn evaluates_each_base_once_using_exponentiation_by_squaring() {
    let text = Translator::new()
        .translate(SOURCE, "javascript", "jvm", Mode::default())
        .unwrap();
    let code = read_jvm(&text).unwrap().main.code;
    assert_eq!(
        code.iter()
            .filter(|op| matches!(op, Instruction::Call(_, _)))
            .count(),
        1
    );
    assert_eq!(
        code.iter()
            .filter(|op| matches!(
                op,
                Instruction::Arithmetic("multiply") | Instruction::RealArithmetic("multiply")
            ))
            .count(),
        10
    );
}

#[test]
fn evaluates_zero_power_base_once_and_promotes_runtime_exponents() {
    let translator = Translator::new();
    let source = "function base() { console.log(17); return 2; }
const n = -2;
console.log(base() ** 0);
console.log(1.25 ** 0);
console.log(0 ** 0);
console.log(2 ** -1);
console.log(2 ** n);
console.log(0.5 ** n);";
    for target in machine_target_ids() {
        let report = check_equivalence(
            &translator,
            (source, "javascript"),
            (None, target),
            Options::default(),
        )
        .unwrap();
        assert!(report.equivalent, "{target}: {:?}", report.differences);
    }
    let text = translator
        .translate(source, "javascript", "jvm", Mode::default())
        .unwrap();
    let code = read_jvm(&text).unwrap().main.code;
    assert_eq!(
        code.iter()
            .filter(|op| matches!(op, Instruction::Call(_, _)))
            .count(),
        1
    );
    assert_eq!(
        code.iter()
            .filter(|op| matches!(op, Instruction::ToReal))
            .count(),
        3
    );
}
