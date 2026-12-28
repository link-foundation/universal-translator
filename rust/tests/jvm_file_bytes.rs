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

#[test]
fn lifts_ordinary_host_file_calls_and_directory_entries() {
    const FILES: &[u8] = include_bytes!("../../examples/programs/binary/JvmHostFiles.class");
    let main = read_jvm_class(FILES).unwrap().main;
    let calls: Vec<_> = main
        .code
        .iter()
        .enumerate()
        .filter_map(|(i, instruction)| {
            let Instruction::HostIo(operation) = instruction else {
                return None;
            };
            let name = operation.name();
            if matches!(name, "write_file" | "append_file" | "write_byte") {
                assert!(matches!(
                    main.code[i + 1..],
                    [Instruction::Pop, Instruction::Push(0.0), ..]
                ));
            }
            Some(name)
        })
        .collect();
    assert_eq!(
        calls,
        [
            "make_directory",
            "write_file",
            "append_file",
            "read_file",
            "is_file",
            "is_symlink",
            "file_size",
            "is_directory",
            "real_path",
            "try_truncate_file",
            "list_directory",
            "rename_path",
            "remove_file",
            "remove_directory",
            "write_byte",
        ]
    );
    assert!(main.slot_types.iter().any(|kind| kind == "array<text>"));
    let mut invalid = FILES.to_vec();
    let pos = invalid
        .windows(3)
        .position(|bytes| bytes == [0x2b, 0x03, 0x2f])
        .unwrap();
    invalid[pos + 2] = 0x2e;
    assert!(
        read_jvm_class(&invalid)
            .unwrap_err()
            .to_string()
            .contains("array element opcode")
    );
}
