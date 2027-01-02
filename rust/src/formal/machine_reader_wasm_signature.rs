//! Validate private handle and packed real signatures and the types of local slots.

use super::super::machine_wasm_handles::{
    WASM_HANDLE_SIGNATURE_MARKER, WASM_TEXT_SIGNATURE_MARKER,
};
use super::{MAX_ITEMS, Reader, Result};
use ValueKind::{Integer, Integer32, Real, RealBits, Text};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum ValueKind {
    Integer,
    Integer32,
    Real,
    RealBits,
    RealArray,
    Text,
    FileBytes,
    IntegerArray,
    TextArray,
    ElementIndex,
    Scratch,
}

impl ValueKind {
    pub(super) fn name(self) -> &'static str {
        match self {
            Self::Integer => "integer",
            Self::Integer32 => "i32 integer",
            Self::Real | Self::RealBits => "real",
            Self::RealArray => "real array",
            Self::Text => "text",
            Self::FileBytes => "file bytes",
            Self::IntegerArray => "integer array",
            Self::TextArray => "text array",
            Self::ElementIndex => "element index",
            Self::Scratch => "scratch",
        }
    }

    pub(super) fn machine_type(self) -> Option<&'static str> {
        match self {
            Self::IntegerArray => Some("array"),
            Self::TextArray => Some("array<text>"),
            Self::RealArray => Some("array<real>"),
            Self::Real | Self::RealBits | Self::Text => Some(self.name()),
            _ => None,
        }
    }

    pub(super) fn is_handle(self) -> bool {
        matches!(
            self,
            Self::Text
                | Self::FileBytes
                | Self::IntegerArray
                | Self::TextArray
                | Self::Scratch
                | Self::RealBits
                | Self::RealArray
        )
    }
}

pub(super) fn read_numeric_type(
    reader: &mut Reader<'_>,
    message: &str,
    allow_real: bool,
) -> Result<ValueKind> {
    match reader.byte()? {
        0x7f => Ok(Integer32),
        0x7e => Ok(Integer),
        0x7c if allow_real => Ok(Real),
        _ => Err(reader.error(message)),
    }
}

pub(super) fn local_slots(
    reader: &mut Reader<'_>,
    params: &[ValueKind],
    state_slots: usize,
) -> Result<Vec<Option<ValueKind>>> {
    let groups = reader.vector(|reader| {
        let count = reader.uint()?;
        let kind = read_numeric_type(reader, "only i32, i64 and f64 locals are supported", true)?;
        if count > MAX_ITEMS {
            return Err(reader.error("too many local slots"));
        }
        Ok((count, (kind != Integer).then_some(kind)))
    })?;
    let slots = params.len() + groups.iter().map(|(count, _)| count).sum::<usize>();
    if slots > MAX_ITEMS {
        return Err(reader.error("too many local slots"));
    }
    let mut locals = Vec::with_capacity(slots + state_slots);
    locals.extend(params.iter().copied().map(Some));
    // The state arrays are hidden from the original local indices.
    locals.resize(locals.len() + state_slots, None);
    for (count, kind) in groups {
        locals.resize(locals.len() + count, kind);
    }
    Ok(locals)
}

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
        // Private unary functions can carry a packed f64 through their i64 ABI.
        // Check the candidate against all argument uses, calls and returns.
        let code = &reader.source[reader.offset..reader.end];
        if !exported
            && self.params == [Integer]
            && self.result == Some(Integer)
            && code.len() >= 15
            && code.starts_with(&[0x20, 0, 0x44])
            && code[11] == 0xbd
            && code.ends_with(&[0xbd, 0x0f, 0x0b])
        {
            self.params[0] = RealBits;
            self.result = Some(RealBits);
            return Ok(());
        }
        if !reader.take_if(0x42) {
            return Ok(());
        }
        let marker = reader.leb(64, true)?;
        let tagged = marker == i128::from(WASM_HANDLE_SIGNATURE_MARKER);
        if !tagged && marker != i128::from(WASM_TEXT_SIGNATURE_MARKER) {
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
            *kind = if tagged {
                match signature_integer(&mut reader)? {
                    1 => Text,
                    2 => ValueKind::IntegerArray,
                    3 => ValueKind::TextArray,
                    4 => ValueKind::RealArray,
                    5 => RealBits,
                    _ => return Err(reader.error("invalid private handle kind")),
                }
            } else {
                Text
            };
            previous = slot;
        }
        self.instruction_offset = Some(reader.offset);
        Ok(())
    }
}
