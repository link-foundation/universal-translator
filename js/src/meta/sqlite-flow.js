// One recursive row per integer statement. A row changes at most one
// column, so later statements see prior writes even inside nested loops.
import {
  closedMain,
  condition,
  evaluateCondition,
  evaluateInteger,
  integerExpression,
} from './sql-recurrence.js';
import {
  newVector,
  arrayLiteral,
  vectorTerm,
  vectorUpdate,
  vectorMemory,
  maxIntegerBytes,
  words,
  lowerEach,
  liftEach,
} from './sqlite-vector.js';
import { trackedRead } from './sqlite-cursors.js';
import { sqliteWritesUnescaped } from './sql-values.js';
import { block, name, node, number, rewrite, text, walk } from './tree.js';

// Count distinct instructions separately from the rows executed by loops.
export const flowLimit = 128;
// The original 32-column by 128-transition plan sets the cell budget.
// Wider plans trade transitions for columns, including during execution.
const baseWidth = 32;
export const flowBindingLimit = 64;
const rowAllowance = (rows, width) =>
  Math.floor((rows * baseWidth) / Math.max(width, baseWidth));
export const flowStepLimit = (width) => rowAllowance(flowLimit, width);
const fail = (reason) => {
  throw new RangeError(reason ?? 'Unsupported integer control flow');
};
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const loop = (item) => ['While', 'CountingLoop'].includes(item.kind);
const requireFlow = (ok) => {
  if (!ok) {
    fail();
  }
};

// vectorTerm reserves @ slots for array operands. Use lazy SQL only
// where the right side needs a guarded read. Keep ordinary SQL AND/OR
// eager when recompiling a recovered plan, including older queries.
function vectorGuard(operator, left, right, lazy) {
  const result = binary(operator, left, right);
  walk(right, (item) => {
    if (item.kind === 'Name' && item.name.startsWith('@')) {
      result.lazy = lazy;
    }
  });
  return result;
}

function conditionalGuard(expr, read, invalid) {
  const [test, yes, no] = expr.arguments;
  const literal = (v, n) =>
    v?.kind === 'Number' && v.type !== 'real' && v.value === n;
  const and = literal(no, 0);
  if (expr.arguments.length !== 3 || (!and && !literal(yes, 1))) {
    return invalid('expected a short-circuit SQLite guard');
  }
  const result = vectorGuard(
    and ? 'and' : 'or',
    read(test),
    read(and ? yes : no),
    true
  );
  return result.lazy ? result : invalid('expected a guarded array operand');
}

export function flowGuard(expr, scope, invalid, sql = true) {
  const read = (value) => flowGuard(value, scope, invalid, sql);
  if (sql && expr?.kind === 'Call' && expr.callee.toLowerCase() === 'iif') {
    return conditionalGuard(expr, read, invalid);
  }
  if (
    expr?.kind === (sql ? 'SqlBinary' : 'Binary') &&
    ['and', 'or'].includes(expr.operator)
  ) {
    return vectorGuard(
      expr.operator,
      read(expr.left),
      read(expr.right),
      !sql && expr.lazy !== false
    );
  }
  return condition(expr, scope, invalid, sql);
}

export function evaluateGuard(test, evaluate) {
  if (test.kind === 'Boolean') {
    return test.value;
  }
  if (['and', 'or'].includes(test.operator)) {
    const left = evaluateGuard(test.left, evaluate);
    if (test.lazy && left === (test.operator === 'or')) {
      return left;
    }
    const right = evaluateGuard(test.right, evaluate);
    return test.operator === 'and' ? left && right : left || right;
  }
  return evaluateCondition(test, evaluate);
}

