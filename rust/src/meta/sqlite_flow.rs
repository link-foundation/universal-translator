//! An ordered recursive row for each integer statement. A row changes at
//! most one binding, including inside nested pre-tested or counted loops.
use super::sqlite_recurrence::{
    Diagnostic, closed_main, condition, evaluate_condition, evaluate_integer, integer_expression,
};
use super::sqlite_vector as vector;
use super::{GrammarError, Node, binary, block, name, number, text, walk};
use std::collections::{BTreeMap, BTreeSet};

// Count distinct instructions separately from the rows executed by loops.
pub(crate) const FLOW_LIMIT: usize = 128;
// Preserve the original 32 by 128 cell budget. Wider plans must have
// fewer transitions and execute fewer rows.
const BASE_WIDTH: usize = 32;
pub(crate) const FLOW_BINDING_LIMIT: usize = 64;

fn row_allowance(rows: usize, width: usize) -> usize {
    rows * BASE_WIDTH / width.max(BASE_WIDTH)
}

pub(crate) fn flow_step_limit(width: usize) -> usize {
    row_allowance(FLOW_LIMIT, width)
}

#[derive(Default, PartialEq)]
pub(crate) struct Flow {
    pub(crate) grouped: bool,
    pub(crate) names: Vec<String>,
    pub(crate) steps: Vec<Step>,
}

#[derive(Default, PartialEq)]
pub(crate) struct Step {
    pub(crate) fragment: bool,
    pub(crate) next: usize,
    pub(crate) key: Option<String>,
    pub(crate) value: Option<Node>,
    pub(crate) guard: Option<Node>,
}

fn fail(message: &str) -> GrammarError {
    GrammarError::new(message.to_owned())
}

// Vector operands are still @ slots here. Keep raw SQL AND/OR eager
// when recompiling recovered queries, even with a vector on the right.
fn vector_guard(op: &str, left: Node, right: Node, lazy: bool) -> Node {
    let mut indexed = false;
    walk(&right, |n| {
        indexed |= n.is("Name") && n.str("name").is_some_and(|id| id.starts_with('@'));
    });
    let test = binary(op, left, right);
    if indexed {
        test.with("lazy", lazy)
    } else {
        test
    }
}

pub(crate) fn guard(
    expr: &Node,
    scope: &Scope,
    invalid: Diagnostic,
    sql: bool,
) -> Result<Node, GrammarError> {
    if sql
        && expr.is("Call")
        && expr
            .str("callee")
            .is_some_and(|s| s.eq_ignore_ascii_case("iif"))
    {
        let args = expr.nodes("arguments");
        let [test, yes, no] = args.as_slice() else {
            return Err(invalid("expected a short-circuit SQLite guard"));
        };
        let literal = |v: &Node, n| {
            v.is("Number") && v.str("type") != Some("real") && v.number("value") == Some(n)
        };
        let (op, right) = if literal(no, 0.0) {
            ("and", yes)
        } else if literal(yes, 1.0) {
            ("or", no)
        } else {
            return Err(invalid("expected a short-circuit SQLite guard"));
        };
        let result = vector_guard(
            op,
            guard(test, scope, invalid, sql)?,
            guard(right, scope, invalid, sql)?,
            true,
        );
        if result.flag("lazy") != Some(true) {
            return Err(invalid("expected a guarded array operand"));
        }
        return Ok(result);
    }
    if expr.is(if sql { "SqlBinary" } else { "Binary" })
        && let Some(op @ ("and" | "or")) = expr.str("operator")
    {
        let operand = |key| {
            let item = expr
                .node(key)
                .ok_or_else(|| invalid("missing guard operand"))?;
            guard(item, scope, invalid, sql)
        };
        return Ok(vector_guard(
            op,
            operand("left")?,
            operand("right")?,
            !sql && expr.flag("lazy") != Some(false),
        ));
    }
    condition(expr, scope, invalid, sql)
}

pub(crate) fn evaluate_guard(test: &Node, values: &BTreeMap<&str, f64>) -> Option<bool> {
    evaluate_test(test, values, None)
}

