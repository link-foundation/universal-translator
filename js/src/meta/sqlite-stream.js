// A stream query advances one statement per SQLite row. A nested scalar
// query consumes a single line and stops at the helper's first return.
import { characterExit } from './sqlite-scanner.js';
import {
  checkLiteralCalls,
  literalCalls,
  loopGuards,
} from './sqlite-literal-calls.js';
import { checkTurns, drawValue } from './sqlite-turns.js';
import { lowerEach } from './sqlite-vector.js';
import { closedMain } from './sql-recurrence.js';
import { sqliteWritesUnescaped } from './sql-values.js';
import { flowLimit } from './sqlite-flow.js';
import { name, node, number, walk } from './tree.js';

// Wider, shorter queries share the original limit on projected cells.
export const streamColumns = 24;

export const streamOperators = new Map([
  ['and', 'AND'],
  ['or', 'OR'],
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
  ['remainder', '%'],
  ['equal', '='],
  ['notEqual', '<>'],
  ['less', '<'],
  ['greater', '>'],
  ['lessOrEqual', '<='],
  ['greaterOrEqual', '>='],
]);
const pathOperations = new Map([
  ['IsFile', ['ut_is_file', 'boolean', 'text']],
  ['IsDirectory', ['ut_is_directory', 'boolean', 'text']],
  ['IsSymlink', ['ut_is_symlink', 'boolean', 'text']],
  ['RealPath', ['ut_real_path', 'text', 'text']],
  ['FileSize', ['ut_file_size', 'integer', 'text']],
  ['TryTruncateFile', ['ut_try_truncate_file', 'boolean', 'text', 'integer']],
  ['ReadFile', ['ut_read_file', 'text', 'text']],
  ['ReadFileLines', ['ut_read_file_lines', 'array<text>', 'text']],
  ['ListDirectory', ['ut_list_directory', 'array<text>', 'text']],
  ['AppendFile', ['ut_append_file', 'nothing', 'text', 'text']],
  ['WriteFile', ['ut_write_file', 'nothing', 'text', 'text']],
  ['MakeDirectory', ['ut_make_directory', 'nothing', 'text']],
  ['RemoveFile', ['ut_remove_file', 'nothing', 'text']],
  ['RemoveDirectory', ['ut_remove_directory', 'nothing', 'text']],
  ['RenamePath', ['ut_rename_path', 'nothing', 'text', 'text']],
]);
export const streamOperations = new Map([
  ...pathOperations,
  ['TextItem', ['ut_scalar_at', 'text', 'text', 'integer']],
  ['TextSlice', ['ut_scalar_slice', 'text', 'text', 'integer', 'integer']],
  ['TextLength', ['ut_scalar_length', 'integer', 'text']],
  ['TextUtf16Length', ['ut_utf16_length', 'integer', 'text']],
  ['TextCompare', ['ut_compare', 'integer', 'text', 'text']],
]);
export const streamDivisions = new Map([
  ['divide', 'ut_integer_divide'],
  ['floorDivide', 'ut_floor_divide'],
]);
const identifier = (key) => /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u.test(key);
const columnIdentifier = (key) =>
  identifier(key) ||
  (key.startsWith('uteach__') && identifier(key.slice('uteach__'.length)));
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
function requireStream(valid) {
  if (!valid) {
    throw new RangeError('Unsupported SQLite input flow');
  }
}

function binaryType({ operator, left, right }, recurse, closed) {
  if (operator === 'and' || operator === 'or') {
    requireStream(recurse(left) === 'boolean' && recurse(right) === 'boolean');
    return 'boolean';
  }
  requireStream(streamOperators.has(operator) || streamDivisions.has(operator));
  requireStream(recurse(left) === 'integer' && recurse(right) === 'integer');
  if (streamDivisions.has(operator)) {
    requireStream(closed || (right.kind === 'Number' && right.value > 0));
    return 'integer';
  }
  if (operator === 'remainder') {
    requireStream(closed || (right.kind === 'Number' && right.value !== 0));
  }
  return ['add', 'subtract', 'multiply', 'remainder'].includes(operator)
    ? 'integer'
    : 'boolean';
}

// Metadata keys cannot be identifiers and follow the same lexical scope.
function checkIndex(key, index, scope, depth = 0) {
  const size = scope.get(`${key}:size`);
  requireStream(scope.get(key) === 'array');
  if (scope.has(':closed') || scope.has(':turns')) {
    requireStream(scalar(index, scope, depth + 1) === 'integer');
    return;
  }
  if (index.kind === 'Name') {
    requireStream(scope.get(`${index.name}:range`) <= size);
  } else {
    requireStream(
      index.kind === 'Number' &&
        Number.isInteger(index.value) &&
        index.value >= 0 &&
        index.value < size
    );
  }
}

function declareArray(item, scope) {
  const { length, fill } = item.value;
  requireStream(
    item.kind === 'Declaration' &&
      item.type === 'array' &&
      fill.kind === 'Number' &&
      fill.value === 0
  );
  if (length.kind === 'Name' && scope.has(':closed')) {
    requireStream(scope.get(length.name) === 'integer');
    return 'array';
  }
  requireStream(
    length.kind === 'Number' &&
      Number.isInteger(length.value) &&
      length.value >= 1 &&
      length.value <= 64
  );
  scope.set(`${item.name}:size`, length.value);
  return 'array';
}

