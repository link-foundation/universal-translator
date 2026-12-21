use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const PRODUCTS: &[u8] = include_bytes!("../../examples/programs/binary/IntegerProducts.class");

#[test]
fn lifts_variable_i32_products_with_the_wrapping_helper() {
    let machine = read_jvm_class(PRODUCTS).unwrap();
    let product = machine
        .functions
        .iter()
        .find(|f| f.name == "jvm_method1")
        .unwrap();
    assert!(product.code.iter().any(|instruction| {
        matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_multiply")
    }));
    let helper = machine
        .functions
        .iter()
        .find(|f| f.name == "jvm_i32_multiply")
        .unwrap();
    assert!(helper.code.iter().any(|instruction| {
        matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_add")
    }));
}

#[test]
fn joins_the_last_conditional_of_a_pretested_javac_loop() {
    let source = include_bytes!("../../examples/rosetta/integer-search/Main.class");
    read_jvm_class(source).unwrap();
    // if_icmpne at 89 targets 48, the header of the inner loop.
    let mut broken = source.to_vec();
    let position = source
        .windows(3)
        .position(|code| code == [0xa0, 0xff, 0xd7])
        .unwrap();
    broken[position + 2] += 1;
    let err = read_jvm_class(&broken).err().unwrap();
    assert!(
        err.to_string()
            .contains("outside the enclosing forward region")
    );
}

#[test]
fn joins_nested_conditionals_only_at_the_matching_javac_header() {
    let source = include_bytes!("../../examples/rosetta/integer-search/Harshad.class");
    read_jvm_class(source).unwrap();
    // if_icmpne at 82 branches to 20. The completed inner loop starts at 33.
    let mut broken = source.to_vec();
    let position = source
        .windows(3)
        .position(|code| code == [0xa0, 0xff, 0xc2])
        .unwrap();
    broken[position + 2] = 0xcf;
    assert!(
        read_jvm_class(&broken)
            .err()
            .unwrap()
            .to_string()
            .contains("outside the enclosing forward region")
    );
}

#[test]
fn joins_a_tail_loop_only_at_the_matching_outer_header() {
    let source = include_bytes!("../../examples/rosetta/integer-search/EqualSums.class");
    read_jvm_class(source).unwrap();
    // if_icmpgt at 114 jumps to 60, the entry of the enclosing loop.
    let mut broken = source.to_vec();
    let position = source
        .windows(3)
        .position(|code| code == [0xa3, 0xff, 0xca])
        .unwrap();
    broken[position + 2] += 1;
    assert!(read_jvm_class(&broken).is_err());
}

#[test]
fn joins_both_tests_of_a_guarded_tail_loop_only_at_the_outer_header() {
    let source = include_bytes!("../../examples/rosetta/integer-search/Cocktail.class");
    read_jvm_class(source).unwrap();
    // ifle at 151 and if_icmple at 164 must both jump to 50.
    for branch in [[0x9e, 0xff, 0x9b], [0xa4, 0xff, 0x8e]] {
        let mut broken = source.to_vec();
        let position = source.windows(3).position(|code| code == branch).unwrap();
        broken[position + 2] += 1;
        assert!(read_jvm_class(&broken).is_err());
    }
}

// This fixture embeds the class in the task's JSON instead of a separate file.
fn embedded_class(json: &str) -> Vec<u8> {
    let task: serde_json::Value = serde_json::from_str(json).unwrap();
    let encoded = task["binaries"]["jvm-class"][0].as_str().unwrap();
    let alphabet = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut bytes = Vec::new();
    let (mut value, mut bits) = (0u16, 0);
    for ch in encoded.trim_end_matches('=').bytes() {
        let digit = alphabet.iter().position(|&x| x == ch).unwrap();
        value = (value << 6) | digit as u16;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            bytes.push((value >> bits) as u8);
        }
    }
    bytes
}

#[test]
fn lifts_a_chain_of_three_javac_loops_sharing_a_single_final_goto() {
    let source = embedded_class(include_str!("../../examples/rosetta/21902.json"));
    let machine = read_jvm_class(&source).unwrap();
    let loops = machine
        .main
        .code
        .iter()
        .filter(|op| matches!(op,Instruction::Label(name) if name.starts_with("jvm_loop_top")))
        .count();
    assert_eq!(loops, 3);
    // Move each loop exit and the final goto one byte past its target.
    for branch in [
        [0x9e, 0, 0x87],
        [0x9e, 0xff, 0xcb],
        [0x9e, 0xff, 0xd5],
        [0xa7, 0xff, 0xd8],
    ] {
        let mut broken = source.clone();
        let position = source.windows(3).position(|code| code == branch).unwrap();
        broken[position + 2] += 1;
        let error = read_jvm_class(&broken).unwrap_err().to_string();
        assert!(
            error.contains("outside the enclosing forward region"),
            "{error}"
        );
    }
}

#[test]
fn separates_an_enclosing_if_from_the_javac_loop_guard_sharing_its_exit() {
    let source = embedded_class(include_str!("../../examples/rosetta/18741.json"));
    let machine = read_jvm_class(&source).unwrap();
    let loops = machine
        .main
        .code
        .iter()
        .filter(|op| matches!(op,Instruction::Label(name) if name.starts_with("jvm_loop_top")))
        .count();
    assert_eq!(loops, 3);
    for branch in [
        [0xa4, 0, 0x69],
        [0xa0, 0, 0x5d],
        [0x99, 0xff, 0xec],
        [0xa3, 0xff, 0xdb],
        [0xa7, 0xff, 0xc4],
    ] {
        let mut broken = source.clone();
        let position = source.windows(3).position(|code| code == branch).unwrap();
        broken[position + 2] += 1;
        assert!(read_jvm_class(&broken).is_err());
    }
}