fn evaluate_test(
    test: &Node,
    values: &BTreeMap<&str, f64>,
    memory: Option<&vector::Memory<'_>>,
) -> Option<bool> {
    if test.is("Boolean") {
        return test.flag("value");
    }
    if let Some(op @ ("and" | "or")) = test.str("operator") {
        let left = evaluate_test(test.node("left")?, values, memory)?;
        if test.flag("lazy") == Some(true) && left == (op == "or") {
            return Some(left);
        }
        let right = evaluate_test(test.node("right")?, values, memory)?;
        return Some(if op == "and" {
            left && right
        } else {
            left || right
        });
    }
    match memory {
        Some(memory) => evaluate_condition(memory.resolve(test, values)?.as_ref(), values),
        None => evaluate_condition(test, values),
    }
}

// Never use a source string as the format. Every part, including
// text with percent signs, occupies exactly one argument.
pub(crate) fn output(
    expr: &Node,
    scope: &Scope,
    invalid: Diagnostic,
    sql: bool,
) -> Result<Node, GrammarError> {
    if let Some(left) = super::sqlite_fixed::operand(expr, sql) {
        return integer_expression(left, scope, invalid, sql).map(super::sqlite_fixed::scaled);
    }
    let part = |item: &Node| {
        if let Some(left) = super::sqlite_fixed::operand(item, sql) {
            return integer_expression(left, scope, invalid, sql).map(super::sqlite_fixed::scaled);
        }
        if !item.is("Text") {
            return integer_expression(item, scope, invalid, sql);
        }
        let value = item
            .str("value")
            .filter(|s| super::sql_values::writes_unescaped(s))
            .ok_or_else(|| invalid("unsafe text in SQLite output"))?;
        Ok(text(value))
    };
    let parts = if !sql && expr.is("Interpolation") {
        expr.nodes("parts")
    } else if sql
        && expr.is("Call")
        && expr
            .str("callee")
            .is_some_and(|s| s.eq_ignore_ascii_case("printf"))
    {
        let mut args = expr.nodes("arguments").into_iter();
        let format = args
            .next()
            .filter(|n| n.is("Text"))
            .and_then(|n| n.str("value"));
        if format != Some("%s".repeat(args.len()).as_str()) {
            return Err(invalid("invalid SQLite output format"));
        }
        args.collect()
    } else {
        return part(expr);
    };
    if !(1..=32).contains(&parts.len()) {
        return Err(invalid("invalid SQLite output arity"));
    }
    let parts = parts.into_iter().map(part).collect::<Result<Vec<_>, _>>()?;
    Ok(Node::new("Interpolation")
        .with("parts", parts)
        .with("type", "text"))
}

fn text_value(expr: &Node) -> bool {
    expr.is("Text") || expr.is("Interpolation")
}

fn stored_text(expr: &Node, columns: &BTreeSet<&str>) -> bool {
    text_value(expr)
        || (expr.is("Name") && expr.str("name").is_some_and(|name| columns.contains(name)))
}

// Check the whole graph, including untaken branches. Only a direct
// projection or interpolation can read a text column.
fn text_columns(steps: &[Step]) -> Option<BTreeSet<&str>> {
    // Initializers dominate reads, including chains of text copies.
    let mut columns = BTreeSet::new();
    for row in steps {
        if let (Some(key), Some(expr)) = (row.key.as_deref(), row.value.as_ref())
            && stored_text(expr, &columns)
        {
            columns.insert(key);
        }
    }
    if columns.is_empty() {
        return Some(columns);
    }
    for row in steps {
        let Some(expr) = row.guard.as_ref().or(row.value.as_ref()) else {
            continue;
        };
        if let Some(key) = row.key.as_deref()
            && columns.contains(key) != stored_text(expr, &columns)
        {
            return None;
        }
        let printable = row.guard.is_none() && (row.key.is_none() || stored_text(expr, &columns));
        let mut valid = true;
        let mut check = |term: &Node| {
            if !printable || !term.is("Name") {
                walk(term, |node| {
                    if node.is("Name") && node.str("name").is_some_and(|key| columns.contains(key))
                    {
                        valid = false;
                    }
                });
            }
        };
        if expr.is("Interpolation") {
            expr.nodes("parts").into_iter().for_each(check);
        } else {
            check(expr);
        }
        if !valid {
            return None;
        }
    }
    Some(columns)
}

