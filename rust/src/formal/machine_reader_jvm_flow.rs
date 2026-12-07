//! JVM control-flow boundaries and structured loops.

use super::{Instruction, Kind, Local, MAX_INSTRUCTIONS, MainBody, Reader, Result};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum SectionExit {
    FallThrough,
    Jump(usize),
    Return,
}

#[derive(Clone, Copy)]
pub(super) struct Loop {
    pub(super) header: usize,
    pub(super) condition: usize,
    pub(super) backedge: usize,
    pub(super) exit: usize,
}

pub(super) struct ControlFlow {
    pub(super) loops: BTreeMap<usize, Loop>,
    pub(super) forward_jumps: BTreeMap<usize, usize>,
    infer_types: bool,
    local_writes: Vec<(usize, usize)>,
}

fn instruction_size(bytes: &[u8], position: usize) -> usize {
    match bytes[position] {
        0x10 | 0x12 | 0x15 | 0x16 | 0x18 | 0x19 | 0x36 | 0x37 | 0x39 | 0x3a | 0xbc => 2,
        0x11 | 0x13 | 0x14 | 0x84 | 0x99..=0xa4 | 0xa7 | 0xb2 | 0xb6..=0xb8 | 0xbb | 0xbd => 3,
        0xc4 if bytes.get(position + 1) == Some(&0x84) => 6,
        _ => 1,
    }
}

fn written_slot(bytes: &[u8], position: usize) -> Option<usize> {
    let opcode = bytes[position];
    match opcode {
        0x36..=0x3a | 0x84 => Some(bytes[position + 1].into()),
        0x3b..=0x4e => Some(((opcode - 0x3b) % 4).into()),
        0xc4 if bytes.get(position + 1) == Some(&0x84) => Some(usize::from(u16::from_be_bytes([
            bytes[position + 2],
            bytes[position + 3],
        ]))),
        _ => None,
    }
}

pub(super) fn read(reader: &Reader<'_>, infer_types: bool) -> Result<ControlFlow> {
    let mut starts = BTreeSet::new();
    let mut branches = BTreeMap::<usize, Vec<usize>>::new();
    let mut backedges = Vec::new();
    let mut forward_jumps = BTreeMap::new();
    let mut local_writes = Vec::new();
    let bytes = &reader.source[..reader.end];
    let mut position = reader.offset;
    while position < reader.end {
        reader.expect(
            starts.len() < MAX_INSTRUCTIONS,
            "too many instructions in a method",
        )?;
        let size = instruction_size(bytes, position);
        if position + size > reader.end {
            break;
        }
        starts.insert(position);
        let opcode = bytes[position];
        if let Some(slot) = written_slot(bytes, position) {
            local_writes.push((position, slot));
        }
        if matches!(opcode, 0x99..=0xa4 | 0xa7) {
            let delta = isize::from(i16::from_be_bytes([
                bytes[position + 1],
                bytes[position + 2],
            ]));
            if let Some(target) = position.checked_add_signed(delta) {
                if opcode == 0xa7 {
                    if target < position {
                        backedges.push((target, position));
                    } else if target > position {
                        forward_jumps.insert(position + size, target);
                    }
                } else {
                    branches.entry(target).or_default().push(position);
                }
            }
        }
        position += size;
    }
    let mut loops = BTreeMap::new();
    for (header, backedge) in backedges {
        let exit = backedge + 3;
        let mut guards = branches
            .get(&exit)
            .into_iter()
            .flatten()
            .copied()
            .filter(|position| (header..backedge).contains(position));
        if let (Some(condition), None) = (guards.next(), guards.next())
            && starts.contains(&header)
            && !loops.contains_key(&header)
        {
            loops.insert(
                header,
                Loop {
                    header,
                    condition,
                    backedge,
                    exit,
                },
            );
        }
    }
    Ok(ControlFlow {
        loops,
        forward_jumps,
        infer_types,
        local_writes,
    })
}