function operationType(expr, recurse) {
  const spec = streamOperations.get(expr.kind);
  requireStream(spec && expr.arguments.length === spec.length - 2);
  requireStream(expr.arguments.every((e, i) => recurse(e) === spec[i + 2]));
  return spec[1];
}

function lastLineIndex(index, key, scope) {
  return (
    index.kind === 'Binary' &&
    index.operator === 'subtract' &&
    index.left.kind === 'Length' &&
    named(index.left.array, key) &&
    index.right.kind === 'Number' &&
    index.right.value === 1 &&
    scope.get(`${key}:highest`) >= 0
  );
}

function turnIndex(index, scope, depth) {
  return (
    scope.has(':turns') &&
    (index.kind === 'Name'
      ? scope.get(index.name) === 'integer'
      : depth === 0 && index.kind === 'RandomBelow' && drawValue(index))
  );
}

function indexType(expr, scope, depth) {
  requireStream(expr.array.kind === 'Name');
  if (scope.get(expr.array.name) === 'array<text>') {
    const { index } = expr;
    if (
      turnIndex(index, scope, depth) ||
      lastLineIndex(index, expr.array.name, scope)
    ) {
      return 'text';
    }
    if (index.kind === 'Name') {
      requireStream(
        scope.get(`${index.name}:array`) === expr.array.name ||
          scope.has(`${index.name}:line:${expr.array.name}`)
      );
      return 'text';
    }
    requireStream(
      (!scope.has(`${expr.array.name}:lines`) ||
        index.value <= scope.get(`${expr.array.name}:highest`)) &&
        index.kind === 'Number' &&
        Number.isInteger(index.value) &&
        index.value >= 0 &&
        index.value < 64
    );
    return 'text';
  }
  checkIndex(expr.array.name, expr.index, scope, depth);
  return 'integer';
}

function streamText(value) {
  requireStream(
    (value.length <= 128 && [...value].length <= 64) ||
      !['\0', '\r', '\n'].some((c) => value.includes(c))
  );
  return 'text';
}

function scalar(expr, scope, depth = 0) {
  requireStream(depth <= 32);
  // SQLite may reorder operands. A mutating predicate must be the whole test.
  requireStream(
    expr.kind !== 'ReadFile' && (!depth || expr.kind !== 'TryTruncateFile')
  );
  const recurse = (child) => scalar(child, scope, depth + 1);
  switch (expr.kind) {
    case 'Name':
      requireStream(['integer', 'text'].includes(scope.get(expr.name)));
      return scope.get(expr.name);
    case 'Length':
      requireStream(
        expr.array.kind === 'Name' &&
          scope.get(expr.array.name) === 'array<text>'
      );
      return 'integer';
    case 'Index':
      return indexType(expr, scope, depth);
    case 'Text':
      return streamText(expr.value);
    case 'Number':
      requireStream(Number.isSafeInteger(expr.value));
      return 'integer';
    case 'Interpolation':
      requireStream(expr.parts.length >= 1 && expr.parts.length <= 32);
      requireStream(
        expr.parts.every((part) => ['integer', 'text'].includes(recurse(part)))
      );
      return 'text';
    case 'Binary':
      return binaryType(expr, recurse, scope.has(':closed'));
    case 'Unary':
      requireStream(
        expr.operator === 'not' && recurse(expr.operand) === 'boolean'
      );
      return 'boolean';
    default: {
      const type = operationType(expr, recurse);
      requireStream(['integer', 'text', 'boolean'].includes(type));
      return type;
    }
  }
}

const read = (expr) =>
  ['ReadLine', 'ReadCharacter'].includes(expr?.kind) && !expr.arguments.length;

function literalFile(value) {
  const [path] = value.arguments;
  return (
    value.arguments.length === 1 &&
    path.kind === 'Text' &&
    typeof path.value === 'string' &&
    !path.value.includes('\t') &&
    !path.value.includes('\n') &&
    sqliteWritesUnescaped(path.value)
  );
}

// Each pass must consume another input or advance the bounded cursor.
function lineScan(item) {
  const guard = item.condition;
  if (guard.operator === 'notEqual' && guard.left.kind === 'TextCompare') {
    const [line, stop] = guard.left.arguments;
    const last = item.body.statements.at(-1);
    return (
      line.kind === 'Name' &&
      stop.kind === 'Text' &&
      stop.value === '' &&
      guard.right.kind === 'Number' &&
      guard.right.value === 0 &&
      last?.kind === 'Assignment' &&
      last.name === line.name &&
      read(last.value)
    );
  }
  return false;
}

function eofCondition(expr, line) {
  if (expr.operator === 'or') {
    return eofCondition(expr.left, line) || eofCondition(expr.right, line);
  }
  requireStream(
    expr.operator === 'equal' &&
      expr.left.kind === 'TextCompare' &&
      expr.right.kind === 'Number' &&
      expr.right.value === 0
  );
  const [input, text] = expr.left.arguments;
  requireStream(
    input.kind === 'Name' && input.name === line && text.kind === 'Text'
  );
  return text.value === '';
}

const named = (expr, key) => expr?.kind === 'Name' && expr.name === key;
const offset = (expr, key, op) =>
  expr.operator === op &&
  named(expr.left, key) &&
  expr.right.kind === 'Number' &&
  expr.right.value === 1;

