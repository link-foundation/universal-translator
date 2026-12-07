use universal_translator::formal::lowering::Instruction;
use universal_translator::formal::machine_reader_jvm_class::read_jvm_class;

const QUOTIENTS: &[u8] = include_bytes!("../../examples/programs/binary/IntegerQuotients.class");
const ZERO: &[u8] = include_bytes!("../../examples/programs/binary/IntegerDivideByZero.class");

#[test]
fn lifts_variable_i32_division_with_wrapping_and_a_runtime_trap() {
    for bytes in [QUOTIENTS, ZERO] {
        let machine = read_jvm_class(bytes).unwrap();
        let quotient = machine.functions.iter().find(|f| f.name == "jvm_method1").unwrap();
        assert!(quotient.code.iter().any(|instruction| {
            matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_divide")
        }));
        let helper = machine.functions.iter().find(|f| f.name == "jvm_i32_divide").unwrap();
        assert!(helper.code.iter().any(|instruction| matches!(instruction, Instruction::Trap)));
        assert!(helper.code.iter().any(|instruction| {
            matches!(instruction, Instruction::Call(binding, 2) if binding == "jvm_i32_subtract")
        }));
    }
}
