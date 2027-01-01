//! Validate a typed stream query. Each recursive row advances one statement.
//! A scalar subquery reads one line and stops at the helper's first return.
mod turns;
use super::{
    Node, binary, name, number,
    sql_values::writes_unescaped,
    sqlite_flow::{FLOW_LIMIT, Flow, Step},
};
use std::collections::{BTreeMap, BTreeSet};

pub(crate) const OPERATORS: &[(&str, &str)] = &[
    ("and", "AND"),
    ("or", "OR"),
    ("add", "+"),
    ("subtract", "-"),
    ("multiply", "*"),
    ("remainder", "%"),
    ("equal", "="),
    ("notEqual", "<>"),
    ("less", "<"),
    ("greater", ">"),
    ("lessOrEqual", "<="),
    ("greaterOrEqual", ">="),
];
pub(crate) const DIVISIONS: &[(&str, &str)] = &[
    ("divide", "ut_integer_divide"),
    ("floorDivide", "ut_floor_divide"),
];
pub(crate) const OPERATIONS: &[(&str, &str, &str, &[&str])] = &[
    ("IsFile", "ut_is_file", "boolean", &["text"]),
    ("IsDirectory", "ut_is_directory", "boolean", &["text"]),
    ("IsSymlink", "ut_is_symlink", "boolean", &["text"]),
    ("RealPath", "ut_real_path", "text", &["text"]),
    ("FileSize", "ut_file_size", "integer", &["text"]),
    (
        "TryTruncateFile",
        "ut_try_truncate_file",
        "boolean",
        &["text", "integer"],
    ),
    (
        "ListDirectory",
        "ut_list_directory",
        "array<text>",
        &["text"],
    ),
    (
        "ReadFileLines",
        "ut_read_file_lines",
        "array<text>",
        &["text"],
    ),
    ("ReadFile", "ut_read_file", "text", &["text"]),
    ("WriteFile", "ut_write_file", "nothing", &["text", "text"]),
    ("AppendFile", "ut_append_file", "nothing", &["text", "text"]),
    ("MakeDirectory", "ut_make_directory", "nothing", &["text"]),
    ("RemoveFile", "ut_remove_file", "nothing", &["text"]),
    (
        "RemoveDirectory",
        "ut_remove_directory",
        "nothing",
        &["text"],
    ),
    ("RenamePath", "ut_rename_path", "nothing", &["text", "text"]),
    ("TextItem", "ut_scalar_at", "text", &["text", "integer"]),
    (
        "TextSlice",
        "ut_scalar_slice",
        "text",
        &["text", "integer", "integer"],
    ),
    ("TextLength", "ut_scalar_length", "integer", &["text"]),
    ("TextUtf16Length", "ut_utf16_length", "integer", &["text"]),
    ("TextCompare", "ut_compare", "integer", &["text", "text"]),
];

// Wider, shorter queries share the original limit on projected cells.
pub(crate) const STREAM_COLUMNS: usize = 24;

#[derive(Default, PartialEq)]
pub(crate) struct Query {
    pub(crate) flow: Flow,
    pub(crate) types: BTreeMap<String, String>,
    pub(crate) correlated: bool,
    pub(crate) literal_arity: usize,
    pub(crate) input: Option<String>,
    pub(crate) signature: Option<(String, String)>,
}

pub(crate) struct Program {
    pub(crate) main: Query,
    pub(crate) helper: Option<Query>,
}

pub(crate) fn identifier(key: &str) -> bool {
    key.as_bytes().first().is_some_and(u8::is_ascii_lowercase)
        && key.split('_').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
        })
}

pub(crate) fn column_identifier(key: &str) -> bool {
    identifier(key) || key.strip_prefix("uteach__").is_some_and(identifier)
}

#[derive(Clone, Default)]
struct Scope {
    turns: bool,
    closed: bool,
    types: BTreeMap<String, String>,
    sizes: BTreeMap<String, f64>,
    ranges: BTreeMap<String, f64>,
    line_arrays: BTreeSet<String>,
    line_counts: BTreeMap<String, String>,
    highest: BTreeMap<String, f64>,
    array_bounds: BTreeMap<String, String>,
    nonnegative: BTreeSet<String>,
    guarded_lines: BTreeMap<String, BTreeSet<String>>,
}

impl Scope {
    fn check_index(&self, key: &str, index: &Node, depth: usize) -> Option<()> {
        if self.closed || self.turns {
            return (self.types.get(key)? == "array"
                && scalar(index, self, depth + 1)? == "integer")
                .then_some(());
        }
        let size = *self.sizes.get(key)?;
        if index.is("Name") {
            return (*self.ranges.get(index.str("name")?)? <= size).then_some(());
        }
        let n = index.number("value")?;
        (index.is("Number") && n.fract() == 0.0 && n >= 0.0 && n < size).then_some(())
    }
}

fn array_size(value: &Node) -> Option<f64> {
    let length = value.node("length")?;
    let n = length.number("value")?;
    (length.is("Number")
        && n.fract() == 0.0
        && (1.0..=64.0).contains(&n)
        && value.node("fill")?.is_number(0.0))
    .then_some(n)
}

pub(crate) fn effect(expr: &Node) -> bool {
    OPERATIONS
        .iter()
        .any(|(kind, _, ty, _)| *ty == "nothing" && expr.is(kind))
}

// An immediately preceding nonempty write to the same literal path
// guarantees a first and last line, even when the only byte is LF.
fn wrote_line(prior: &Node, read: &Node) -> Option<()> {
    let effect = prior.node("expression")?;
    if !prior.is("Evaluate") || !(effect.is("WriteFile") || effect.is("AppendFile")) {
        return None;
    }
    let [target, data]: [&Node; 2] = effect.nodes("arguments").try_into().ok()?;
    let [path]: [&Node; 1] = read.nodes("arguments").try_into().ok()?;
    let text = super::sql_values::text_value;
    if text(target)? != text(path)? {
        return None;
    }
    let nonempty = |part| text(part).is_some_and(|s| !s.is_empty());
    (nonempty(data) || (data.is("Interpolation") && data.nodes("parts").into_iter().any(nonempty)))
        .then_some(())
}

