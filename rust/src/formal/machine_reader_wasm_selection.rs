//! Validate the function types, bindings and every operation before lifting.
use super::{
    MAX_BYTES, Reader, Result, Signature, ValueKind::Integer32, read_type, read_vector, sections,
    signature,
};
use crate::meta::{
    Node, block,
    scalar_selections::selection_statement,
    wasm_selection::{opcode, projection_ops, valid_wasm_bindings},
};

const INVALID: &str = "Invalid WebAssembly selection";

fn type_of(reader: &mut Reader<'_>, types: &[Signature], arity: usize, result: bool) -> Result<()> {
    let ty = signature(reader, types)?;
    if ty.params.len() != arity
        || !ty.params.iter().all(|&x| x == Integer32)
        || ty.result != result.then_some(Integer32)
    {
        return Err(reader.error(INVALID));
    }
    Ok(())
}

fn read_bindings<'a>(mut imports: Reader<'a>, types: &[Signature]) -> Result<(&'a str, &'a str)> {
    imports.expect(2, INVALID)?;
    let input = imports
        .name()?
        .strip_prefix("table_")
        .ok_or_else(|| imports.error(INVALID))?;
    let key = imports.name()?;
    imports.expect(0, INVALID)?;
    type_of(&mut imports, types, 1, true)?;
    if imports.name()? != "ut" || imports.name()? != "emit" {
        return Err(imports.error(INVALID));
    }
    imports.expect(0, INVALID)?;
    type_of(&mut imports, types, 1, false)?;
    imports.finish()?;
    Ok((input, key))
}

fn read_body(mut code: Reader<'_>, eager: bool) -> Result<()> {
    code.expect(1, INVALID)?;
    let mut body = code.slice()?;
    code.finish()?;
    body.expect(u8::from(eager), INVALID)?;
    if eager {
        body.expect(1, INVALID)?;
        body.expect(0x7f, INVALID)?;
    }
    for (op, arg) in projection_ops(eager) {
        body.expect(opcode(op), INVALID)?;
        if let Some(operand) = arg {
            body.expect(operand, INVALID)?;
        }
        if matches!(op, "if" | "loop") {
            body.expect(0x40, INVALID)?;
        }
    }
    body.expect(0x0b, INVALID)?;
    body.finish()
}

pub(crate) fn read_selection_binary(source: &[u8]) -> Result<Option<Node>> {
    if source.len() > MAX_BYTES {
        return Ok(None);
    }
    let mut reader = Reader {
        source,
        offset: 0,
        end: source.len(),
    };
    for byte in [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0] {
        reader.expect(byte, "expected WebAssembly binary version 1")?;
    }
    let parts = sections(&mut reader)?;
    if parts
        .iter()
        .enumerate()
        .any(|(id, part)| part.is_some() != matches!(id, 1 | 2 | 3 | 7 | 10))
    {
        return Ok(None);
    }
    let mut probe = parts[2].unwrap();
    if probe.uint()? != 2 || !probe.name()?.starts_with("table_") {
        return Ok(None);
    }
    let types = read_vector(parts[1], read_type)?;
    let (input, key) = read_bindings(parts[2].unwrap(), &types)?;
    let mut function = parts[3].unwrap();
    function.expect(1, INVALID)?;
    let mut peek = function;
    let eager = signature(&mut peek, &types)?.params.len() == 1;
    type_of(&mut function, &types, if eager { 1 } else { 2 }, true)?;
    function.finish()?;
    let mut entry = parts[7].unwrap();
    entry.expect(1, INVALID)?;
    let row = entry
        .name()?
        .strip_prefix("project_")
        .ok_or_else(|| entry.error(INVALID))?;
    entry.expect(0, INVALID)?;
    entry.expect(2, INVALID)?;
    entry.finish()?;
    if !valid_wasm_bindings(input, row, key) {
        return Err(reader.error(INVALID));
    }
    read_body(parts[10].unwrap(), eager)?;
    Ok(Some(
        Node::new("Program")
            .with("comments", Vec::<String>::new())
            .with("imports", Vec::<String>::new())
            .with("functions", Vec::<Node>::new())
            .with(
                "main",
                block(vec![selection_statement(input, row, key, eager)]),
            ),
    ))
}
