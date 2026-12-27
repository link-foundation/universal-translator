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
fn rejects_nonpositive_variable_and_fractional_exponents() {
    let translator = Translator::new();
    for exponent in ["0", "-1", "n", "2.5"] {
        let source = format!("const n = 3; console.log(2 ** {exponent});");
        assert!(
            translator
                .translate(&source, "javascript", "jvm", Mode::default())
                .is_err()
        );
    }
}