fn operation(expr: &Node, scope: &Scope, depth: usize) -> Option<&'static str> {
    let (_, _, ty, params) = OPERATIONS.iter().find(|(kind, ..)| expr.is(kind))?;
    let args = expr.nodes("arguments");
    (args.len() == params.len()
        && args
            .into_iter()
            .zip(*params)
            .all(|(value, expected)| scalar(value, scope, depth + 1) == Some(*expected)))
    .then_some(*ty)
}

fn scalar<'a>(expr: &Node, scope: &'a Scope, depth: usize) -> Option<&'a str> {
    // A mutating predicate must be the whole test, never a sibling operand.
    if depth > 32 || expr.is("ReadFile") || (depth > 0 && expr.is("TryTruncateFile")) {
        return None;
    }
    let recurse = |child| scalar(child, scope, depth + 1);
    match expr.kind.as_str() {
        "Name" => {
            let ty = scope.types.get(expr.str("name")?)?.as_str();
            matches!(ty, "text" | "integer").then_some(ty)
        }
        "Length" => {
            let array = expr.node("array")?;
            (array.is("Name") && scope.types.get(array.str("name")?)? == "array<text>")
                .then_some("integer")
        }
        "Index" => {
            let array = expr.node("array")?;
            array.is("Name").then_some(())?;
            let key = array.str("name")?;
            let index = expr.node("index")?;
            if scope.types.get(key)? == "array<text>" {
                if scope.turns
                    && ((index.is("Name") && scope.types.get(index.str("name")?)? == "integer")
                        || (depth == 0 && index.is("RandomBelow") && turns::draw(index).is_some()))
                {
                    return Some("text");
                }
                if index.is("Binary")
                    && index.str("operator")? == "subtract"
                    && index.node("left").is_some_and(|left| {
                        left.is("Length") && left.node("array").is_some_and(|a| a.is_name(key))
                    })
                    && index.node("right").is_some_and(|n| n.is_number(1.0))
                    && scope.highest.get(key).is_some_and(|n| *n >= 0.0)
                {
                    return Some("text");
                }
                if index.is("Name") {
                    let cursor = index.str("name")?;
                    return (scope
                        .array_bounds
                        .get(cursor)
                        .is_some_and(|array| array == key)
                        || scope
                            .guarded_lines
                            .get(cursor)
                            .is_some_and(|arrays| arrays.contains(key)))
                    .then_some("text");
                }
                let n = index.number("value")?;
                if scope.line_arrays.contains(key) && n > *scope.highest.get(key)? {
                    return None;
                }
                return (index.is("Number") && n.fract() == 0.0 && (0.0..64.0).contains(&n))
                    .then_some("text");
            }
            scope.check_index(key, index, depth)?;
            Some("integer")
        }
        "Text" => {
            let s = expr.str("value")?;
            (s.chars().take(65).count() <= 64 || !s.contains(['\0', '\r', '\n'])).then_some("text")
        }
        "Number" => {
            let n = expr.number("value")?;
            (n.abs() <= 9_007_199_254_740_991.0 && n.fract() == 0.0).then_some("integer")
        }
        "Interpolation" => {
            let parts = expr.nodes("parts");
            ((2..=32).contains(&parts.len())
                && parts
                    .into_iter()
                    .all(|p| matches!(recurse(p), Some("integer" | "text"))))
            .then_some("text")
        }
        "Unary" => (expr.str("operator")? == "not" && recurse(expr.node("operand")?)? == "boolean")
            .then_some("boolean"),
        "Binary" => {
            let op = expr.str("operator")?;
            if DIVISIONS.iter().any(|(key, _)| *key == op) {
                let rhs = expr.node("right")?;
                return ((scope.closed || (rhs.is("Number") && rhs.number("value")? > 0.0))
                    && recurse(expr.node("left")?)? == "integer"
                    && recurse(rhs)? == "integer")
                    .then_some("integer");
            }
            let operand = if matches!(op, "and" | "or") {
                "boolean"
            } else {
                "integer"
            };
            if op == "remainder"
                && !scope.closed
                && (!expr.node("right")?.is("Number") || expr.node("right")?.is_number(0.0))
            {
                return None;
            }
            if !OPERATORS.iter().any(|(key, _)| *key == op)
                || recurse(expr.node("left")?)? != operand
                || recurse(expr.node("right")?)? != operand
            {
                return None;
            }
            Some(
                if matches!(op, "add" | "subtract" | "multiply" | "remainder") {
                    "integer"
                } else {
                    "boolean"
                },
            )
        }
        _ => {
            let ty = operation(expr, scope, depth)?;
            matches!(ty, "integer" | "text" | "boolean").then_some(ty)
        }
    }
}

fn read(value: &Node) -> bool {
    (value.is("ReadLine") || value.is("ReadCharacter")) && value.nodes("arguments").is_empty()
}

fn eof_condition(expr: &Node, line: &str) -> Option<bool> {
    let left = expr.node("left")?;
    let right = expr.node("right")?;
    match expr.str("operator")? {
        "or" => Some(eof_condition(left, line)? || eof_condition(right, line)?),
        "equal" if left.is("TextCompare") && right.is_number(0.0) => {
            let args = left.nodes("arguments");
            let [input, text] = args.as_slice() else {
                return None;
            };
            (input.is_name(line) && text.is("Text")).then_some(text.str("value")?.is_empty())
        }
        _ => None,
    }
}

fn offset(expr: &Node, key: &str, op: &str) -> bool {
    expr.str("operator") == Some(op)
        && expr.node("left").is_some_and(|v| v.is_name(key))
        && expr.node("right").is_some_and(|v| v.is_number(1.0))
}

fn midpoint<'a>(step: &'a Step, first: &str, last: &str) -> Option<&'a str> {
    let key = step.key.as_deref()?;
    let value = step.value.as_ref()?;
    let half = value.node("right")?;
    let gap = half.node("left")?;
    (key != first
        && key != last
        && value.str("operator")? == "add"
        && value.node("left")?.is_name(first)
        && half.str("operator")? == "floorDivide"
        && half.node("right")?.is_number(2.0)
        && gap.str("operator")? == "subtract"
        && gap.node("left")?.is_name(last)
        && gap.node("right")?.is_name(first))
    .then_some(key)
}

