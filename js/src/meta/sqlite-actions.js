// Closed SQLite scripts. Track occupancy and map keys so an empty SELECT
// never silently replaces a failing collection read.
import { closedMain } from './sql-recurrence.js';
import { sqliteWritesUnescaped } from './sql-values.js';

const safeName = (s) =>
  typeof s === 'string' && /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/u.test(s);
const literal = (v) =>
  v?.kind === 'Text' &&
  typeof v.value === 'string' &&
  !v.value.includes('\n') &&
  sqliteWritesUnescaped(v.value);
const integer = (v) =>
  v?.kind === 'Number' &&
  v.type !== 'real' &&
  Number.isSafeInteger(v.value) &&
  !Object.is(v.value, -0);
const executable = (items) =>
  items.filter(({ kind }) => !['Comment', 'Blank'].includes(kind));
const ref = (n) => (n?.kind === 'Name' ? n.name : undefined);

function iteration(item, loop, c, scope) {
  if (item.kind !== 'Declaration' || item.type !== 'array<text>') {
    return;
  }
  const output = singleBody(loop, item.name, scope);
  if (!line(output) || output.value.kind !== 'Interpolation') {
    return;
  }
  const [key, k, get] = output.value.parts;
  if (
    output.value.parts.length === 3 &&
    ref(key) === loop.variable &&
    literal(k) &&
    get?.kind === 'CollectionCall' &&
    get.operation === 'map-get' &&
    get.arguments.length === 2 &&
    ref(get.arguments[0]) === c &&
    ref(get.arguments[1]) === loop.variable
  ) {
    return { op: 'map-keys', c, x: item.name, y: loop.variable, k };
  }
}

const line = (item) => item?.kind === 'Print' && item.newline;
function singleBody(loop, key, scope) {
  if (
    loop?.kind !== 'ForEach' ||
    ref(loop.array) !== key ||
    !safeName(loop.variable) ||
    scope.has(loop.variable) ||
    loop.variable === key
  ) {
    return;
  }
  const body = executable(loop.body.statements);
  if (body.length === 1) {
    return body[0];
  }
}
function filePair(item, next, scope) {
  const { value, type, name: c } = item;
  const op = value.kind;
  const [k] = value.arguments;
  if (!literal(k) || value.arguments.length !== 1) {
    return;
  }
  if (op === 'ReadFileLines' && type === 'array<text>') {
    const print = singleBody(next, c, scope);
    if (line(print) && ref(print.value) === next.variable) {
      return { op, c, k, y: next.variable };
    }
  } else if (
    op === 'ReadFile' &&
    type === 'text' &&
    next?.kind === 'Evaluate' &&
    next.expression.kind === 'WriteFile'
  ) {
    const args = next.expression.arguments;
    if (args.length === 2 && literal(args[0]) && ref(args[1]) === c) {
      return { op, c, k, j: args[0] };
    }
  }
}
const interpolated = (update) =>
  update?.kind === 'Assignment' &&
  update.operator === '=' &&
  update.value.kind === 'Interpolation';
function prepend(item, loop, print, scope) {
  const { value, name: x } = item;
  const [v] = value.arguments;
  const input = scope.get(ref(v));
  const update = singleBody(loop, x, scope);
  if (
    item.type !== 'array<text>' ||
    value.arguments.length !== 1 ||
    input?.type !== 'text' ||
    input.size > 4096 ||
    !interpolated(update) ||
    !line(print)
  ) {
    return;
  }
  const c = update.name;
  const y = loop.variable;
  const parts = update.value.parts;
  if (
    scope.get(c)?.type === 'text' &&
    ref(v) !== c &&
    parts.length === 2 &&
    ref(parts[0]) === y &&
    ref(parts[1]) === c &&
    ref(print.value) === c
  ) {
    return { op: value.kind, c, x, y, v };
  }
}
function collection(item, value, scope, next) {
  const { kind, type, name: c } = item;
  const op = value.operation;
  const [container] = op.split('-');
  if (!['stack', 'queue', 'map'].includes(container)) {
    return;
  }
  const args = value.arguments;

  if (
    op === `${container}-create` &&
    kind === 'Declaration' &&
    type === container &&
    !args.length
  ) {
    scope.set(c, { type, size: 0, keys: new Set() });
    return { op, c };
  }
  const key = ref(args[0]);
  const state = scope.get(key);
  if (state?.type !== container) {
    return;
  }
  if (op === 'map-keys' && args.length === 1) {
    const pair = iteration(item, next, key, scope);
    if (!pair) {
      return;
    }
    scope.set(c, { type: 'keys' });
    return pair;
  }
  if (kind === 'Evaluate') {
    return writeCollection(op, args, state, key);
  }
  if (kind === 'Print') {
    return readCollection(op, args, state, key, container);
  }
}
function writeCollection(op, args, state, key) {
  if (
    op === 'map-set' &&
    args.length === 3 &&
    literal(args[1]) &&
    integer(args[2])
  ) {
    state.keys.add(args[1].value);
    return { op, c: key, k: args[1], n: args[2] };
  } else if (
    ['stack-push', 'queue-enqueue'].includes(op) &&
    args.length === 2 &&
    integer(args[1])
  ) {
    state.size++;
    return { op, c: key, n: args[1] };
  }
}
function readCollection(op, args, state, key, container) {
  if (
    op === 'map-get' &&
    args.length === 2 &&
    literal(args[1]) &&
    state.keys.has(args[1].value)
  ) {
    return { op, c: key, k: args[1] };
  } else if (args.length === 1) {
    if (
      ['stack-peek', 'queue-peek', 'stack-pop', 'queue-dequeue'].includes(op)
    ) {
      if (!state.size) {
        return;
      }
      if (['stack-pop', 'queue-dequeue'].includes(op)) {
        state.size--;
      }
    } else if (op !== `${container}-size`) {
      return;
    }
    return { op, c: key };
  } else {
    return;
  }
}

