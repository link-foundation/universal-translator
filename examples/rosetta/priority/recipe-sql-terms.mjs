import { symbols } from './recipe-operations.mjs';
import { numeric } from './recipe-sql-render.mjs';

export const operators = {
  ...symbols,
  equal: '=',
  'not-equal': '<>',
  and: 'AND',
  or: 'OR',
  'integer-divide': '/',
};
export function joinsText(kind, a) {
  return kind === 'add' && (a.right[0] === 'text' || a.left[0] === 'text');
}

export function decreasingLoop(fn) {
  if (
    fn.body.map((item) => item.kind).join(' ') !== 'if declare for return-value'
  ) {
    return false;
  }
  const [base, , loop] = fn.body;
  const name = fn.parameters[1][0][1];
  const [test, compare] = base.condition;
  if (
    test !== 'equal' ||
    compare.left[1] !== name ||
    compare.right[1] !== '0' ||
    base.body[0]?.kind !== 'return-value'
  ) {
    return false;
  }
  const call = loop.body[0]?.value;
  if (
    loop.body.length !== 1 ||
    call?.[0] !== 'call' ||
    call[1].callee[1] !== fn.name[1]
  ) {
    return false;
  }
  const [step, delta] = call[1].arguments[1][0];
  return (
    step === 'subtract' && delta.left[1] === name && delta.right[1] === '1'
  );
}

export function numericElements([kind, a]) {
  if (kind === 'new-array' && a.length[0] === 'number' && a.length[1] === '0') {
    return [];
  }
  if (kind === 'array' && a.elements[1].every(([type]) => type === 'number')) {
    return a.elements[1].map(([, n]) => numeric(n));
  }
}

export const codePoints = (text) => Array.from(text, (c) => c.codePointAt(0));

export const hasFragment = (items) =>
  items.some(({ kind, body }) => kind === 'print' || hasFragment(body));

// Batch calls with the same signature. A parameter can be an integer,
// a mutable numeric vector, or an immutable slice of Unicode scalars.
export function batchFunction(functions, body, maxCalls) {
  const first = body[0]?.value;
  if (first?.[0] !== 'call' || body.length > maxCalls) {
    return false;
  }
  const name = first[1].callee[1];
  const fn = functions.get(name);
  const params = fn?.parameters?.[1];
  if (
    !params?.length ||
    !body.every(
      ({ kind, value }) =>
        kind === 'print-line' &&
        value[0] === 'call' &&
        value[1].callee[1] === name &&
        value[1].arguments[1].length === params.length
    )
  ) {
    return false;
  }
  return fn;
}

// Adjacent wrappers may all forward their inputs to the same algorithm
// with different mode constants. Preserve evaluation order and reject
// unused or repeated parameters (especially repeated array references).
export function forwardedCall(functions, item) {
  const call = item.value;
  if (item.kind !== 'print-line' || call[0] !== 'call') {
    return item;
  }
  const fn = functions.get(call[1].callee[1]);
  const result = fn?.body[0];
  if (
    fn?.body.length !== 1 ||
    result.kind !== 'return-value' ||
    result.value[0] !== 'call'
  ) {
    return item;
  }
  const inner = result.value[1];
  const params = fn.parameters[1].map(([, name]) => name);
  const inputs = call[1].arguments[1];
  if (
    inputs.length !== params.length ||
    new Set(params).size !== params.length
  ) {
    return item;
  }
  let index = 0;
  const args = [];
  for (const arg of inner.arguments[1]) {
    if (arg[0] === 'name' && arg[1] === params[index]) {
      args.push(inputs[index++]);
    } else if (['number', 'text'].includes(arg[0])) {
      args.push(arg);
    } else {
      return item;
    }
  }
  return index === inputs.length
    ? { ...item, value: ['call', { ...inner, arguments: ['items', args] }] }
    : item;
}
