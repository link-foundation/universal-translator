use universal_translator::formal::lifting::lift_program;
use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_wasm_binary::read_wasm_binary;
use universal_translator::meta::walk;

const FIXTURE: &[u8] = include_bytes!("../../examples/programs/binary/wasm-real-arithmetic.wasm");

#[test]
fn preserves_packed_real_parameters_and_checks_the_operand_temporary() {
    let bytes = include_bytes!("fixtures/wasm-private-real.wasm");
    let program = read_wasm_binary(bytes).unwrap();
    let ratio = &program.functions[0];
    assert_eq!(&ratio.slot_types[..2], ["real", "real"]);
    assert_eq!(ratio.return_type, "real");
    assert!(ratio.code.contains(&Instruction::RealArithmetic("divide")));
    lift_program(&program).unwrap();

    let mut changed = bytes.to_vec();
    let offset = bytes
        .windows(6)
        .position(|part| part == [0x21, 3, 0xbf, 0x20, 3, 0xbf])
        .unwrap();
    changed[offset + 1] = 0;
    changed[offset + 4] = 0;
    let error = read_wasm_binary(&changed).unwrap_err().to_string();
    assert!(
        error.contains("invalid WebAssembly real temporary"),
        "{error}"
    );
}

#[test]
fn lifts_all_binary64_comparisons_with_real_operands_and_i32_results() {
    let bytes = include_bytes!("../../examples/programs/binary/wasm-f64-comparisons.wasm");
    let program = read_wasm_binary(bytes).unwrap();
    for (suffix, relation) in [
        ("eq", "equal"),
        ("ne", "notEqual"),
        ("lt", "less"),
        ("gt", "greater"),
        ("le", "lessOrEqual"),
        ("ge", "greaterOrEqual"),
    ] {
        let name = format!("wasm_f64_{suffix}");
        let helper = program.functions.iter().find(|f| f.name == name).unwrap();
        assert_eq!(helper.slot_types, ["real", "real"]);
        assert!(helper.returns);
        assert_eq!(
            helper.code[2],
            Instruction::CompareRealJump(relation, "compare_false".into(), false)
        );
    }

    lift_program(&program).unwrap();
    let mut invalid = bytes.to_vec();
    let operands = invalid
        .windows(5)
        .position(|code| code == [0x20, 0, 0x20, 0, 0x62])
        .unwrap();
    invalid[operands] = 0x41;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(error.contains("expected real operands"), "{error}");
}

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
    assert!(
        squares
            .code
            .contains(&Instruction::RealArithmetic("multiply"))
    );
    assert!(program.main.code.contains(&Instruction::PrintReal));

    let lifted = lift_program(&program).unwrap();
    let mut found = false;
    walk(&lifted, |node| {
        if node.is_number(-2.5) {
            assert_eq!(node.str("type"), Some("real"));
            found = true;
        }
    });
    assert!(
        found,
        "literal f64.neg should lift to a signed real literal"
    );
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
    assert!(
        error.contains("unsupported function import env.print_real"),
        "{error}"
    );
}

#[test]
fn lifts_unaligned_f64_loads_from_the_shared_byte_memory() {
    let bytes = include_bytes!("../../examples/rosetta/sum-of-squares/sum-of-squares.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    let helper = machine
        .functions
        .iter()
        .find(|f| f.name.starts_with("wasm_memory_load_f64"))
        .unwrap();
    assert_eq!(helper.return_type, "real");
    assert_eq!(helper.slot_types[2], "array");
    let lifted = lift_program(&machine).unwrap();
    let mut found = false;
    walk(&lifted, |node| {
        if node.is("DecodeFloat64LE") {
            assert_eq!(node.str("type"), Some("real"));
            assert_eq!(node.nodes("arguments").len(), 2);
            found = true;
        }
    });
    assert!(found, "f64.load should decode bytes from the shared memory");

    let mut invalid = bytes.to_vec();
    let start = invalid
        .windows(3)
        .position(|code| code == [0x2b, 0, 1])
        .unwrap();
    invalid[start + 1] = 4;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(
        error.contains("invalid alignment for an f64 memory access"),
        "{error}"
    );
}

#[test]
fn lifts_f64_stores_into_the_same_byte_array_as_integer_loads() {
    let bytes = include_bytes!("../../examples/programs/binary/wasm-f64-memory.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    let helper = machine
        .functions
        .iter()
        .find(|f| f.name.starts_with("wasm_memory_store_f64"))
        .unwrap();
    assert_eq!(helper.slot_types[1], "real");
    assert_eq!(helper.slot_types[3], "array");
    assert_eq!(
        helper
            .code
            .iter()
            .filter(|item| **item == Instruction::StoreElement)
            .count(),
        8,
    );
    let mut found = false;
    walk(&lift_program(&machine).unwrap(), |node| {
        if node.is("EncodeFloat64LE") {
            assert_eq!(node.str("type"), Some("array"));
            assert_eq!(node.nodes("arguments").len(), 1);
            found = true;
        }
    });
    assert!(found, "f64.store should encode a binary64 byte sequence");

    let mut invalid = bytes.to_vec();
    let start = invalid
        .windows(7)
        .position(|code| code == [0x20, 0, 0x20, 1, 0x39, 0, 1])
        .unwrap();
    invalid[start + 3] = 0;
    let error = read_wasm_binary(&invalid).unwrap_err().to_string();
    assert!(
        error.contains("expected i32 integer and real operands"),
        "{error}"
    );
}