function fixedOutput(expr, sql) {
  const args =
    expr.kind === 'Call' && expr.callee.toLowerCase() === 'printf'
      ? expr.arguments
      : [];
  const value = sql
    ? args.length === 2 && args[0].kind === 'Text' && args[0].value === '%.14g'
      ? args[1]
      : undefined
    : expr;
  if (
    value?.kind === (sql ? 'SqlBinary' : 'Binary') &&
    value.operator === 'realDivide' &&
    value.right.kind === 'Number' &&
    value.right.type === 'real' &&
    value.right.value === 16
  ) {
    return value.left;
  }
}
// The format contains only %s conversions. Keep all user text in the
// arguments, including literal percent signs and quotes.
export function flowOutput(expr, scope, invalid, sql = true) {
  const real = fixedOutput(expr, sql);
  if (real) {
    return binary('realDivide', integerExpression(real, scope, invalid, sql), {
      ...number(16),
      type: 'real',
    });
  }
  function part(item) {
    if (fixedOutput(item, sql)) {
      return flowOutput(item, scope, invalid, sql);
    }
    if (item.kind !== 'Text') {
      return integerExpression(item, scope, invalid, sql);
    }
    if (!sqliteWritesUnescaped(item.value)) {
      return invalid('unsafe text in SQLite output');
    }
    return text(item.value);
  }
  let parts;
  if (!sql && expr.kind === 'Interpolation') {
    parts = expr.parts;
  } else if (
    sql &&
    expr.kind === 'Call' &&
    expr.callee.toLowerCase() === 'printf'
  ) {
    const [format, ...args] = expr.arguments;
    if (format?.kind !== 'Text' || format.value !== '%s'.repeat(args.length)) {
      return invalid('invalid SQLite output format');
    }
    parts = args;
  } else {
    return part(expr);
  }
  if (!parts.length || parts.length > 32) {
    return invalid('invalid SQLite output arity');
  }
  return node('Interpolation', { parts: parts.map(part), type: 'text' });
}

const textValue = (value) =>
  value?.kind === 'Text' || value?.kind === 'Interpolation';

const storedText = (value, columns) =>
  textValue(value) || (value?.kind === 'Name' && columns.has(value.name));

function validateProjection(expr, key, guard, keys) {
  const printable = !guard && (!key || keys.has(key));
  for (const term of expr.parts ?? [expr]) {
    if (!printable || term.kind !== 'Name') {
      walk(term, (node) => {
        if (node.kind === 'Name' && keys.has(node.name)) {
          fail(
            `SQLite flow uses text column ${node.name} in ${term.kind} for ${key ?? 'guard or output'}`
          );
        }
      });
    }
  }
}

// A text column can be projected or interpolated, never coerced to a
// number. Validate even unreachable assignments before simulating the rows.
function textColumns(steps) {
  // Initializers dominate reads, so even chains of copies need just one pass.
  const keys = new Set();
  for (const { key, value } of steps) {
    if (key && storedText(value, keys)) {
      keys.add(key);
    }
  }
  if (!keys.size) {
    return keys;
  }
  for (const { key, guard, value } of steps) {
    if (key && keys.has(key) !== storedText(value, keys)) {
      fail(`SQLite flow mixes text and ${value?.kind} in ${key}`);
    }
    const expr = guard ?? value;
    if (!expr) {
      continue;
    }
    validateProjection(expr, key, guard, keys);
  }
  return keys;
}

// An append-only string can be emitted in fragments. The generated query
// keeps its accumulator empty and groups the fragments by initialization.
// Check all use sites, then prove one print per initialization on the
// actual closed path, including empty lines and exits from nested loops.
function appendOnly(steps, columns) {
  if (columns.size !== 1) {
    return false;
  }
  const [key] = columns;
  const self = (term) => term?.kind === 'Name' && term.name === key;
  return steps.every((row) => {
    const { value } = row;
    if (row.key === key) {
      return (
        (value.kind === 'Text' && value.value === '') ||
        (value.kind === 'Interpolation' &&
          self(value.parts[0]) &&
          !value.parts.slice(1).some(self))
      );
    }
    return row.key || !value || self(value);
  });
}

