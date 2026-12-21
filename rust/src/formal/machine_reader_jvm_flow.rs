//! JVM control-flow boundaries and structured loops.

use super::{
    Constant, Instruction, IntegerBounds, Kind, Local, MAX_INSTRUCTIONS, MainBody, Reader, Result,
    Value,
};
use crate::meta::MAX_SAFE_INTEGER;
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
    tail: Option<usize>,
}

pub(super) struct ControlFlow {
    pub(super) loops: BTreeMap<usize, Loop>,
    tails: Vec<Loop>,
    pub(super) forward_jumps: BTreeMap<usize, usize>,
    infer_types: bool,
    local_writes: Vec<(usize, usize)>,
    starts: Vec<usize>,
}

struct LiteralRange {
    cursor: usize,
    term: usize,
    start: i64,
    end: i64,
    step: i64,
    relation: &'static str,
    body_start: usize,
    advance: usize,
}

impl LiteralRange {
    fn term_bounds(&self) -> IntegerBounds {
        let distance = if self.step > 0 {
            self.end - self.start
        } else {
            self.start - self.end
        };
        let hops = if distance > 0 {
            (distance - 1) / self.step.abs()
        } else {
            0
        };
        let last = self.start + self.step * hops;
        IntegerBounds {
            lower: self.start.min(last),
            upper: self.start.max(last),
        }
    }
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

fn long_local(bytes: &[u8], position: usize, write: bool) -> Option<usize> {
    let (generic, compact) = if write { (0x37, 0x3f) } else { (0x16, 0x1e) };
    let opcode = bytes[position];
    if opcode == generic {
        return Some(bytes[position + 1].into());
    }
    (compact..compact + 4)
        .contains(&opcode)
        .then(|| usize::from(opcode - compact))
}

fn local_slot(bytes: &[u8], position: usize) -> Option<usize> {
    let opcode = bytes[position];
    match opcode {
        0x15..=0x19 => Some(bytes[position + 1].into()),
        0x1a..=0x2d => Some(((opcode - 0x1a) % 4).into()),
        _ => written_slot(bytes, position),
    }
}

pub(super) fn read(
    reader: &Reader<'_>,
    infer_types: bool,
    has_header_frame: impl Fn(usize) -> bool,
) -> Result<ControlFlow> {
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
    let unconditional_headers: BTreeSet<_> = backedges.iter().map(|&(header, _)| header).collect();
    for &(header, backedge) in &backedges {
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
                    tail: None,
                },
            );
        }
    }
    // A guard around a final inner loop may also jump to the outer
    // header. Multiple backedges are candidates only for that pattern.
    let mut headers = Vec::new();
    for (&header, incoming) in &branches {
        let backward = &incoming[incoming.partition_point(|&position| position <= header)..];
        if let Some(&backedge) = backward.last()
            && starts.contains(&header)
            && (infer_types || has_header_frame(header))
            && starts.contains(&(backedge + 3))
            && !unconditional_headers.contains(&header)
        {
            if backward.len() == 1 {
                loops.insert(
                    header,
                    Loop {
                        header,
                        condition: backedge,
                        backedge,
                        exit: backedge + 3,
                        tail: None,
                    },
                );
            }
            headers.push((header, backward));
        }
    }
    let tails = if infer_types {
        Vec::new()
    } else {
        match_tail_loops(
            &mut loops,
            &branches,
            &backedges,
            &starts,
            has_header_frame,
            &headers,
        )
    };
    Ok(ControlFlow {
        loops,
        tails,
        forward_jumps,
        infer_types,
        local_writes,
        starts: starts.into_iter().collect(),
    })
}

