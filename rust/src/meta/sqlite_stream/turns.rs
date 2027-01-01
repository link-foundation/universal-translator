//! Verify a single interactive loop with optional automatic moves. Join
//! integer intervals at the back edge, then follow every path on empty input.
use super::{Node, Step};
use crate::meta::runtime_operations::is_random_bound;
use std::collections::BTreeMap;

const MAX: f64 = 9_007_199_254_740_991.0;
type State = BTreeMap<String, Interval>;

fn literal(node: &Node) -> Option<f64> {
    let n = node.number("value")?;
    (node.is("Number") && n.fract() == 0.0 && n.abs() <= MAX).then_some(n)
}

// A single isolated draw may also have a constant offset.
pub(super) fn draw(value: &Node) -> Option<()> {
    let (expr, offset) = if value.is("Binary") && value.str("operator")? == "add" {
        let left = value.node("left")?;
        let right = value.node("right")?;
        if let Some(n) = literal(left) {
            (right, n)
        } else {
            (left, literal(right)?)
        }
    } else {
        (value, 0.0)
    };
    let args = expr.nodes("arguments");
    (expr.is("RandomBelow")
        && args.len() == 1
        && is_random_bound(args[0])
        && offset <= MAX - (literal(args[0])? - 1.0))
        .then_some(())
}

#[derive(Clone, Copy, PartialEq)]
pub(super) struct Interval {
    low: f64,
    high: f64,
    size: usize,
}
impl Interval {
    fn new(low: f64, high: f64) -> Option<Self> {
        (low >= -MAX && high <= MAX && low <= high).then_some(Self { low, high, size: 0 })
    }
    fn union(self, b: Self) -> Option<Self> {
        (self.size == b.size).then_some(Self {
            low: self.low.min(b.low),
            high: self.high.max(b.high),
            size: self.size,
        })
    }
    fn position(self, size: usize, index: &Node, limit: Option<&Node>) -> Option<()> {
        let mut high = self.high;
        if let Some(test) = limit
            && matches!(test.str("operator"), Some("less" | "lessOrEqual"))
            && test.node("left") == Some(index)
        {
            high = high.min(
                literal(test.node("right")?)?
                    - if test.str("operator")? == "less" {
                        1.0
                    } else {
                        0.0
                    },
            );
        }
        (self.low >= 0.0 && high < size as f64).then_some(())
    }
}

pub(super) fn array(value: &Node) -> Option<Interval> {
    let items = value.nodes("elements");
    (1..=64).contains(&items.len()).then_some(())?;
    if items.iter().all(|v| {
        v.is("Text")
            && v.str("value")
                .is_some_and(|s| !s.contains(['\0', '\r', '\n', '\t']))
    }) {
        return Some(Interval {
            low: -1.0,
            high: 1.0,
            size: items.len(),
        });
    }
    let mut bounds = Interval {
        low: MAX,
        high: 0.0,
        size: items.len(),
    };
    for v in items {
        let n = literal(v)?;
        (n >= 0.0 && v.str("type") != Some("real")).then_some(())?;
        bounds.low = bounds.low.min(n);
        bounds.high = bounds.high.max(n);
    }
    Some(bounds)
}

fn evaluate(expr: &Node, state: &State, limit: Option<&Node>) -> Option<Interval> {
    let value = |key| evaluate(expr.node(key)?, state, None);
    match expr.kind.as_str() {
        "Number" => {
            let n = literal(expr)?;
            Interval::new(n, n)
        }
        "Name" => state.get(expr.str("name")?).copied(),
        "RandomBelow" => Interval::new(0.0, literal(expr.nodes("arguments").first()?)? - 1.0),
        "ArrayLiteral" => array(expr),
        "Index" => {
            let array = value("array")?;
            value("index")?.position(array.size, expr.node("index")?, limit)?;
            Interval::new(array.low, array.high)
        }
        "IndexAssignment" => {
            let array = state.get(expr.str("name")?)?;
            value("index")?.position(array.size, expr.node("index")?, limit)?;
            let item = evaluate(expr.node("value")?, state, limit)?;
            array.union(Interval {
                size: array.size,
                ..item
            })
        }
        "Interpolation" => {
            for item in expr.nodes("parts") {
                evaluate(item, state, None)?;
            }
            Interval::new(-1.0, 1.0)
        }
        "ReadLine" | "Text" => Interval::new(-1.0, 1.0),
        "Binary" => {
            let a = value("left")?;
            let b = value("right")?;
            match expr.str("operator")? {
                "add" => Interval::new(a.low + b.low, a.high + b.high),
                "subtract" => Interval::new(a.low - b.high, a.high - b.low),
                _ => None,
            }
        }
        _ => None,
    }
}

