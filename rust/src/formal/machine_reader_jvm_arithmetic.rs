use super::{ADD_HELPER, Instruction, Kind, MULTIPLY_HELPER, MainBody, Result, SUBTRACT_HELPER};

impl MainBody<'_, '_, '_> {
    pub(super) fn i32_arithmetic(&mut self, opcode: u8) -> Result<()> {
        let right = self.number(Kind::Int)?;
        let left = self.number(Kind::Int)?;
        let (name, calculate): (&str, fn(i32, i32) -> i32) = match opcode {
            0x60 => (ADD_HELPER, i32::wrapping_add),
            0x64 => {
                self.uses_i32_subtract = true;
                (SUBTRACT_HELPER, i32::wrapping_sub)
            }
            0x68 => {
                self.uses_i32_multiply = true;
                (MULTIPLY_HELPER, i32::wrapping_mul)
            }
            _ => unreachable!("non-wrapping JVM arithmetic opcode"),
        };
        self.uses_i32_add = true;
        let value = left
            .zip(right)
            .map(|(left, right)| i64::from(calculate(left as i32, right as i32)));
        self.push_integer(Kind::Int, value, Instruction::Call(name.into(), 2), true)
    }
}