// A final inner while can jump directly to the outer header on exit.
// Distinguish this from a post-test by the forward guard skipping both
// bodies and a framed inner header targeted by the final goto.
fn match_tail_loops(
    loops: &mut BTreeMap<usize, Loop>,
    branches: &BTreeMap<usize, Vec<usize>>,
    backedges: &[(usize, usize)],
    starts: &BTreeSet<usize>,
    has_frame: impl Fn(usize) -> bool,
    headers: &[(usize, &[usize])],
) -> Vec<Loop> {
    let mut tails = Vec::new();
    for &(inner, jump) in backedges {
        let exit = jump + 3;
        let Some((&condition, enclosing)) =
            branches.get(&exit).and_then(|guards| guards.split_last())
        else {
            continue;
        };
        if condition >= inner
            || loops.contains_key(&inner)
            || !starts.contains(&inner)
            || !has_frame(inner)
        {
            continue;
        }
        let start = tails.len();
        // Enclosing tests can share this exit only from outside the cycle.
        if let Some(cycle) = tail_chain(loops, headers, condition, inner, jump, &mut tails)
            && enclosing.last().is_none_or(|&guard| guard < cycle.header)
        {
            loops.insert(cycle.header, cycle);
        } else {
            tails.truncate(start);
        }
    }
    tails
}

// Work outwards from the final goto. Each exit test must jump to a
// unique earlier framed header. Any additional guards for that header
// must precede the child, and the parent's own test must precede them.
fn tail_chain(
    loops: &BTreeMap<usize, Loop>,
    headers: &[(usize, &[usize])],
    condition: usize,
    mut child: usize,
    jump: usize,
    tails: &mut Vec<Loop>,
) -> Option<Loop> {
    let exit = jump + 3;
    let mut tail = None;
    let mut limit = jump;
    while child > condition {
        let mut candidates = headers.iter().filter_map(|&(header, incoming)| {
            let (&test, guards) = incoming.split_last()?;
            (header < child
                && condition < incoming[0]
                && guards.last().is_none_or(|&guard| guard < child)
                && (child..limit).contains(&test)
                && loops.get(&header).is_none_or(|cycle| cycle.tail.is_none()))
            .then_some((header, test, incoming[0]))
        });
        let (header, test, first) = candidates.next()?;
        if candidates.next().is_some() {
            return None;
        }
        tails.push(Loop {
            header: child,
            condition: test,
            backedge: if tail.is_some() { exit } else { jump },
            exit,
            tail,
        });
        tail = Some(tails.len() - 1);
        child = header;
        limit = first;
    }
    Some(Loop {
        header: child,
        condition,
        backedge: exit,
        exit,
        tail,
    })
}

fn validate_legacy_backedge(reader: &Reader<'_>, entry: &[Local], actual: &[Local]) -> Result<()> {
    // Locals initialized only in the body are unavailable after the loop.
    reader.expect(
        entry.iter().zip(actual).all(|(&expected, &actual)| {
            expected == Local::Empty || expected.merge(actual) != Local::Empty
        }),
        "loop locals do not match the inferred frame",
    )
}