// With one append-only text column the query can project fragments
// instead of carrying the prefix. No other expression may observe it.
// bounded also checks the actual sequence of initializations and prints.
fn append_only(steps: &[Step], columns: &BTreeSet<&str>) -> bool {
    if columns.len() != 1 {
        return false;
    }
    let key = columns.first().copied();
    let is_prefix = |v: &Node| v.is("Name") && v.str("name") == key;
    steps.iter().all(|row| {
        let Some(value) = &row.value else { return true };
        if row.key.as_deref() != key {
            return row.key.is_some() || is_prefix(value);
        }
        if value.is("Text") {
            return value.str("value") == Some("");
        }
        let mut parts = value.nodes("parts").into_iter();
        value.is("Interpolation") && parts.next().is_some_and(is_prefix) && !parts.any(is_prefix)
    })
}

fn bounded(steps: &[Step], width: usize, requested: Option<bool>) -> Option<bool> {
    let mut memory = vector::Memory::new(steps)?;
    let mut values = BTreeMap::new();
    let mut pc = 0;
    // Separate control transfers and outputs from ordinary assignments.
    // The total row cap also bounds straight-line arithmetic.
    let mut transitions = 600_000_usize;
    // Allow 512 MiB of cumulative copying only if the combined
    // vector payload stays within 4 KiB on every row.
    let mut byte_limit = 512 * 1024 * 1024;
    let row_limit = row_allowance(2_400_000, width);
    let mut bytes = 0_usize;
    let mut rows = row_limit;
    // Retain projection limits when a range can also use this planner.
    let mixed = !memory.strings.is_empty()
        || steps
            .iter()
            .any(|row| row.value.as_ref().is_some_and(text_value));
    let columns = text_columns(steps)?;
    let mut sizes = BTreeMap::new();
    let mut lines = 20_000_usize;
    let mut remaining = 8_000_000_usize;
    // Track the UTF-16 width copied through recursive rows without
    // allocating the potentially exponential intermediate strings.
    let mut carried = 0_usize;
    let mut storage = Some(64_000_000_usize);
    let mut grouped_storage = storage.filter(|_| append_only(steps, &columns));
    let mut open = false;
    while let Some(step) = steps.get(pc) {
        storage = storage.and_then(|left| left.checked_sub(carried)?.checked_sub(memory.carried));
        grouped_storage = grouped_storage.and_then(|left| left.checked_sub(memory.carried));
        storage.or(grouped_storage)?;
        bytes = bytes.checked_add(memory.bytes)?;
        if memory.bytes > 4096 {
            byte_limit = 20_000 * 1024 * vector::MAX_INTEGER_BYTES;
        }
        if bytes > byte_limit && row_limit - rows >= 20_000 {
            return None;
        }
        rows = rows.checked_sub(1)?;
        if step.key.is_none() || step.next != pc + 1 {
            transitions = transitions.checked_sub(1)?;
        }
        // Keep scalar arithmetic borrowed even when a loop updates an array.
        let reads = memory.reads[pc];
        if let Some(guard) = &step.guard {
            pc = if evaluate_test(guard, &values, reads.then_some(&memory))? {
                pc + 1
            } else {
                step.next
            };
        } else {
            if let Some(expr) = &step.value {
                let evaluate = |expr: &Node| {
                    if reads {
                        evaluate_integer(memory.resolve(expr, &values)?.as_ref(), &values)
                    } else {
                        evaluate_integer(expr, &values)
                    }
                };
                if let Some(key) = step.key.as_deref()
                    && !columns.contains(key)
                {
                    if vector::creates(expr) || expr.is("IndexAssignment") {
                        memory.write(key, expr, &values)?;
                    } else {
                        let result = evaluate(expr)?;
                        values.insert(key, result);
                    }
                } else {
                    let width = |part: &Node| -> Option<usize> {
                        if part.is("Text") {
                            return Some(part.str("value")?.encode_utf16().count());
                        }
                        if part.is("Name") && columns.contains(part.str("name")?) {
                            return sizes.get(part.str("name")?).copied();
                        }
                        let real = super::sqlite_fixed::operand(part, false);
                        let result = evaluate(real.unwrap_or(part))?;
                        if part.is("Index")
                            && memory.strings.contains(part.node("array")?.str("name")?)
                        {
                            return Some(result as usize);
                        }
                        // Integer interpolation formats either sign of zero as "0".
                        // Keep the sign check for numeric and fixed-point output.
                        let integer_text = expr.is("Interpolation") && real.is_none();
                        if real.is_some() && result.abs() > 1_600_000_000.0
                            || !integer_text && result == 0.0 && result.is_sign_negative()
                        {
                            return None;
                        }
                        Some(if !mixed {
                            0
                        } else if result == 0.0 {
                            1
                        } else {
                            result.to_string().len()
                        })
                    };
                    let length = if expr.is("Interpolation") {
                        expr.nodes("parts")
                            .into_iter()
                            .try_fold(0usize, |sum, part| sum.checked_add(width(part)?))?
                    } else {
                        width(expr)?
                    };
                    if let Some(key) = step.key.as_deref() {
                        let previous = sizes.insert(key, length).unwrap_or_default();
                        let start = expr.is("Text");
                        grouped_storage =
                            grouped_storage.filter(|_| start != open).and_then(|left| {
                                left.checked_sub(if start {
                                    0
                                } else {
                                    length.checked_sub(previous)?
                                })
                            });
                        open = true;
                        carried -= previous;
                        carried = carried.checked_add(length)?;
                        if carried > 8_000_000 {
                            return None;
                        }
                    } else if mixed {
                        grouped_storage = grouped_storage.filter(|_| open);
                        open = false;
                        lines = lines.checked_sub(1)?;
                        remaining = remaining.checked_sub(1)?.checked_sub(length)?;
                    }
                }
            }
            pc = step.next;
        }
    }
    let grouped = requested.unwrap_or(storage.is_none());
    if grouped {
        grouped_storage.filter(|_| !open)?;
        if width >= FLOW_BINDING_LIMIT
            || steps.len() > flow_step_limit(width + 1)
            || row_limit - rows > row_allowance(2_400_000, width + 1)
        {
            return None;
        }
    } else {
        storage?;
    }
    Some(grouped)
}

