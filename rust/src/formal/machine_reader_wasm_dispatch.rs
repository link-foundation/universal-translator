//! Recover the numbered empty blocks in the WebAssembly writer's dispatcher.

use std::collections::HashMap;

use super::{BodyValues, HostIo, Instruction, MAX_ITEMS, Reader, Result, ValueKind};
use ValueKind::{Integer, Integer32, Text};

pub(super) struct Dispatch {
    pc: Option<usize>,
    sections: usize,
    section: usize,
    closed: bool,
}

fn label(section: usize) -> String {
    format!("wasm_dispatch{section}")
}

fn comparison(opcode: u8) -> Option<&'static str> {
    Some(match opcode {
        0x51 => "equal",
        0x52 => "notEqual",
        0x53 => "less",
        0x55 => "greater",
        0x57 => "lessOrEqual",
        0x59 => "greaterOrEqual",
        _ => return None,
    })
}

// A leading stack of blocks with a nonlocal exit can represent an
// acyclic short-circuit expression. Stop at any other control shape
// and let the ordinary structured reader handle it.
fn has_outer_exit(mut cursor: Reader<'_>) -> Result<bool> {
    for _ in 0..super::MAX_INSTRUCTIONS {
        match cursor.byte()? {
            0x20 => {
                cursor.uint()?;
            }
            0x42 => {
                cursor.leb(64, true)?;
            }
            0x0d if cursor.uint()? > 0 => return Ok(true),
            0x0d | 0x7c..=0x7f | 0x81 => {}
            op if comparison(op).is_some() => {}
            _ => return Ok(false),
        }
    }
    Ok(false)
}

impl Dispatch {
    pub(super) fn is_loop(&self) -> bool {
        self.pc.is_some()
    }

    pub(super) fn open(reader: &mut Reader<'_>, values: &BodyValues) -> Result<Option<Self>> {
        let mut header = *reader;
        let loop_header = header.take_if(0x03);
        if loop_header && !header.take_if(0x40) {
            return Ok(None);
        }
        let mut blocks = 0;
        while header.take_if(0x02) {
            blocks += 1;
            if blocks == MAX_ITEMS || !header.take_if(0x40) {
                return Ok(None);
            }
        }
        if !loop_header && blocks >= 2 && has_outer_exit(header)? {
            *reader = header;
            return Ok(Some(Self {
                pc: None,
                sections: blocks,
                section: 0,
                closed: false,
            }));
        }
        if !loop_header || blocks < 2 || !header.take_if(0x20) {
            return Ok(None);
        }
        let pc = values.local_index(header.uint()?);
        if pc < values.params + values.state_slots().count()
            || values.locals.get(pc) != Some(&Some(Integer32))
            || !header.take_if(0x0e)
        {
            return Ok(None);
        }
        if header.uint()? != blocks {
            return Err(header.error("unsupported dispatcher table size"));
        }
        for target in 0..blocks {
            if header.uint()? != target {
                return Err(header.error("unsupported dispatcher table target"));
            }
        }
        if header.uint()? != 0 || !header.take_if(0x0b) {
            return Err(header.error("unsupported dispatcher default"));
        }
        *reader = header;
        Ok(Some(Self {
            pc: Some(pc),
            sections: blocks - 1,
            section: 0,
            closed: false,
        }))
    }

    fn remaining(&self) -> usize {
        self.sections - self.section
    }

    fn require_empty(reader: &Reader<'_>, values: &BodyValues) -> Result<()> {
        if !values.stack.is_empty() {
            return Err(reader.error("dispatcher branch requires an empty operand stack"));
        }
        Ok(())
    }

    fn backward(&self, cursor: &mut Reader<'_>, extra_depth: usize) -> Result<Option<String>> {
        let target = cursor.leb(32, true)?;
        if !cursor.take_if(0x21) || Some(cursor.uint()?) != self.pc {
            return Ok(None);
        }
        if target < 1
            || target > self.section as i128
            || !cursor.take_if(0x0c)
            || cursor.uint()? != self.remaining() + extra_depth
        {
            return Err(cursor.error("invalid backward dispatcher branch"));
        }
        Ok(Some(label(target as usize)))
    }

