//! Bounded integer, vector and section decoding for version 1 modules.
use super::{GrammarError, MAX_ITEMS, Result};

#[derive(Clone, Copy)]
pub(super) struct Reader<'a> {
    pub(super) source: &'a [u8],
    pub(super) offset: usize,
    pub(super) end: usize,
}

impl<'a> Reader<'a> {
    pub(super) fn error(&self, message: impl AsRef<str>) -> GrammarError {
        GrammarError::new(format!(
            "Cannot read WebAssembly at byte {}: {}",
            self.offset,
            message.as_ref()
        ))
    }

    pub(super) fn byte(&mut self) -> Result<u8> {
        if self.offset == self.end {
            return Err(self.error("unexpected end of input"));
        }
        let byte = self.source[self.offset];
        self.offset += 1;
        Ok(byte)
    }

    pub(super) fn take_if(&mut self, value: u8) -> bool {
        if self.offset < self.end && self.source[self.offset] == value {
            self.offset += 1;
            return true;
        }
        false
    }

    pub(super) fn leb(&mut self, bits: u32, signed: bool) -> Result<i128> {
        let mut value = 0i128;
        for shift in (0..bits).step_by(7) {
            let byte = self.byte()?;
            value |= i128::from(byte & 0x7f) << shift;
            if byte & 0x80 == 0 {
                if signed && byte & 0x40 != 0 {
                    value -= 1i128 << (shift + 7);
                }
                let (start, end) = if signed {
                    let bound = 1i128 << (bits - 1);
                    (-bound, bound)
                } else {
                    (0, 1i128 << bits)
                };
                if (start..end).contains(&value) {
                    return Ok(value);
                }
                break;
            }
        }
        Err(self.error(if signed {
            "invalid signed LEB128 integer"
        } else {
            "invalid unsigned LEB128 integer"
        }))
    }

    pub(super) fn uint(&mut self) -> Result<usize> {
        Ok(self.leb(32, false)? as usize)
    }

    pub(super) fn address(&mut self) -> Result<u64> {
        Ok(u64::from(self.leb(32, true)? as u32))
    }

    pub(super) fn real(&mut self) -> Result<f64> {
        if self.end - self.offset < 8 {
            return Err(self.error("truncated f64 constant"));
        }
        let next = self.offset + 8;
        let bytes = self.source[self.offset..next].try_into().unwrap();
        self.offset = next;
        let value = f64::from_le_bytes(bytes);
        if !value.is_finite() {
            return Err(self.error("non-finite f64 constant is unsupported"));
        }
        Ok(value)
    }

    pub(super) fn expect(&mut self, value: u8, message: &str) -> Result<()> {
        if self.byte()? != value {
            return Err(self.error(message));
        }
        Ok(())
    }

    pub(super) fn vector<T>(
        &mut self,
        mut read: impl FnMut(&mut Self) -> Result<T>,
    ) -> Result<Vec<T>> {
        let count = self.uint()?;
        if count > MAX_ITEMS || count > self.end - self.offset {
            return Err(self.error("invalid or unsupported vector length"));
        }
        (0..count).map(|_| read(self)).collect()
    }

    pub(super) fn slice(&mut self) -> Result<Self> {
        let length = self.uint()?;
        if length > self.end - self.offset {
            return Err(self.error("truncated length-delimited field"));
        }
        let offset = self.offset;
        self.offset += length;
        Ok(Self {
            source: self.source,
            offset,
            end: self.offset,
        })
    }

    pub(super) fn name(&mut self) -> Result<&'a str> {
        let field = self.slice()?;
        std::str::from_utf8(&field.source[field.offset..field.end])
            .map_err(|_| field.error("invalid UTF-8 name"))
    }

    pub(super) fn finish(&self) -> Result<()> {
        if self.offset != self.end {
            return Err(self.error("unexpected bytes after the declared contents"));
        }
        Ok(())
    }
}

pub(super) fn sections<'a>(reader: &mut Reader<'a>) -> Result<[Option<Reader<'a>>; 12]> {
    let mut result = std::array::from_fn(|_| None);
    let mut previous = 0;
    while reader.offset < reader.end {
        let id = reader.byte()?;
        let mut content = reader.slice()?;
        if id == 0 {
            content.name()?;
            continue;
        }
        if id <= previous || !matches!(id, 1..=7 | 10 | 11) {
            return Err(content.error(format!("unsupported or out-of-order section {id}")));
        }
        result[usize::from(id)] = Some(content);
        previous = id;
    }
    Ok(result)
}

pub(super) fn read_vector<'a, T>(
    reader: Option<Reader<'a>>,
    read: impl FnMut(&mut Reader<'a>) -> Result<T>,
) -> Result<Vec<T>> {
    let Some(mut reader) = reader else {
        return Ok(Vec::new());
    };
    let values = reader.vector(read)?;
    reader.finish()?;
    Ok(values)
}
