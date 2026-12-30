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
    let mut exponent = i64::from(original.last != start);
    let mut i = span.first + 1;
    while i < span.last {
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
        code[span.last - 2],
        Instruction::RealArithmetic(_) | Instruction::PushReal(_)
    );
    let end = span.last + 1;
    if code[start..end] != power_code(base, result, exponent, floating) {
        return None;
    }
    Some(Power {
        start,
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