function textMemory(steps, evaluate, memory) {
  // A rejected range can reach this more general planner. Retain the
  // projection limits for queries that can emit text.
  const mixed =
    memory?.strings.size || steps.some(({ value }) => textValue(value));
  const columns = textColumns(steps);
  const sizes = new Map();
  let lines = 20_000;
  let remaining = 8_000_000;
  // Each recursive row carries all live strings. Track their lengths
  // without building potentially exponential intermediate strings.
  let carried = 0;
  let storage = 64_000_000;
  let groupedStorage = storage;
  let eligible = appendOnly(steps, columns);
  let open = false;
  function width(expr) {
    let length = 0;
    for (const part of expr.parts ?? [expr]) {
      if (part.kind === 'Index' && memory?.strings.has(part.array.name)) {
        length += memory.textWidth(part);
        continue;
      }
      if (part.kind === 'Name' && columns.has(part.name)) {
        requireFlow(sizes.has(part.name));
        length += sizes.get(part.name);
        continue;
      }
      const real = fixedOutput(part, false);
      const value = part.kind === 'Text' ? part.value : evaluate(real ?? part);
      if (real) {
        requireFlow(Math.abs(value) <= 1600000000);
      }
      // Integer interpolation stringifies a computed -0 as "0" in
      // JavaScript, matching SQLite. A bare numeric output can show -0.
      if (real || expr.kind !== 'Interpolation') {
        requireFlow(!Object.is(value, -0));
      }
      length += String(value).length;
    }
    return length;
  }
  return {
    columns,
    advance() {
      const tables = memory?.carried() ?? 0;
      storage -= carried + tables;
      groupedStorage -= tables;
      if (storage < 0 && (!eligible || groupedStorage < 0)) {
        fail('SQLite text exceeds the recursive storage budget');
      }
    },
    write(key, value) {
      const length = width(value);
      if (eligible) {
        const start = value.kind === 'Text';
        eligible = start !== open;
        open = true;
        groupedStorage -= start ? 0 : length - sizes.get(key);
      }
      carried += length - (sizes.get(key) ?? 0);
      requireFlow(carried <= 8_000_000);
      sizes.set(key, length);
    },
    grouped(requested) {
      const grouped = requested ?? storage < 0;
      requireFlow(
        grouped ? eligible && !open && groupedStorage >= 0 : storage >= 0
      );
      return grouped;
    },
    output(value) {
      eligible &&= open;
      open = false;
      requireFlow(!mixed || --lines >= 0);
      remaining -= 1 + width(value);
      requireFlow(!mixed || remaining >= 0);
    },
  };
}

function rowBudget(memory, width) {
  // All plans share the row and transition limits. Charge the live
  // vector payload separately, even for a plan with just one small table.
  const rowLimit = rowAllowance(2_400_000, width);
  // Limit cumulative copying, not live allocation. Allow up to 512 MiB
  // only when the combined payload stays within 4 KiB on every row.
  let limit = 512 * 1024 * 1024;
  let bytes = 0;
  let rows = rowLimit;
  return (pc) => {
    if (memory) {
      const size = memory.bytes();
      if (size > 4096) {
        limit = 20_000 * 1024 * maxIntegerBytes;
      }
      bytes += size;
      if (bytes > limit && rowLimit - rows >= 20_000) {
        throw new RangeError(
          `SQLite vector budget exceeded at statement ${pc}`
        );
      }
    }
    if (--rows < 0) {
      throw new RangeError(
        `SQLite flow exceeds ${rowLimit} rows at statement ${pc}`
      );
    }
    return rowLimit - rows;
  };
}

function bounded(steps, width, grouped) {
  const values = new Map();
  const memory = vectorMemory(steps, values, fail);
  const evaluate = (expr) =>
    evaluateInteger(memory ? memory.resolve(expr) : expr, values, fail);
  let pc = 0;
  // Count guards, jumps (including counter increments) and output separately
  // from straight-line assignments. Every arithmetic operation is still
  // evaluated and a second cap bounds the total number of recursive rows.
  let transitions = 600_000;
  const chargeRow = rowBudget(memory, width);
  const strings = textMemory(steps, evaluate, memory);
  let rows = 0;
  while (pc < steps.length) {
    const row = steps[pc];
    rows = chargeRow(pc);
    if ((!row.key || row.next !== pc + 1) && --transitions < 0) {
      throw new RangeError(
        `SQLite flow exceeds 600000 transitions at statement ${pc}`
      );
    }
    strings.advance();
    if (row.guard) {
      pc = evaluateGuard(row.guard, evaluate) ? pc + 1 : row.next;
    } else {
      if (memory?.arrays.has(row.key)) {
        memory.write(row.key, row.value);
      } else if (strings.columns.has(row.key)) {
        strings.write(row.key, row.value);
      } else if (row.key) {
        values.set(row.key, evaluate(row.value));
      } else if (row.value) {
        strings.output(row.value);
      }
      pc = row.next;
    }
  }
  if (!strings.grouped(grouped)) {
    return false;
  }
  // Include the group counter in both plan and execution limits.
  requireFlow(
    width < flowBindingLimit && steps.length <= flowStepLimit(width + 1)
  );
  requireFlow(rows <= rowAllowance(2_400_000, width + 1));
  return true;
}

