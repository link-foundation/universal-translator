//! Read the JVM StackMapTable and validate verification types.

use super::{MAX_INSTRUCTIONS, Pool, Reader, Result};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Verification<'pool> {
    Top,
    Integer,
    Float,
    Double,
    Long,
    Null,
    UninitializedThis,
    Object(&'pool str),
    Uninitialized(usize),
}

impl Verification<'_> {
    pub(super) fn width(self) -> usize {
        if matches!(self, Self::Long | Self::Double) {
            2
        } else {
            1
        }
    }
}

fn verification_type<'pool>(
    body: &mut Reader<'_>,
    pool: &'pool Pool,
    code: &Reader<'_>,
) -> Result<Verification<'pool>> {
    Ok(match body.u1()? {
        0 => Verification::Top,
        1 => Verification::Integer,
        2 => Verification::Float,
        3 => Verification::Double,
        4 => Verification::Long,
        5 => Verification::Null,
        6 => Verification::UninitializedThis,
        7 => {
            let index = body.u2()?;
            Verification::Object(pool.class_name(body, index)?)
        }
        8 => {
            let offset = code.offset + body.u2()?;
            body.expect(
                offset < code.end && code.source[offset] == 0xbb,
                "uninitialized verification type must name a new instruction",
            )?;
            Verification::Uninitialized(offset)
        }
        tag => return Err(body.error(format!("invalid verification type tag {tag}"))),
    })
}

fn verification_types<'pool>(
    body: &mut Reader<'_>,
    pool: &'pool Pool,
    code: &Reader<'_>,
    count: usize,
    limit: usize,
) -> Result<Vec<Verification<'pool>>> {
    body.expect(count <= limit, "too many stack map verification types")?;
    (0..count)
        .map(|_| verification_type(body, pool, code))
        .collect()
}

#[derive(Clone)]
pub(super) struct StackFrame<'pool> {
    offset: usize,
    pub(super) locals: Vec<Verification<'pool>>,
    pub(super) stack: Vec<Verification<'pool>>,
}

#[derive(Default)]
pub(super) struct StackMaps<'pool> {
    frames: Vec<StackFrame<'pool>>,
    index: usize,
}

impl<'pool> StackMaps<'pool> {
    pub(super) fn frame_at(&self, offset: usize) -> Option<&StackFrame<'pool>> {
        self.frames.iter().find(|frame| frame.offset == offset)
    }

    pub(super) fn read(
        body: &mut Reader<'_>,
        pool: &'pool Pool,
        code: &Reader<'_>,
        initial: Vec<Verification<'pool>>,
        local_limit: usize,
        stack_limit: usize,
    ) -> Result<Self> {
        let count = body.u2()?;
        body.expect(
            count <= MAX_INSTRUCTIONS && count <= code.end - code.offset,
            "too many stack map frames",
        )?;
        let mut offset = code.offset - 1;
        let mut locals = initial;
        let mut frames = Vec::with_capacity(count);
        for _ in 0..count {
            let tag = body.u1()?;
            if (128..=246).contains(&tag) {
                return Err(body.error(format!("reserved stack map frame tag {tag}")));
            }
            let delta = if tag < 128 {
                usize::from(tag % 64)
            } else {
                body.u2()?
            };
            offset += delta + 1;
            body.expect(
                offset < code.end,
                "stack map frame offset is outside the code",
            )?;
            let mut stack = Vec::new();
            match tag {
                64..=127 | 247 => stack.push(verification_type(body, pool, code)?),
                248..=250 => {
                    let removed = usize::from(251 - tag);
                    body.expect(
                        removed <= locals.len(),
                        "stack map chop frame removes too many locals",
                    )?;
                    locals.truncate(locals.len() - removed);
                }
                252..=254 => {
                    locals.extend(verification_types(
                        body,
                        pool,
                        code,
                        usize::from(tag - 251),
                        local_limit,
                    )?);
                }
                255 => {
                    let count = body.u2()?;
                    locals = verification_types(body, pool, code, count, local_limit)?;
                    let count = body.u2()?;
                    stack = verification_types(body, pool, code, count, stack_limit)?;
                }
                _ => {}
            }
            let size =
                |types: &[Verification<'_>]| types.iter().map(|kind| kind.width()).sum::<usize>();
            body.expect(
                size(&locals) <= local_limit && size(&stack) <= stack_limit,
                "stack map frame exceeds max_locals or max_stack",
            )?;
            frames.push(StackFrame {
                offset,
                locals: locals.clone(),
                stack,
            });
        }
        Ok(Self { frames, index: 0 })
    }

    pub(super) fn at_instruction(
        &mut self,
        code: &Reader<'_>,
    ) -> Result<Option<&StackFrame<'pool>>> {
        let Some(frame) = self.frames.get(self.index) else {
            return Ok(None);
        };
        code.expect(
            frame.offset >= code.offset,
            "stack map frame is not at an instruction boundary",
        )?;
        if frame.offset == code.offset {
            self.index += 1;
            return Ok(Some(frame));
        }
        Ok(None)
    }

    pub(super) fn finish(&self, code: &Reader<'_>) -> Result<()> {
        code.expect(
            self.index == self.frames.len(),
            "stack map frame is not at an instruction boundary",
        )
    }
}

pub(super) fn validate_types<'pool>(
    code: &Reader<'_>,
    expected: &[Verification<'pool>],
    actual: impl Iterator<Item = Verification<'pool>>,
    location: &str,
) -> Result<()> {
    if expected.iter().copied().eq(actual) {
        return Ok(());
    }
    Err(code.error(format!(
        "stack map {location} does not match the incoming frame"
    )))
}
