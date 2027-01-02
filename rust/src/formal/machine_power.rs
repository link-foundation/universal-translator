use super::super::lowering::power_code;
use super::{
    Instruction, Procedure, SlotSpan, instruction_origins, read_machine_symbol, slot_spans,
};
use crate::emission_map::register_instructions;
use std::borrow::Cow;
use std::collections::HashMap;

struct Power {
    start: usize,
    end: usize,
    exponent: i64,
    real: bool,
    delayed: bool,
}

fn private_name(name: &str, prefix: &str) -> bool {
    read_machine_symbol(name)
        .strip_prefix(prefix)
        .is_some_and(|suffix| !suffix.is_empty() && suffix.bytes().all(|b| b.is_ascii_digit()))
}

// Derive the exponent from the extra factors. Check every instruction
// and both private slot lifetimes before folding the sequence.
fn match_power(item: &Procedure, spans: &HashMap<usize, SlotSpan>, base: usize) -> Option<Power> {
    let code = &item.code;
    let original = spans.get(&base)?;
    let start = original.first;
    let Instruction::Store(result) = *code.get(start + 2)? else {
        return None;
    };
    let span = spans.get(&result)?;
    if !private_name(item.slot_names.get(result)?, "machine-factor")
        || span.first != start + 2
        || result < item.parameter_count
        || original.last >= span.last
    {
        return None;
    }
    // LLVM can defer an enclosing literal until the final load.
    // Only literal pushes can move across the literal base.
    let literal = |i| matches!(code[i], Instruction::Push(_) | Instruction::PushReal(_));
    let delayed = start > 0 && literal(start - 1) && literal(span.last - 1);
    let last = span.last - usize::from(delayed);
    let mut exponent = i64::from(original.last != start);
    let mut i = span.first + 1;
    while i < last {
        exponent *= 2;
        if matches!(code.get(i + 3), Some(Instruction::Load(_))) {
            exponent += 1;
            i += 2;
        }
        if exponent > crate::meta::MAX_SAFE_INTEGER as i64 {
            return None;
        }
        i += 4;
    }
    // CIL's mul opcode is shared by integer and floating operands.
    let floating = matches!(
        code[last - 2],
        Instruction::RealArithmetic(_) | Instruction::PushReal(_)
    );
    let end = span.last + 1;
    let mut expected = power_code(base, result, exponent, floating);
    if delayed {
        expected.insert(expected.len() - 1, code[last].clone());
    }
    if code[start..end] != expected {
        return None;
    }
    Some(Power {
        start,
        delayed,
        end,
        exponent,
        real: floating || item.slot_types.get(base).is_some_and(|kind| kind == "real"),
    })
}

pub(super) fn fold_powers(item: &Procedure) -> Cow<'_, Procedure> {
    let mut spans = None;
    let mut powers = HashMap::new();
    for (slot, name) in item
        .slot_names
        .iter()
        .enumerate()
        .skip(item.parameter_count)
    {
        if private_name(name, "machine-power")
            && let Some(power) = match_power(
                item,
                spans.get_or_insert_with(|| slot_spans(&item.code)),
                slot,
            )
        {
            powers.insert(power.start, power);
        }
    }
    if powers.is_empty() {
        return Cow::Borrowed(item);
    }
    let mut folded = item.clone();
    folded.code.clear();
    let mut origins = vec![];
    let mut index = 0;
    while index < item.code.len() {
        if let Some(power) = powers.get(&(index + 1)).filter(|power| power.delayed) {
            let literal = &item.code[power.end - 2];
            let origin = instruction_origins(literal);
            if !origin.is_empty() {
                origins.push((folded.code.len(), origin));
            }
            folded.code.push(literal.clone());
        }
        let instruction = &item.code[index];
        let origin = instruction_origins(instruction);
        if !origin.is_empty() {
            origins.push((folded.code.len(), origin.clone()));
        }
        if let Some(power) = powers.get(&index) {
            folded.code.push(Instruction::Push(power.exponent as f64));
            if !origin.is_empty() {
                origins.push((folded.code.len(), origin));
            }
            folded.code.push(if power.real {
                Instruction::RealArithmetic("power")
            } else {
                Instruction::Arithmetic("power")
            });
            index = power.end;
        } else {
            folded.code.push(instruction.clone());
            index += 1;
        }
    }
    register_instructions(&folded.code, origins);
    Cow::Owned(folded)
}
