//! Only the verified dispatcher can use nested early returns here.
use super::{Calls, Instruction, Integer, MAX_CONTROL_DEPTH, Procedure, Reader, Result, procedure};

const INVALID: &str = "Invalid WebAssembly worker dispatcher";

pub(super) fn read(mut reader: Reader<'_>, index: usize, calls: &Calls<'_>) -> Result<Procedure> {
    let signature = &calls.signatures[index];
    if signature.params != [Integer] || signature.result != Some(Integer) {
        return Err(reader.error(INVALID));
    }
    reader.expect(0, INVALID)?;
    let mut depth = 0;
    while reader.offset < reader.end && reader.source[reader.offset] == 2 {
        for byte in [2, 0x40, 2, 0x40] {
            reader.expect(byte, INVALID)?;
        }
        depth += 2;
        if depth > MAX_CONTROL_DEPTH {
            return Err(reader.error(INVALID));
        }
    }
    if depth == 0 {
        return Err(reader.error(INVALID));
    }
    let mut code = vec![];
    for tag in 0..depth / 2 {
        for byte in [0x20, 0, 0x42, tag as u8, 0x52, 0x0d, 0, 0x10] {
            reader.expect(byte, INVALID)?;
        }
        let id = reader
            .uint()?
            .checked_sub(calls.imports.len())
            .ok_or_else(|| reader.error(INVALID))?;
        let target = calls
            .signatures
            .get(id)
            .ok_or_else(|| reader.error(INVALID))?;
        if !target.params.is_empty() || target.result != Some(Integer) {
            return Err(reader.error(INVALID));
        }
        for byte in [0x0f, 0x0c, 1, 0x0b, 0x0b] {
            reader.expect(byte, INVALID)?;
        }
        let skip = format!("L{}", tag * 2 + 1);
        let end = format!("L{}", tag * 2 + 2);
        code.extend([
            Instruction::Load(0),
            Instruction::Push(tag as f64),
            Instruction::CompareJump("notEqual", skip.clone()),
            Instruction::Call(calls.names[id].clone(), 0),
            Instruction::Return,
            Instruction::Jump(end.clone()),
            Instruction::Label(skip),
            Instruction::Label(end),
        ]);
    }
    for byte in [0x42, 0, 0x0f, 0x0b] {
        reader.expect(byte, INVALID)?;
    }
    reader.finish()?;
    code.extend([Instruction::Push(0.0), Instruction::Return]);
    Ok(procedure(
        calls.names[index].clone(),
        1,
        vec!["ut_worker_tag".into()],
        true,
        vec![],
        code,
    ))
}