function midpointName({ key: mid, value }, first, last) {
  const half = value?.right;
  const gap = half?.left;
  const midpoint =
    mid &&
    mid !== first &&
    mid !== last &&
    value.operator === 'add' &&
    named(value.left, first) &&
    half.operator === 'floorDivide' &&
    half.right.kind === 'Number' &&
    half.right.value === 2 &&
    gap.operator === 'subtract' &&
    named(gap.left, last) &&
    named(gap.right, first);
  return midpoint ? mid : undefined;
}

// Keep both bounds inside the initial interval while the loop continues.
// Midpoint +/- 1 may cross a bound by one, which ends the loop.
function boundedRange(steps, start, first, last) {
  const prefix = steps.slice(0, start);
  const initial = (key) => {
    const expr = prefix.findLast((step) => step.key === key)?.value;
    return expr?.kind === 'Number' ? expr.value : NaN;
  };
  const low = initial(first);
  const high = initial(last);
  if (
    prefix.some((step) => step.guard) ||
    ![low - 1, high + 1, high - low].every(Number.isSafeInteger)
  ) {
    return false;
  }
  const mid = midpointName(steps[start + 1], first, last);
  return steps.slice(start + 1).every((step, index) => {
    if (step.key === first) {
      return (
        offset(step.value, last, 'add') ||
        (mid && offset(step.value, mid, 'add'))
      );
    }
    if (step.key === last) {
      return mid && offset(step.value, mid, 'subtract');
    }
    return !mid || index === 0 || step.key !== mid;
  });
}

function exitsOnEof(guard, writes, steps, start) {
  if (guard.operator === 'and') {
    return (
      exitsOnEof(guard.left, writes, steps, start) ||
      exitsOnEof(guard.right, writes, steps, start)
    );
  }
  const { left, right } = guard;
  if (left?.kind !== 'Name' || !writes.has(left.name)) {
    return false;
  }
  const index = writes.get(left.name);
  const { value } = steps[index];
  if (guard.operator === 'equal' && right.kind === 'Number') {
    return value.kind === 'Number' && value.value !== right.value;
  }
  return (
    guard.operator === 'lessOrEqual' &&
    right.kind === 'Name' &&
    left.name !== right.name &&
    offset(value, right.name, 'add') &&
    !(writes.get(right.name) > index) &&
    boundedRange(steps, start, left.name, right.name)
  );
}

// Follow only the EOF path. No branch may skip the read, and only the
// final writes reaching the back edge can prove that the guard is false.
function interactiveScan(guard, steps, start) {
  let line;
  const writes = new Map();
  for (let i = start + 1; i < steps.length;) {
    const step = steps[i];
    requireStream(step.next > i);
    if (step.guard) {
      requireStream(line);
      i = eofCondition(step.guard, line) ? i + 1 : step.next;
      continue;
    }
    if (step.key && !line && step.value.kind === 'ReadLine') {
      line = step.key;
    } else if (line && step.key) {
      requireStream(step.key !== line);
      writes.set(step.key, i);
    }
    i = step.next;
  }
  return line && exitsOnEof(guard, writes, steps, start);
}

// A direct length must refer to stable text. A saved length can also
// outlive changes to that text, provided the saved value never changes.
function scalarBound(expr, steps, assigned) {
  if (expr.kind === 'Name') {
    const init = steps.find((step) => step.key === expr.name);
    return !assigned.has(expr.name) && init?.value?.kind === 'TextLength';
  }
  if (expr.kind !== 'TextLength') {
    return false;
  }
  const [text] = expr.arguments;
  return text.kind === 'Name' && !assigned.has(text.name);
}

// Count the final writes on all back edges. Matching this count against
// the whole body excludes a hidden reset, even inside another loop.
function strideWrites(last, key, end) {
  const kind = last?.kind;
  if (kind === 'If') {
    const arm = last.otherwise;
    // A branch may save the new position in a different column.
    const yes = branchStride(last.then, key, end);
    const no =
      arm?.kind === 'If'
        ? strideWrites(arm, key, end)
        : branchStride(arm, key, end);
    return yes && no ? yes + no : 0;
  }
  if (kind !== 'Assignment' || last.name !== key) {
    return 0;
  }
  const { value } = last;
  if (end.kind === 'Name' && named(value, end.name)) {
    return 1;
  }
  return Number(
    value.operator === 'add' &&
      named(value.left, key) &&
      value.right.kind === 'Number' &&
      value.right.value >= 1 &&
      value.right.value <= 4096
  );
}

function branchStride(block, key, end) {
  const last = block?.statements.at(-1);
  const save =
    last?.kind === 'Assignment' && last.name !== key && named(last.value, key);
  return strideWrites(save ? block.statements.at(-2) : last, key, end);
}

// A reverse scalar scan snapshots the last position before entering.
// The empty string starts at -1, so the loop cannot index it.
function reverseStride(initial, last, key, end) {
  return (
    initial.operator === 'subtract' &&
    initial.left.kind === 'TextLength' &&
    initial.right.kind === 'Number' &&
    initial.right.value === 1 &&
    end.kind === 'Number' &&
    end.value === 0 &&
    last?.kind === 'Assignment' &&
    last.name === key &&
    offset(last.value, key, 'subtract')
  );
}