// Keep both bounds inside the initial interval while the loop continues.
// Midpoint +/- 1 may cross a bound by one, which ends the loop.
fn bounded_range(steps: &[Step], start: usize, first: &str, last: &str) -> Option<()> {
    let prefix = &steps[..start];
    let initial = |key: &str| {
        let init = prefix.iter().rfind(|s| s.key.as_deref() == Some(key))?;
        init.value.as_ref()?.number("value")
    };
    let low = initial(first)?;
    let high = initial(last)?;
    if prefix.iter().any(|s| s.guard.is_some())
        || [low - 1.0, high + 1.0, high - low]
            .iter()
            .any(|n| n.abs() > 9_007_199_254_740_991.0)
    {
        return None;
    }
    let body = &steps[start + 1..];
    let mid = midpoint(body.first()?, first, last);
    for (index, step) in body.iter().enumerate() {
        let Some(key) = step.key.as_deref() else {
            continue;
        };
        let value = step.value.as_ref()?;
        if key == first {
            if !offset(value, last, "add") && !offset(value, mid?, "add") {
                return None;
            }
        } else if key == last {
            if !offset(value, mid?, "subtract") {
                return None;
            }
        } else if index != 0 && Some(key) == mid {
            return None;
        }
    }
    Some(())
}

fn exits_on_eof(
    guard: &Node,
    writes: &BTreeMap<&str, usize>,
    steps: &[Step],
    start: usize,
) -> Option<()> {
    let left = guard.node("left")?;
    let right = guard.node("right")?;
    let op = guard.str("operator")?;
    if op == "and" {
        return exits_on_eof(left, writes, steps, start)
            .or_else(|| exits_on_eof(right, writes, steps, start));
    }
    let key = left.str("name")?;
    let index = *writes.get(key)?;
    let value = steps[index].value.as_ref()?;
    if !left.is("Name") {
        return None;
    }
    match op {
        "equal" if right.is("Number") && value.is("Number") => {
            (value.number("value")? != right.number("value")?).then_some(())
        }
        "lessOrEqual" if right.is("Name") => {
            let last = right.str("name")?;
            if key == last
                || !offset(value, last, "add")
                || writes.get(last).is_some_and(|i| *i > index)
            {
                return None;
            }
            bounded_range(steps, start, key, last)
        }
        _ => None,
    }
}

struct CursorLimit {
    key: String,
    base: Option<String>,
}

// A saved length is stable if no assignment changes it. An inline
// length needs the same guarantee for the text being measured.
fn scalar_bound(expr: &Node, steps: &[Step], assigned: &BTreeSet<String>) -> Option<()> {
    if expr.is("Name") {
        let key = expr.str("name")?;
        let init = steps.iter().find(|s| s.key.as_deref() == Some(key))?;
        return (!assigned.contains(key) && init.value.as_ref()?.is("TextLength")).then_some(());
    }
    let text = *expr.nodes("arguments").first()?;
    (expr.is("TextLength") && text.is("Name") && !assigned.contains(text.str("name")?))
        .then_some(())
}

// Count terminal writes to exclude resets elsewhere in the loop. The
// stream builder has already checked the nesting limit of every arm.
fn branch_stride(block: &Node, key: &str, end: &Node) -> Option<usize> {
    let items = block.nodes("statements");
    let (last, rest) = items.split_last()?;
    if last.is("Assignment") && last.str("name")? != key && last.node("value")?.is_name(key) {
        return stride_writes(rest.last()?, key, end);
    }
    stride_writes(last, key, end)
}

fn stride_writes(last: &Node, key: &str, end: &Node) -> Option<usize> {
    if last.is("If") {
        let yes = branch_stride(last.node("then")?, key, end)?;
        let arm = last.node("otherwise")?;
        let no = if arm.is("If") {
            stride_writes(arm, key, end)?
        } else {
            branch_stride(arm, key, end)?
        };
        return Some(yes + no);
    }
    if !last.is("Assignment") || last.str("name")? != key {
        return None;
    }
    let value = last.node("value")?;
    if end.is("Name") && value.is_name(end.str("name")?) {
        return Some(1);
    }
    let by = value.node("right")?;
    (value.str("operator")? == "add"
        && value.node("left")?.is_name(key)
        && by.is("Number")
        && (1.0..=4096.0).contains(&by.number("value")?))
    .then_some(1)
}

// A saved length in any conjunct bounds a forward scan, including
// scans that resume at a previous position on the same row.
fn bounds_cursor(
    guard: &Node,
    key: &str,
    steps: &[Step],
    assigned: &BTreeSet<String>,
) -> Option<()> {
    let left = guard.node("left")?;
    let right = guard.node("right")?;
    match guard.str("operator")? {
        "and" => {
            return bounds_cursor(left, key, steps, assigned)
                .or_else(|| bounds_cursor(right, key, steps, assigned));
        }
        "less" | "lessOrEqual" if right.is("Name") => scalar_bound(right, steps, assigned)?,
        _ => return None,
    }
    if left.is_name(key) {
        return Some(());
    }
    (left.str("operator")? == "add" && left.node("left")?.is_name(key)).then_some(())?;
    let width = left.node("right")?;
    if width.is("Name") {
        return scalar_bound(width, steps, assigned);
    }
    (width.is("Number") && (1.0..=4096.0).contains(&width.number("value")?)).then_some(())
}

fn row_scan(
    item: &Node,
    steps: &[Step],
    start: usize,
    assigned: &BTreeSet<String>,
) -> Option<String> {
    let last = *item.node("body")?.nodes("statements").last()?;
    let key = last.str("name")?;
    (last.is("Assignment")
        && offset(last.node("value")?, key, "add")
        && steps[..start]
            .iter()
            .any(|s| s.value.as_ref().is_some_and(|v| v.is("ReadFileLines"))))
    .then_some(())?;
    bounds_cursor(item.node("condition")?, key, steps, assigned)?;
    Some(key.to_owned())
}

