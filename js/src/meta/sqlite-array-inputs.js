// A closed sequence of calls can share one loop body. Each call copies its
// own literal into a fresh vector before the program reads or writes it.
import { block, name, node, number, rewrite, walk } from './tree.js';

const scalars = 'utarrayscalars';
const row = 'utarrayrow';
const data = 'utarraydata';
const offsets = 'utarrayoffsets';
const size = 'utarraysize';
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const at = (key, index) => node('Index', { array: name(key), index });
const declare = (key, type, value) =>
  node('Declaration', { name: key, type, value, mutable: false });
const vector = (key, elements) =>
  declare(key, 'array', node('ArrayLiteral', { elements }));
const loop = (variable, end, items) =>
  node('CountingLoop', { variable, start: number(0), end, body: block(items) });

// The SQLite fill operation needs a positive length. Odd slots 2*i+1 in
// 2*n+1 cells preserve both bounds, including the empty input.
const slot = (value) =>
  binary('add', binary('multiply', value, number(2)), number(1));

const integer = (v) =>
  v.kind === 'Number' &&
  v.type === 'integer' &&
  Number.isSafeInteger(v.value) &&
  !Object.is(v.value, -0);

function argument(item, fn, index) {
  const call = item.value;
  if (
    item.kind !== 'Print' ||
    !item.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== fn.parameters.length
  ) {
    return;
  }
  const arg = call.arguments[index];
  const scalar =
    fn.parameters[1 - index]?.type === 'integer'
      ? call.arguments[1 - index]
      : undefined;
  if (scalar && !integer(scalar)) {
    return;
  }
  if (arg.kind === 'ArrayLiteral' && arg.type === 'array') {
    return { elements: arg.elements, scalar };
  }
}

function inputs(main, fn, index) {
  const values = [],
    args = [];
  const starts = [number(0)];
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const { elements, scalar } = argument(item, fn, index) ?? {};
    if (
      !elements ||
      starts.length >= 64 ||
      values.length + elements.length > 64 ||
      !elements.every(integer)
    ) {
      return;
    }
    if (scalar) {
      args.push(scalar);
    }
    values.push(...elements);
    starts.push(number(values.length));
  }
  if (starts.length > 1) {
    return { values, starts, args };
  }
}

function constantLength(v, key) {
  return (
    v.kind === 'Declaration' &&
    !v.mutable &&
    v.value.kind === 'Length' &&
    v.value.array.name === key
  );
}

function inspect(body, key, other, pair) {
  const names = new Set([key, other]);
  const arrays = new Set(pair ? [key, other] : [key]);
  const lengths = new Set();
  let valid = true;
  let writes = false;
  let count = 0;
  walk(body, (v) => {
    const id = v.name ?? v.variable;
    if (
      ++count > 256 ||
      id?.startsWith('utarray') ||
      ['Call', 'ForEach'].includes(v.kind)
    ) {
      valid = false;
    }
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      valid &&= !names.has(id);
      names.add(id);
    }
    if (
      v.kind === 'Assignment' &&
      (arrays.has(id) || ['NewArray', 'ArrayLiteral'].includes(v.value.kind))
    ) {
      valid = false;
    }
    if (v.kind === 'IndexAssignment' && id === key) {
      writes = true;
    }
    if (constantLength(v, key)) {
      lengths.add(id);
    }
  });
  return valid && (writes || other) ? lengths : undefined;
}

// Truncation agrees with floor for a nonnegative length and positive divisor.
function lengthDivision(v, lengths) {
  return (
    v.kind === 'Binary' &&
    v.operator === 'floorDivide' &&
    v.left.kind === 'Name' &&
    (v.left.name === size || lengths.has(v.left.name)) &&
    integer(v.right) &&
    v.right.value > 0
  );
}