// A positive lookahead still bounds the cursor by the saved length.
function strideCursor({ operator, left }) {
  if (
    operator === 'lessOrEqual' &&
    left?.operator === 'add' &&
    left.right.kind === 'Number' &&
    left.right.value >= 1 &&
    left.right.value <= 4096
  ) {
    return left.left;
  }
  if (operator === 'less' || operator === 'greaterOrEqual') {
    return left;
  }
}

function strideScan(item, steps, start, assigned) {
  const guard = item.condition;
  const bound = guard.operator === 'and' ? guard.left : guard;
  const { right, operator } = bound;
  const left = strideCursor(bound);
  if (
    left?.kind !== 'Name' ||
    !steps.some((s) => ['ReadFileLines', 'ReadFile'].includes(s.value?.kind))
  ) {
    return false;
  }
  const positions = steps.filter((s) => s.key === left.name);
  const initial = positions[0]?.value;
  if (!initial || positions[0] !== steps[start - 1]) {
    return false;
  }
  const last = item.body.statements.at(-1);
  if (operator === 'greaterOrEqual') {
    return (
      positions.length === 2 && reverseStride(initial, last, left.name, right)
    );
  }
  if (!scalarBound(right, steps, assigned)) {
    return false;
  }
  const writes = strideWrites(last, left.name, right);
  return (
    writes > 0 &&
    positions.length === writes + 1 &&
    initial.kind === 'Number' &&
    [0, 1].includes(initial.value)
  );
}

// A row may be scanned in stages. Every test joined by AND must hold
// on entry, so a saved length in any one of them bounds the cursor.
function boundsCursor(guard, key, steps, assigned) {
  const { operator, left, right } = guard;
  if (operator === 'and') {
    return (
      boundsCursor(left, key, steps, assigned) ||
      boundsCursor(right, key, steps, assigned)
    );
  }
  if (
    !['less', 'lessOrEqual'].includes(operator) ||
    right.kind !== 'Name' ||
    !scalarBound(right, steps, assigned)
  ) {
    return false;
  }
  return (
    named(left, key) ||
    (left.operator === 'add' &&
      named(left.left, key) &&
      (left.right.kind === 'Number'
        ? left.right.value >= 1 && left.right.value <= 4096
        : left.right.kind === 'Name' &&
          scalarBound(left.right, steps, assigned)))
  );
}

function rowScan(item, steps, start, assigned, cursors) {
  const last = item.body.statements.at(-1);
  if (
    last?.kind !== 'Assignment' ||
    !offset(last.value, last.name, 'add') ||
    !steps.slice(0, start).some((s) => s.value?.kind === 'ReadFileLines') ||
    !boundsCursor(item.condition, last.name, steps, assigned)
  ) {
    return false;
  }
  cursors.add(last.name);
  return true;
}

// Check the whole query for resets, including enclosing loop back edges.
function checkCursor(key, steps, allowCopy) {
  const [first, ...updates] = steps.filter((s) => s.key === key);
  const initial = first?.value;
  requireStream(
    initial &&
      updates.length > 0 &&
      updates.every((s) => offset(s.value, key, 'add'))
  );
  if (allowCopy && initial.kind === 'Name') {
    checkCursor(initial.name, steps, false);
  } else {
    requireStream(initial.kind === 'Number' && initial.value === 0);
  }
}

// A descending scan may consume empty lines or move a scalar cursor
// before indexing. The only write must run on every back edge.
function countdown(item, steps, start) {
  const guard = item.condition;
  const { left, right, operator } =
    guard.operator === 'and' ? guard.left : guard;
  if (
    operator !== 'greater' ||
    left.kind !== 'Name' ||
    right.kind !== 'Number' ||
    right.value !== 0
  ) {
    return false;
  }
  const body = item.body.statements;
  const decrement = (step) =>
    step?.kind === 'Assignment' &&
    step.name === left.name &&
    offset(step.value, left.name, 'subtract');
  return (
    (decrement(body[0]) || decrement(body.at(-1))) &&
    steps.slice(start + 1).filter((step) => step.key === left.name).length === 1
  );
}

function scan(item, steps, start, limits) {
  if (countdown(item, steps, start)) {
    return;
  }
  if (
    !lineScan(item) &&
    !characterExit(steps, start) &&
    !interactiveScan(item.condition, steps, start)
  ) {
    cursorScan(item, limits);
  }
}

function cursorScan(item, limits) {
  const guard = item.condition;
  const bound = guard.operator === 'and' ? guard.left : guard;
  const [step] = item.body.statements;
  requireStream(item.body.statements.length === 1);
  requireStream(
    bound.kind === 'Binary' &&
      bound.operator === 'less' &&
      step.kind === 'Assignment' &&
      step.value.kind === 'Binary' &&
      offset(step.value, step.name, 'add')
  );
  const { left, right } = bound;
  if (right.kind === 'Number') {
    requireStream(right.value <= 4096 && named(left, step.name));
    return;
  }
  requireStream(right.kind === 'Name');
  let base;
  if (!named(left, step.name)) {
    requireStream(
      left.kind === 'Binary' &&
        left.operator === 'add' &&
        left.left.kind === 'Name' &&
        left.left.name !== step.name &&
        named(left.right, step.name)
    );
    base = left.left.name;
  }
  limits.push({ key: right.name, base });
}

