use std::collections::HashMap;

use super::lowering::{Instruction, Procedure};
use super::stepped_range::literal_range_bound;
use crate::meta::{Node, number, walk};

pub(super) fn safe_range(start: &Node, end: &Node, step: &Node) -> bool {
    literal_range_bound(start, end, step, 0).is_some()
}

pub(super) fn slot_mentions(tree: &Node) -> HashMap<String, usize> {
    let mut counts = HashMap::new();
    walk(tree, |node| {
        for binding in [node.str("name"), node.str("variable")]
            .into_iter()
            .flatten()
        {
            *counts.entry(binding.to_owned()).or_default() += 1;
        }
    });
    counts
}

pub(super) struct SlotSpan {
    pub first: usize,
    pub last: usize,
    pub count: usize,
    pub writes: usize,
}

pub(super) fn slot_spans(code: &[Instruction]) -> HashMap<usize, SlotSpan> {
    let mut spans = HashMap::new();
    for (index, instruction) in code.iter().enumerate() {
        if let Instruction::Load(slot) | Instruction::Store(slot) = instruction {
            let span = spans.entry(*slot).or_insert(SlotSpan {
                first: index,
                last: index,
                count: 0,
                writes: 0,
            });
            span.last = index;
            span.count += 1;
            if matches!(instruction, Instruction::Store(_)) {
                span.writes += 1;
            }
        }
    }
    spans
}

pub(super) struct MachineRange<'a> {
    pub cursor: usize,
    pub variable: usize,
    pub start: Node,
    pub end: Node,
    pub step: Option<Node>,
    pub body_start: usize,
    pub body_end: usize,
    pub restart: Option<&'a str>,
}

/// Recognize a local range with a private cursor or a labeled unit update.
pub(super) fn read_machine_range<'a>(
    item: &'a Procedure,
    spans: &HashMap<usize, SlotSpan>,
    index: usize,
    guard_end: usize,
    exit: usize,
) -> Option<MachineRange<'a>> {
    use Instruction::{Arithmetic, CompareJump, Jump, Label, Load, Push, Store};
    // A range has a single comparison. A compound guard belongs to a while loop.
    if guard_end != index + 4 || exit < index + 9 {
        return None;
    }
    let [
        Push(start),
        Store(cursor),
        Label(top),
        Load(tested),
        Push(end),
        CompareJump(relation, target),
    ] = item.code.get(index.checked_sub(2)?..index + 4)?
    else {
        return None;
    };
    let [
        Load(advanced),
        Push(step),
        Arithmetic("add"),
        Store(stored),
        _,
        Label(destination),
    ] = item.code.get(exit - 5..=exit)?
    else {
        return None;
    };
    let (body_end, restart) = match &item.code[exit - 6] {
        Label(label) => (exit - 6, Some(label.as_str())),
        _ => (exit - 5, None),
    };
    let direction = if *step > 0.0 {
        "greaterOrEqual"
    } else {
        "lessOrEqual"
    };
    let (start, end, step) = (number(*start), number(*end), number(*step));
    if [tested, advanced, stored]
        .into_iter()
        .any(|slot| slot != cursor)
        || *cursor < item.parameter_count
        || target != destination
        || *relation != direction
        || !safe_range(&start, &end, &step)
    {
        return None;
    }
    let cursor_span = spans.get(cursor)?;
    let (variable, step, body_start) = if index + 6 <= body_end
        && let [Load(copied), Store(variable)] = &item.code[index + 4..index + 6]
        && copied == cursor
        // At unit stride distinguish a private cursor allocated after
        // the term from a normal counter copied into a later local.
        && (!step.is_number(1.0) || variable < cursor)
        && cursor_span.count == 5
        && *variable >= item.parameter_count
        && spans
            .get(variable)
            .is_some_and(|term| term.first == index + 5 && term.last < body_end)
    {
        (*variable, Some(step), index + 6)
    } else if restart.is_some()
        && step.is_number(1.0)
        && index + 4 <= body_end
        && cursor_span.first == index - 1
        && cursor_span.last == exit - 2
        && cursor_span.writes == 2
        && !item.code[index + 4..body_end]
            .iter()
            .any(|instruction| matches!(instruction, Jump(target) if target == top))
    {
        (*cursor, None, index + 4)
    } else {
        return None;
    };
    Some(MachineRange {
        cursor: *cursor,
        variable,
        start,
        end,
        step,
        body_start,
        body_end,
        restart,
    })
}