// A counting loop evaluates its end once, while a recursive query
// repeats the test. Include writes in nested loops and conditional arms.
function requireStableEnd(steps, start) {
  const writes = new Set(steps.slice(start + 1).map((row) => row.key));
  walk(steps[start].guard.right, (part) => {
    if (part.kind === 'Name') {
      requireFlow(!writes.has(part.name));
    }
  });
}

function requireIndependentCursor(test, steps, start, scope) {
  // A read-only lookup can advance a cursor. Keep the indexed recurrence
  // restriction on feedback from a vector modified in the same loop.
  const tested = new Set();
  walk(test, (part) => {
    if (part.kind === 'Name') {
      tested.add(part.name);
    }
  });
  const body = steps.slice(start + 1);
  const written = new Set(body.map((row) => row.key));
  for (const [position, row] of body.entries()) {
    if (
      tested.has(row.key) &&
      row.value.kind !== 'IndexAssignment' &&
      !trackedRead(body, position)
    ) {
      walk(row.value, (part) => {
        if (part.kind === 'Index') {
          // A vector declared inside this loop is freshly initialized
          // on every pass. Only an outer vector can carry feedback.
          requireFlow(
            !scope.has(part.array.name) || !written.has(part.array.name)
          );
        }
      });
    }
  }
}
function bindColumn(names, scope, key) {
  // A previous sibling can leave a value in this column. The initializer
  // dominates all reads in the new scope. Reject overlapping lifetimes.
  requireFlow(!scope.has(key));
  if (names.has(key)) {
    scope.set(key, key);
    return;
  }
  requireFlow(
    (/^[a-z][a-z0-9]*(?:[_-][a-z0-9]+)*$/u.test(key) ||
      (!/\p{ASCII}/u.test(key) && /^\p{Letter}$/u.test(key))) &&
      ![...names].some(
        (id) => id.replaceAll('-', '_') === key.replaceAll('-', '_')
      ) &&
      names.size < flowBindingLimit
  );
  names.add(key);
  scope.set(key, key);
}
function scalar(item, scope, counters, declare, strings) {
  const key = item.name;
  const isText = textValue(item.value);
  const value = vectorTerm(
    item.value,
    scope,
    fail,
    false,
    isText ? flowOutput : integerExpression
  );
  requireFlow(value.kind !== 'Name' || value.name !== key);
  if (item.kind === 'Declaration') {
    const string = storedText(value, strings);
    requireFlow(item.type === (string ? 'text' : 'integer'));
    declare(scope, key);
    if (string) {
      strings.add(key);
    }
  } else {
    requireFlow(item.operator === '=' && scope.has(key) && !counters.has(key));
  }
  return { key, value };
}

