//! Integer helpers with signed i32 intermediates, including on C targets.

use super::lowering::{Instruction, Procedure};
use super::machine_reader_shared::procedure;
use Instruction::{Arithmetic, Call, CompareJump, Jump, Label, Load, Push, Return, Store};

const MIN: f64 = i32::MIN as f64;

fn when(
    label: &str,
    inverse: &'static str,
    left: impl IntoIterator<Item = Instruction>,
    right: Instruction,
    body: impl IntoIterator<Item = Instruction>,
) -> Vec<Instruction> {
    let skip = format!("skip_{label}");
    let done = format!("done_{label}");
    let mut code: Vec<_> = left.into_iter().collect();
    code.extend([right, CompareJump(inverse, skip.clone())]);
    code.extend(body);
    code.extend([Jump(done.clone()), Label(skip), Label(done)]);
    code
}

fn low31(slot: usize) -> [Instruction; 4] {
    [Load(slot), Push(MIN), Arithmetic("subtract"), Store(slot)]
}

fn divide_by_two(slot: usize) -> [Instruction; 4] {
    [Load(slot), Push(2.0), Arithmetic("divide"), Store(slot)]
}

fn parity(slot: usize) -> [Instruction; 3] {
    [Load(slot), Push(2.0), Arithmetic("remainder")]
}

pub(super) fn multiply(name: String, add: String) -> Procedure {
    // The top bit contributes 2^31 only if the other factor is odd.
    let sign_bit = when(
        "sign_contribution",
        "equal",
        parity(0),
        Push(0.0),
        [Push(MIN), Store(2)],
    );
    let mut code = vec![Push(0.0), Store(2)];
    code.extend(when(
        "unsigned_multiplier",
        "greaterOrEqual",
        [Load(1)],
        Push(0.0),
        sign_bit.into_iter().chain(low31(1)),
    ));
    code.extend([
        Label("multiply_next".into()),
        Load(1),
        Push(0.0),
        CompareJump("equal", "multiply_done".into()),
    ]);
    code.extend(when(
        "add_factor",
        "equal",
        parity(1),
        Push(0.0),
        [Load(2), Load(0), Call(add.clone(), 2), Store(2)],
    ));
    code.extend(divide_by_two(1));
    code.extend([
        Load(0),
        Load(0),
        Call(add, 2),
        Store(0),
        Jump("multiply_next".into()),
        Label("multiply_done".into()),
        Load(2),
        Return,
    ]);
    procedure(
        name,
        2,
        ["first", "second", "product"].map(str::to_owned).into(),
        true,
        Vec::new(),
        code,
    )
}

pub(super) fn and(name: String) -> Procedure {
    let sign_bit = when(
        "sign_bit",
        "greaterOrEqual",
        [Load(1)],
        Push(0.0),
        [Push(MIN), Store(2)],
    );
    let mut code = vec![Push(0.0), Store(2)];
    code.extend(when(
        "unsigned_first",
        "greaterOrEqual",
        [Load(0)],
        Push(0.0),
        sign_bit.into_iter().chain(low31(0)),
    ));
    code.extend(when(
        "unsigned_second",
        "greaterOrEqual",
        [Load(1)],
        Push(0.0),
        low31(1),
    ));
    code.extend([
        Push(1_073_741_824.0),
        Store(3),
        Label("and_next".into()),
        Load(3),
        Push(0.0),
        CompareJump("equal", "and_done".into()),
    ]);
    let keep_bit = when(
        "keep_bit",
        "less",
        [Load(1)],
        Load(3),
        [Load(2), Load(3), Arithmetic("add"), Store(2)],
    );
    let clear_first = [Load(0), Load(3), Arithmetic("subtract"), Store(0)];
    code.extend(when(
        "first_bit",
        "less",
        [Load(0)],
        Load(3),
        clear_first.into_iter().chain(keep_bit),
    ));
    code.extend(when(
        "second_bit",
        "less",
        [Load(1)],
        Load(3),
        [Load(1), Load(3), Arithmetic("subtract"), Store(1)],
    ));
    code.extend(divide_by_two(3));
    code.extend([
        Jump("and_next".into()),
        Label("and_done".into()),
        Load(2),
        Return,
    ]);
    procedure(
        name,
        2,
        ["first", "second", "intersection", "place"]
            .map(str::to_owned)
            .into(),
        true,
        Vec::new(),
        code,
    )
}

// Keep the signed remainder modulo 2^31. An odd quotient contributes
// exactly the sign bit. The final addition normalizes a JS negative zero.
pub(super) fn wrap(name: String, add: String) -> Procedure {
    let mut code = vec![
        Load(0),
        Push(MIN),
        Arithmetic("divide"),
        Store(1),
        Load(0),
        Push(MIN),
        Arithmetic("remainder"),
        Store(2),
    ];
    code.extend(when(
        "odd",
        "equal",
        parity(1),
        Push(0.0),
        [Load(2), Push(MIN), Call(add, 2), Store(2)],
    ));
    code.extend([Load(2), Push(0.0), Arithmetic("add"), Return]);
    procedure(
        name,
        1,
        ["wide", "quotient", "low"].map(str::to_owned).into(),
        true,
        Vec::new(),
        code,
    )
}