impl MainBody<'_, '_, '_> {
    pub(super) fn lift_legacy_break(
        &mut self,
        opcode: u8,
        position: usize,
        cycle: Loop,
    ) -> Result<bool> {
        use Instruction::{CompareJump, Jump, Label};
        if !self.flow.infer_types || position + 6 > cycle.backedge {
            return Ok(false);
        }
        let delta = isize::from(i16::from_be_bytes([
            self.reader.source[position + 1],
            self.reader.source[position + 2],
        ]));
        let Some(target) = position.checked_add_signed(delta) else {
            return Ok(false);
        };
        // Jasmin may emit an unreachable second goto for the conditional join.
        if self.flow.forward_jumps.get(&(position + 6)) != Some(&cycle.exit)
            || (target != position + 6
                && (target != position + 9
                    || target > cycle.backedge
                    || self.flow.forward_jumps.get(&target) != Some(&target)))
        {
            return Ok(false);
        }
        self.reader.take(target - self.reader.offset)?;
        let relation = self.branch_condition(opcode)?;
        self.require_empty_stack()?;
        let otherwise = format!("jvm_else{position}");
        self.code.extend([
            CompareJump(relation, otherwise.clone()),
            Jump(format!("jvm_loop_done{}", cycle.header)),
            Label(otherwise),
        ]);
        Ok(true)
    }

    fn long_literal(&self, position: usize) -> Option<i64> {
        let bytes = self.reader.source;
        match bytes[position] {
            opcode @ (0x09 | 0x0a) => Some(i64::from(opcode - 0x09)),
            0x14 => {
                let index = u16::from_be_bytes([bytes[position + 1], bytes[position + 2]]);
                match self.pool.get(index.into()) {
                    Constant::Long(value) => Some(*value),
                    _ => None,
                }
            }
            _ => None,
        }
    }

    fn range_controls(&self, cycle: Loop) -> Option<LiteralRange> {
        let bytes = self.reader.source;
        let starts = &self.flow.starts;
        let first = starts.binary_search(&cycle.header).ok()?;
        let last = starts.binary_search(&cycle.backedge).ok()?;
        if first < 2 || last < first + 10 || starts[first + 3] != cycle.condition {
            return None;
        }
        let [
            initial,
            initialize,
            test,
            bound,
            compare,
            branch,
            copy,
            bind,
            body_start,
        ] = starts[first - 2..first + 7].try_into().ok()?;
        let [advance, stride, addition, update] = starts[last - 4..last].try_into().ok()?;
        let [start, end, step] = [
            self.long_literal(initial)?,
            self.long_literal(bound)?,
            self.long_literal(stride)?,
        ];
        let maximum = MAX_SAFE_INTEGER as i64;
        let (guard, relation) = match step.cmp(&0) {
            std::cmp::Ordering::Greater => (0x9c, "greaterOrEqual"),
            std::cmp::Ordering::Less => (0x9e, "lessOrEqual"),
            std::cmp::Ordering::Equal => return None,
        };
        if [start, end, step]
            .iter()
            .any(|value| !(-maximum..=maximum).contains(value))
            || bytes[compare] != 0x94
            || bytes[branch] != guard
            || bytes[addition] != 0x61
        {
            return None;
        }
        let cursor = long_local(bytes, test, false)?;
        let term = long_local(bytes, bind, true)?;
        if ![initialize, update]
            .into_iter()
            .all(|position| long_local(bytes, position, true) == Some(cursor))
            || ![copy, advance]
                .into_iter()
                .all(|position| long_local(bytes, position, false) == Some(cursor))
            || self.locals.get(cursor)
                != Some(&Local::Integer(
                    Kind::Long,
                    Some(IntegerBounds::exact(start)),
                ))
            || self.locals.get(term) != Some(&Local::Empty)
        {
            return None;
        }
        let private = starts
            .iter()
            .all(|&position| match local_slot(bytes, position) {
                Some(slot) if slot == cursor => {
                    [initialize, test, copy, advance, update].contains(&position)
                }
                Some(slot) if slot == term => (bind..advance).contains(&position),
                _ => true,
            });
        private.then_some(LiteralRange {
            cursor,
            term,
            start,
            end,
            step,
            relation,
            body_start,
            advance,
        })
    }

    fn lift_range(&mut self, range: LiteralRange, cycle: Loop, entry: Vec<Local>) -> Result<()> {
        use Instruction::{Arithmetic, CompareJump, Jump, Label, Load, Push, Store};
        let cursor = self.slots[range.cursor];
        let term = self.slots[range.term];
        let top = format!("jvm_range_top{}", cycle.header);
        let done = format!("jvm_range_done{}", cycle.header);
        // Both the comparison and the private cursor update use two longs.
        self.reader
            .expect(self.stack_limit >= 4, "instruction stack exceeds max_stack")?;
        self.code.extend([
            Label(top.clone()),
            Load(cursor),
            Push(range.end as f64),
            CompareJump(range.relation, done.clone()),
            Load(cursor),
        ]);
        self.push(Value::Number(Kind::Long, Some(range.term_bounds())))?;
        self.local((range.term, Kind::Long, true))?;
        self.branch_locals.remove(&cursor);
        self.branch_locals.remove(&term);
        self.reader.take(range.body_start - self.reader.offset)?;
        let body_exit = self.section(range.advance, None, None, None)?;
        self.reader.expect(
            body_exit == SectionExit::FallThrough,
            "range body must reach the cursor update",
        )?;
        self.require_empty_stack()?;
        validate_legacy_backedge(&self.reader, &entry, &self.locals)?;
        self.reader.take(cycle.exit - self.reader.offset)?;
        self.locals = entry;
        // A final overshoot can exceed the portable range. It fits in a
        // native long and remains private to the loop.
        self.code.extend([
            Load(cursor),
            Push(range.step as f64),
            Arithmetic("add"),
            Store(cursor),
            Jump(top),
            Label(done),
        ]);
        self.branch_depth -= 1;
        Ok(())
    }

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

    // Lift a threaded tail inside the arm that actually reaches it.
    pub(super) fn lift_tail(&mut self, cycle: Loop, limit: usize) -> Result<bool> {
        let Some(index) = cycle.tail else {
            return Ok(false);
        };
        let child = self.flow.tails[index];
        if self.reader.offset != child.header {
            return Ok(false);
        }
        self.lift_cycle(child, limit, true)?;
        Ok(true)
    }

    pub(super) fn lift_loop(&mut self, cycle: Loop, limit: usize) -> Result<()> {
        self.lift_cycle(cycle, limit, false)
    }

    fn lift_cycle(&mut self, cycle: Loop, limit: usize, threaded: bool) -> Result<()> {
        use Instruction::{CompareJump, Jump, Label, Load, Push, Store};
        let Loop {
            header,
            condition,
            backedge,
            exit,
            tail,
        } = cycle;
        let post_tested = condition == backedge;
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
        let range = (frame.is_none() && !post_tested)
            .then(|| self.range_controls(cycle))
            .flatten();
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
        if let Some(range) = range {
            return self.lift_range(range, cycle, entry);
        }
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
        let condition_exit = self.section(condition, None, Some(cycle), None)?;
        self.reader.expect(
            condition_exit == SectionExit::FallThrough,
            "loop must reach its condition",
        )?;
        self.validate_frame()?;
        let opcode = self.reader.u1()?;
        if post_tested || threaded {
            // The scan matched the branch to the current or enclosing header.
            self.reader.take(2)?;
        } else if frame.is_some() {
            self.forward_target(condition, exit, None, None)?;
        } else {
            self.reader.take(2)?;
        }
        let relation = self.branch_condition(opcode)?;
        self.require_empty_stack()?;
        if post_tested {
            // On fallthrough clear the next-entry guard. On the backedge it stays set.
            self.code.extend([
                CompareJump(relation, again.clone()),
                Push(0.0),
                Store(guard),
                Jump(stop.clone()),
                Label(again),
                Label(stop),
            ]);
        } else {
            self.code.push(CompareJump(relation, stop.clone()));
            let body_exit = self.section(backedge, None, Some(cycle), None)?;
            self.reader.expect(
                body_exit == SectionExit::FallThrough,
                "loop body must reach the backedge",
            )?;
            if tail.is_none() {
                self.validate_frame()?;
                self.reader.take(3)?;
            }
            self.code.extend([
                Jump(again.clone()),
                Label(stop),
                Push(0.0),
                Store(guard),
                Label(again),
            ]);
        }
        self.require_empty_stack()?;
        if let Some(frame) = frame {
            self.validate_locals(&frame.locals)?;
        } else {
            validate_legacy_backedge(&self.reader, &entry, &self.locals)?;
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
        self.code.extend([Jump(top), Label(done)]);
        self.branch_depth -= 1;
        Ok(())
    }
}
