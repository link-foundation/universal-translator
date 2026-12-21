use universal_translator::formal::{
    lowering::Instruction, machine_reader_wasm_binary::read_wasm_binary,
};

const SHARED_MEMORY: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-shared-memory.wasm");
const MEMORY_TEXT: &[u8] = include_bytes!("../../examples/programs/binary/wasm-memory-text.wasm");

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
