use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const PRODUCTS: &[u8] = include_bytes!("../../examples/programs/binary/IntegerProducts.class");

#[test]
fn lifts_variable_i32_products_with_the_wrapping_helper() {
    let machine = read_jvm_class(PRODUCTS).unwrap();
    let product = machine.functions.iter().find(|f| f.name == "jvm_method1").unwrap();
    assert!(product.code.iter().any(|instruction| {
        matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_multiply")
    }));
    let helper = machine.functions.iter().find(|f| f.name == "jvm_i32_multiply").unwrap();
    assert!(helper.code.iter().any(|instruction| {
        matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_add")
    }));
}