// Reject mutations of parameters and capture of names from the caller.
function substitute(item, helpers) {
  const call = item.value;
  const fn =
    item.kind === 'Declaration' &&
    call?.kind === 'Call' &&
    helpers.get(call.callee);
  if (!fn || fn.parameters.length !== call.arguments.length) {
    return;
  }
  const bindings = new Map();
  for (const [i, p] of fn.parameters.entries()) {
    const arg = call.arguments[i];
    if (arg.kind !== 'Name' || p.type !== arg.type || bindings.has(p.name)) {
      return;
    }
    bindings.set(p.name, arg);
  }
  let valid = true;
  const locals = new Set();
  walk(fn.body, (v) => {
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      locals.add(v.name ?? v.variable);
    }
    if (
      ['Call', 'IndexAssignment', 'Print'].includes(v.kind) ||
      (v.kind === 'Assignment' && bindings.has(v.name))
    ) {
      valid = false;
    }
  });
  walk(fn.body, (v) => {
    if (
      ['Name', 'Assignment'].includes(v.kind) &&
      !bindings.has(v.name) &&
      !locals.has(v.name)
    ) {
      valid = false;
    }
  });
  if (
    !valid ||
    [...bindings].some(([k, v]) => locals.has(k) || locals.has(v.name))
  ) {
    return;
  }
  return rewrite(fn.body.statements, (v) =>
    v.kind === 'Name' && bindings.has(v.name) ? bindings.get(v.name) : v
  );
}

function expand(item, helpers) {
  const body = substitute(item, helpers);
  if (!body) {
    return [item];
  }
  const last = body.pop();
  if (last?.kind !== 'Return' || !last.value) {
    return [item];
  }
  const result = { ...item, value: last.value };
  if (!body.length) {
    return [result];
  }
  const loop = body.pop();
  if (
    !integer(last.value) ||
    loop.kind !== 'CountingLoop' ||
    !body.every((v) => v.kind === 'Declaration') ||
    item.value.arguments.some((a) => a.name === item.name)
  ) {
    return [item];
  }
  // Initialize the constant fallback before the loop. Early returns
  // override that result and immediately exit the loop.
  let valid = true;
  walk(loop.body, (v) => {
    if (['CountingLoop', 'While'].includes(v.kind)) {
      valid = false;
    }
  });
  if (!valid) {
    return [item];
  }
  const updated = rewrite(loop, (v) =>
    v.kind === 'Block'
      ? block(
          v.statements.flatMap((s) =>
            s.kind === 'Return' && s.value
              ? [
                  node('Assignment', {
                    name: item.name,
                    operator: '=',
                    value: s.value,
                  }),
                  node('LoopControl', { action: 'break' }),
                ]
              : [s]
          )
        )
      : v
  );
  return [...body, { ...result, mutable: true }, updated];
}

function bodyOf(fn, key, other, helpers, pair) {
  let count = 0;
  walk([fn.body, ...helpers.values()], () => {
    count++;
  });
  if (count > 512) {
    return;
  }
  const body = rewrite(fn.body, (v) =>
    v.kind === 'Block'
      ? block(v.statements.flatMap((s) => expand(s, helpers)))
      : v
  );
  const items = [...body.statements];
  const last = items.pop();
  const lengths = inspect(body, key, other, pair);
  if (last?.kind !== 'Return' || !last.value || !lengths) {
    return;
  }
  items.push(node('Print', { value: last.value, newline: true }));
  const padded = new Set(pair ? [other] : []);
  walk(items, (v) => {
    if (v.kind === 'Declaration' && v.value.kind === 'NewArray') {
      padded.add(v.name);
    }
  });
  return rewrite(items, (v) => {
    if (v.kind === 'NewArray') {
      return { ...v, length: slot(v.length) };
    }
    if (v.kind === 'Length' && padded.has(v.array.name)) {
      return binary('divide', binary('subtract', v, number(1)), number(2));
    }
    if (v.kind === 'Length' && v.array.name === key) {
      return name(size);
    }
    if (
      (v.kind === 'Index' &&
        (v.array.name === key || padded.has(v.array.name))) ||
      (v.kind === 'IndexAssignment' && (v.name === key || padded.has(v.name)))
    ) {
      return { ...v, index: slot(v.index) };
    }
    if (lengthDivision(v, lengths)) {
      return { ...v, operator: 'divide' };
    }
    return shortCircuit(v);
  });
}

