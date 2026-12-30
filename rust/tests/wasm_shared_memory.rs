use universal_translator::formal::{
    lowering::Instruction, machine_reader_wasm_binary::read_wasm_binary,
};

const SHARED_MEMORY: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-shared-memory.wasm");
const MEMORY_TEXT: &[u8] = include_bytes!("../../examples/programs/binary/wasm-memory-text.wasm");

#[test]
fn wasm_filesystem_effects_run_once_and_leave_a_zero_word() {
    let fixture = include_bytes!("../../examples/programs/binary/wasm-host-io.wasm");
    // The fixture passes two text handles to write_file and prints its return word.
    // Both replacement imports are one byte longer. The import section and field
    // lengths still fit their single-byte encodings.
    let start = fixture
        .windows(10)
        .position(|s| s == b"write_file")
        .unwrap();
    let section = fixture.windows(3).position(|s| s == [2, 125, 7]).unwrap();
    for name in ["append_file", "rename_path"] {
        let mut bytes = fixture.to_vec();
        bytes[section + 1] += 1;
        bytes[start - 1] += 1;
        bytes.splice(start..start + 10, name.bytes());
        let machine = read_wasm_binary(&bytes).unwrap();
        let mut effects =
            machine.main.code.windows(3).filter(
                |window| matches!(&window[0], Instruction::HostIo(op) if op.name() == name),
            );
        assert_eq!(
            &effects.next().unwrap()[1..],
            &[Instruction::Pop, Instruction::Push(0.0)]
        );
        assert!(effects.next().is_none());
    }
}

#[test]
fn omits_storage_for_an_unused_mutable_global() {
    let input = [
        0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 6, 6, 1, 127, 1, 65, 0, 11, 7,
        8, 1, 4, 109, 97, 105, 110, 0, 0, 10, 4, 1, 2, 0, 11,
    ];
    let machine = read_wasm_binary(&input).unwrap();
    assert!(machine.main.slot_names.is_empty());
}

#[test]
fn decodes_a_text_snapshot_before_mutating_its_wasm_memory() {
    use Instruction::{HostIo, PrintTextValue, Store};

    let machine = read_wasm_binary(MEMORY_TEXT).unwrap();
    let is_decode = |instruction: &Instruction| matches!(instruction, HostIo(operation) if operation.name() == "decode_utf8_slice");
    assert!(
        machine.functions[0]
            .code
            .windows(2)
            .any(|pair| is_decode(&pair[0]) && pair[1] == PrintTextValue)
    );
    assert!(
        machine
            .main
            .code
            .windows(2)
            .any(|pair| is_decode(&pair[0]) && matches!(pair[1], Store(_)))
    );

    let mut invalid = MEMORY_TEXT.to_vec();
    let offset = invalid
        .windows(7)
        .position(|bytes| bytes == [0x41, 0xc0, 0, 0x41, 2, 0x10, 0])
        .unwrap();
    invalid[offset + 3] = 0x42;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("expected i32 integer operands")
    );
}

#[test]
fn shares_linear_memory_across_private_calls_with_mutable_globals() {
    let machine = read_wasm_binary(SHARED_MEMORY).unwrap();
    assert_eq!(
        machine.main.slot_names[..2],
        ["wasm_globals", "wasm_memory"]
    );
    assert_eq!(machine.main.slot_types[..2], ["array", "array"]);
    assert_eq!(
        machine
            .main
            .code
            .iter()
            .filter(|op| **op == Instruction::NewArray)
            .count(),
        2
    );
    let store = &machine.functions[0];
    assert_eq!(store.parameter_count, 4);
    assert_eq!(
        store.slot_names[..5],
        [
            "wasm_local0",
            "wasm_local1",
            "wasm_globals",
            "wasm_memory",
            "wasm_local4"
        ]
    );
    assert_eq!(store.slot_types[2..4], ["array", "array"]);
    assert!(
        machine
            .main
            .code
            .contains(&Instruction::Call(store.name.clone(), 4))
    );
}