// Check the entire query for resets, including enclosing loop back edges.
fn check_cursor(key: &str, steps: &[Step], allow_copy: bool) -> Option<()> {
    let mut writes = steps
        .iter()
        .filter(|s| s.key.as_deref() == Some(key))
        .peekable();
    let initial = writes.next()?.value.as_ref()?;
    writes.peek()?;
    writes
        .all(|s| s.value.as_ref().is_some_and(|v| offset(v, key, "add")))
        .then_some(())?;
    if allow_copy && initial.is("Name") {
        return check_cursor(initial.str("name")?, steps, false);
    }
    initial.is_number(0.0).then_some(())
}

fn stride_scan(
    item: &Node,
    steps: &[Step],
    start: usize,
    assigned: &BTreeSet<String>,
) -> Option<()> {
    let condition = item.node("condition")?;
    let guard = if condition.str("operator") == Some("and") {
        condition.node("left")?
    } else {
        condition
    };
    let left = guard.node("left")?;
    let right = guard.node("right")?;
    // A positive lookahead still bounds the cursor by the saved length.
    let window = guard.str("operator")? == "lessOrEqual" && left.str("operator") == Some("add");
    let left = if window {
        let by = left.node("right")?;
        (by.is("Number") && (1.0..=4096.0).contains(&by.number("value")?)).then_some(())?;
        left.node("left")?
    } else {
        left
    };
    let key = left.str("name")?;
    if !left.is("Name")
        || !steps.iter().any(|s| {
            s.value
                .as_ref()
                .is_some_and(|v| v.is("ReadFileLines") || v.is("ReadFile"))
        })
    {
        return None;
    }
    let mut writes = steps
        .iter()
        .enumerate()
        .filter(|(_, s)| s.key.as_deref() == Some(key));
    let (first, init) = writes.next()?;
    let initial = init.value.as_ref()?;
    let body = item.node("body")?.nodes("statements");
    let last = *body.last()?;
    if first + 1 != start {
        return None;
    }
    match guard.str("operator")? {
        "greaterOrEqual" => {
            // Snapshot the last scalar position (-1 for empty text).
            return (initial.str("operator")? == "subtract"
                && initial.node("left")?.is("TextLength")
                && initial.node("right")?.is_number(1.0)
                && right.is_number(0.0)
                && last.is("Assignment")
                && last.str("name")? == key
                && offset(last.node("value")?, key, "subtract")
                && writes.count() == 1)
                .then_some(());
        }
        "less" => scalar_bound(right, steps, assigned)?,
        "lessOrEqual" if window => scalar_bound(right, steps, assigned)?,
        _ => return None,
    }
    let count = stride_writes(last, key, right)?;
    ((initial.is_number(0.0) || initial.is_number(1.0)) && writes.count() == count).then_some(())
}

// A descending scan can consume empty lines or move a scalar cursor
// before indexing. The only write must run on every back edge.
fn countdown(guard: &Node, body: &[&Node], steps: &[Step], start: usize) -> Option<()> {
    let bound = if guard.str("operator")? == "and" {
        guard.node("left")?
    } else {
        guard
    };
    let left = bound.node("left")?;
    let key = left.str("name")?;
    let decrement = |step: &Node| {
        step.is("Assignment")
            && step.str("name") == Some(key)
            && step
                .node("value")
                .is_some_and(|v| offset(v, key, "subtract"))
    };
    (bound.str("operator")? == "greater"
        && left.is("Name")
        && bound.node("right")?.is_number(0.0)
        && (decrement(body.first()?) || decrement(body.last()?))
        && steps
            .get(start + 1..)?
            .iter()
            .filter(|step| step.key.as_deref() == Some(key))
            .count()
            == 1)
        .then_some(())
}

// Each pass must consume another input or advance the bounded cursor.
fn scan(
    item: &Node,
    scope: &Scope,
    steps: &[Step],
    start: usize,
    limits: &mut Vec<CursorLimit>,
) -> Option<()> {
    let guard = item.node("condition")?;
    let body = item.node("body")?.nodes("statements");
    if guard.str("operator")? == "notEqual" && guard.node("left")?.is("TextCompare") {
        let args = guard.node("left")?.nodes("arguments");
        let [line, stop] = args.as_slice() else {
            return None;
        };
        let last = body.last()?;
        return (line.is_name(last.str("name")?)
            && stop.is("Text")
            && stop.str("value")?.is_empty()
            && guard.node("right")?.is_number(0.0)
            && last.is("Assignment")
            && read(last.node("value")?))
        .then_some(());
    }
    if countdown(guard, &body, steps, start).is_some()
        || turns::interactive_scan(guard, steps, start).is_some()
    {
        return Some(());
    }
    let bound = if guard.str("operator") == Some("and") {
        guard.node("left")?
    } else {
        guard
    };
    let [step] = body.as_slice() else { return None };
    let key = step.str("name")?;
    let value = step.node("value")?;
    let limit = bound.node("right")?;
    (bound.is("Binary")
        && bound.str("operator")? == "less"
        && step.is("Assignment")
        && value.is("Binary")
        && offset(value, key, "add")
        && scope.types.contains_key(key))
    .then_some(())?;
    let left = bound.node("left")?;
    if limit.is("Number") {
        return (limit.number("value")? <= 4096.0 && left.is_name(key)).then_some(());
    }
    limit.is("Name").then_some(())?;
    let base = if left.is_name(key) {
        None
    } else {
        let first = left.node("left")?;
        (left.is("Binary")
            && left.str("operator")? == "add"
            && first.is("Name")
            && !first.is_name(key)
            && left.node("right")?.is_name(key))
        .then_some(())?;
        Some(first.str("name")?.to_owned())
    };
    limits.push(CursorLimit {
        key: limit.str("name")?.to_owned(),
        base,
    });
    Some(())
}