    fn forward(&self, reader: &mut Reader<'_>) -> Result<String> {
        let depth = reader.uint()?;
        if depth >= self.remaining() {
            return Err(reader.error("invalid forward dispatcher branch"));
        }
        Ok(label(self.section + depth + 1))
    }

    fn conditional(&self, cursor: &mut Reader<'_>) -> Result<Option<String>> {
        if cursor.take_if(0x0d) {
            return self.forward(cursor).map(Some);
        }
        if cursor.take_if(0x04)
            && cursor.take_if(0x40)
            && cursor.take_if(0x41)
            && let Some(target) = self.backward(cursor, 1)?
            && cursor.take_if(0x0b)
        {
            return Ok(Some(target));
        }
        Ok(None)
    }

    fn compare(
        &self,
        reader: &mut Reader<'_>,
        opcode: u8,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<bool> {
        let mut cursor = *reader;
        if matches!(opcode, 0x04 | 0x0d) {
            cursor.offset -= 1;
        }
        let Some(target) = self.conditional(&mut cursor)? else {
            return Ok(false);
        };
        let relation = if let Some(relation) = comparison(opcode) {
            let right = values.stack.pop();
            let left = values.stack.pop();
            let integers = (left, right) == (Some(Integer), Some(Integer));
            let text = matches!(opcode, 0x51 | 0x52) && (left, right) == (Some(Text), Some(Text));
            if !integers && !text {
                return Err(cursor.error("dispatcher comparison requires two i64 operands"));
            }
            relation
        } else {
            if values.stack.pop() != Some(Integer32) {
                return Err(cursor.error("dispatcher condition requires an i32 operand"));
            }
            code.push(Instruction::Push(0.0));
            "notEqual"
        };
        Self::require_empty(&cursor, values)?;
        *reader = cursor;
        code.push(Instruction::CompareJump(relation, target));
        Ok(true)
    }

    fn jump(
        reader: &Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
        target: String,
    ) -> Result<()> {
        Self::require_empty(reader, values)?;
        // A terminal loop transfer can precede the enclosing if's join branch.
        if reader.offset == reader.end || !matches!(reader.source[reader.offset], 0x0b | 0x0c) {
            return Err(reader
                .error("a dispatcher jump must precede another branch or the end of its section"));
        }
        code.push(Instruction::Jump(target));
        Ok(())
    }

    fn end_return(
        &self,
        reader: &Reader<'_>,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        result: Option<ValueKind>,
    ) -> Result<()> {
        if let Some(result) = result {
            if values.stack.as_slice() != [result]
                || !matches!(reader.source.get(reader.offset), Some(0x0b | 0x0c))
            {
                return Err(reader.error("invalid dispatcher return value or position"));
            }
            values.stack.pop();
            code.push(Instruction::Return);
        } else {
            Self::require_empty(reader, values)?;
            if self.remaining() != 0 || reader.source[reader.offset..reader.end] != [0x0b, 0x0b] {
                return Err(reader.error("unsupported early return in a dispatcher"));
            }
        }
        Ok(())
    }

    pub(super) fn finish_result(
        &self,
        reader: &mut Reader<'_>,
        opcode: u8,
        code: &[Instruction],
    ) -> Result<()> {
        // The final section must return before reaching the synthetic trap.
        if !self.closed || opcode != 0x00 || !matches!(code.last(), Some(Instruction::Return)) {
            return Err(reader.error("invalid result dispatcher epilogue"));
        }
        reader.expect(0x0b, "unsupported instructions after dispatcher")
    }

    pub(super) fn read(
        &mut self,
        reader: &mut Reader<'_>,
        opcode: u8,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        result: Option<ValueKind>,
    ) -> Result<bool> {
        if self.closed {
            return Ok(false);
        }
        match opcode {
            0x0b => {
                Self::require_empty(reader, values)?;
                if self.remaining() > 0 {
                    self.section += 1;
                    code.push(Instruction::Label(label(self.section)));
                    self.closed = !self.is_loop() && self.remaining() == 0;
                } else {
                    if result.is_some() && reader.source.get(reader.offset) != Some(&0x00) {
                        return Err(reader.error("invalid result dispatcher epilogue"));
                    }
                    self.closed = true;
                }
                return Ok(true);
            }
            0x0f => {
                return self.end_return(reader, values, code, result).map(|()| true);
            }
            0x0c => {
                let target = self.forward(reader)?;
                return Self::jump(reader, values, code, target).map(|()| true);
            }
            0x41 if self.is_loop() => {
                let mut cursor = *reader;
                if let Some(target) = self.backward(&mut cursor, 0)? {
                    Self::jump(&cursor, values, code, target)?;
                    *reader = cursor;
                    return Ok(true);
                }
            }
            _ => {}
        }
        if (comparison(opcode).is_some() || matches!(opcode, 0x04 | 0x0d))
            && self.compare(reader, opcode, values, code)?
        {
            return Ok(true);
        }
        if matches!(opcode, 0x02..=0x05 | 0x0d | 0x0e) {
            return Err(reader.error("unsupported structured instruction inside a dispatcher"));
        }
        Ok(false)
    }

    // Keep a path observation inside a short-circuit condition only if
    // the branch consumes it immediately. Live operand checks still apply.
    pub(super) fn tests_path(
        &self,
        reader: &Reader<'_>,
        instruction: &Instruction,
    ) -> Result<bool> {
        if !matches!(
            instruction,
            Instruction::HostIo(HostIo::IsFile | HostIo::IsDirectory | HostIo::IsSymlink)
        ) {
            return Ok(false);
        }
        let mut cursor = *reader;
        Ok(cursor.take_if(0x42)
            && cursor.leb(64, true)? == 0
            && (cursor.take_if(0x51) || cursor.take_if(0x52))
            && self.conditional(&mut cursor)?.is_some())
    }

    pub(super) fn is_deferred(instruction: &Instruction) -> bool {
        matches!(
            instruction,
            Instruction::Load(_)
                | Instruction::Arithmetic(_)
                | Instruction::Negate
                | Instruction::RealArithmetic(_)
                | Instruction::RealNegate
                // Keep calls and bounded draws in their original operand order.
                | Instruction::Call(_, _)
                | Instruction::HostIo(
                    HostIo::RandomBelow
                        | HostIo::ShowInteger
                        | HostIo::JoinText
                        | HostIo::TextScalarAt
                        | HostIo::TextScalarSlice
                        | HostIo::TextScalarLength
                        | HostIo::TextScalarCompare
                )
        )
    }

    pub(super) fn check_operation(
        &self,
        reader: &Reader<'_>,
        instruction: &Instruction,
        values: &BodyValues,
        produced: bool,
    ) -> Result<()> {
        if matches!(instruction, Instruction::Load(slot) | Instruction::Store(slot) if Some(*slot) == self.pc)
        {
            return Err(reader.error("unexpected use of the dispatcher selector"));
        }
        let constant = matches!(
            instruction,
            Instruction::Push(_) | Instruction::PushReal(_) | Instruction::TextValue(_)
        );
        if !constant
            && !Self::is_deferred(instruction)
            && values.stack.len() != usize::from(produced)
        {
            return Err(reader.error("unsupported live operands across dispatcher effects"));
        }
        Ok(())
    }
}

// Trace each local up to its first write on each path. The default zero must
// be materialized if a reachable path reads the slot before that write.
pub(super) fn requires_zero(code: &[Instruction]) -> impl Fn(usize) -> bool + '_ {
    let labels: HashMap<_, _> = code
        .iter()
        .enumerate()
        .filter_map(|(index, instruction)| match instruction {
            Instruction::Label(name) => Some((name, index)),
            _ => None,
        })
        .collect();
    move |slot| {
        let mut visited = vec![false; code.len()];
        let mut pending = vec![0];
        while let Some(index) = pending.pop() {
            if index >= code.len() || visited[index] {
                continue;
            }
            visited[index] = true;
            match &code[index] {
                Instruction::Load(local) if *local == slot => return true,
                Instruction::Store(local) if *local == slot => {}
                Instruction::Return | Instruction::ReturnNothing | Instruction::Trap => {}
                Instruction::Jump(target) => pending.extend(labels.get(target).copied()),
                Instruction::CompareJump(_, target)
                | Instruction::CompareRealJump(_, target, _) => {
                    pending.extend(labels.get(target).copied());
                    pending.push(index + 1);
                }
                _ => pending.push(index + 1),
            }
        }
        false
    }
}