fn is_loop(node: &Node) -> bool {
    matches!(node.kind.as_str(), "While" | "CountingLoop")
}

// Re-evaluating the bound in SQL is safe only when the entire loop
// body (including conditional writes) leaves its operands unchanged.
fn stable_end(steps: &[Step]) -> Option<()> {
    let (test, body) = steps.split_first()?;
    let writes: BTreeSet<_> = body.iter().filter_map(|row| row.key.as_deref()).collect();
    let mut stable = true;
    walk(test.guard.as_ref()?.node("right")?, |part| {
        if part.is("Name") && part.str("name").is_some_and(|id| writes.contains(id)) {
            stable = false;
        }
    });
    stable.then_some(())
}

// A stack pop uses a separate depth variable. Check the push and pop
// steps in order. The bounded simulation still checks every index,
// arithmetic operation and transition on the executed path.
fn stack_pop(body: &[Step], position: usize) -> bool {
    let step = &body[position];
    let Some(read) = step.value.as_ref().filter(|v| v.is("Index")) else {
        return false;
    };
    fn depth(n: &Node) -> Option<&str> {
        n.node("index").filter(|i| i.is("Name"))?.str("name")
    }
    let Some(top) = depth(read) else {
        return false;
    };
    let Some(array) = read.node("array").and_then(|n| n.str("name")) else {
        return false;
    };
    let moves = |step: &Step, operator: &str| {
        step.key.as_deref() == Some(top)
            && step.value.as_ref().is_some_and(|v| {
                v.is("Binary")
                    && v.str("operator") == Some(operator)
                    && v.node("left")
                        .is_some_and(|n| n.is("Name") && n.str("name") == Some(top))
                    && v.node("right").is_some_and(|n| n.is_number(1.0))
            })
    };
    step.key.as_deref() != Some(top)
        && position > 0
        && moves(&body[position - 1], "subtract")
        && body.iter().enumerate().all(|(i, row)| {
            row.key.as_deref() != Some(array)
                || row
                    .value
                    .as_ref()
                    .is_some_and(|v| v.is("IndexAssignment") && depth(v) == Some(top))
                    && body.get(i + 1).is_some_and(|next| moves(next, "add"))
        })
}