// Only a midpoint inside a shrinking interval can index a file line.
// The initial high bound is the immutable count (exclusive) or count - 1.
struct FileSearch<'a> {
    low: &'a str,
    high: &'a str,
    mid: &'a str,
    count: &'a str,
    array: String,
    closed: bool,
}

impl<'a> FileSearch<'a> {
    fn read(items: &[&'a Node], i: usize, scope: &Scope) -> Option<Self> {
        let item = items[i];
        if i < 2 || !item.is("While") {
            return None;
        }
        let first = items[i - 2];
        let last = items[i - 1];
        let guard = item.node("condition")?;
        let closed = match guard.str("operator")? {
            "less" => false,
            "lessOrEqual" => true,
            _ => return None,
        };
        let low = first.str("name")?;
        let high = last.str("name")?;
        if !first.is("Declaration")
            || !last.is("Declaration")
            || !first.node("value")?.is_number(0.0)
            || !guard.node("left")?.is_name(low)
            || !guard.node("right")?.is_name(high)
        {
            return None;
        }
        let value = last.node("value")?;
        let limit = if closed { value.node("left")? } else { value };
        let count = limit.str("name")?;
        if !limit.is("Name") || (closed && !offset(value, count, "subtract")) {
            return None;
        }
        let array = scope.line_counts.get(count)?.clone();
        let body = item.node("body")?.nodes("statements");
        let (&middle, rest) = body.split_first()?;
        let half = middle.node("value")?;
        let sum = half.node("left")?;
        if !middle.is("Declaration")
            || !matches!(half.str("operator")?, "divide" | "floorDivide")
            || !half.node("right")?.is_number(2.0)
            || sum.str("operator")? != "add"
            || !sum.node("left")?.is_name(low)
            || !sum.node("right")?.is_name(high)
        {
            return None;
        }
        let search = Self {
            low,
            high,
            mid: middle.str("name")?,
            count,
            array,
            closed,
        };
        search.narrows(rest, 0)?;
        Some(search)
    }

    fn narrows(&self, items: &[&Node], depth: usize) -> Option<()> {
        let (last, rest) = items.split_last()?;
        if depth > 16 {
            return None;
        }
        for item in rest {
            let mut changed = false;
            super::walk(item, |node| {
                changed |= node.is("Assignment")
                    && node
                        .str("name")
                        .is_some_and(|key| [self.low, self.high, self.mid].contains(&key));
            });
            if changed {
                return None;
            }
        }
        if last.is("If") {
            self.narrows(&last.node("then")?.nodes("statements"), depth + 1)?;
            let arm = last.node("otherwise")?;
            return if arm.is("If") {
                self.narrows(&[arm], depth + 1)
            } else {
                self.narrows(&arm.nodes("statements"), depth + 1)
            };
        }
        let value = last.node("value")?;
        let shrinks = match last.str("name")? {
            key if key == self.low => offset(value, self.mid, "add") || value.is_name(self.count),
            key if key == self.high && self.closed => offset(value, self.mid, "subtract"),
            key if key == self.high => value.is_name(self.mid),
            _ => false,
        };
        (last.is("Assignment") && shrinks).then_some(())
    }

    // The insertion point may be one past the last line. Only allow it
    // in the guarded test immediately following the search.
    fn probe(&self, guard: &Node, scope: &Scope) -> Option<Scope> {
        let bound = guard.node("left")?;
        if guard.str("operator")? != "and"
            || bound.str("operator")? != "less"
            || !bound.node("left")?.is_name(self.low)
            || !bound.node("right")?.is_name(self.count)
        {
            return None;
        }
        let mut checked = scope.clone();
        checked
            .array_bounds
            .insert(self.low.to_owned(), self.array.clone());
        Some(checked)
    }
}

#[derive(Default)]
struct Builder<'a> {
    query: Query,
    helper: Option<&'a mut Query>,
    counters: BTreeSet<String>,
    cursors: BTreeSet<String>,
    limits: Vec<CursorLimit>,
    assigned: BTreeSet<String>,
    reads: bool,
    calls: bool,
    closed: bool,
}

