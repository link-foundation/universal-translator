use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const PRIVATE_CALLS: &[u8] = include_bytes!("../../examples/programs/binary/PrivateCalls.class");
const STRING_BUILDERS: &[u8] =
    include_bytes!("../../examples/programs/binary/StringBuilders.class");

fn altered_bytes(source: &[u8], original: &[u8], offset: usize, byte: u8) -> Vec<u8> {
    let start = source
        .windows(original.len())
        .position(|bytes| bytes == original)
        .unwrap();
    let mut altered = source.to_vec();
    altered[start + offset] = byte;
    altered
}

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
        let altered = altered_bytes(PRIVATE_CALLS, original, original.len() - 1, opcode);
        let error = read_jvm_class(&altered).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}

#[test]
fn lifts_distinct_builders_and_join_operations() {
    let machine = read_jvm_class(STRING_BUILDERS).unwrap();
    assert_eq!(
        machine
            .main
            .slot_names
            .iter()
            .filter(|slot| slot.starts_with("jvm_builder"))
            .count(),
        2
    );
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|instruction| matches!(instruction, Instruction::HostIo(_)))
            .count(),
        5
    );
}

#[test]
fn rejects_invalid_builder_construction_and_invocation() {
    let allocation = &[0xbb, 0, 7, 0x59, 0xb7, 0, 9];
    for (pattern, offset, byte, expected) in [
        (&allocation[..], 2, 2, "unsupported object allocation"),
        (allocation, 3, 0x57, "requires immediate construction"),
        (
            &[0x2b, 0xb6, 0, 16],
            3,
            28,
            "expected text on the instruction stack",
        ),
    ] {
        let altered = altered_bytes(STRING_BUILDERS, pattern, offset, byte);
        let error = read_jvm_class(&altered).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}

#[test]
fn resets_temporary_string_builders_and_formats_signed_ints() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/AppendNumbers.class");
    let machine = read_jvm_class(bytes).unwrap();
    let list = machine
        .functions
        .iter()
        .find(|f| f.name == "jvm_method1")
        .unwrap();
    assert!(
        list.code
            .iter()
            .any(|op| matches!(op, Instruction::HostIo(io) if io.name() == "show_integer"))
    );
    lift_program(&machine).unwrap();
}

#[test]
fn resolves_same_class_static_calls_independently_of_method_visibility() {
    let flags = |access| altered_bytes(PRIVATE_CALLS, &[0, 10, 0, 0x13, 0, 0x14], 1, access);
    let expected = read_jvm_class(PRIVATE_CALLS).unwrap();
    for access in [8, 9, 12] {
        let lifted = read_jvm_class(&flags(access)).unwrap();
        assert_eq!(lifted.main.code, expected.main.code);
        assert_eq!(lifted.functions.len(), expected.functions.len());
    }
    for access in [1, 11, 0x29] {
        let error = read_jvm_class(&flags(access)).unwrap_err();
        assert!(
            error
                .to_string()
                .contains("unsupported or duplicate method")
        );
    }
}

#[path = "jvm_private_calls/typed.rs"]
mod typed;