function compile(statements, requested) {
  const names = new Set();
  const strings = new Set();
  const steps = [];
  const counters = new Set();
  const loops = [];
  const declare = (scope, key) => bindColumn(names, scope, key);
  function add(row) {
    requireFlow(steps.length < flowLimit);
    steps.push({ next: steps.length + 1, ...row });
  }
  // A continue executes the same increment as the normal end of a
  // counting loop. A break skips it and exits the innermost loop.
  function backEdge({ start, key }) {
    if (key) {
      add({ key, value: binary('add', name(key), number(1)), next: start });
    } else {
      add({ next: start });
    }
  }
  function jump(action) {
    const frame = loops.at(-1);
    requireFlow(frame);
    if (action === 'continue') {
      backEdge(frame);
    } else {
      requireFlow(action === 'break');
      frame.exits.push(steps.length);
      add({});
    }
  }
  function control(item, scope, depth) {
    const counted = item.kind === 'CountingLoop';
    let test;
    const key = item.variable;
    if (counted) {
      requireFlow(!item.step);
      // Resolve the bound before introducing the counter itself.
      const end = vectorTerm(item.end, scope, fail, false);
      const value = integerExpression(item.start, scope, fail, false);
      scope = new Map(scope);
      declare(scope, key);
      counters.add(key);
      add({ key, value });
      test = binary('less', name(key), end);
    } else {
      requireFlow(!item.otherwise || item.kind === 'If');
      test =
        item.condition.kind === 'Boolean'
          ? node('Boolean', { value: item.condition.value })
          : vectorTerm(item.condition, scope, fail, false, flowGuard);
    }
    const start = steps.length;
    add({ guard: test });
    if (loop(item)) {
      loops.push({ start, key: counted ? key : undefined, exits: [] });
    }
    visit((item.body ?? item.then).statements, new Map(scope), depth + 1);
    requireFlow(steps.length > start + 1);
    if (item.otherwise) {
      // Only the true arm executes the forward jump over the false arm.
      const jump = steps.length;
      add({});
      steps[start].next = steps.length;
      const arm = item.otherwise;
      visit(
        arm.kind === 'If' ? [arm] : arm.statements,
        new Map(scope),
        depth + 1
      );
      requireFlow(steps.length > jump + 1);
      steps[jump].next = steps.length;
      return;
    }
    if (counted) {
      counters.delete(key);
      requireStableEnd(steps, start);
    }
    if (item.kind === 'While') {
      requireIndependentCursor(test, steps, start, scope);
    }
    if (loop(item)) {
      const frame = loops.pop();
      backEdge(frame);
      for (const exit of frame.exits) {
        steps[exit].next = steps.length;
      }
    }
    steps[start].next = steps.length;
  }
  // Replacing a vector uses the same state column. vectorMemory simulates
  // each allocation in order and rejects scalar columns and stale indices.
  function allocate(item, scope, depth) {
    const { name: key, value } = item;
    requireFlow(depth === 0 || item.kind === 'Declaration' || words(value));
    const initial =
      value.kind === 'NewArray'
        ? newVector(value, scope, fail, false)
        : arrayLiteral(value.elements, scope, fail, false);
    if (item.kind === 'Declaration') {
      requireFlow(
        item.type === (words(initial) ? 'array<text>' : 'array') &&
          !names.has(key)
      );
      declare(scope, key);
    } else {
      requireFlow(item.operator === '=' && scope.has(key));
    }
    add({ key, value: initial });
  }
  function visit(items, scope, depth) {
    requireFlow(depth <= 16);
    for (const item of lowerEach(items)) {
      if (loop(item) || item.kind === 'If') {
        control(item, scope, depth);
      } else if (item.kind === 'LoopControl') {
        jump(item.action);
      } else if (item.kind === 'Print' && item.newline !== false) {
        add({ value: vectorTerm(item.value, scope, fail, false, flowOutput) });
      } else if (
        ['Declaration', 'Assignment'].includes(item.kind) &&
        ['ArrayLiteral', 'NewArray'].includes(item.value.kind)
      ) {
        allocate(item, scope, depth);
      } else if (item.kind === 'IndexAssignment') {
        requireFlow(scope.has(item.name));
        add({
          key: item.name,
          value: vectorUpdate(item, item.name, scope, fail, false),
        });
      } else if (['Declaration', 'Assignment'].includes(item.kind)) {
        add(scalar(item, scope, counters, declare, strings));
      } else if (!['Comment', 'Blank'].includes(item.kind)) {
        fail();
      }
    }
  }
  visit(statements, new Map(), 0);
  // Closed decisions still need a program counter even with no state columns.
  requireFlow(names.size || steps.some((row) => row.guard));
  requireFlow(steps.some((row) => row.value && !row.key));
  if (steps.length > flowStepLimit(names.size)) {
    fail(
      `SQLite flow exceeds the plan budget with ${steps.length} steps and ${names.size} columns`
    );
  }
  const grouped = bounded(steps, names.size, requested);
  return { names: [...names], steps, grouped };
}

export function planIntegerFlow(program, { onRejection } = {}) {
  const statements = closedMain(program);
  if (!statements || program.functions?.length) {
    return undefined;
  }
  try {
    return compile(statements);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    onRejection?.(error);
    return undefined;
  }
}

