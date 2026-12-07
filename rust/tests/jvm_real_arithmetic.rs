use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const REALS: &[u8] = include_bytes!("../../examples/programs/binary/RealArithmetic.class");

#[test]
fn lifts_double_literals_arithmetic_and_category_two_method_slots() {
    let machine = read_jvm_class(REALS).unwrap();
    let blend = machine.functions.iter().find(|f| f.name == "jvm_method1").unwrap();
    assert_eq!(blend.slot_types[..3], ["real", "integer", "real"]);
    assert_eq!(blend.return_type, "real");
    assert!(blend.code.contains(&Instruction::RealNegate));
    assert_eq!(
        machine.main.code.iter().filter(|instruction| **instruction == Instruction::PrintReal).count(),
        3
    );
}

fn replace(original: &[u8], replacement: &[u8]) -> Vec<u8> {
    let mut bytes = REALS.to_vec();
    let offset = REALS.windows(original.len()).position(|window| window == original).unwrap();
    bytes[offset..offset + replacement.len()].copy_from_slice(replacement);
    bytes
}

#[test]
fn rejects_nonfinite_literals_and_loads_from_the_second_slot() {
    let infinite = replace(&[6, 0x40, 0x0e, 0, 0, 0, 0, 0, 0], &[6, 0x7f, 0xf0]);
    let error = read_jvm_class(&infinite).err().unwrap();
    assert!(error.to_string().contains("double literal is outside the portable subset"));

    let middle = replace(&[0x26, 0x29, 0x67, 0x39, 5], &[0x27]);
    let error = read_jvm_class(&middle).err().unwrap();
    assert!(error.to_string().contains("invalid or retyped local slot"));
}