#[test]
fn lifts_integer_collections_and_checks_map_keys() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/wasm-collections.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    let operations: Vec<_> = machine
        .main
        .code
        .iter()
        .filter_map(|op| match op {
            Instruction::HostIo(io) => Some(io.name()),
            _ => None,
        })
        .collect();
    assert_eq!(
        operations,
        [
            "map_create",
            "show_integer",
            "map_set",
            "stack_create",
            "show_integer",
            "map_get",
            "stack_push",
            "queue_create",
            "stack_pop",
            "queue_enqueue",
            "queue_dequeue"
        ]
    );
    lift_program(&machine).unwrap();

    // A padded LEB encodes 7 in four bytes and leaves an integer key on the stack.
    let mut invalid = bytes.to_vec();
    let offset = invalid
        .windows(4)
        .position(|code| code == [0x42, 7, 0x10, 9])
        .unwrap();
    invalid[offset + 1..offset + 4].copy_from_slice(&[0x87, 0x80, 0]);
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("expected integer and text and integer")
    );
}

#[test]
fn lifts_a_guarded_early_return_and_checks_its_result_type() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/wasm-early-return.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    assert_eq!(
        machine.functions[0]
            .code
            .iter()
            .filter(|op| **op == Instruction::Return)
            .count(),
        2
    );
    lift_program(&machine).unwrap();

    let mut invalid = bytes.to_vec();
    let offset = invalid
        .windows(4)
        .position(|code| code == [0x42, 1, 0x0f, 0x0c])
        .unwrap();
    invalid[offset] = 0x41; // Return i32 to a function expecting i64.
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("unexpected values")
    );
    invalid[offset] = 0x42;
    invalid[offset + 3] = 0x01;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("instructions after return")
    );
}

#[test]
fn preserves_the_accumulator_during_dispatcher_division_and_remainder() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/wasm-dispatched-arithmetic.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    lift_program(&machine).unwrap();
    for op in ["divide", "remainder"] {
        assert!(
            machine
                .main
                .code
                .windows(2)
                .any(|pair| pair == [Instruction::Arithmetic(op), Instruction::Arithmetic("add")])
        );
    }

    let mut invalid = bytes.to_vec();
    let offset = invalid
        .windows(4)
        .position(|code| code == [0x42, 10, 0x7f, 0x7c])
        .unwrap();
    invalid[offset..offset + 4].copy_from_slice(&[0x21, 0, 1, 1]);
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("live operands across dispatcher effects")
    );
}

#[test]
fn reads_forward_branches_crossing_nested_blocks_without_a_dispatcher_loop() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/wasm-forward-branches.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    lift_program(&machine).unwrap();
    assert_eq!(
        machine.functions[0]
            .code
            .iter()
            .filter(|op| matches!(op, Instruction::CompareJump(..)))
            .count(),
        3
    );
    let mut invalid = bytes.to_vec();
    let offset = invalid
        .windows(4)
        .position(|code| code == [0x52, 0x0d, 1, 0x0b])
        .unwrap();
    invalid[offset + 2] = 5;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("invalid forward dispatcher branch")
    );
}

#[test]
fn recovers_typed_array_operations_and_packed_reals() {
    use universal_translator::formal::lifting::lift_program;
    let integers = include_bytes!("../../examples/programs/binary/wasm-array-literal.wasm");
    let text = include_bytes!("../../examples/programs/binary/wasm-text-array.wasm");
    let reals = include_bytes!("../../examples/programs/binary/wasm-real-array.wasm");
    let conversion = include_bytes!("../../examples/programs/binary/wasm-packed-reals.wasm");
    for (bytes, expected) in [
        (integers.as_slice(), Instruction::StoreElement),
        (text.as_slice(), Instruction::LoadElement),
        (reals.as_slice(), Instruction::StoreRealElement),
        (conversion.as_slice(), Instruction::PrintReal),
    ] {
        let machine = read_wasm_binary(bytes).unwrap();
        assert!(machine.main.code.contains(&expected));
        lift_program(&machine).unwrap();
    }

    let mut invalid = text.to_vec();
    let increment = text
        .windows(5)
        .position(|op| op == [0x41, 8, 0x6a, 0xad, 0x0b])
        .unwrap();
    invalid[increment + 1] = 9;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("expected the WebAssembly array allocator")
    );
    let mut invalid = integers.to_vec();
    let shift = integers
        .windows(3)
        .position(|op| op == [0x42, 3, 0x86])
        .unwrap();
    invalid[shift + 1] = 2;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("unsupported opcode 0x86")
    );
    let mut invalid = conversion.to_vec();
    let at = conversion.iter().position(|&b| b == 0xbd).unwrap();
    invalid[at] = 0xbf;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("matching WebAssembly real reinterpretation")
    );
}