// Check all writes, including later assignments on an enclosing back edge.
function checkLimits(limits, steps, parameter) {
  for (const { key, base } of limits) {
    const writes = steps.filter((step) => step.key === key);
    requireStream(
      parameter && writes.length === 1 && writes[0].value.kind === 'TextLength'
    );
    const [text] = writes[0].value.arguments;
    if (!named(text, parameter)) {
      requireStream(text.kind === 'Name');
      const sources = steps.filter((step) => step.key === text.name);
      requireStream(
        sources.length === 1 && sources[0].value.kind === 'ReadFile'
      );
    }
    if (base) {
      const updates = steps.filter((step) => step.key === base);
      requireStream(
        updates[0]?.value.kind === 'Number' &&
          updates[0].value.value >= 0 &&
          updates.slice(1).every((step) => offset(step.value, base, 'add'))
      );
    }
  }
}

// A file search starts at [0, count) or [0, count - 1]. Both bounds
// are local to this block, the count is immutable, and every path through
// the loop must either shrink the interval or set low to the line count.
function narrows(items, search, depth = 0) {
  if (!items?.length || depth > 16) {
    return false;
  }
  const { low, high, mid } = search;
  let changed = false;
  walk(items.slice(0, -1), (item) => {
    if (item.kind === 'Assignment' && [low, high, mid].includes(item.name)) {
      changed = true;
    }
  });
  if (changed) {
    return false;
  }
  const last = items.at(-1);
  if (last.kind === 'If') {
    const arm = last.otherwise;
    return (
      narrows(last.then.statements, search, depth + 1) &&
      narrows(arm?.kind === 'If' ? [arm] : arm?.statements, search, depth + 1)
    );
  }
  return last.kind === 'Assignment' && movesBound(last, search);
}

function movesBound(last, { low, high, mid, count, closed }) {
  if (last.name === low) {
    return offset(last.value, mid, 'add') || named(last.value, count);
  }
  return (
    last.name === high &&
    (closed ? offset(last.value, mid, 'subtract') : named(last.value, mid))
  );
}

function searchRange(items, i, scope) {
  const loop = items[i];
  if (loop.kind !== 'While' || i < 2) {
    return;
  }
  const first = items[i - 2];
  const last = items[i - 1];
  const { operator, left, right } = loop.condition;
  const closed = operator === 'lessOrEqual';
  if (
    (!closed && operator !== 'less') ||
    first.kind !== 'Declaration' ||
    last.kind !== 'Declaration' ||
    first.value.kind !== 'Number' ||
    first.value.value !== 0 ||
    !named(left, first.name) ||
    !named(right, last.name)
  ) {
    return;
  }
  return initialRange(first, last, closed, scope);
}

function initialRange(first, last, closed, scope) {
  const limit = closed ? last.value.left : last.value;
  const count = limit?.name;
  const array = scope.get(`${count}:count`);
  if (
    !array ||
    limit?.kind !== 'Name' ||
    (closed && !offset(last.value, count, 'subtract'))
  ) {
    return;
  }
  return { array, count, low: first.name, high: last.name, closed };
}

function searchBounds(items, i, scope) {
  const search = searchRange(items, i, scope);
  if (!search) {
    return;
  }
  const [middle, ...rest] = items[i].body.statements;
  search.mid = middle?.name;
  if (validMiddle(middle, search) && narrows(rest, search)) {
    return search;
  }
}

function validMiddle(item, { low, high }) {
  if (item?.kind !== 'Declaration') {
    return false;
  }
  const { left, right, operator } = item.value;
  return (
    streamDivisions.has(operator) &&
    right.kind === 'Number' &&
    right.value === 2 &&
    left.operator === 'add' &&
    named(left.left, low) &&
    named(left.right, high)
  );
}

// At the insertion point low may equal count. Only the right operand of
// a short-circuit test can use it, never the following body or a later row.
function probeScope(guard, scope, prior) {
  if (
    prior &&
    guard.operator === 'and' &&
    guard.left.operator === 'less' &&
    named(guard.left.left, prior.low) &&
    named(guard.left.right, prior.count)
  ) {
    return new Map(scope).set(`${prior.low}:array`, prior.array);
  }
  return scope;
}

function checkedGuard(item, scope, depth, result) {
  const guard = item.condition;
  if (
    item.kind === 'If' &&
    guard.kind === 'Binary' &&
    guard.operator === 'equal' &&
    guard.left.kind === 'Call'
  ) {
    requireStream(
      guard.left.arguments[0]?.kind === 'Name' &&
        result(guard.left, scope, depth) === 'integer' &&
        scalar(guard.right, scope) === 'integer'
    );
  } else {
    requireStream(
      (!item.otherwise || item.kind === 'If') &&
        scalar(guard, scope) === 'boolean'
    );
  }
  return guard;
}

// A nested query needs a reference to the outer row. Otherwise SQLite
// can cache the first answer and reuse it on every pass.
function setInput(helper, value, scope, depth, calls) {
  if (helper?.literalArity) {
    const types = [...helper.types.values()];
    requireStream(
      depth === 0 &&
        value.callee === helper.name &&
        value.arguments.length === helper.literalArity &&
        value.arguments.every((arg, i) =>
          types[i] === 'text'
            ? arg.kind === 'Text' &&
              arg.value !== '\t' &&
              !/[\0\r\n]/u.test(arg.value)
            : arg.kind === 'Number' &&
              arg.type !== 'real' &&
              Number.isSafeInteger(arg.value)
        )
    );
    return;
  }
  requireStream(
    helper && value.callee === helper.name && value.arguments.length === 1
  );
  const [arg] = value.arguments;
  // A direct nested read seeds a line query. Character reads must be
  // bound in the outer query first, so the seed keeps its input unit.
  const direct = arg.kind === 'ReadLine' && read(arg);
  const input = direct ? undefined : arg.name;
  requireStream(direct || (arg.kind === 'Name' && scope.get(input) === 'text'));
  requireStream(!calls || helper.input === input);
  helper.input = input;
  if (depth && !input) {
    helper.correlated = true;
  }
}

