use universal_translator::formal::{
    lowering::Instruction, machine_reader_wasm_binary::read_wasm_binary,
};

const SHARED_MEMORY: &[u8] =
    include_bytes!("../../examples/programs/binary/wasm-shared-memory.wasm");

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
