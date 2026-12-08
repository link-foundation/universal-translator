use super::{
    ADD_HELPER, DIVIDE_HELPER, Instruction, IntegerBounds, Kind, MULTIPLY_HELPER, MainBody,
    Procedure, REMAINDER_HELPER, Result, SUBTRACT_HELPER, Value,
};
use crate::formal::machine_reader_shared::procedure;

impl MainBody<'_, '_, '_> {
    pub(super) fn convert_integer(&mut self, opcode: u8) -> Result<()> {
        let min = i64::from(i32::MIN);
        let max = i64::from(i32::MAX);
        if opcode == 0x85 {
            let bounds = self.number_bounds(Kind::Int)?;
            return self.push(Value::Number(
                Kind::Long,
                bounds.or(Some(IntegerBounds {
                    lower: min,
                    upper: max,
                })),
            ));
        }
        let bounds = self.number_bounds(Kind::Long)?;
        self.reader.expect(
            bounds.is_some_and(|bounds| bounds.lower >= min && bounds.upper <= max),
            "l2i requires a proven signed 32-bit value",
        )?;
        // The target already represents these values as portable integers.
        self.push(Value::Number(
            Kind::Int,
            bounds.filter(|bounds| bounds.single().is_some()),
        ))
    }

    pub(super) fn long_addition(&mut self) -> Result<()> {
        let right = self.number_bounds(Kind::Long)?;
        let left = self.number_bounds(Kind::Long)?;
        let bounds = left.zip(right).map(|(left, right)| IntegerBounds {
            // Both bounds fit the portable range, so their sum fits an i64.
            lower: left.lower + right.lower,
            upper: left.upper + right.upper,
        });
        let bounds = bounds.ok_or_else(|| {
            self.reader
                .error("arithmetic with variable integers is unsupported")
        })?;
        self.push_integer_bounds(
            Kind::Long,
            Some(bounds),
            Instruction::Arithmetic("add"),
            true,
        )
    }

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

    pub(super) fn i32_division(&mut self, opcode: u8) -> Result<()> {
        let right = self.number(Kind::Int)?;
        let left = self.number(Kind::Int)?;
        let divide = opcode == 0x6c;
        if !divide && right == Some(0) {
            return Err(self
                .reader
                .error("division by zero is outside the supported subset"));
        }
        let value = left
            .zip(right.filter(|right| *right != 0))
            .map(|(left, right)| {
                let (left, right) = (left as i32, right as i32);
                i64::from(if divide {
                    left.wrapping_div(right)
                } else {
                    left.wrapping_rem(right)
                })
            });
        if right.is_some_and(|right| {
            right != 0 && (right != -1 || left.is_some_and(|left| left != i64::from(i32::MIN)))
        }) {
            // A known safe divisor needs no trap or overflow handler.
            let operator = if divide { "divide" } else { "remainder" };
            self.push_integer(Kind::Int, value, Instruction::Arithmetic(operator), false)?;
            // ECMAScript can produce negative zero for a negative dividend.
            self.code
                .extend([Instruction::Push(0.0), Instruction::Arithmetic("add")]);
            self.materialize(None);
            return Ok(());
        }
        let name = if divide {
            self.uses_i32_add = true;
            self.uses_i32_subtract = true;
            self.uses_i32_divide = true;
            DIVIDE_HELPER
        } else {
            self.uses_i32_remainder = true;
            REMAINDER_HELPER
        };
        self.push_integer(Kind::Int, value, Instruction::Call(name.into(), 2), true)
    }

    pub(super) fn i32_negation(&mut self) -> Result<()> {
        let value = self
            .number(Kind::Int)?
            .map(|operand| i64::from((operand as i32).wrapping_neg()));
        let slot = self.slot_names.len();
        self.slot_names.push(format!("jvm_value{slot}"));
        self.code.extend([
            Instruction::Store(slot),
            Instruction::Push(0.0),
            Instruction::Load(slot),
        ]);
        self.uses_i32_add = true;
        self.uses_i32_subtract = true;
        self.push_integer(
            Kind::Int,
            value,
            Instruction::Call(SUBTRACT_HELPER.into(), 2),
            true,
        )
    }
}

pub(super) fn division_procedure() -> Procedure {
    use Instruction::{Arithmetic, Call, CompareJump, Jump, Label, Load, Push, Return, Trap};
    procedure(
        DIVIDE_HELPER.into(),
        2,
        ["dividend", "divisor"].map(str::to_owned).into(),
        true,
        Vec::new(),
        vec![
            Load(1),
            Push(0.0),
            CompareJump("notEqual", "nonzero".into()),
            Trap,
            Jump("checked".into()),
            Label("nonzero".into()),
            Label("checked".into()),
            // The JVM wraps this quotient to the signed minimum.
            Load(1),
            Push(-1.0),
            CompareJump("notEqual", "ordinary".into()),
            Push(0.0),
            Load(0),
            Call(SUBTRACT_HELPER.into(), 2),
            Return,
            Jump("finished".into()),
            Label("ordinary".into()),
            Label("finished".into()),
            Load(0),
            Load(1),
            Arithmetic("divide"),
            Push(0.0),
            Arithmetic("add"),
            Return,
        ],
    )
}