// SQL loop reconstruction may repeat the read and specialize the
// zero branch. Every update must increment its own bucket by one.
// The bounded simulation still validates termination and all indices.
fn frequency_read(body: &[Step], step: &Step) -> Option<()> {
    fn named(n: &Node) -> Option<&str> {
        n.is("Name").then(|| n.str("name")).flatten()
    }
    let key = step.key.as_deref()?;
    let read = step.value.as_ref().filter(|v| v.is("Index"))?;
    let table = named(read.node("array")?)?;
    let index = named(read.node("index")?)?;
    if index == key {
        return None;
    }
    for row in body {
        if row.key.as_deref() == Some(key) {
            let other = row.value.as_ref().filter(|v| v.is("Index"))?;
            if named(other.node("array")?)? != table || named(other.node("index")?)? != index {
                return None;
            }
        }
        if row.key.as_deref() == Some(table) {
            let write = row.value.as_ref().filter(|v| v.is("IndexAssignment"))?;
            let sum = write.node("value").filter(|v| v.is("Binary"))?;
            let old = sum.node("left").filter(|v| v.is("Index"))?;
            let dest = write.node("index")?;
            let src = old.node("index")?;
            if sum.str("operator")? != "add"
                || !sum.node("right")?.is_number(1.0)
                || named(old.node("array")?)? != table
                || !(dest.is_number(0.0) && src.is_number(0.0)
                    || named(dest) == Some(key) && named(src) == Some(key))
            {
                return None;
            }
        }
    }
    Some(())
}

// Union-find path halving updates one link to the grandparent and follows
// the updated link. The simulation still checks every index and termination.
fn path_halving(body: &[Step], position: usize) -> Option<()> {
    let [write, read] = body else { return None };
    if position != 1 {
        return None;
    }
    let table = write.key.as_deref()?;
    let cursor = read.key.as_deref()?;
    let at_cursor = |n: &Node| n.is("Name") && n.str("name") == Some(cursor);
    let link = |n: &Node| {
        n.is("Index")
            && n.node("array")
                .is_some_and(|a| a.is("Name") && a.str("name") == Some(table))
    };
    let write = write.value.as_ref().filter(|v| v.is("IndexAssignment"))?;
    let outer = write.node("value")?;
    let inner = outer.node("index")?;
    let read = read.value.as_ref()?;
    (at_cursor(write.node("index")?)
        && link(outer)
        && link(inner)
        && at_cursor(inner.node("index")?)
        && link(read)
        && at_cursor(read.node("index")?))
    .then_some(())
}

type Scope<'a> = BTreeMap<&'a str, &'a str>;
struct LoopFrame<'a> {
    start: usize,
    key: Option<&'a str>,
    exits: Vec<usize>,
}

#[derive(Default)]
struct Builder<'a> {
    loops: Vec<LoopFrame<'a>>,
    plan: Flow,
    counters: BTreeSet<&'a str>,
    strings: BTreeSet<&'a str>,
}

