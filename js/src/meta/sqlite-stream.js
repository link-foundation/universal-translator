// A stream query advances one statement per SQLite row. A nested scalar
// query consumes a single line and stops at the helper's first return.
import { closedMain } from './sql-recurrence.js';
import { flowLimit } from './sqlite-flow.js';
import { name, node, number } from './tree.js';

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
export const streamOperations = new Map([
  ['TextItem', ['ut_scalar_at', 'text', 'text', 'integer']],
  ['TextSlice', ['ut_scalar_slice', 'text', 'text', 'integer', 'integer']],
  ['TextLength', ['ut_scalar_length', 'integer', 'text']],
  ['TextUtf16Length', ['ut_utf16_length', 'integer', 'text']],
  ['TextCompare', ['ut_compare', 'integer', 'text', 'text']],
]);
const identifier = (key) => /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u.test(key);
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
function requireStream(valid) {
  if (!valid) {
    throw new RangeError('Unsupported SQLite input flow');
  }
}

function scalar(expr, scope, depth = 0) {
  requireStream(depth <= 32);
  const recurse = (child) => scalar(child, scope, depth + 1);
  switch (expr.kind) {
    case 'Name':
      requireStream(scope.has(expr.name));
      return scope.get(expr.name);
    case 'Text':
      requireStream(
        expr.value.length === 1 ||
          !['\0', '\r', '\n'].some((c) => expr.value.includes(c))
      );
      return 'text';
    case 'Number':
      requireStream(Number.isSafeInteger(expr.value));
      return 'integer';
    case 'Binary':
      if (expr.operator === 'and' || expr.operator === 'or') {
        requireStream(
          recurse(expr.left) === 'boolean' && recurse(expr.right) === 'boolean'
        );
        return 'boolean';
      }
      requireStream(streamOperators.has(expr.operator));
      if (expr.operator === 'remainder') {
        requireStream(expr.right.kind === 'Number' && expr.right.value !== 0);
      }
      requireStream(
        recurse(expr.left) === 'integer' && recurse(expr.right) === 'integer'
      );
      return ['add', 'subtract', 'multiply', 'remainder'].includes(
        expr.operator
      )
        ? 'integer'
        : 'boolean';
    default: {
      const spec = streamOperations.get(expr.kind);
      requireStream(spec && expr.arguments.length === spec.length - 2);
      requireStream(expr.arguments.every((e, i) => recurse(e) === spec[i + 2]));
      return spec[1];
    }
  }
}

const read = (expr) =>
  ['ReadLine', 'ReadCharacter'].includes(expr?.kind) && !expr.arguments.length;

// Each pass must consume another input or advance the bounded cursor.
function lineScan(item) {
  const guard = item.condition;
  if (guard.operator === 'notEqual' && guard.left.kind === 'TextCompare') {
    const [line, stop] = guard.left.arguments;
    const last = item.body.statements.at(-1);
    requireStream(
      line.kind === 'Name' &&
        stop.kind === 'Text' &&
        stop.value === '' &&
        guard.right.kind === 'Number' &&
        guard.right.value === 0 &&
        last?.kind === 'Assignment' &&
        last.name === line.name &&
        read(last.value)
    );
    return true;
  }
  return false;
}

function scan(item) {
  if (!lineScan(item)) {
    cursorScan(item);
  }
}

function cursorScan(item) {
  const guard = item.condition;
  const bound = guard.operator === 'and' ? guard.left : guard;
  const [step] = item.body.statements;
  requireStream(item.body.statements.length === 1);
  requireStream(
    bound.kind === 'Binary' &&
      bound.operator === 'less' &&
      bound.left.kind === 'Name' &&
      bound.right.kind === 'Number' &&
      bound.right.value <= 4096 &&
      step.kind === 'Assignment' &&
      step.name === bound.left.name &&
      step.value.kind === 'Binary' &&
      step.value.operator === 'add' &&
      step.value.left.kind === 'Name' &&
      step.value.left.name === step.name &&
      step.value.right.kind === 'Number' &&
      step.value.right.value === 1
  );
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

function query(body, helper, parameter) {
  const types = new Map();
  const steps = [];
  const counters = new Set();
  let reads = 0;
  let calls = 0;
  function declare(scope, key, type) {
    requireStream(identifier(key) && !types.has(key) && types.size < 16);
    types.set(key, type);
    scope.set(key, type);
  }
  function add(row) {
    requireStream(steps.length < flowLimit);
    steps.push({ next: steps.length + 1, ...row });
  }
  function control(item, scope, depth) {
    const { variable: key } = item;
    let guard;
    if (item.kind === 'CountingLoop') {
      requireStream(
        !item.step &&
          scalar(item.start, scope) === 'integer' &&
          scalar(item.end, scope) === 'integer'
      );
      declare(scope, key, 'integer');
      counters.add(key);
      add({ key, value: item.start });
      guard = binary('less', name(key), item.end);
    } else {
      guard = checkedGuard(item, scope, depth, result);
    }
    const start = steps.length;
    add({ guard });
    visit(item.body ?? item.then, new Map(scope), depth + 1);
    requireStream(steps.length > start + 1);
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
    if (item.kind === 'While') {
      scan(item);
      add({});
      steps.at(-1).next = start;
    }
    if (item.kind === 'CountingLoop') {
      add({ key, value: binary('add', name(key), number(1)), next: start });
    }
    steps[start].next = steps.length;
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
  function assignment(item, scope, depth) {
    const { name: key, value } = item;
    const type = result(value, scope, depth);
    requireStream(
      ['text', 'integer'].includes(type) &&
        !(value.kind === 'Name' && value.name === key)
    );
    if (item.kind === 'Declaration') {
      requireStream(item.type === type);
      declare(scope, key, type);
    } else {
      requireStream(
        item.operator === '=' &&
          scope.get(key) === type &&
          !counters.has(key) &&
          key !== parameter
      );
    }
    add({ key, value });
  }
  function visit(block, scope, depth) {
    requireStream(depth <= 16);
    for (const item of block.statements) {
      switch (item.kind) {
        case 'While':
        case 'If':
        case 'CountingLoop':
          control(item, new Map(scope), depth);
          break;
        case 'Assignment':
        case 'Declaration':
          assignment(item, scope, depth);
          break;
        case 'Return':
          requireStream(
            parameter && scalar(item.value, scope) === helper.returnType
          );
          add({ value: item.value });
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
    }
  }
  const scope = new Map();
  if (parameter) {
    declare(scope, parameter, 'text');
  }
  visit(body, scope, 0);
  if (parameter) {
    requireStream(body.statements.at(-1)?.kind === 'Return');
    for (const row of steps) {
      if (!row.key && row.value) {
        row.next = steps.length;
      }
    }
  } else {
    requireStream(helper ? calls > 0 : reads > 0);
    requireStream(!helper?.input || reads > 0);
  }
  return { types, steps };
}

function functionQuery(helper) {
  const [param] = helper.parameters;
  requireStream(
    identifier(helper.name.replaceAll('-', '_')) &&
      helper.parameters.length === 1 &&
      param.type === 'text' &&
      identifier(param.name) &&
      ['integer', 'text'].includes(helper.returnType)
  );
  return {
    name: helper.name,
    returnType: helper.returnType,
    ...query(helper.body, helper, param.name),
  };
}

export function planStream(program) {
  if (!closedMain(program) || program.functions?.length > 1) {
    return undefined;
  }
  try {
    const [fn] = program.functions ?? [];
    const helper = fn && functionQuery(fn);
    return { main: query(program.main, helper), helper };
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return undefined;
  }
}