impl Builder<'_> {
    fn check_scans(&self) -> Option<()> {
        let steps = &self.query.flow.steps;
        (steps.len() * self.query.types.len() <= 16 * FLOW_LIMIT).then_some(())?;
        for key in &self.cursors {
            check_cursor(key, steps, true)?;
        }
        Some(())
    }

    fn declare(&mut self, scope: &mut Scope, key: &str, ty: &str) -> Option<()> {
        if !column_identifier(key)
            || self.query.types.len() >= STREAM_COLUMNS
            || self
                .query
                .types
                .insert(key.to_owned(), ty.to_owned())
                .is_some()
        {
            return None;
        }
        self.query.flow.names.push(key.to_owned());
        scope.types.insert(key.to_owned(), ty.to_owned());
        Some(())
    }
    fn add(&mut self, mut step: Step) -> Option<()> {
        let steps = &mut self.query.flow.steps;
        if steps.len() >= FLOW_LIMIT {
            return None;
        }
        if step.next == 0 {
            step.next = steps.len() + 1;
        }
        steps.push(step);
        Some(())
    }
    fn control(
        &mut self,
        item: &Node,
        mut scope: Scope,
        depth: usize,
        search: Option<&FileSearch<'_>>,
        prior: Option<&FileSearch<'_>>,
    ) -> Option<()> {
        let counted = item.is("CountingLoop");
        let guard = if counted {
            let key = item.str("variable")?;
            let start = item.node("start")?;
            let end = item.node("end")?;
            if item.node("step").is_some()
                || scalar(start, &scope, 0)? != "integer"
                || scalar(end, &scope, 0)? != "integer"
            {
                return None;
            }
            self.declare(&mut scope, key, "integer")?;
            self.counters.insert(key.to_owned());
            if start.is("Number") && start.number("value")? >= 0.0 {
                scope.nonnegative.insert(key.to_owned());
                if end.is("Number") {
                    scope.ranges.insert(key.to_owned(), end.number("value")?);
                } else if end.is("Length") {
                    let array = end.node("array")?.str("name")?;
                    scope.array_bounds.insert(key.to_owned(), array.to_owned());
                } else if end.is("Name")
                    && let Some(array) = scope.line_counts.get(end.str("name")?)
                {
                    scope.array_bounds.insert(key.to_owned(), array.clone());
                }
            }
            self.add(Step {
                key: Some(key.to_owned()),
                value: Some(start.clone()),
                ..Step::default()
            })?;
            binary("less", name(key), end.clone())
        } else {
            let guard = item.node("condition")?;
            if item.is("If")
                && guard.is("Binary")
                && guard.str("operator")? == "equal"
                && guard.node("left")?.is("Call")
            {
                let call = guard.node("left")?;
                if !call.nodes("arguments").first()?.is("Name")
                    || self.result(call, &scope, depth)? != "integer"
                    || scalar(guard.node("right")?, &scope, 0)? != "integer"
                {
                    return None;
                }
            } else {
                let checked = prior
                    .filter(|_| item.is("If"))
                    .and_then(|s| s.probe(guard, &scope));
                if scalar(guard, checked.as_ref().unwrap_or(&scope), 0)? != "boolean" {
                    return None;
                }
            }
            guard.clone()
        };
        let start = self.query.flow.steps.len();
        let mut body_scope = scope.clone();
        if let Some(s) = search {
            body_scope
                .array_bounds
                .insert(s.mid.to_owned(), s.array.clone());
        }
        // Only the true arm proves that the indexed line exists.
        if item.is("If")
            && guard.str("operator") == Some("less")
            && guard.node("left")?.is("Name")
            && let Some(key) = guard.node("left")?.str("name")
            && scope.nonnegative.contains(key)
            && guard.node("right")?.is("Length")
            && let Some(array) = guard.node("right")?.node("array")?.str("name")
            && scope.line_arrays.contains(array)
        {
            body_scope
                .guarded_lines
                .entry(key.to_owned())
                .or_default()
                .insert(array.to_owned());
        }
        if item.is("If")
            && guard.str("operator") == Some("greater")
            && guard.node("left")?.is("Length")
            && guard.node("right")?.is("Number")
        {
            let array = guard.node("left")?.node("array")?.str("name")?;
            body_scope
                .highest
                .insert(array.to_owned(), guard.node("right")?.number("value")?);
        }
        for step in super::sqlite_literal_calls::guard_steps(guard, self.closed && item.is("While"))
        {
            self.add(step)?;
        }
        let body_start = self.query.flow.steps.len();
        self.visit(
            item.node(if item.is("If") { "then" } else { "body" })?,
            body_scope,
            depth + 1,
        )?;
        if self.query.flow.steps.len() <= body_start {
            return None;
        }
        if let Some(arm) = item.node("otherwise") {
            if !item.is("If") || depth >= 16 {
                return None;
            }
            let jump = self.query.flow.steps.len();
            self.add(Step::default())?;
            self.query.flow.steps[start].next = jump + 1;
            if arm.is("If") {
                self.control(arm, scope, depth + 1, None, None)?;
            } else {
                self.visit(arm, scope, depth + 1)?;
            }
            let end = self.query.flow.steps.len();
            if end <= jump + 1 {
                return None;
            }
            self.query.flow.steps[jump].next = end;
            return Some(());
        }
        if item.is("While") {
            if !self.closed
                && !scope.turns
                && search.is_none()
                && stride_scan(item, &self.query.flow.steps, start, &self.assigned).is_none()
            {
                if let Some(key) = row_scan(item, &self.query.flow.steps, start, &self.assigned) {
                    self.cursors.insert(key);
                } else {
                    scan(
                        item,
                        &scope,
                        &self.query.flow.steps,
                        start,
                        &mut self.limits,
                    )?;
                }
            }
            self.add(Step::default())?;
            self.query.flow.steps.last_mut()?.next = start;
        }
        if counted {
            if self.closed {
                let writes: BTreeSet<_> = self.query.flow.steps[start + 1..]
                    .iter()
                    .filter_map(|s| s.key.as_deref())
                    .collect();
                let mut changed = false;
                super::walk(item.node("end")?, |n| {
                    changed |=
                        n.is("Name") && n.str("name").is_some_and(|key| writes.contains(key));
                });
                if changed {
                    return None;
                }
            }
            let key = item.str("variable")?;
            self.add(Step {
                next: start,
                key: Some(key.to_owned()),
                value: Some(binary("add", name(key), number(1.0))),
                ..Step::default()
            })?;
        }
        let end = self.query.flow.steps.len();
        for step in &mut self.query.flow.steps[start..body_start] {
            step.next = end;
        }
        Some(())
    }
    fn result(&mut self, value: &Node, scope: &Scope, depth: usize) -> Option<String> {
        if self.query.signature.is_none() && read(value) {
            self.reads = true;
            return Some("text".to_owned());
        }
        if self.query.signature.is_none() && value.is("Call") {
            // Prevent SQLite from reusing the first read across loop iterations.
            let helper = self.helper.as_deref_mut()?;
            let (key, ty) = helper.signature.as_ref()?;
            let args = value.nodes("arguments");
            if helper.literal_arity > 0 {
                // Never allow SQLite to cache a status across loop iterations.
                if depth != 0 || args.len() != helper.literal_arity || value.str("callee")? != key {
                    return None;
                }
                for (arg, name) in args.iter().zip(&helper.flow.names) {
                    match helper.types.get(name)?.as_str() {
                        "text"
                            if arg.is("Text")
                                && arg.str("value")? != "\t"
                                && !arg.str("value")?.contains(['\0', '\r', '\n']) => {}
                        "integer"
                            if arg.is("Number")
                                && arg.str("type") != Some("real")
                                && scalar(arg, scope, 0) == Some("integer") => {}
                        _ => return None,
                    }
                }
                self.calls = true;
                return Some(ty.clone());
            }
            let [arg] = args.as_slice() else { return None };
            // A direct nested read always seeds a line query.
            let input = if arg.is("ReadLine") && read(arg) {
                None
            } else if arg.is("Name") && scope.types.get(arg.str("name")?)? == "text" {
                Some(arg.str("name")?.to_owned())
            } else {
                return None;
            };
            if value.str("callee")? != key || (self.calls && helper.input != input) {
                return None;
            }
            helper.correlated |= depth != 0 && input.is_none();
            helper.input = input;
            self.calls = true;
            return Some(ty.clone());
        }
        Some(scalar(value, scope, 0)?.to_owned())
    }
    fn visit(&mut self, body: &Node, mut scope: Scope, depth: usize) -> Option<()> {
        if depth > 16 {
            return None;
        }
        let items = body.nodes("statements");
        let mut search = None;
        for (i, &item) in items.iter().enumerate() {
            let prior = search;
            search = FileSearch::read(&items, i, &scope);
            match item.kind.as_str() {
                "CountingLoop" | "If" | "While" => {
                    self.control(item, scope.clone(), depth, search.as_ref(), prior.as_ref())?
                }
                "IndexAssignment" => {
                    let key = item.str("name")?;
                    scope.check_index(key, item.node("index")?, 0)?;
                    if scalar(item.node("value")?, &scope, 0)? != "integer" {
                        return None;
                    }
                    self.add(Step {
                        key: Some(key.to_owned()),
                        value: Some(item.clone()),
                        ..Step::default()
                    })?;
                }
                "Assignment" | "Declaration" => {
                    let key = item.str("name")?;
                    let value = item.node("value")?;
                    let ty = if scope.turns && value.is("ArrayLiteral") && item.is("Declaration") {
                        turns::array(value)?;
                        if value.nodes("elements").first()?.is("Text") {
                            "array<text>"
                        } else {
                            "array"
                        }
                        .to_owned()
                    } else if scope.turns && turns::draw(value).is_some() {
                        "integer".to_owned()
                    } else if value.is("NewArray") && item.is("Declaration") {
                        let length = value.node("length")?;
                        if scope.closed && length.is("Name") {
                            (scope.types.get(length.str("name")?)? == "integer"
                                && value.node("fill")?.is_number(0.0))
                            .then_some(())?;
                        } else {
                            scope.sizes.insert(key.to_owned(), array_size(value)?);
                        }
                        "array".to_owned()
                    } else if matches!(
                        value.kind.as_str(),
                        "ProcessArguments" | "ListDirectory" | "ReadFileLines"
                    ) {
                        if self.query.signature.is_some()
                            && !(value.is("ReadFileLines")
                                && depth == 0
                                && self.query.literal_arity > 0
                                && value
                                    .nodes("arguments")
                                    .first()?
                                    .is_name(self.query.flow.names.first()?))
                        {
                            return None;
                        }
                        if value.is("ProcessArguments") {
                            if value.flag("includeProgram") != Some(false)
                                || !value.nodes("arguments").is_empty()
                            {
                                return None;
                            }
                            self.reads = true;
                        } else {
                            operation(value, &scope, 0)?;
                            if value.is("ReadFileLines") {
                                item.is("Declaration").then_some(())?;
                                scope.line_arrays.insert(key.to_owned());
                                if i > 0 && wrote_line(items[i - 1], value).is_some() {
                                    scope.highest.insert(key.to_owned(), 0.0);
                                }
                                self.reads = true;
                            }
                        }
                        "array<text>".to_owned()
                    } else if value.is("ReadFile") {
                        let args = value.nodes("arguments");
                        let [path] = args.as_slice() else { return None };
                        if depth != 0 {
                            return None;
                        }
                        if self.query.signature.is_some() {
                            if self.query.literal_arity == 0
                                || !path.is_name(self.query.flow.names.first()?)
                            {
                                return None;
                            }
                        } else if !path.is("Text")
                            || path.str("value")?.contains(['\t', '\n'])
                            || !writes_unescaped(path.str("value")?)
                        {
                            return None;
                        }
                        self.reads = true;
                        "text".to_owned()
                    } else {
                        self.result(value, &scope, depth)?
                    };
                    if ty == "boolean" || value.is_name(key) {
                        return None;
                    }
                    if item.is("Declaration") {
                        if item.str("type")? != ty {
                            return None;
                        }
                        // Keep block-local text views immutable, as in the scalar input planner.
                        if self.closed
                            && depth > 0
                            && ty == "text"
                            && matches!(value.kind.as_str(), "Name" | "TextSlice")
                            && self.assigned.contains(key)
                        {
                            return None;
                        }
                        self.declare(&mut scope, key, &ty)?;
                        if value.is("Length") && !self.assigned.contains(key) {
                            let array = value.node("array")?.str("name")?;
                            if scope.line_arrays.contains(array) {
                                scope.line_counts.insert(key.to_owned(), array.to_owned());
                            }
                        }
                    } else if item.str("operator")? != "="
                        || scope.types.get(key)? != &ty
                        || self.counters.contains(key)
                        || scope.line_arrays.contains(key)
                        || scope.array_bounds.values().any(|array| array == key)
                        || (self.query.signature.is_some() && self.query.flow.names.first()? == key)
                    {
                        return None;
                    }
                    self.add(Step {
                        key: Some(key.to_owned()),
                        value: Some(value.clone()),
                        ..Step::default()
                    })?;
                }
                "Evaluate" => {
                    let value = item.node("expression")?;
                    if self.query.signature.is_some()
                        && (self.query.literal_arity == 0
                            || !value.is("WriteFile")
                            || !value
                                .nodes("arguments")
                                .first()?
                                .is_name(self.query.flow.names.first()?))
                    {
                        return None;
                    }
                    if operation(value, &scope, 0)? != "nothing" {
                        return None;
                    }
                    self.add(Step {
                        fragment: true,
                        value: Some(value.clone()),
                        ..Step::default()
                    })?;
                }
                "Return" | "Print" => {
                    let value = item.node("value")?;
                    if item.is("Return") {
                        if scalar(value, &scope, 0)? != self.query.signature.as_ref()?.1 {
                            return None;
                        }
                    } else if self.query.signature.is_some()
                        || self.result(value, &scope, depth)? == "boolean"
                    {
                        return None;
                    }
                    self.add(Step {
                        fragment: item.is("Print") && item.flag("newline") == Some(false),
                        value: Some(value.clone()),
                        ..Step::default()
                    })?;
                }
                "Blank" | "Comment" => (),
                _ => return None,
            }
        }
        Some(())
    }
}