function recoverControl(rows, start, end, lifted, read) {
  const { guard, next } = rows[start];
  requireFlow(next > start + 1 && next <= end);
  const last = rows[next - 1];
  // A jump past the enclosing block can be a break, never an else.
  if (!last.value && !last.guard && last.next > next && last.next <= end) {
    requireFlow(next > start + 2);
    return node('If', {
      condition: guard,
      then: read(start + 1, next - 1),
      otherwise: read(next, last.next),
    });
  }
  if (last.next !== start) {
    return node('If', { condition: guard, then: read(start + 1, next) });
  }
  const targets = { start, exit: next };
  const second = rows[start + 1];
  if (!last.key && second.guard && second.next === next) {
    return node('While', {
      condition: binary('and', guard, second.guard),
      body: read(start + 2, next - 1, targets),
    });
  }
  const body = read(start + 1, next - 1, targets);
  if (!last.key) {
    return node('While', { condition: guard, body });
  }
  const initial = lifted.pop();
  requireFlow(initial?.kind === 'Declaration' && initial.name === last.key);
  return node('CountingLoop', {
    variable: last.key,
    start: initial.value,
    end: guard.right,
    body,
  });
}

function readLoopJump(targets, { next, value }) {
  if (targets && next === targets.start) {
    return node('LoopControl', { action: 'continue' });
  }
  if (targets && next === targets.exit && !value) {
    return node('LoopControl', { action: 'break' });
  }
  return undefined;
}

// Infer block boundaries from the SQL successors. Recompilation checks
// dominance, the complete control graph and the precise counter increment.
export function readFlowBlock(plan, types = new Map(), returns = false) {
  const { steps } = plan;
  const typeOf = (value, key) =>
    ['ArrayLiteral', 'NewArray'].includes(value.kind)
      ? words(value)
        ? 'array<text>'
        : 'array'
      : (types.get(key) ?? (textValue(value) ? 'text' : 'integer'));
  const successor = (key, i) =>
    returns && !key && !steps[i].evaluate ? steps.length : i + 1;
  function read(start, end, depth = 0, declared = new Set(), targets) {
    requireFlow(depth <= 16);
    const items = [];
    for (let i = start; i < end;) {
      const { key, value, guard, next } = steps[i];
      if (guard) {
        const control = recoverControl(steps, i, end, items, (a, b, inner) =>
          read(a, b, depth + 1, new Set(declared), inner ?? targets)
        );
        if (control.kind === 'CountingLoop') {
          declared.delete(control.variable);
        }
        items.push(control);
        i = control.otherwise ? steps[next - 1].next : next;
        continue;
      }
      const jump = readLoopJump(targets, steps[i]);
      if (jump) {
        items.push(jump);
        i++;
        continue;
      }
      requireFlow(value && next === successor(key, i));
      if (steps[i].evaluate) {
        items.push(node('Evaluate', { expression: value }));
      } else if (!key) {
        items.push(
          returns
            ? node('Return', { value })
            : node('Print', { value, newline: !steps[i].fragment })
        );
      } else if (value.kind === 'IndexAssignment') {
        items.push(value);
      } else if (declared.has(key)) {
        items.push(node('Assignment', { name: key, operator: '=', value }));
      } else {
        declared.add(key);
        items.push(
          node('Declaration', {
            name: key,
            type: typeOf(value, key),
            mutable: true,
            value,
          })
        );
      }
      i++;
    }
    return block(items);
  }
  return read(0, steps.length);
}

export function liftIntegerFlow(plan, invalid) {
  try {
    const types = new Map(
      [...textColumns(plan.steps)].map((key) => [key, 'text'])
    );
    // A reader may recognize an indexed scan inside another loop or branch.
    // Recover each block at the same depth where visit lowered it.
    const { statements } = rewrite(readFlowBlock(plan, types), (v) =>
      v.kind === 'Block' ? block(liftEach(v.statements)) : v
    );
    const checked = compile(statements, plan.grouped);
    requireFlow(JSON.stringify(checked) === JSON.stringify(plan));
    // After checking every allocation, expose only the portable array.
    walk(statements, (v) => {
      if (v.kind === 'NewArray') {
        delete v.nonempty;
      }
      if (v.kind === 'Binary') {
        delete v.lazy;
      }
    });
    return node('Statements', { statements });
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return invalid('invalid or unbounded integer control flow', error);
  }
}