impl<'a> Builder<'a> {
    fn declare(&mut self, scope: &mut Scope<'a>, key: &'a str) -> Option<()> {
        // Reuse a sibling's column only after its binding has expired.
        if scope.contains_key(key) {
            return None;
        }
        if self.plan.names.iter().any(|name| name == key) {
            scope.insert(key, key);
            return Some(());
        }
        let mathematical_letter =
            !key.is_ascii() && key.chars().count() == 1 && key.starts_with(char::is_alphabetic);
        if (!mathematical_letter
            && (key.is_empty()
                || !key.as_bytes()[0].is_ascii_lowercase()
                || key.split(['-', '_']).any(|part| {
                    part.is_empty()
                        || !part
                            .bytes()
                            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit())
                })))
            || self
                .plan
                .names
                .iter()
                .any(|n| n.replace('-', "_") == key.replace('-', "_"))
            || self.plan.names.len() >= FLOW_BINDING_LIMIT
        {
            return None;
        }
        self.plan.names.push(key.to_owned());
        scope.insert(key, key);
        Some(())
    }
    fn add(&mut self, key: Option<&str>, value: Node) {
        self.plan.steps.push(Step {
            next: self.plan.steps.len() + 1,
            key: key.map(str::to_owned),
            value: Some(value),
            ..Step::default()
        });
    }
    // A continue executes the counting loop's increment before its test.
    fn back_edge(&mut self, start: usize, key: Option<&str>) {
        self.plan.steps.push(Step {
            next: start,
            key: key.map(str::to_owned),
            value: key.map(|id| binary("add", name(id), number(1.0))),
            ..Step::default()
        });
    }
    fn jump(&mut self, action: &str) -> Option<()> {
        let frame = self.loops.last_mut()?;
        match action {
            "continue" => {
                let (start, key) = (frame.start, frame.key);
                self.back_edge(start, key);
            }
            "break" => {
                frame.exits.push(self.plan.steps.len());
                self.plan.steps.push(Step::default());
            }
            _ => return None,
        }
        Some(())
    }
    fn control(&mut self, item: &'a Node, mut scope: Scope<'a>, depth: usize) -> Option<()> {
        let counted = item.is("CountingLoop");
        let guard = if counted {
            let key = item.str("variable")?;
            let end = item.node("end")?;
            if item.node("step").is_some() {
                return None;
            }
            // The new counter is not in scope in its own bound.
            let end = vector::term(end, &scope, &fail, false, integer_expression).ok()?;
            let value = integer_expression(item.node("start")?, &scope, &fail, false).ok()?;
            self.declare(&mut scope, key)?;
            self.counters.insert(key);
            self.add(Some(key), value);
            binary("less", name(key), end)
        } else {
            if !item.is("If") && item.node("otherwise").is_some() {
                return None;
            }
            let test = item.node("condition")?;
            if test.is("Boolean") {
                Node::new("Boolean").with("value", test.flag("value")?)
            } else {
                vector::term(test, &scope, &fail, false, guard).ok()?
            }
        };
        let start = self.plan.steps.len();
        self.plan.steps.push(Step {
            guard: Some(guard),
            ..Step::default()
        });
        if is_loop(item) {
            self.loops.push(LoopFrame {
                start,
                key: item.str("variable").filter(|_| counted),
                exits: Vec::new(),
            });
        }
        self.visit(
            item.node(if item.is("If") { "then" } else { "body" })?,
            scope.clone(),
            depth + 1,
        )?;
        if self.plan.steps.len() <= start + 1 {
            return None;
        }
        if let Some(arm) = item.node("otherwise") {
            // Only the true arm executes the forward jump over the false arm.
            let jump = self.plan.steps.len();
            self.plan.steps.push(Step::default());
            self.plan.steps[start].next = jump + 1;
            if arm.is("If") {
                if depth >= 16 {
                    return None;
                }
                self.control(arm, scope, depth + 1)?;
            } else {
                self.visit(arm, scope, depth + 1)?;
            }
            if self.plan.steps.len() <= jump + 1 {
                return None;
            }
            self.plan.steps[jump].next = self.plan.steps.len();
            return Some(());
        }
        if counted {
            stable_end(&self.plan.steps[start..])?;
            let key = item.str("variable")?;
            self.counters.remove(key);
        }
        if item.is("While") {
            // Permit read-only lookup tables, but reject feedback into a
            // cursor from a vector modified in the same loop.
            let mut tested = BTreeSet::new();
            walk(self.plan.steps[start].guard.as_ref()?, |n| {
                if n.is("Name") {
                    tested.insert(n.str("name").unwrap_or_default().to_owned());
                }
            });
            let body = &self.plan.steps[start + 1..];
            let written: BTreeSet<_> = body.iter().filter_map(|s| s.key.as_deref()).collect();
            for (position, step) in body.iter().enumerate() {
                if step.key.as_ref().is_some_and(|k| tested.contains(k)) {
                    let value = step.value.as_ref()?;
                    if value.is("IndexAssignment")
                        || stack_pop(body, position)
                        || frequency_read(body, step).is_some()
                        || path_halving(body, position).is_some()
                    {
                        continue;
                    }
                    let mut feedback = false;
                    walk(value, |n| {
                        feedback |= n.is("Index")
                            && n.node("array")
                                .and_then(|a| a.str("name"))
                                // Loop-local vectors are freshly initialized on every pass.
                                .is_some_and(|key| {
                                    scope.contains_key(key) && written.contains(key)
                                });
                    });
                    if feedback {
                        return None;
                    }
                }
            }
        }
        if is_loop(item) {
            let frame = self.loops.pop()?;
            self.back_edge(start, frame.key);
            for exit in frame.exits {
                self.plan.steps[exit].next = self.plan.steps.len();
            }
        }
        self.plan.steps[start].next = self.plan.steps.len();
        Some(())
    }
    fn visit(&mut self, body: &'a Node, mut scope: Scope<'a>, depth: usize) -> Option<()> {
        if depth > 16 {
            return None;
        }
        for item in body.nodes("statements") {
            if self.plan.steps.len() >= FLOW_LIMIT {
                return None;
            }
            match item.kind.as_str() {
                "While" | "CountingLoop" | "If" => self.control(item, scope.clone(), depth)?,
                "LoopControl" => self.jump(item.str("action")?)?,
                "Print" if item.flag("newline") != Some(false) => {
                    self.add(
                        None,
                        vector::term(item.node("value")?, &scope, &fail, false, output).ok()?,
                    );
                }
                "Declaration" | "Assignment" if item.node("value").is_some_and(vector::creates) => {
                    let key = item.str("name")?;
                    if depth != 0 && !item.is("Declaration") && !vector::words(item.node("value")?)
                    {
                        return None;
                    }
                    let value = vector::init(item.node("value")?, &scope, &fail, false)?;
                    // Reuse the state column. Vector memory checks the column
                    // type and the active allocation at every indexed access.
                    if item.is("Declaration") {
                        if item.str("type")? != vector::array_type(&value)
                            || self.plan.names.iter().any(|s| s == key)
                        {
                            return None;
                        }
                        self.declare(&mut scope, key)?;
                    } else if item.str("operator")? != "=" || !scope.contains_key(key) {
                        return None;
                    }
                    self.add(Some(key), value);
                }
                "IndexAssignment" => {
                    let key = item.str("name")?;
                    if !scope.contains_key(key) {
                        return None;
                    }
                    self.add(Some(key), vector::update(item, key, &scope, &fail, false)?);
                }
                "Assignment" | "Declaration" => {
                    let key = item.str("name")?;
                    let expr = item.node("value")?;
                    let value = if text_value(expr) {
                        vector::term(expr, &scope, &fail, false, output)
                    } else {
                        vector::term(expr, &scope, &fail, false, integer_expression)
                    }
                    .ok()?;
                    if value.is("Name") && value.str("name") == Some(key) {
                        return None;
                    }
                    if item.is("Declaration") {
                        let string = stored_text(&value, &self.strings);
                        if item.str("type")? != if string { "text" } else { "integer" } {
                            return None;
                        }
                        self.declare(&mut scope, key)?;
                        if string {
                            self.strings.insert(key);
                        }
                    } else if item.str("operator")? != "="
                        || !scope.contains_key(key)
                        || self.counters.contains(key)
                    {
                        return None;
                    }
                    self.add(Some(key), value);
                }
                "Comment" | "Blank" => {}
                _ => return None,
            }
        }
        Some(())
    }
}