#[derive(PartialEq)]
enum Choice {
    Yes,
    No,
    Both,
}
fn branch(test: &Node, state: &State, eof: bool) -> Option<Choice> {
    use Choice::{Both, No, Yes};
    let left = test.node("left")?;
    let right = test.node("right")?;
    let op = test.str("operator")?;
    if matches!(op, "and" | "or") {
        return Some(
            match (branch(left, state, eof)?, branch(right, state, eof)?) {
                (Yes, Yes) => Yes,
                (Yes, _) | (_, Yes) if op == "or" => Yes,
                (No, _) | (_, No) if op == "and" => No,
                (No, No) => No,
                _ => Both,
            },
        );
    }
    let n = literal(right)?;
    if left.is("TextCompare") {
        let args = left.nodes("arguments");
        let [line, text] = args.as_slice() else {
            return None;
        };
        (line.is("Name") && text.is("Text") && n == 0.0 && matches!(op, "equal" | "notEqual"))
            .then_some(())?;
        if eof && state.get(line.str("name")?)?.low == 0.0 {
            return Some(if text.str("value")?.is_empty() == (op == "equal") {
                Yes
            } else {
                No
            });
        }
        return Some(Both);
    }
    let Interval { low, high, .. } = evaluate(left, state, None)?;
    Some(match op {
        "less" if high < n => Yes,
        "less" if low >= n => No,
        "lessOrEqual" if high <= n => Yes,
        "lessOrEqual" if low > n => No,
        "equal" if low == n && high == n => Yes,
        "equal" if n < low || n > high => No,
        "equal" | "lessOrEqual" | "less" => Both,
        _ => return None,
    })
}

fn narrow(test: &Node, state: &mut State, yes: bool) -> Option<()> {
    let left = test.node("left")?;
    if test.str("operator")? == "equal" && left.is("Name") {
        let n = literal(test.node("right")?)?;
        let v = state.get_mut(left.str("name")?)?;
        if yes {
            *v = Interval::new(n, n)?;
        } else if v.low == n {
            v.low += 1.0;
        } else if v.high == n {
            v.high -= 1.0;
        }
    }
    Some(())
}

fn run(steps: &[Step], seed: &State, budget: &mut usize, eof: bool) -> Option<Vec<State>> {
    let start = steps.last()?.next;
    let mut pending = vec![(start, seed.clone())];
    let mut results = Vec::new();
    while let Some((mut i, mut state)) = pending.pop() {
        let mut limit = None;
        while let Some(step) = steps.get(i) {
            *budget = budget.checked_sub(1)?;
            if let Some(guard) = &step.guard {
                let choice = branch(guard, &state, eof)?;
                if choice != Choice::Yes {
                    let mut no = state.clone();
                    narrow(guard, &mut no, false)?;
                    pending.push((step.next, no));
                }
                if choice == Choice::No {
                    break;
                }
                narrow(guard, &mut state, true)?;
                limit = Some(guard);
                i += 1;
                continue;
            }
            if let Some(v) = &step.value {
                let result = if eof && v.is("ReadLine") {
                    Interval::new(0.0, 0.0)?
                } else {
                    evaluate(v, &state, limit)?
                };
                if let Some(key) = &step.key {
                    state.insert(key.clone(), result);
                }
            }
            if step.next == start {
                results.push(state);
                break;
            }
            limit = None;
            i = step.next;
        }
    }
    Some(results)
}

pub(super) fn check(steps: &[Step]) -> Option<()> {
    let last = steps.last()?;
    let start = last.next;
    (last.key.is_none() && steps.get(start)?.guard.is_some() && steps[start].next == steps.len())
        .then_some(())?;
    let mut seed = State::new();
    for (i, step) in steps.iter().enumerate() {
        if i < start {
            (step.guard.is_none() && step.next == i + 1).then_some(())?;
            let v = evaluate(step.value.as_ref()?, &seed, None)?;
            if let Some(key) = &step.key {
                seed.insert(key.clone(), v);
            }
        } else if i + 1 < steps.len() {
            (step.next > start).then_some(())?;
        }
    }
    let mut budget = 8192;
    loop {
        let mut changed = false;
        for state in run(steps, &seed, &mut budget, false)? {
            for (key, old) in &mut seed {
                let merged = old.union(*state.get(key)?)?;
                changed |= *old != merged;
                *old = merged;
            }
        }
        if !changed {
            break;
        }
    }
    let mut pending = vec![(seed, 0)];
    while let Some((state, n)) = pending.pop() {
        (n <= 3).then_some(())?;
        for next in run(steps, &state, &mut budget, true)? {
            pending.push((next, n + 1));
        }
    }
    Some(())
}

// Follow only the EOF path. No branch may skip the read, and only the
// final writes reaching the back edge can prove that the guard is false.
pub(super) fn interactive_scan(guard: &Node, steps: &[Step], start: usize) -> Option<()> {
    let mut line = None;
    let mut writes = BTreeMap::new();
    let mut i = start + 1;
    while let Some(step) = steps.get(i) {
        if step.next <= i {
            return None;
        }
        if let Some(test) = &step.guard {
            i = if super::eof_condition(test, line?)? {
                i + 1
            } else {
                step.next
            };
            continue;
        }
        if let Some(key) = step.key.as_deref() {
            if let Some(input) = line {
                if key == input {
                    return None;
                }
                writes.insert(key, i);
            } else if step.value.as_ref()?.is("ReadLine") {
                line = Some(key);
            }
        }
        i = step.next;
    }
    line?;
    super::exits_on_eof(guard, &writes, steps, start)
}