impl MainBody<'_, '_, '_> {
    pub(super) fn constant_branch(
        &mut self,
        relation: &'static str,
        position: usize,
        target: usize,
        limit: usize,
    ) -> Result<bool> {
        use Instruction::{CompareJump, Jump, Label, Load, Store};
        let start = self.reader.offset;
        let join = target + 1;
        if target != start + 4
            || join > limit
            || !matches!(
                &self.reader.source[start..join],
                [0x02..=0x08, 0xa7, 0, 4, 0x02..=0x08]
            )
        {
            return Ok(false);
        }

        // Both arms only set the result. The incoming operand prefix is shared.
        let slot = self.slot_names.len();
        self.slot_names.push(format!("jvm_branch_value{slot}"));
        self.branch_locals.insert(slot);
        let otherwise = format!("jvm_else{position}");
        let done = format!("jvm_join{position}");
        let incoming = self.locals.clone();
        self.code.push(CompareJump(relation, otherwise.clone()));
        self.section(target, Some(limit), None, None)?;
        self.pop(Kind::Int)?;
        let then = std::mem::replace(&mut self.locals, incoming);
        self.code
            .extend([Store(slot), Jump(done.clone()), Label(otherwise)]);
        self.section(join, None, None, None)?;
        self.pop(Kind::Int)?;
        self.merge_locals(then);
        self.code.extend([Store(slot), Label(done)]);
        self.push_integer(Kind::Int, None, Load(slot), false)?;
        Ok(true)
    }

    pub(super) fn lift_loop(&mut self, cycle: Loop, limit: usize) -> Result<()> {
        use Instruction::{CompareJump, Jump, Label, Load, Push, Store};
        let Loop {
            header,
            condition,
            backedge,
            exit,
        } = cycle;
        let frame = self.frames.frame_at(header).cloned();
        self.reader.expect(
            exit <= limit && exit < self.reader.end && (frame.is_some() || self.flow.infer_types),
            "loop must stay in its region and have a stack map",
        )?;
        self.reader.expect(
            frame.is_some()
                || self.locals.iter().all(|local| {
                    matches!(
                        local,
                        Local::Empty | Local::Reserved | Local::Arguments | Local::Integer(..)
                    )
                }),
            "loop frame inference requires integer locals",
        )?;
        self.require_empty_stack()?;
        self.enter_region()?;
        let changed_slots: BTreeSet<_> = self
            .flow
            .local_writes
            .iter()
            .filter_map(|&(position, slot)| (header..backedge).contains(&position).then_some(slot))
            .collect();
        for (slot, local) in self.locals.iter_mut().enumerate() {
            match local {
                Local::Array(id) => self.arrays[*id].unknown_elements = true,
                Local::Integer(Kind::Int, value) => *value = None,
                Local::Integer(Kind::Long, value) if changed_slots.contains(&slot) => *value = None,
                _ => {}
            }
        }
        let entry = self.locals.clone();
        let guard = self.slot_names.len();
        self.slot_names.push(format!("jvm_loop_guard{guard}"));
        let top = format!("jvm_loop_top{header}");
        let stop = format!("jvm_loop_stop{header}");
        let again = format!("jvm_loop_again{header}");
        let done = format!("jvm_loop_done{header}");
        self.code.extend([
            Push(1.0),
            Store(guard),
            Label(top.clone()),
            Load(guard),
            Push(0.0),
            CompareJump("equal", done.clone()),
        ]);
        let condition_exit = self.section(condition, None, Some(header), None)?;
        self.reader.expect(
            condition_exit == SectionExit::FallThrough,
            "loop condition must reach the guard",
        )?;
        self.validate_frame()?;
        let opcode = self.reader.u1()?;
        // The flow scan has already matched this guard to the instruction after the backedge.
        if frame.is_some() {
            self.forward_target(condition, exit, None)?;
        } else {
            self.reader.take(2)?;
        }
        let relation = self.branch_condition(opcode)?;
        self.require_empty_stack()?;
        self.code.push(CompareJump(relation, stop.clone()));
        let body_exit = self.section(backedge, None, None, None)?;
        self.reader.expect(
            body_exit == SectionExit::FallThrough,
            "loop body must reach the backedge",
        )?;
        self.validate_frame()?;
        self.reader.take(3)?;
        self.require_empty_stack()?;
        if let Some(frame) = frame {
            self.validate_locals(&frame.locals)?;
        } else {
            // Locals initialized only in the body are unavailable after the loop.
            self.reader.expect(
                entry.iter().zip(&self.locals).all(|(&expected, &actual)| {
                    expected == Local::Empty || expected.merge(actual) != Local::Empty
                }),
                "loop locals do not match the inferred frame",
            )?;
        }
        self.reader.expect(
            entry
                .iter()
                .zip(&self.locals)
                .all(|(before, after)| !matches!(before, Local::Array(_)) || before == after),
            "loop reassigns an array local across the backedge",
        )?;
        self.reader.expect(
            entry
                .iter()
                .zip(&self.locals)
                .all(|(before, after)| !matches!(before, Local::Builder(_)) || before == after),
            "loop reassigns a StringBuilder local across the backedge",
        )?;
        self.locals = entry;
        self.code.extend([
            Jump(again.clone()),
            Label(stop),
            Push(0.0),
            Store(guard),
            Label(again),
            Jump(top),
            Label(done),
        ]);
        self.branch_depth -= 1;
        Ok(())
    }
}