function checkCounter(item, scope) {
  requireStream(
    !item.step &&
      scalar(item.start, scope) === 'integer' &&
      scalar(item.end, scope) === 'integer'
  );
  if (item.start.kind === 'Number' && item.start.value >= 0) {
    scope.set(`${item.variable}:nonnegative`, true);
    if (item.end.kind === 'Number') {
      scope.set(`${item.variable}:range`, item.end.value);
    } else if (item.end.kind === 'Length') {
      const key = item.end.array.name;
      scope.set(`${item.variable}:array`, key);
      scope.set(`${key}:bound`, true);
    } else if (
      item.end.kind === 'Name' &&
      scope.has(`${item.end.name}:count`)
    ) {
      scope.set(`${item.variable}:array`, scope.get(`${item.end.name}:count`));
    }
  }
}

export function usesFilesystem(body) {
  let found = false;
  walk(body, ({ kind }) => {
    if (pathOperations.has(kind)) {
      found = true;
    }
  });
  return found;
}

function controlGuard(
  item,
  scope,
  depth,
  { result, declare, counters, add, prior }
) {
  const { variable: key } = item;
  let guard;
  if (item.kind === 'CountingLoop') {
    checkCounter(item, scope);
    declare(scope, key, 'integer');
    counters.add(key);
    add({ key, value: item.start });
    guard = binary('less', name(key), item.end);
  } else {
    guard = checkedGuard(
      item,
      item.kind === 'If' ? probeScope(item.condition, scope, prior) : scope,
      depth,
      result
    );
  }
  return guard;
}

function guardedScope(item, guard, scope) {
  const bodyScope = new Map(scope);
  // Only the true arm proves that the indexed line exists.
  if (
    item.kind === 'If' &&
    guard.operator === 'less' &&
    guard.left.kind === 'Name' &&
    scope.has(`${guard.left.name}:nonnegative`) &&
    guard.right.kind === 'Length' &&
    scope.has(`${guard.right.array.name}:lines`)
  ) {
    bodyScope.set(`${guard.left.name}:line:${guard.right.array.name}`, true);
  }
  if (
    item.kind === 'If' &&
    guard.operator === 'greater' &&
    guard.left.kind === 'Length' &&
    guard.right.kind === 'Number'
  ) {
    bodyScope.set(`${guard.left.array.name}:highest`, guard.right.value);
  }
  return bodyScope;
}

// A successful nonempty write immediately followed by a read of the
// same literal path guarantees a first and last line, even for a lone LF.
function wroteLine(prior, path) {
  const effect = prior?.expression;
  if (
    prior?.kind !== 'Evaluate' ||
    !['WriteFile', 'AppendFile'].includes(effect.kind) ||
    path?.kind !== 'Text'
  ) {
    return false;
  }
  const [target, data] = effect.arguments;
  return (
    target.kind === 'Text' &&
    target.value === path.value &&
    (data.kind === 'Interpolation' ? data.parts : [data]).some(
      (part) => part.kind === 'Text' && part.value.length > 0
    )
  );
}

function pathVectorType(item, scope, parameter, prior) {
  const { value, name: key } = item;
  requireStream(!parameter || value.kind === 'ReadFileLines');
  if (value.kind === 'ReadFileLines') {
    requireStream(item.kind === 'Declaration');
    scope.set(`${key}:lines`, true);
    if (wroteLine(prior, value.arguments[0])) {
      scope.set(`${key}:highest`, 0);
    }
  }
  return operationType(value, (arg) => scalar(arg, scope, 1));
}

function argumentsType(value, parameter) {
  requireStream(
    !parameter && value.includeProgram === false && !value.arguments?.length
  );
  return 'array<text>';
}

function checkReadFile(value, depth, parameter, helper) {
  requireStream(
    depth === 0 &&
      (parameter
        ? helper.literalArity &&
          value.arguments.length === 1 &&
          named(value.arguments[0], parameter)
        : literalFile(value))
  );
}

function checkEffect(expr, scope, parameter, helper) {
  requireStream(
    (!parameter ||
      (helper.literalArity &&
        expr.kind === 'WriteFile' &&
        named(expr.arguments[0], parameter))) &&
      operationType(expr, (arg) => scalar(arg, scope, 1)) === 'nothing'
  );
}

function validateQuery(
  body,
  helper,
  parameter,
  { limits, steps, calls, reads }
) {
  checkLimits(limits, steps, parameter);
  if (parameter) {
    requireStream(body.statements.at(-1)?.kind === 'Return');
    for (const row of steps) {
      if (!row.key && row.value && !row.evaluate) {
        row.next = steps.length;
      }
    }
  } else {
    requireStream(helper ? calls > 0 : reads > 0 || usesFilesystem(body));
    requireStream(!helper?.input || reads > 0);
  }
}

