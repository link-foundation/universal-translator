use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;
use universal_translator::formal::machine_reader_wasm::read_wat;
use universal_translator::formal::machine_reader_wasm_binary::read_wasm_binary;

const JVM: &[u8] = include_bytes!("../../examples/rosetta/fizzbuzz/Main.class");
const WASM: &[u8] = include_bytes!("../../examples/rosetta/fizzbuzz/fizzbuzz.wasm");
const WAT: &str = include_str!("../../examples/rosetta/fizzbuzz/fizzbuzz.wat");

#[test]
fn nested_java_branches_share_one_forward_join() {
    let machine = read_jvm_class(JVM).unwrap();
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|instruction| {
                matches!(instruction, Instruction::Call(helper, 2) if helper == "jvm_i32_remainder")
            })
            .count(),
        3
    );

    let mut invalid = JVM.to_vec();
    let jump = invalid
        .windows(4)
        .position(|code| code == [0xa7, 0, 38, 0xb2])
        .unwrap();
    invalid[jump + 2] = 45;
    let error = read_jvm_class(&invalid).unwrap_err().to_string();
    assert!(
        error.contains("outside the enclosing forward region"),
        "{error}"
    );
}

#[test]
fn wasm_and_wat_read_nested_branches_and_tail_tested_loops() {
    for machine in [read_wasm_binary(WASM).unwrap(), read_wat(WAT).unwrap()] {
        let literals: Vec<_> = machine
            .main
            .code
            .iter()
            .filter_map(|instruction| match instruction {
                Instruction::PrintText(text) => Some(text.as_str()),
                _ => None,
            })
            .collect();
        assert_eq!(literals, ["FizzBuzz", "Fizz", "Buzz"]);
    }
    let invalid = WAT.replace("br_if $next", "br_if $outer");
    let error = read_wat(&invalid).unwrap_err().to_string();
    assert!(error.contains("innermost loop"), "{error}");
}