fn compile(main: &Node, requested: Option<bool>) -> Option<Flow> {
    let main = vector::lower_each(main)?;
    let mut builder = Builder::default();
    builder.visit(&main, BTreeMap::new(), 0)?;
    let mut plan = builder.plan;
    if (plan.names.is_empty() && !plan.steps.iter().any(|step| step.guard.is_some()))
        || plan.steps.len() > flow_step_limit(plan.names.len())
        || !plan
            .steps
            .iter()
            .any(|s| s.value.is_some() && s.key.is_none())
    {
        return None;
    }
    plan.grouped = bounded(&plan.steps, plan.names.len(), requested)?;
    Some(plan)
}

pub(crate) fn plan(program: &Node) -> Option<Flow> {
    compile(closed_main(program)?, None)
}

#[derive(Clone, Default)]
struct Bindings<'a> {
    declared: BTreeSet<String>,
    loop_targets: Option<(usize, usize)>,
    types: Option<&'a BTreeMap<String, String>>,
    returns: bool,
}

impl Flow {
    pub(crate) fn read_block(
        &self,
        types: Option<&BTreeMap<String, String>>,
        returns: bool,
    ) -> Option<Node> {
        let mut bindings = Bindings {
            types,
            returns,
            ..Bindings::default()
        };
        self.read(0, self.steps.len(), &mut bindings, 0)
    }