fn helper_query(function: &Node, closed: bool) -> Option<Query> {
    let params = function.nodes("parameters");
    let param = params.first()?;
    let key = function.str("name")?;
    let ty = function.str("returnType")?;
    let body = function.node("body")?;
    if !identifier(&key.replace('-', "_"))
        || param.str("type")? != "text"
        || !matches!(ty, "text" | "integer")
        || !body.nodes("statements").last()?.is("Return")
    {
        return None;
    }
    let mut builder = Builder {
        closed,
        ..Builder::default()
    };
    let mut scope = Scope {
        closed,
        ..Scope::default()
    };
    builder.query.signature = Some((key.to_owned(), ty.to_owned()));
    builder.declare(&mut scope, param.str("name")?, "text")?;
    let lines = body
        .nodes("statements")
        .iter()
        .any(|s| s.node("value").is_some_and(|v| v.is("ReadFileLines")));
    if closed
        || lines
        || params.len() > 1
        || body
            .nodes("statements")
            .iter()
            .any(|s| s.node("value").is_some_and(|v| v.is("ReadFile")))
    {
        (closed || uses_filesystem(body)).then_some(())?;
        for param in &params[1..] {
            let ty = param.str("type")?;
            (ty == "integer" || ((closed || lines) && ty == "text")).then_some(())?;
            let key = param.str("name")?;
            builder.declare(&mut scope, key, ty)?;
            builder.counters.insert(key.to_owned());
        }
        builder.query.literal_arity = params.len();
    }
    super::walk(body, |item| {
        if item.is("Assignment")
            && let Some(key) = item.str("name")
        {
            builder.assigned.insert(key.to_owned());
        }
    });
    if lines {
        let lowered = super::sqlite_vector::lower_typed_each(body, "text")?;
        builder.visit(&lowered, scope, 0)?;
    } else {
        builder.visit(body, scope, 0)?;
    }
    builder.check_scans()?;
    // Include later assignments on an enclosing back edge.
    for CursorLimit { key, base } in &builder.limits {
        if let Some(base) = base {
            let mut updates = builder
                .query
                .flow
                .steps
                .iter()
                .filter(|s| s.key.as_ref() == Some(base));
            let initial = updates.next()?.value.as_ref()?;
            if !initial.is("Number")
                || initial.number("value")? < 0.0
                || !updates.all(|s| s.value.as_ref().is_some_and(|v| offset(v, base, "add")))
            {
                return None;
            }
        }
        let mut writes = builder
            .query
            .flow
            .steps
            .iter()
            .filter(|s| s.key.as_ref() == Some(key));
        let value = writes.next()?.value.as_ref()?;
        if writes.next().is_some() || !value.is("TextLength") {
            return None;
        }
        let text = *value.nodes("arguments").first()?;
        if !text.is_name(param.str("name")?) {
            let source = text.str("name")?;
            let mut sources = builder
                .query
                .flow
                .steps
                .iter()
                .filter(|s| s.key.as_deref() == Some(source));
            if !text.is("Name")
                || !sources.next()?.value.as_ref()?.is("ReadFile")
                || sources.next().is_some()
            {
                return None;
            }
        }
    }
    let end = builder.query.flow.steps.len();
    for step in &mut builder.query.flow.steps {
        if step.key.is_none() && step.value.is_some() && !step.fragment {
            step.next = end;
        }
    }
    Some(builder.query)
}

