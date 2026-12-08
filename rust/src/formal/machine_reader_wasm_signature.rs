//! Validate private text signatures encoded in stack-neutral instructions.

use super::super::machine_wasm::WASM_TEXT_SIGNATURE_MARKER;
use super::{Integer, Reader, Result, Text, ValueKind, read_numeric_type};

#[derive(Clone)]
pub(super) struct Signature {
    pub(super) params: Vec<ValueKind>,
    pub(super) result: Option<ValueKind>,
    pub(super) instruction_offset: Option<usize>,
}

pub(super) fn read_type(reader: &mut Reader<'_>) -> Result<Signature> {
    reader.expect(0x60, "expected a function type")?;
    let params = reader
        .vector(|item| read_numeric_type(item, "unsupported function parameter types", true))?;
    let results = reader.vector(|item| {
        read_numeric_type(item, "only i32, i64 and f64 results are supported", true)
    })?;
    if results.len() > 1 {
        return Err(reader.error("multiple function results are unsupported"));
    }
    Ok(Signature {
        params,
        result: results.first().copied(),
        instruction_offset: None,
    })
}

pub(super) fn signature<'a>(
    reader: &mut Reader<'_>,
    types: &'a [Signature],
) -> Result<&'a Signature> {
    types
        .get(reader.uint()?)
        .ok_or_else(|| reader.error("unknown function type"))
}

fn signature_integer(reader: &mut Reader<'_>) -> Result<i128> {
    reader.expect(0x41, "invalid text signature entry")?;
    let value = reader.leb(32, true)?;
    reader.expect(0x1a, "invalid text signature entry")?;
    Ok(value)
}

impl Signature {
    pub(super) fn apply_annotation(
        &mut self,
        mut reader: Reader<'_>,
        exported: bool,
    ) -> Result<()> {
        reader.vector(|local| {
            local.uint()?;
            local.byte()?;
            Ok(())
        })?;
        if !reader.take_if(0x42) || reader.leb(64, true)? != i128::from(WASM_TEXT_SIGNATURE_MARKER)
        {
            return Ok(());
        }
        reader.expect(0x1a, "invalid text signature marker")?;
        let count = signature_integer(&mut reader)?;
        let slots = self.params.len() + usize::from(self.result.is_some());
        if exported || !(1..=slots as i128).contains(&count) {
            return Err(reader.error("invalid private text signature count"));
        }
        let mut previous = -1;
        for _ in 0..count {
            let slot = signature_integer(&mut reader)?;
            let kind = if slot == 0 {
                self.result.as_mut()
            } else {
                self.params.get_mut((slot - 1) as usize)
            };
            let Some(kind @ Integer) = kind else {
                return Err(reader.error("invalid text signature slot"));
            };
            if slot <= previous {
                return Err(reader.error("invalid text signature slot"));
            }
            *kind = Text;
            previous = slot;
        }
        self.instruction_offset = Some(reader.offset);
        Ok(())
    }
}