    fn recover_control(
        &self,
        start: usize,
        end: usize,
        items: &mut Vec<Node>,
        bindings: &mut Bindings<'_>,
        depth: usize,
    ) -> Option<Node> {
        let row = self.steps.get(start)?;
        let guard = row.guard.as_ref()?;
        let next = row.next;
        if next <= start + 1 || next > end {
            return None;
        }
        let last = &self.steps[next - 1];
        // A jump past the enclosing block can be a break, never an else.
        if last.value.is_none() && last.guard.is_none() && last.next > next && last.next <= end {
            if next <= start + 2 {
                return None;
            }
            return Some(
                Node::new("If")
                    .with("condition", guard.clone())
                    .with(
                        "then",
                        self.read(start + 1, next - 1, &mut bindings.clone(), depth + 1)?,
                    )
                    .with(
                        "otherwise",
                        self.read(next, last.next, &mut bindings.clone(), depth + 1)?,
                    ),
            );
        }
        if last.next != start {
            return Some(Node::new("If").with("condition", guard.clone()).with(
                "then",
                self.read(start + 1, next, &mut bindings.clone(), depth + 1)?,
            ));
        }
        let mut nested = bindings.clone();
        nested.loop_targets = Some((start, next));
        let second = &self.steps[start + 1];
        if last.key.is_none()
            && second.next == next
            && let Some(right) = &second.guard
        {
            return Some(
                Node::new("While")
                    .with("condition", binary("and", guard.clone(), right.clone()))
                    .with(
                        "body",
                        self.read(start + 2, next - 1, &mut nested, depth + 1)?,
                    ),
            );
        }
        let body = self.read(start + 1, next - 1, &mut nested, depth + 1)?;
        if let Some(key) = &last.key {
            bindings.declared.remove(key);
            let initial = items.pop()?;
            if !initial.is("Declaration") || initial.str("name")? != key {
                return None;
            }
            Some(
                Node::new("CountingLoop")
                    .with("variable", key.as_str())
                    .with("start", initial.node("value")?.clone())
                    .with("end", guard.node("right")?.clone())
                    .with("body", body),
            )
        } else {
            Some(
                Node::new("While")
                    .with("condition", guard.clone())
                    .with("body", body),
            )
        }
    }

    fn read(
        &self,
        mut index: usize,
        end: usize,
        bindings: &mut Bindings<'_>,
        depth: usize,
    ) -> Option<Node> {
        if depth > 16 {
            return None;
        }
        let mut items = Vec::new();
        while index < end {
            let step = self.steps.get(index)?;
            if step.guard.is_some() {
                let item = self.recover_control(index, end, &mut items, bindings, depth)?;
                index = if item.node("otherwise").is_some() {
                    self.steps[step.next - 1].next
                } else {
                    step.next
                };
                items.push(item);
                continue;
            }
            if let Some((start, exit)) = bindings.loop_targets
                && (step.next == start || (step.next == exit && step.value.is_none()))
            {
                let action = if step.next == start {
                    "continue"
                } else {
                    "break"
                };
                items.push(Node::new("LoopControl").with("action", action));
                index += 1;
                continue;
            }
            let returning = bindings.returns && step.key.is_none() && !step.fragment;
            if step.next
                != if returning {
                    self.steps.len()
                } else {
                    index + 1
                }
            {
                return None;
            }
            let value = step.value.as_ref()?;
            if step.key.is_none() && step.fragment && super::sqlite_stream::effect(value) {
                items.push(Node::new("Evaluate").with("expression", value.clone()));
                index += 1;
                continue;
            }
            if value.is("IndexAssignment") {
                items.push(value.clone());
                index += 1;
                continue;
            }
            let item = match &step.key {
                None if returning => Node::new("Return"),
                None => Node::new("Print").with("newline", !step.fragment),
                Some(key) if bindings.declared.insert(key.clone()) => Node::new("Declaration")
                    .with("name", key.as_str())
                    .with(
                        "type",
                        bindings.types.and_then(|ts| ts.get(key)).map_or(
                            if vector::creates(value) {
                                vector::array_type(value)
                            } else if text_value(value) {
                                "text"
                            } else {
                                "integer"
                            },
                            String::as_str,
                        ),
                    )
                    .with("mutable", true),
                Some(key) => Node::new("Assignment")
                    .with("name", key.as_str())
                    .with("operator", "="),
            };
            items.push(item.with("value", step.value.clone()?));
            index += 1;
        }
        Some(block(items))
    }
    // Rebuilding the transitions checks dominance, branch targets, and
    // both the test and increment on every recovered counting loop.
    pub(crate) fn lift(&self) -> Option<Node> {
        let types = text_columns(&self.steps)?
            .into_iter()
            .map(|key| (key.to_owned(), "text".to_owned()))
            .collect();
        let main = vector::lift_each(&self.read_block(Some(&types), false)?);
        if compile(&main, Some(self.grouped))? != *self {
            return None;
        }
        // After checking every allocation, expose only the portable array.
        let main = super::rewrite(main, |mut v| {
            if v.is("NewArray") {
                v.remove("nonempty");
            }
            if v.is("Binary") {
                v.remove("lazy");
            }
            v
        });
        Some(Node::new("Statements").with("statements", main.node_list("statements")))
    }
}