// Preserve the source's short circuit when the first comparison protects
// an indexed read. SQLite can evaluate either side of AND first.
function shortCircuit(v) {
  if (v.kind === 'While' && v.condition.operator === 'and') {
    const { left, right } = v.condition;
    const test = node('If', {
      condition: right,
      then: v.body,
      otherwise: block([node('LoopControl', { action: 'break' })]),
    });
    return { ...v, condition: left, body: block([test]) };
  }
  if (v.kind === 'If' && !v.otherwise && v.condition.operator === 'and') {
    const { left, right } = v.condition;
    const inner = node('If', { condition: right, then: v.then });
    return node('If', { condition: left, then: block([inner]) });
  }
  return v;
}

function signature(fn) {
  if (![1, 2].includes(fn.parameters.length)) {
    return;
  }
  const [arrayParam, other] =
    fn.parameters[0].type === 'array'
      ? fn.parameters
      : [...fn.parameters].reverse();
  if (
    arrayParam.type !== 'array' ||
    (other &&
      (!['integer', 'array'].includes(other.type) ||
        other.name.startsWith('utarray') ||
        other.name === arrayParam.name))
  ) {
    return;
  }
  return {
    key: arrayParam.name,
    other: other?.name,
    pair: other?.type === 'array',
    index: fn.parameters.indexOf(arrayParam),
  };
}

export function specializeArrayInputs(program, fields) {
  const id = program.main.statements.find((s) => s.kind === 'Print')?.value
    ?.callee;
  const helpers = new Map(program.functions.map((f) => [f.name, f]));
  const fn = helpers.get(id);
  if (
    !fn ||
    helpers.size !== program.functions.length ||
    program.mainParameters?.length ||
    !program.functions.every(
      (f) =>
        f.kind === 'Function' &&
        !f.comments?.length &&
        Object.keys(f).every((k) => fields.has(k)) &&
        (f.returnType === 'integer' || (f === fn && f.returnType === 'text'))
    )
  ) {
    return;
  }
  helpers.delete(id);
  const params = signature(fn);
  if (!params) {
    return;
  }
  const { key, other, pair, index } = params;
  const table = inputs(program.main, fn, index);
  if (!table || key.startsWith('utarray')) {
    return;
  }
  const items = bodyOf(fn, key, other, helpers, pair);
  if (!items) {
    return;
  }
  return batch(program, fn, params, table, items);
}

function batch(program, fn, { key, other, pair }, table, items) {
  const statements = [vector(data, table.values)];
  const inner = copyInput(key);
  if (pair) {
    const second = inputs(program.main, fn, 1);
    if (!second) {
      return;
    }
    statements.push(
      vector(`${data}2`, second.values),
      vector(`${offsets}2`, second.starts)
    );
    inner.push(...copyInput(other, '2'));
  } else if (other) {
    statements.push(vector(scalars, table.args));
    inner.push(declare(other, 'integer', at(scalars, name(row))));
  }
  statements.push(
    vector(offsets, table.starts),
    loop(row, number(table.starts.length - 1), [...inner, ...items])
  );
  return { ...program, functions: [], main: { ...program.main, statements } };
}

function copyInput(key, suffix = '') {
  const source = `${data}${suffix}`;
  const positions = `${offsets}${suffix}`;
  const start = `utarraystart${suffix}`;
  const length = `${size}${suffix}`;
  const cursor = `utarraycursor${suffix}`;
  const end = at(positions, binary('add', name(row), number(1)));
  return [
    declare(start, 'integer', at(positions, name(row))),
    declare(length, 'integer', binary('subtract', end, name(start))),
    {
      ...declare(
        key,
        'array',
        node('NewArray', { length: slot(name(length)), fill: number(0) })
      ),
      elementsAssigned: true,
    },
    loop(cursor, name(length), [
      node('IndexAssignment', {
        name: key,
        index: slot(name(cursor)),
        value: at(source, binary('add', name(start), name(cursor))),
      }),
    ]),
  ];
}