#[test]
fn keeps_a_live_text_handle_across_negation_and_formatting() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("../../examples/programs/binary/wasm-dispatched-text.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    lift_program(&machine).unwrap();
    assert!(machine.main.code.contains(&Instruction::Negate));
    let mut invalid = bytes.to_vec();
    let offset = invalid
        .windows(4)
        .position(|w| w == [0x85, 0x42, 1, 0x7c])
        .unwrap();
    invalid[offset + 2] = 2;
    assert!(
        read_wasm_binary(&invalid)
            .unwrap_err()
            .message
            .contains("unsupported opcode 0x85")
    );
}

// Reassembled by js/tests/wasm-byte-arrays.test.js from a file I/O program.
const BYTE_ARRAY_MODULE: &[u8] = include_bytes!("fixtures/wasm-byte-arrays.wasm");

#[test]
fn wasm_file_bytes_are_mutable_integer_arrays() {
    let machine = read_wasm_binary(BYTE_ARRAY_MODULE).unwrap();
    let ops = machine
        .main
        .code
        .iter()
        .filter_map(|op| match op {
            Instruction::HostIo(operation) => Some(operation.name()),
            Instruction::StoreElement => Some("store"),
            _ => None,
        })
        .collect::<Vec<_>>();
    assert_eq!(ops, ["read_file_bytes", "store", "write_file_bytes"]);
}

#[test]
fn wasm_byte_array_imports_require_valid_heap_and_typed_arrays() {
    for (pattern, index, value, error) in [
        (
            &[0x20, 0, 0x10, 5, 0x1a][..],
            0,
            0x42,
            "expected text and integer array",
        ),
        (
            &[0x7f, 1, 0x41, 24, 0x0b][..],
            3,
            16,
            "invalid WebAssembly array heap",
        ),
        (
            &[0x41, 0x7f, 0x20, 2, 0x6b][..],
            1,
            0x7e,
            "expected the WebAssembly array allocator",
        ),
    ] {
        let mut bytes = BYTE_ARRAY_MODULE.to_vec();
        let offset = bytes
            .windows(pattern.len())
            .position(|part| part == pattern)
            .unwrap();
        bytes[offset + index] = value;
        assert!(
            read_wasm_binary(&bytes)
                .unwrap_err()
                .message
                .contains(error)
        );
    }
}

#[test]
fn private_array_parameters_require_valid_slots_and_matching_element_kinds() {
    use universal_translator::formal::lifting::lift_program;
    let bytes = include_bytes!("fixtures/wasm-private-array.wasm");
    let machine = read_wasm_binary(bytes).unwrap();
    assert_eq!(machine.functions[0].slot_types[0], "array");
    lift_program(&machine).unwrap();

    let prefix = [0x41, 1, 0x1a, 0x41, 1, 0x1a, 0x41, 2, 0x1a];
    let offset = bytes
        .windows(prefix.len())
        .position(|part| part == prefix)
        .unwrap();
    for (index, value, message) in [
        (4, 2, "invalid text signature slot"),
        (7, 0, "invalid private handle kind"),
        (7, 3, "unexpected values on the function stack"),
    ] {
        let mut changed = bytes.to_vec();
        changed[offset + index] = value;
        assert!(
            read_wasm_binary(&changed)
                .unwrap_err()
                .message
                .contains(message)
        );
    }
}

#[test]
fn wasm_selection_validates_the_bounds_and_lifts_both_evaluation_strategies() {
    use universal_translator::{Mode, Translator, meta::same_meaning};
    let t = Translator::new();
    for (source, from, bytes) in [
        (
            "SELECT age FROM people;",
            "sql",
            include_bytes!("fixtures/selection-sql.wasm").as_slice(),
        ),
        (
            "from person in people select person.Name;",
            "csharp",
            include_bytes!("fixtures/selection-csharp.wasm").as_slice(),
        ),
    ] {
        let meta = t.to_meta(source, from).unwrap();
        let wat = t.from_meta(&meta, "wat", None, Mode::default()).unwrap();
        assert!(same_meaning(
            &meta,
            &t.to_meta(&wat.replace('\n', " "), "wat").unwrap()
        ));
        assert!(same_meaning(&meta, &t.to_meta_wasm(bytes).unwrap()));
        assert!(
            t.to_meta(&wat.replace("i32.ge_u", "i32.gt_u"), "wat")
                .is_err()
        );
        let mut altered = bytes.to_vec();
        let bounds = altered.iter_mut().find(|b| **b == 0x4f).unwrap();
        *bounds = 0x4b;
        assert!(t.to_meta_wasm(&altered).is_err());
    }
}