function bindAssignment(
  item,
  type,
  scope,
  { declare, assigned, counters, parameter }
) {
  const { name: key, value } = item;
  if (item.kind === 'Declaration') {
    requireStream(item.type === type);
    declare(scope, key, type);
    if (
      value.kind === 'Length' &&
      scope.has(`${value.array.name}:lines`) &&
      !assigned.has(key)
    ) {
      scope.set(`${key}:count`, value.array.name);
    }
  } else {
    requireStream(
      item.operator === '=' &&
        scope.get(key) === type &&
        !counters.has(key) &&
        !scope.has(`${key}:bound`) &&
        !scope.has(`${key}:lines`) &&
        key !== parameter
    );
  }
}

function finishLoop(
  item,
  start,
  { helper, search, assigned, steps, limits, cursors, add, turns }
) {
  const key = item.variable;
  if (item.kind === 'While') {
    if (
      !helper?.closed &&
      !turns &&
      !search &&
      !strideScan(item, steps, start, assigned) &&
      !rowScan(item, steps, start, assigned, cursors)
    ) {
      scan(item, steps, start, limits);
    }
    add({ next: start });
  }
  if (item.kind === 'CountingLoop') {
    if (helper?.closed) {
      const writes = new Set(steps.slice(start + 1).map((step) => step.key));
      walk(item.end, (part) =>
        requireStream(part.kind !== 'Name' || !writes.has(part.name))
      );
    }
    add({ key, value: binary('add', name(key), number(1)), next: start });
  }
}

function control(item, scope, depth, search, prior, context) {
  const { result, declare, counters, add, steps, visit } = context;
  const controls = { result, declare, counters, add, prior };
  const guard = controlGuard(item, scope, depth, controls);
  const start = steps.length;
  const tests =
    context.helper?.closed && item.kind === 'While'
      ? loopGuards(guard)
      : [guard];
  for (const test of tests) {
    add({ guard: test });
  }
  const bodyScope = guardedScope(item, guard, scope);
  if (search) {
    bodyScope.set(`${search.mid}:array`, search.array);
  }
  visit(item.body ?? item.then, bodyScope, depth + 1);
  requireStream(steps.length > start + tests.length);
  if (item.otherwise) {
    const jump = steps.length;
    add({});
    steps[start].next = steps.length;
    const arm = item.otherwise;
    visit(arm.kind === 'If' ? { statements: [arm] } : arm, scope, depth + 1);
    requireStream(steps.length > jump + 1);
    steps[jump].next = steps.length;
    return;
  }
  finishLoop(item, start, { ...context, search });
  for (let i = start; i < start + tests.length; i++) {
    steps[i].next = steps.length;
  }
}

function checkLocalView(item, helper, depth, type, assigned) {
  const { name: key, value } = item;
  // Keep block-local text views immutable, as in the scalar input planner.
  if (
    helper?.closed &&
    depth > 0 &&
    type === 'text' &&
    item.kind === 'Declaration' &&
    ['Name', 'TextSlice'].includes(value.kind)
  ) {
    requireStream(!assigned.has(key));
  }
}

function queryScope(parameter, helper, turns, declare, counters) {
  const scope = new Map();
  if (parameter) {
    // Only literal calls recheck each dynamic index and divisor.
    if (helper.closed) {
      scope.set(':closed', true);
    }
    declare(scope, parameter, 'text');
    for (const { name: size, type } of helper.parameters.slice(1)) {
      declare(scope, size, type);
      counters.add(size);
    }
  }
  if (turns) {
    scope.set(':turns', true);
  }
  return scope;
}

function turnType(item, turns) {
  if (!turns) {
    return;
  }
  const { value } = item;
  if (value.kind === 'ArrayLiteral') {
    requireStream(
      item.kind === 'Declaration' &&
        value.elements.length > 0 &&
        value.elements.length <= 64
    );
    if (
      value.elements.every(
        (v) => v.kind === 'Text' && !/[\0\r\n\t]/u.test(v.value)
      )
    ) {
      return 'array<text>';
    }
    requireStream(
      value.elements.every(
        (v) =>
          v.kind === 'Number' &&
          v.type !== 'real' &&
          Number.isSafeInteger(v.value) &&
          v.value >= 0
      )
    );
    return 'array';
  }
}

