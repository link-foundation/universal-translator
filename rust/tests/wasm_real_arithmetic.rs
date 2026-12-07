use universal_translator::formal::lifting::lift_program;
use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_wasm_binary::read_wasm_binary;
use universal_translator::meta::walk;

const FIXTURE: &[u8] = include_bytes!("../../examples/programs/binary/wasm-real-arithmetic.wasm");

#[test]
fn lifts_real_webassembly_parameters_results_and_zero_initialized_locals() {
    let program = read_wasm_binary(FIXTURE).unwrap();
    let squares = &program.functions[0];
    assert_eq!(squares.parameter_count, 2);
    assert_eq!(squares.return_type, "real");
    assert_eq!(&squares.slot_types[..3], ["real", "real", "real"]);
    assert_eq!(
        &squares.code[..2],
        [Instruction::PushReal(0.0), Instruction::Store(2)]
    );
    assert!(squares.code.contains(&Instruction::RealArithmetic("multiply")));
    assert!(program.main.code.contains(&Instruction::PrintReal));

    let lifted = lift_program(&program).unwrap();
    let mut found = false;
    walk(&lifted, |node| {
        if node.is_number(-2.5) {
            assert_eq!(node.str("type"), Some("real"));
            found = true;
        }
    });
    assert!(found, "literal f64.neg should lift to a signed real literal");
}

#[test]
fn rejects_non_real_operands_and_wrong_print_import() {
    let mut invalid = FIXTURE.to_vec();
    let start = invalid
        .windows(4)
        .position(|bytes| bytes == [1, 1, 0x7c, 0x20])
        .unwrap();
    invalid[start + 2] = 0x7e;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("expected real operands"), "{error}");

    let mut invalid = FIXTURE.to_vec();
    let start = invalid
        .windows(5)
        .position(|bytes| bytes == [0x60, 1, 0x7c, 0, 0x60])
        .unwrap();
    invalid[start + 2] = 0x7e;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("unsupported function import env.print_real"), "{error}");
}