pub(super) fn uses_filesystem(body: &Node) -> bool {
    let mut found = false;
    super::walk(body, |item| {
        found |= OPERATIONS
            .iter()
            .any(|(kind, ..)| !kind.starts_with("Text") && item.is(kind));
    });
    found
}

pub(crate) fn plan(program: &Node) -> Option<Program> {
    let body = program.node("main")?;
    if ["definitions", "imports", "mainParameters"]
        .iter()
        .any(|field| !program.nodes(field).is_empty())
        || !program.texts("imports").is_empty()
        || !body.nodes("parameters").is_empty()
    {
        return None;
    }
    let mut closed = false;
    let mut helper = match program.nodes("functions").as_slice() {
        [] => None,
        [function] => {
            let inner = function.node("body")?;
            closed =
                !uses_filesystem(inner) && super::sqlite_literal_calls::literal_calls(inner, body);
            Some(helper_query(function, closed)?)
        }
        _ => return None,
    };
    let mut builder = Builder {
        helper: helper.as_mut(),
        ..Builder::default()
    };
    // Generated counters must not be visible in source or lifted bodies.
    let mut reserved = false;
    let mut turns = false;
    super::walk(program, |item| {
        turns |= item.is("RandomBelow");
        // A later iteration may observe a changed line count.
        if item.is("Assignment")
            && let Some(key) = item.str("name")
        {
            builder.assigned.insert(key.to_owned());
        }
        reserved |= ["name", "variable"].iter().any(|field| {
            item.str(field)
                .is_some_and(|key| key.starts_with("uteach__"))
        });
    });
    if reserved {
        return None;
    }
    let lowered = super::sqlite_vector::lower_typed_each(body, "text")?;
    if turns && builder.helper.is_some() {
        return None;
    }
    builder.visit(
        &lowered,
        Scope {
            turns,
            ..Scope::default()
        },
        0,
    )?;
    if turns {
        turns::check(&builder.query.flow.steps)?;
    }
    builder.check_scans()?;
    if !builder.limits.is_empty() {
        return None;
    }
    if !(if builder.helper.is_some() {
        builder.calls && (builder.reads || builder.helper.as_ref()?.input.is_none())
    } else {
        builder.reads || uses_filesystem(body)
    }) {
        return None;
    }
    if closed {
        super::sqlite_literal_calls::check_literal_calls(
            builder.helper.as_deref()?,
            &builder.query,
        )?;
    }
    Some(Program {
        main: builder.query,
        helper,
    })
}
