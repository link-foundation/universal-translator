//! Bounds check for dynamically indexed primitive JVM arrays.

use super::{Instruction, MainBody, Procedure};
use crate::formal::machine_reader_shared::procedure;

pub(super) const ARRAY_INDEX: &str = "jvm_array_index";

impl MainBody<'_, '_, '_> {
    pub(super) fn check_array_index(&mut self, length: i64, write: bool) {
        self.uses_array_index = true;
        let temporary = self.slot_names.len();
        if write {
            self.slot_names.push(format!("jvm_array_write{temporary}"));
            self.code.push(Instruction::Store(temporary));
        }
        self.code.extend([
            Instruction::Push(length as f64),
            Instruction::Call(ARRAY_INDEX.into(), 2),
        ]);
        if write {
            self.code.push(Instruction::Load(temporary));
        }
    }
}

pub(super) fn array_index_procedure() -> Procedure {
    use Instruction::{CompareJump, Jump, Label, Load, Push, Return, Trap};
    procedure(
        ARRAY_INDEX.into(),
        2,
        vec!["index".into(), "length".into()],
        true,
        Vec::new(),
        vec![
            Load(0),
            Push(0.0),
            CompareJump("greaterOrEqual", "nonnegative".into()),
            Trap,
            Jump("lower_done".into()),
            Label("nonnegative".into()),
            Label("lower_done".into()),
            Load(0),
            Load(1),
            CompareJump("less", "valid".into()),
            Trap,
            Jump("upper_done".into()),
            Label("valid".into()),
            Label("upper_done".into()),
            Load(0),
            Return,
        ],
    )
}
