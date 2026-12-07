use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const FILE_BYTES: &[u8] = include_bytes!("../../examples/programs/binary/JvmFileBytes.class");

#[test]
fn lifts_default_nio_calls_in_order_with_the_returned_path() {
    let machine = read_jvm_class(FILE_BYTES).unwrap();
    let calls: Vec<_> = machine
        .main
        .code
        .iter()
        .filter_map(|instruction| match instruction {
            Instruction::HostIo(operation) => Some(operation.name()),
            _ => None,
        })
        .collect();
    assert_eq!(
        calls,
        [
            "read_file_bytes",
            "write_file_bytes",
            "read_file_bytes",
            "write_file_bytes",
            "write_file_bytes",
            "read_file_bytes",
            "write_file_bytes",
        ]
    );
}

#[test]
fn rejects_unknown_file_calls_nonempty_varargs_and_normalized_paths() {
    for (original, replacement, expected) in [
        (
            &[0x03, 0xbd][..],
            &[0x04][..],
            "expected an empty JVM file varargs array",
        ),
        (
            b"readAllBytes",
            b"readAllBytez",
            "unsupported static method",
        ),
        (
            b"input.bin",
            b"input//in",
            "expected a portable literal JVM file path",
        ),
    ] {
        let start = FILE_BYTES
            .windows(original.len())
            .position(|bytes| bytes == original)
            .unwrap();
        let mut bytes = FILE_BYTES.to_vec();
        bytes[start..start + replacement.len()].copy_from_slice(replacement);
        let error = read_jvm_class(&bytes).unwrap_err().to_string();
        assert!(error.contains(expected), "{error}");
    }
}
