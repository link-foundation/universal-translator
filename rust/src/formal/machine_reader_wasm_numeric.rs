//! Numeric helpers for WebAssembly instructions with portable return values.

use std::collections::HashSet;

use super::super::machine_reader_i32 as i32_operations;
use super::super::machine_reader_shared::{
    i32_add_procedure, i32_subtract_procedure, procedure, signed_remainder_procedure,
};
use super::ValueKind::{Integer, Integer32, Real, Text};
use super::{Instruction, Operands, Operation, Procedure, fresh_name};

pub(super) struct NumericHelpers {
    pub(super) used_names: HashSet<String>,
    pub(super) procedures: Vec<((u8, bool), Procedure)>,
}

impl NumericHelpers {
    fn helper(&mut self, opcode: u8, text: bool) -> &Procedure {
        let key = (opcode, text);
        if let Some(index) = self
            .procedures
            .iter()
            .position(|(existing, _)| *existing == key)
        {
            return &self.procedures[index].1;
        }
        let helper = match opcode {
            0x6a => i32_add_procedure(fresh_name("wasm_i32_add".into(), &mut self.used_names)),
            0x6b => {
                let name = fresh_name("wasm_i32_sub".into(), &mut self.used_names);
                i32_subtract_procedure(name, self.helper(0x6a, false).name.clone())
            }
            0x6c => {
                let name = fresh_name("wasm_i32_mul".into(), &mut self.used_names);
                i32_operations::multiply(name, self.helper(0x6a, false).name.clone())
            }
            0x6f => {
                signed_remainder_procedure(fresh_name("wasm_i32_rem".into(), &mut self.used_names))
            }
            0x71 => i32_operations::and(fresh_name("wasm_i32_and".into(), &mut self.used_names)),
            0xa7 => {
                let name = fresh_name("wasm_i32_wrap".into(), &mut self.used_names);
                i32_operations::wrap(name, self.helper(0x6a, false).name.clone())
            }
            0x61..=0x66 => real_comparison_procedure(opcode, &mut self.used_names),
            _ => integer_comparison_procedure(opcode, text, &mut self.used_names),
        };
        self.procedures.push((key, helper));
        &self.procedures.last().expect("helper was just inserted").1
    }

    pub(super) fn operation(&mut self, opcode: u8, text: bool) -> Operation {
        let helper = self.helper(opcode, text);
        Operation {
            instruction: Instruction::Call(helper.name.clone(), helper.parameter_count),
            consumed: helper.parameter_count,
            result: Some(Integer32),
            expects: Some(Operands::Uniform(match opcode {
                0x51 | 0x52 if text => Text,
                0x50..=0x5a | 0xa7 => Integer,
                0x61..=0x66 => Real,
                _ => Integer32,
            })),
        }
    }
}

fn finish_comparison(code: &mut Vec<Instruction>, label: String, result: bool) {
    use Instruction::{Jump, Label, Push, Return};
    let done = format!("{label}_done");
    code.extend([
        Push(f64::from(u8::from(result))),
        Return,
        Jump(done.clone()),
        Label(label),
        Label(done),
    ]);
}

fn is_i64_comparison(opcode: u8) -> bool {
    (0x50..=0x5a).contains(&opcode)
}

fn integer_comparison_procedure(opcode: u8, text: bool, used: &mut HashSet<String>) -> Procedure {
    use Instruction::{CompareJump, Load, Push, Return};
    // Comparison jumps take the inverse of the predicate that returns one.
    let wide = is_i64_comparison(opcode);
    let offset = usize::from(opcode - if wide { 0x50 } else { 0x45 });
    let (suffix, inverse, unsigned_cross_sign) = [
        ("eqz", "notEqual", None),
        ("eq", "notEqual", None),
        ("ne", "equal", None),
        ("lt_s", "greaterOrEqual", None),
        ("lt_u", "greaterOrEqual", Some(false)),
        ("gt_s", "lessOrEqual", None),
        ("gt_u", "lessOrEqual", Some(true)),
        ("le_s", "greater", None),
        ("le_u", "greater", Some(false)),
        ("ge_s", "less", None),
        ("ge_u", "less", Some(true)),
    ][offset];
    let unary = offset == 0;
    let width = if text {
        "text"
    } else if wide {
        "i64"
    } else {
        "i32"
    };
    let name = fresh_name(format!("wasm_{width}_{suffix}"), used);
    let mut code = Vec::new();
    if let Some(cross_sign) = unsigned_cross_sign {
        // Same-sign operands keep their signed order. Across signs, interpreting a
        // negative signed operand as unsigned places it above all positive ones.
        for (label, first, second, result) in [
            ("negative_first", "greaterOrEqual", "less", cross_sign),
            ("negative_second", "less", "greaterOrEqual", !cross_sign),
        ] {
            code.extend([
                Load(0),
                Push(0.0),
                CompareJump(first, label.into()),
                Load(1),
                Push(0.0),
                CompareJump(second, label.into()),
            ]);
            finish_comparison(&mut code, label.into(), result);
        }
    }
    code.extend([
        Load(0),
        if unary { Push(0.0) } else { Load(1) },
        CompareJump(inverse, "compare_false".into()),
    ]);
    finish_comparison(&mut code, "compare_false".into(), true);
    code.extend([Push(0.0), Return]);
    let mut helper = comparison_procedure(name, if unary { 1 } else { 2 }, code);
    if text {
        // The text host interns equal strings to the same i64 handle.
        helper.slot_types = vec!["text".into(); 2];
    }
    helper
}

fn comparison_procedure(name: String, parameters: usize, code: Vec<Instruction>) -> Procedure {
    procedure(
        name,
        parameters,
        ["first", "second"][..parameters]
            .iter()
            .map(|name| String::from(*name))
            .collect(),
        true,
        Vec::new(),
        code,
    )
}

fn real_comparison_procedure(opcode: u8, used: &mut HashSet<String>) -> Procedure {
    use Instruction::{CompareRealJump, Load, Push, Return};
    let (suffix, relation) = [
        ("eq", "equal"),
        ("ne", "notEqual"),
        ("lt", "less"),
        ("gt", "greater"),
        ("le", "lessOrEqual"),
        ("ge", "greaterOrEqual"),
    ][usize::from(opcode - 0x61)];
    let name = fresh_name(format!("wasm_f64_{suffix}"), used);
    let mut code = vec![
        Load(0),
        Load(1),
        // Branch on a false predicate so NaN remains unordered.
        CompareRealJump(relation, "compare_false".into(), false),
    ];
    finish_comparison(&mut code, "compare_false".into(), true);
    code.extend([Push(0.0), Return]);
    let mut helper = comparison_procedure(name, 2, code);
    helper.slot_types = vec!["real".into(); 2];
    helper
}
