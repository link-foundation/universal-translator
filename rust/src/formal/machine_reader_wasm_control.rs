//! Structured control for WebAssembly binary bodies.

use super::{BodyValues, Instruction, Integer32, MAX_CONTROL_DEPTH, Reader, Result};

enum ControlFrame {
    Block(Vec<usize>),
    If {
        step: usize,
        has_else: bool,
    },
    Loop {
        step: usize,
        guard: usize,
        repeats: bool,
        break_at: Option<usize>,
    },
}

// Render empty-signature WebAssembly frames using the machine's standard
// while and if shapes. A loop can set its next-entry guard at a trailing
// br_if or by skipping the rest of the body at a branch to its exit block.
#[derive(Default)]
pub(super) struct StructuredControl {
    frames: Vec<ControlFrame>,
    depth: usize,
}

impl StructuredControl {
    pub(super) fn is_nested(&self) -> bool {
        !self.frames.is_empty()
    }

    pub(super) fn guarded_return(&self, reader: &Reader<'_>) -> Result<bool> {
        match self.frames.last() {
            Some(ControlFrame::Block(exits)) if !exits.is_empty() => {}
            Some(ControlFrame::If { .. }) => {}
            _ => return Ok(false),
        }
        // A generated guard may branch past the enclosing block ends. The
        // regular branch reader still checks that target on the next step.
        if reader.offset >= reader.end
            || !matches!(reader.source[reader.offset], 0x05 | 0x0b | 0x0c)
        {
            return Err(reader.error("unsupported instructions after return"));
        }
        Ok(true)
    }

    fn empty_stack(reader: &Reader<'_>, values: &BodyValues) -> Result<()> {
        if values.stack.is_empty() {
            Ok(())
        } else {
            Err(reader.error("structured control requires an empty operand stack"))
        }
    }

    fn enter(depth: &mut usize, reader: &Reader<'_>) -> Result<()> {
        if *depth == MAX_CONTROL_DEPTH {
            return Err(reader.error("structured control exceeds the supported nesting depth"));
        }
        *depth += 1;
        Ok(())
    }

    pub(super) fn open(
        &mut self,
        reader: &mut Reader<'_>,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        loop_slot: Option<(usize, usize)>,
        if_step: Option<usize>,
    ) -> Result<()> {
        reader.expect(
            0x40,
            "only empty structured control signatures are supported",
        )?;
        if if_step.is_some() && values.stack.pop() != Some(Integer32) {
            return Err(reader.error("if requires an i32 operand"));
        }
        Self::empty_stack(reader, values)?;
        Self::enter(&mut self.depth, reader)?;
        let frame = if let Some((step, guard)) = loop_slot {
            code.extend([
                Instruction::Push(1.0),
                Instruction::Store(guard),
                Instruction::Label(format!("wasm_loop_top{step}")),
                Instruction::Load(guard),
                Instruction::Push(0.0),
                Instruction::CompareJump("equal", format!("wasm_loop_exit{step}")),
            ]);
            ControlFrame::Loop {
                step,
                guard,
                repeats: false,
                break_at: None,
            }
        } else if let Some(step) = if_step {
            code.extend([
                Instruction::Push(0.0),
                Instruction::CompareJump("equal", format!("wasm_if_else{step}")),
            ]);
            ControlFrame::If {
                step,
                has_else: false,
            }
        } else {
            ControlFrame::Block(Vec::new())
        };
        self.frames.push(frame);
        Ok(())
    }

    pub(super) fn branch(
        &mut self,
        reader: &mut Reader<'_>,
        values: &mut BodyValues,
        code: &mut Vec<Instruction>,
        step: usize,
    ) -> Result<()> {
        let depth = reader.uint()?;
        if depth == 1
            && let [
                ..,
                ControlFrame::Block(_),
                ControlFrame::Loop { break_at, .. },
            ] = self.frames.as_mut_slice()
            && break_at.is_none()
        {
            Self::consume_predicate(reader, values)?;
            *break_at = Some(step);
            code.extend([
                Instruction::Push(0.0),
                Instruction::CompareJump("notEqual", format!("wasm_exit_test{step}")),
            ]);
            return Ok(());
        }
        let Some(frame) = self.frames.last_mut().filter(|_| depth == 0) else {
            return Err(reader.error("only branches to the innermost block or loop are supported"));
        };
        Self::consume_predicate(reader, values)?;
        match frame {
            ControlFrame::Block(exits) => {
                Self::enter(&mut self.depth, reader)?;
                exits.push(step);
                code.extend([
                    Instruction::Push(0.0),
                    Instruction::CompareJump("notEqual", format!("wasm_block_skip{step}")),
                ]);
            }
            ControlFrame::Loop {
                guard,
                repeats,
                break_at: None,
                ..
            } => {
                if reader.offset == reader.end || reader.source[reader.offset] != 0x0b {
                    return Err(reader.error("a loop branch must precede its end"));
                }
                code.push(Instruction::Store(*guard));
                *repeats = true;
            }
            ControlFrame::If { .. } | ControlFrame::Loop { .. } => {
                return Err(
                    reader.error("only branches to the innermost block or loop are supported")
                );
            }
        }
        Ok(())
    }

