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
    first: usize,
    last: usize,
    count: usize,
}

pub(super) fn slot_spans(code: &[Instruction]) -> HashMap<usize, SlotSpan> {
    let mut spans = HashMap::new();
    for (index, instruction) in code.iter().enumerate() {
        if let Instruction::Load(slot) | Instruction::Store(slot) = instruction {
            let span = spans.entry(*slot).or_insert(SlotSpan {
                first: index,
                last: index,
                count: 0,
            });
            span.last = index;
            span.count += 1;
        }
    }
    spans
}

pub(super) struct MachineRange {
    pub cursor: usize,
    pub variable: usize,
    pub start: Node,
    pub end: Node,
    pub step: Node,
}

/// Recognize a private cursor and a term slot used only within the body.
pub(super) fn read_machine_range(
    item: &Procedure,
    spans: &HashMap<usize, SlotSpan>,
    index: usize,
    exit: usize,
) -> Option<MachineRange> {
    use Instruction::{Arithmetic, CompareJump, Label, Load, Push, Store};
    if exit < index + 11 {
        return None;
    }
    let [
        Push(start),
        Store(cursor),
        Label(_),
        Load(tested),
        Push(end),
        CompareJump(relation, target),
        Load(copied),
        Store(variable),
    ] = item.code.get(index.checked_sub(2)?..index + 6)?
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
    let term = spans.get(variable)?;
    let direction = if *step > 0.0 {
        "greaterOrEqual"
    } else {
        "lessOrEqual"
    };
    let (start, end, step) = (number(*start), number(*end), number(*step));
    ([tested, copied, advanced, stored]
        .into_iter()
        .all(|slot| slot == cursor)
        && *cursor >= item.parameter_count
        && spans.get(cursor)?.count == 5
        && *variable >= item.parameter_count
        && term.first == index + 5
        && term.last < exit - 5
        && target == destination
        && *relation == direction
        && safe_range(&start, &end, &step))
    .then_some(MachineRange {
        cursor: *cursor,
        variable: *variable,
        start,
        end,
        step,
    })
}