function query(body, helper, parameter, assigned = new Set()) {
  let draws = false,
    chars = false;
  walk(body, (part) => {
    chars ||= part.kind === 'ReadCharacter';
    if (part.kind === 'RandomBelow') {
      draws = true;
    }
  });
  const turns = draws && !chars;
  requireStream(!draws || !helper);
  const types = new Map();
  const steps = [];
  const counters = new Set();
  const cursors = new Set();
  const limits = [];
  let reads = 0;
  let calls = 0;
  function declare(scope, key, type) {
    requireStream(
      columnIdentifier(key) && !types.has(key) && types.size < streamColumns
    );
    types.set(key, type);
    scope.set(key, type);
  }
  function add(row) {
    requireStream(steps.length < flowLimit);
    steps.push({ next: steps.length + 1, ...row });
  }
  function result(value, scope, depth) {
    if (!parameter && read(value)) {
      reads++;
      return 'text';
    }
    if (!parameter && value.kind === 'Call') {
      setInput(helper, value, scope, depth, calls);
      calls++;
      return helper.returnType;
    }
    return scalar(value, scope);
  }
  function assignment(item, scope, depth, previous) {
    const { name: key, value } = item;
    let type;
    if (value.kind === 'NewArray') {
      type = declareArray(item, scope);
    } else if (value.kind === 'ProcessArguments') {
      type = argumentsType(value, parameter);
      reads++;
    } else if (['ListDirectory', 'ReadFileLines'].includes(value.kind)) {
      if (parameter) {
        checkReadFile(value, depth, parameter, helper);
      }
      type = pathVectorType(item, scope, parameter, previous);
      if (value.kind === 'ReadFileLines') {
        reads++;
      }
    } else if (value.kind === 'ReadFile') {
      checkReadFile(value, depth, parameter, helper);
      reads++;
      type = 'text';
    } else {
      type =
        draws && drawValue(value)
          ? 'integer'
          : (turnType(item, turns) ?? result(value, scope, depth));
    }
    requireStream(
      type !== 'boolean' && !(value.kind === 'Name' && value.name === key)
    );
    checkLocalView(item, helper, depth, type, assigned);
    bindAssignment(item, type, scope, {
      declare,
      assigned,
      counters,
      parameter,
    });
    add({ key, value });
  }
  function visit(block, scope, depth) {
    requireStream(depth <= 16);
    let prior;
    for (const [i, item] of block.statements.entries()) {
      const search = searchBounds(block.statements, i, scope);
      switch (item.kind) {
        case 'While':
        case 'If':
        case 'CountingLoop':
          control(item, new Map(scope), depth, search, prior, context);
          break;
        case 'IndexAssignment':
          checkIndex(item.name, item.index, scope);
          requireStream(scalar(item.value, scope) === 'integer');
          add({ key: item.name, value: item });
          break;
        case 'Assignment':
        case 'Declaration':
          assignment(item, scope, depth, block.statements[i - 1]);
          break;
        case 'Return':
          requireStream(
            parameter && scalar(item.value, scope) === helper.returnType
          );
          add({ value: item.value });
          break;
        case 'Evaluate':
          checkEffect(item.expression, scope, parameter, helper);
          add({ value: item.expression, fragment: true, evaluate: true });
          break;
        case 'Print':
          requireStream(
            !parameter && result(item.value, scope, depth) !== 'boolean'
          );
          add({ value: item.value, fragment: item.newline === false });
          break;
        case 'Blank':
        case 'Comment':
          break;
        default:
          requireStream(false);
      }
      prior = search;
    }
  }
  const context = {
    turns,
    result,
    declare,
    visit,
    counters,
    add,
    steps,
    helper,
    assigned,
    limits,
    cursors,
  };
  const scope = queryScope(parameter, helper, turns, declare, counters);
  visit(body, scope, 0);
  if (turns) {
    checkTurns(steps);
  }
  requireStream(types.size * steps.length <= 16 * flowLimit);
  for (const key of cursors) {
    checkCursor(key, steps, true);
  }
  validateQuery(body, helper, parameter, { limits, steps, calls, reads });
  return { types, steps };
}

function functionQuery(helper, assigned, main) {
  const [param, ...sizes] = helper.parameters;
  const paths = usesFilesystem(helper.body);
  const lines = helper.body.statements.some(
    (row) => row.value?.kind === 'ReadFileLines'
  );
  const closed = !paths && literalCalls(helper.body, main);
  const literalArity =
    closed ||
    lines ||
    (paths &&
      (sizes.length > 0 ||
        helper.body.statements.some((row) => row.value?.kind === 'ReadFile')) &&
      sizes.every((size) => size.type === 'integer'))
      ? helper.parameters.length
      : 0;
  requireStream(
    identifier(helper.name.replaceAll('-', '_')) &&
      (helper.parameters.length === 1 || literalArity) &&
      param.type === 'text' &&
      identifier(param.name) &&
      sizes.every(
        (p) => ['text', 'integer'].includes(p.type) && identifier(p.name)
      ) &&
      ['integer', 'text'].includes(helper.returnType)
  );
  return {
    name: helper.name,
    returnType: helper.returnType,
    literalArity,
    closed,
    ...query(
      lines
        ? {
            ...helper.body,
            statements: lowerEach(helper.body.statements, 'text'),
          }
        : helper.body,
      { ...helper, literalArity, closed },
      param.name,
      assigned
    ),
  };
}

export function planStream(program) {
  if (!closedMain(program) || program.functions?.length > 1) {
    return undefined;
  }
  try {
    // A generated counter must never be visible in the source or lifted body.
    const assigned = new Set();
    walk([program.main, ...(program.functions ?? [])], (item) => {
      // A later iteration may observe a changed line count.
      if (item.kind === 'Assignment') {
        assigned.add(item.name);
      }
      requireStream(
        !item.name?.startsWith?.('uteach__') &&
          !item.variable?.startsWith?.('uteach__')
      );
    });
    const [fn] = program.functions ?? [];
    const helper = fn && functionQuery(fn, assigned, program.main);
    const statements = lowerEach(program.main.statements, 'text');
    const main = query(
      { ...program.main, statements },
      helper,
      undefined,
      assigned
    );
    if (helper?.closed) {
      checkLiteralCalls(helper, main);
    }
    return { main, helper };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    if (globalThis.process?.env?.UT_SQL_TRACE) {
      console.error('SQLite stream planner declined program', error.stack);
    }
    return undefined;
  }
}