    fn consume_predicate(reader: &Reader<'_>, values: &mut BodyValues) -> Result<()> {
        if values.stack.pop() != Some(Integer32) {
            return Err(reader.error("br_if requires an i32 operand"));
        }
        Self::empty_stack(reader, values)
    }

    pub(super) fn unconditional(
        &mut self,
        reader: &mut Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<()> {
        let depth = reader.uint()?;
        Self::empty_stack(reader, values)?;
        if let Some(ControlFrame::Loop {
            break_at: Some(_),
            repeats,
            ..
        }) = self.frames.last_mut()
        {
            if depth != 0
                || reader.offset + 2 > reader.end
                || reader.source[reader.offset..reader.offset + 2] != [0x0b, 0x0b]
            {
                return Err(reader.error("expected a loop backedge before both ends"));
            }
            *repeats = true;
            return Ok(());
        }
        if let Some(step) = self.loop_continue_target(depth)
            && reader.offset < reader.end
            && matches!(reader.source[reader.offset], 0x05 | 0x0b)
        {
            code.push(Instruction::Jump(format!("wasm_loop_top{step}")));
            return Ok(());
        }
        // The branch and fall-through agree when they cross only block ends.
        let count = depth.saturating_add(1);
        if count > self.frames.len()
            || self
                .frames
                .iter()
                .rev()
                .take(count)
                .any(|frame| !matches!(frame, ControlFrame::Block(_)))
            || reader.offset + count > reader.end
            || reader.source[reader.offset..reader.offset + count]
                .iter()
                .any(|&byte| byte != 0x0b)
        {
            return Err(reader.error("an unconditional branch must only skip block ends"));
        }
        Ok(())
    }

    fn loop_continue_target(&self, depth: usize) -> Option<usize> {
        let mut frames = self.frames.iter().rev();
        if depth == 0
            || depth >= self.frames.len()
            || !frames
                .by_ref()
                .take(depth)
                .all(|frame| matches!(frame, ControlFrame::If { .. }))
        {
            return None;
        }
        match frames.next() {
            Some(ControlFrame::Loop { step, .. }) => Some(*step),
            _ => None,
        }
    }

    pub(super) fn alternate(
        &mut self,
        reader: &Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<()> {
        let Some(ControlFrame::If { step, has_else }) = self.frames.last_mut() else {
            return Err(reader.error("unexpected else"));
        };
        if *has_else {
            return Err(reader.error("unexpected else"));
        }
        Self::empty_stack(reader, values)?;
        *has_else = true;
        code.extend([
            Instruction::Jump(format!("wasm_if_end{step}")),
            Instruction::Label(format!("wasm_if_else{step}")),
        ]);
        Ok(())
    }

    pub(super) fn close(
        &mut self,
        reader: &Reader<'_>,
        values: &BodyValues,
        code: &mut Vec<Instruction>,
    ) -> Result<()> {
        Self::empty_stack(reader, values)?;
        self.depth -= 1;
        match self.frames.pop().expect("an open control frame") {
            ControlFrame::Block(exits) => {
                self.depth -= exits.len();
                for step in exits.into_iter().rev() {
                    let done = format!("wasm_block_end{step}");
                    code.extend([
                        Instruction::Jump(done.clone()),
                        Instruction::Label(format!("wasm_block_skip{step}")),
                        Instruction::Label(done),
                    ]);
                }
            }
            ControlFrame::If { step, has_else } => {
                let done = format!("wasm_if_end{step}");
                if !has_else {
                    code.extend([
                        Instruction::Jump(done.clone()),
                        Instruction::Label(format!("wasm_if_else{step}")),
                    ]);
                }
                code.push(Instruction::Label(done));
            }
            ControlFrame::Loop {
                step,
                guard,
                repeats,
                break_at,
            } => {
                if let Some(exit) = break_at {
                    if !repeats {
                        return Err(reader.error("a pre-tested loop requires a backedge"));
                    }
                    let join = format!("wasm_exit_test{exit}_join");
                    code.extend([
                        Instruction::Jump(join.clone()),
                        Instruction::Label(format!("wasm_exit_test{exit}")),
                        Instruction::Push(0.0),
                        Instruction::Store(guard),
                        Instruction::Label(join),
                    ]);
                } else if !repeats {
                    code.extend([Instruction::Push(0.0), Instruction::Store(guard)]);
                }
                code.extend([
                    Instruction::Jump(format!("wasm_loop_top{step}")),
                    Instruction::Label(format!("wasm_loop_exit{step}")),
                ]);
            }
        }
        Ok(())
    }
}