const sliceIndex = (v) => integer(v) && Math.abs(v.value) < 2147483647;
function unary(op, v, typed) {
  return (
    (op === 'Length' && typed(v, 'array')) ||
    (op === 'AbsoluteValue' && typed(v, 'integer')) ||
    (['TextLength', 'TextUtf16Length'].includes(op) && typed(v, 'text'))
  );
}
function projection(value, scope) {
  const typed = (v, t) =>
    (t === 'text' && literal(v)) || scope.get(ref(v))?.type === t;
  const op = value.kind;
  const args = op === 'Length' ? [value.array] : (value.arguments ?? []);
  const [v, n, m] = args;
  if (
    op === 'TextCompare' &&
    args.length === 2 &&
    typed(v, 'text') &&
    typed(n, 'text')
  ) {
    return { op, v, w: n };
  } else if (
    op === 'TextSlice' &&
    args.length === 3 &&
    typed(v, 'text') &&
    sliceIndex(n) &&
    sliceIndex(m)
  ) {
    return { op, v, n, m };
  } else if (args.length === 1 && unary(op, v, typed)) {
    return { op, v };
  } else {
    return;
  }
}

function declaration(item, scope, next, print) {
  const { type, name: c, value } = item;
  if (['ReadFile', 'ReadFileLines'].includes(value.kind)) {
    scope.set(c, { type: 'file' });
    return filePair(item, next, scope);
  }
  if (value.kind === 'TextCharacters') {
    const action = prepend(item, next, print, scope);
    if (action) {
      scope.set(c, { type: 'characters' });
      scope.set(action.c, { type: 'result' });
    }
    return action;
  }
  scope.set(c, { type, size: type === 'text' ? value.value?.length : 0 });
  if (type === 'text' && literal(value)) {
    return { op: type, c, k: value };
  }
  if (type === 'integer' && integer(value)) {
    return { op: type, c, n: value };
  }
  if (
    type === 'array' &&
    value.kind === 'ArrayLiteral' &&
    value.elements.length > 0 &&
    value.elements.length <= 64 &&
    value.elements.every(integer)
  ) {
    return { op: type, c, a: value.elements };
  }
}
function actionOf(items, i, scope) {
  const item = items[i];
  const { kind, name: c } = item;
  const value = kind === 'Evaluate' ? item.expression : item.value;
  if (!value || (kind === 'Print' && !item.newline)) {
    return;
  }
  if (kind === 'Declaration' && (!safeName(c) || scope.has(c))) {
    return;
  }
  if (value.kind === 'CollectionCall') {
    return collection(item, value, scope, items[i + 1]);
  }
  if (kind === 'Declaration') {
    return declaration(item, scope, items[i + 1], items[i + 2]);
  }
  if (kind === 'Print') {
    return projection(value, scope);
  }
}
const consumed = new Map([
  ['ReadFile', 1],
  ['ReadFileLines', 1],
  ['TextCharacters', 2],
  ['map-keys', 1],
]);
export function actions(items) {
  if (!items.length || items.length > 256) {
    return;
  }
  const scope = new Map();
  const result = [];
  for (let i = 0; i < items.length; i++) {
    const action = actionOf(items, i, scope);
    if (!action) {
      return;
    }
    result.push(action);
    i += consumed.get(action.op) ?? 0;
  }
  const useful = result.some(
    ({ op, v }) =>
      !['text', 'integer', 'array'].includes(op) &&
      (op !== 'TextLength' || v.kind === 'Name')
  );
  return useful ? result : undefined;
}

export function planActions(program) {
  const items = closedMain(program);
  return items && !program.functions?.length
    ? actions(executable(items))
    : undefined;
}
