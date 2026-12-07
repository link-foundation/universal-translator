use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const PRIVATE_CALLS: &[u8] = include_bytes!("../../examples/programs/binary/PrivateCalls.class");

#[test]
fn lifts_typed_private_calls_and_preserves_overloads() {
    let machine = read_jvm_class(PRIVATE_CALLS).unwrap();
    let calls: Vec<_> = machine
        .main
        .code
        .iter()
        .filter_map(|instruction| match instruction {
            Instruction::Call(binding, count) => Some((binding.as_str(), *count)),
            _ => None,
        })
        .take(3)
        .collect();
    assert_eq!(
        calls,
        [("jvm_method2", 3), ("jvm_method3", 1), ("jvm_method5", 1)]
    );
    let choose = machine
        .functions
        .iter()
        .find(|method| method.name == "jvm_method4")
        .unwrap();
    assert_eq!(choose.return_type, "text");
}

#[test]
fn rejects_calls_and_returns_inconsistent_with_their_descriptors() {
    for (original, opcode, expected) in [
        (
            &[0x2c, 0xb0][..],
            0xac,
            "return does not match the method descriptor",
        ),
        (
            &[0xb8, 0, 0x1d, 0xb8, 0, 0x21],
            0x0f,
            "expected int on the instruction stack",
        ),
    ] {
        let start = PRIVATE_CALLS
            .windows(original.len())
            .position(|bytes| bytes == original)
            .unwrap();
        let mut altered = PRIVATE_CALLS.to_vec();
        altered[start + original.len() - 1] = opcode;
        let error = read_jvm_class(&altered).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}
