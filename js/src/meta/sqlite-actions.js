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
function counterOperation(v, key, operator, amount) {
  return (
    v?.kind === 'Binary' &&
    v.operator === operator &&
    ref(v.left) === key &&
    integer(v.right) &&
    v.right.value === amount
  );
}
function reverseLoop(loop, c, y) {
  if (
    loop?.kind !== 'While' ||
    !counterOperation(loop.condition, y, 'greater', 0)
  ) {
    return false;
  }
  const body = executable(loop.body.statements);
  const [update, output] = body;
  return (
    body.length === 2 &&
    update.kind === 'Assignment' &&
    update.name === y &&
    update.operator === '=' &&
    counterOperation(update.value, y, 'subtract', 1) &&
    line(output) &&
    output.value.kind === 'Index' &&
    ref(output.value.array) === c &&
    ref(output.value.index) === y
  );
}
function linesOutput(c, k, next, loop, scope) {
  if (next?.kind === 'Declaration') {
    const { name: y, type, value } = next;
    if (
      type === 'integer' &&
      safeName(y) &&
      !scope.has(y) &&
      value?.kind === 'Length' &&
      ref(value.array) === c &&
      reverseLoop(loop, c, y)
    ) {
      scope.set(y, { type: 'file' });
      return { op: 'ReadFileLinesReverse', c, k, y };
    }
    return;
  }
  const print = singleBody(next, c, scope);
  if (line(print) && ref(print.value) === next.variable) {
    return { op: 'ReadFileLines', c, k, y: next.variable };
  }
}
function filePair(item, next, loop, scope) {
  const { value, type, name: c } = item;
  const op = value.kind;
  const [k] = value.arguments;
  if (!literal(k) || value.arguments.length !== 1) {
    return;
  }
  if (op === 'ReadFile' && type === 'text') {
    return wholeFileOutput(next, c, k);
  }
  if (op === 'ReadFileLines' && type === 'array<text>') {
    return linesOutput(c, k, next, loop, scope);
  }
}
function wholeFileOutput(next, c, k) {
  if (line(next) && ref(next.value) === c) {
    return { op: 'ReadFilePrint', c, k };
  }
  if (next?.kind === 'Evaluate' && next.expression.kind === 'WriteFile') {
    const args = next.expression.arguments;
    if (args.length === 2 && literal(args[0]) && ref(args[1]) === c) {
      return { op: 'ReadFile', c, k, j: args[0] };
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
  if (state.text) {
    return;
  }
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
  if (state.text && op === 'stack-peek') {
    return;
  }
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
    return {
      op: state.text && op === 'stack-pop' ? 'stack-pop-text' : op,
      c: key,
    };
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
const isBooleanNot = (value, typed) =>
  value.kind === 'Unary' &&
  value.operator === 'not' &&
  typed(value.operand, 'boolean');
function textProjection(parts, typed) {
  if (
    parts.length >= 2 &&
    parts.length <= 32 &&
    parts.some(ref) &&
    parts.every((part) => typed(part, 'text'))
  ) {
    return { op: 'Interpolation', p: parts };
  }
}
// Short, exact decimal spellings in both writers and SQLite.
const real = (v) =>
  v?.kind === 'Number' &&
  v.type === 'real' &&
  typeof v.value === 'number' &&
  Math.abs(v.value) <= 1024 &&
  Number.isInteger(v.value * 1024) &&
  !Object.is(v.value, -0);
function scalarType(v) {
  if (integer(v) || real(v)) {
    return 'number';
  }
  if (literal(v)) {
    return 'text';
  }
  if (v?.kind === 'Boolean') {
    return 'boolean';
  }
}
function arithmetic(op, a, b) {
  const x = a.value,
    y = b.value;
  if (op === 'floorDivide' || op === 'modulo') {
    return integer(a) && integer(b) && y !== 0 ? 'scalar' : undefined;
  }
  if (integer(a) && integer(b) && !['realDivide', 'power'].includes(op)) {
    return;
  }
  if (Math.abs(x) > 1024 || Math.abs(y) > 1024) {
    return;
  }
  return numericResult(op, x, y);
}
function numericResult(op, x, y) {
  const z = {
    add: x + y,
    subtract: x - y,
    multiply: x * y,
    realDivide: x / y,
    remainder: x % y,
    power: x ** y,
  }[op];
  if (
    !Number.isFinite(z) ||
    Math.abs(z) > Number.MAX_SAFE_INTEGER ||
    Object.is(z, -0)
  ) {
    return;
  }
  if (op === 'power' && Math.abs(y) > 32) {
    return;
  }
  // SQLite displays integer-valued REAL results with a trailing .0.
  // Choose the cast only after proving the closed result is integral.
  return Number.isInteger(z) ? 'whole' : 'scalar';
}
function scalarOperator(op, a, b) {
  const t = scalarType(a);
  if (!t || t !== scalarType(b)) {
    return;
  }
  if (op === 'equal' || op === 'notEqual') {
    return 'scalar';
  }
  if (t === 'boolean' && ['and', 'or'].includes(op)) {
    return 'scalar';
  }
  if (t !== 'number') {
    return;
  }
  if (['less', 'greater', 'lessOrEqual', 'greaterOrEqual'].includes(op)) {
    return 'scalar';
  }
  return arithmetic(op, a, b);
}
function textComparison(l, r, op) {
  return (
    l.kind === 'TextCompare' &&
    l.arguments.length === 2 &&
    integer(r) &&
    r.value === 0 &&
    ['equal', 'notEqual'].includes(op)
  );
}
function scalarProjection(v, scope) {
  const resolve = (x) => (ref(x) ? scope.get(ref(x))?.value : x);
  const op = v.operator;
  if (
    v.kind === 'Unary' &&
    op === 'negate' &&
    ref(v.operand) &&
    real(resolve(v.operand))
  ) {
    return {
      op: Number.isInteger(resolve(v.operand).value)
        ? 'whole-negate'
        : 'scalar-negate',
      l: v.operand,
    };
  }
  if (v.kind !== 'Binary') {
    return;
  }
  let { left: l, right: r } = v;
  if (textComparison(l, r, op)) {
    [l, r] = l.arguments;
    if (!literal(resolve(l)) || !literal(resolve(r))) {
      return;
    }
  }
  if (!ref(l) && !ref(r)) {
    return;
  }
  const tag = scalarOperator(op, resolve(l), resolve(r));
  if (tag) {
    return { op: `${tag}-${op}`, l, r };
  }
}
function projection(value, scope) {
  const typed = (v, t) =>
    (t === 'text' && literal(v)) || scope.get(ref(v))?.type === t;
  const op = value.kind;
  if (op === 'Interpolation') {
    return textProjection(value.parts, typed);
  }
  if (isBooleanNot(value, typed)) {
    return { op: 'not', v: value.operand };
  }
  return scalarProjection(value, scope) ?? callProjection(value, typed);
}
function callProjection(value, typed) {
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
    return filePair(item, next, print, scope);
  }
  if (value.kind === 'TextCharacters') {
    const action = prepend(item, next, print, scope);
    if (action) {
      scope.set(c, { type: 'characters' });
      scope.set(action.c, { type: 'result' });
    }
    return action;
  }
  scope.set(c, {
    type,
    value,
    size: type === 'text' ? value.value?.length : 0,
  });
  return scalarBinding(type, value, c);
}
function scalarBinding(type, value, c) {
  if (type === 'boolean' && value.kind === 'Boolean') {
    return { op: String(value.value), c };
  }
  if (type === 'text' && literal(value)) {
    return { op: type, c, k: value };
  }
  if (type === 'real' && real(value)) {
    return { op: type, c, f: value };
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
function missingOutput(test, effect, receiver) {
  const c = receiver(test.operand, 'map-has', 2);
  const k = test.operand.arguments?.[1];
  const p = effect.value.parts;
  if (
    c &&
    literal(k) &&
    effect.value.kind === 'Interpolation' &&
    p.length > 0 &&
    p.length <= 32 &&
    p.every(
      (v) =>
        literal(v) ||
        (['map-size', 'stack-size', 'queue-size'].includes(v.operation) &&
          receiver(v, v.operation, 1))
    )
  ) {
    return { op: 'map-missing-output', c, k, p };
  }
}
function pushAtSize(test, effect, scope, receiver) {
  const c = receiver(test.left, 'stack-size', 1);
  const n = test.right;
  const k = effect.expression.arguments?.[1];
  const state = scope.get(c);
  if (
    c &&
    receiver(effect.expression, 'stack-push', 2) === c &&
    integer(n) &&
    literal(k) &&
    (!state.size || state.text)
  ) {
    state.text = true;
    if (state.size === n.value) {
      state.size++;
    }
    return { op: 'stack-push-at-size', c, n, k };
  }
}
function guarded(item, scope) {
  const body = executable(item.then.statements);
  if (item.otherwise || body.length !== 1) {
    return;
  }
  const [effect] = body;
  const test = item.condition;
  function receiver(v, op, arity) {
    if (
      v?.kind !== 'CollectionCall' ||
      v.operation !== op ||
      v.arguments.length !== arity
    ) {
      return;
    }
    const key = ref(v.arguments[0]);
    if (scope.get(key)?.type === op.split('-')[0]) {
      return key;
    }
  }
  if (test.kind === 'Unary' && test.operator === 'not' && line(effect)) {
    return missingOutput(test, effect, receiver);
  }
  if (
    test.kind === 'Binary' &&
    test.operator === 'equal' &&
    effect.kind === 'Evaluate'
  ) {
    return pushAtSize(test, effect, scope, receiver);
  }
}
function actionOf(items, i, scope) {
  const item = items[i];
  if (item.kind === 'If') {
    return guarded(item, scope);
  }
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
  ['ReadFilePrint', 1],
  ['ReadFileLines', 1],
  ['ReadFileLinesReverse', 2],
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
      !['real', 'text', 'integer', 'array', 'true', 'false'].includes(op) &&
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
