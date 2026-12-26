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

function iteration(item, loop, c) {
  if (
    item.kind !== 'Declaration' ||
    item.type !== 'array<text>' ||
    loop?.kind !== 'ForEach' ||
    ref(loop.array) !== item.name ||
    !safeName(loop.variable)
  ) {
    return;
  }
  const body = executable(loop.body.statements);
  const output = body[0];
  if (
    body.length !== 1 ||
    output.kind !== 'Print' ||
    !output.newline ||
    output.value.kind !== 'Interpolation'
  ) {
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

export function actions(items) {
  if (!items.length || items.length > 256) {
    return;
  }
  const scope = new Map();
  const result = [];
  const typed = (v, t) =>
    (t === 'text' && literal(v)) || scope.get(ref(v))?.type === t;
  let useful = false;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const { kind, type, name: c } = item;
    const value = kind === 'Evaluate' ? item.expression : item.value;
    if (!value || (kind === 'Print' && !item.newline)) {
      return;
    }
    if (kind === 'Declaration' && (!safeName(c) || scope.has(c))) {
      return;
    }
    if (value.kind === 'CollectionCall') {
      const op = value.operation;
      const [container, action] = op.split('-');
      if (!['stack', 'queue', 'map'].includes(container)) {
        return;
      }
      const args = value.arguments;
      useful = true;
      if (
        action === 'create' &&
        op === `${container}-create` &&
        kind === 'Declaration' &&
        type === container &&
        !args.length
      ) {
        scope.set(c, { type, size: 0, keys: new Set() });
        result.push({ op, c });
        continue;
      }
      const key = ref(args[0]);
      const state = scope.get(key);
      if (state?.type !== container) {
        return;
      }
      if (op === 'map-keys' && args.length === 1) {
        const pair = iteration(item, items[++i], key);
        if (!pair || scope.has(pair.y) || pair.y === c) {
          return;
        }
        scope.set(c, { type: 'keys' });
        result.push(pair);
      } else if (
        kind === 'Evaluate' &&
        op === 'map-set' &&
        args.length === 3 &&
        literal(args[1]) &&
        integer(args[2])
      ) {
        state.keys.add(args[1].value);
        result.push({ op, c: key, k: args[1], n: args[2] });
      } else if (
        kind === 'Evaluate' &&
        ['stack-push', 'queue-enqueue'].includes(op) &&
        args.length === 2 &&
        integer(args[1])
      ) {
        state.size++;
        result.push({ op, c: key, n: args[1] });
      } else if (
        kind === 'Print' &&
        op === 'map-get' &&
        args.length === 2 &&
        literal(args[1]) &&
        state.keys.has(args[1].value)
      ) {
        result.push({ op, c: key, k: args[1] });
      } else if (kind === 'Print' && args.length === 1) {
        if (
          ['stack-peek', 'queue-peek', 'stack-pop', 'queue-dequeue'].includes(
            op
          )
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
        result.push({ op, c: key });
      } else {
        return;
      }
      continue;
    }
    if (kind === 'Declaration') {
      if (type === 'text' && literal(value)) {
        result.push({ op: type, c, k: value });
      } else if (type === 'integer' && integer(value)) {
        result.push({ op: type, c, n: value });
      } else if (
        type === 'array' &&
        value.kind === 'ArrayLiteral' &&
        value.elements.length > 0 &&
        value.elements.length <= 64 &&
        value.elements.every(integer)
      ) {
        result.push({ op: type, c, a: value.elements });
      } else {
        return;
      }
      scope.set(c, { type });
      continue;
    }
    if (kind !== 'Print') {
      return;
    }
    const op = value.kind;
    const args = op === 'Length' ? [value.array] : (value.arguments ?? []);
    const [v, n, m] = args;
    if (
      op === 'TextCompare' &&
      args.length === 2 &&
      typed(v, 'text') &&
      typed(n, 'text')
    ) {
      result.push({ op, v, w: n });
    } else if (
      op === 'TextSlice' &&
      args.length === 3 &&
      typed(v, 'text') &&
      integer(n) &&
      integer(m) &&
      Math.abs(n.value) < 2147483647 &&
      Math.abs(m.value) < 2147483647
    ) {
      result.push({ op, v, n, m });
    } else if (
      args.length === 1 &&
      ((op === 'Length' && typed(v, 'array')) ||
        (op === 'AbsoluteValue' && typed(v, 'integer')) ||
        (['TextLength', 'TextUtf16Length'].includes(op) && typed(v, 'text')))
    ) {
      result.push({ op, v });
    } else {
      return;
    }
    useful ||= op !== 'TextLength' || v.kind === 'Name';
  }
  return useful ? result : undefined;
}

export function planActions(program) {
  const items = closedMain(program);
  return items && !program.functions?.length
    ? actions(executable(items))
    : undefined;
}
