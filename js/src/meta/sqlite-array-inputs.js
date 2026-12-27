// A closed sequence of calls can share one loop body. Each call copies its
// own literal into a fresh vector before the program reads or writes it.
import { block, name, node, number, rewrite, walk } from './tree.js';

const row = 'utarrayrow';
const data = 'utarraydata';
const offsets = 'utarrayoffsets';
const start = 'utarraystart';
const size = 'utarraysize';
const cursor = 'utarraycursor';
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

function argument(item, fn) {
  const call = item.value;
  if (
    item.kind !== 'Print' ||
    !item.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== 1
  ) {
    return;
  }
  const [arg] = call.arguments;
  if (arg.kind === 'ArrayLiteral' && arg.type === 'array') {
    return arg.elements;
  }
}

function inputs(main, fn) {
  const values = [];
  const starts = [number(0)];
  for (const item of main.statements) {
    if (['Blank', 'Comment'].includes(item.kind)) {
      continue;
    }
    const elements = argument(item, fn);
    if (
      !elements ||
      starts.length >= 64 ||
      values.length + elements.length > 64 ||
      !elements.every(integer)
    ) {
      return;
    }
    values.push(...elements);
    starts.push(number(values.length));
  }
  if (starts.length > 1) {
    return { values, starts };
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

function inspect(body, key) {
  const names = new Set([key]);
  const lengths = new Set();
  let valid = true;
  let writes = false;
  let count = 0;
  walk(body, (v) => {
    const id = v.name ?? v.variable;
    if (++count > 256 || id?.startsWith('utarray') || v.kind === 'Call') {
      valid = false;
    }
    if (v.kind === 'Declaration' || v.kind === 'CountingLoop') {
      valid &&= !names.has(id);
      names.add(id);
    }
    if (v.kind === 'Assignment' && id === key) {
      valid = false;
    }
    if (v.kind === 'IndexAssignment' && id === key) {
      writes = true;
    }
    if (constantLength(v, key)) {
      lengths.add(id);
    }
  });
  return valid && writes ? lengths : undefined;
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

function bodyOf(fn, key) {
  const items = [...fn.body.statements];
  const last = items.pop();
  const lengths = inspect(fn.body, key);
  if (last?.kind !== 'Return' || !last.value || !lengths) {
    return;
  }
  items.push(node('Print', { value: last.value, newline: true }));
  return rewrite(items, (v) => {
    if (v.kind === 'Length' && v.array.name === key) {
      return name(size);
    }
    if (
      (v.kind === 'Index' && v.array.name === key) ||
      (v.kind === 'IndexAssignment' && v.name === key)
    ) {
      return { ...v, index: slot(v.index) };
    }
    if (lengthDivision(v, lengths)) {
      return { ...v, operator: 'divide' };
    }
    // SQLite can evaluate either side of AND first. Retain the source's
    // short circuit when the first comparison protects an indexed read.
    if (v.kind === 'If' && !v.otherwise && v.condition.operator === 'and') {
      const { left, right } = v.condition;
      const inner = node('If', { condition: right, then: v.then });
      return node('If', { condition: left, then: block([inner]) });
    }
    return v;
  });
}

export function specializeArrayInputs(program, fields) {
  const [fn] = program.functions;
  if (
    program.functions.length !== 1 ||
    program.mainParameters?.length ||
    fn.kind !== 'Function' ||
    fn.parameters.length !== 1 ||
    fn.parameters[0].type !== 'array' ||
    fn.comments?.length ||
    !['text', 'integer'].includes(fn.returnType) ||
    !Object.keys(fn).every((key) => fields.has(key))
  ) {
    return;
  }
  const key = fn.parameters[0].name;
  const table = inputs(program.main, fn);
  if (!table || key.startsWith('utarray')) {
    return;
  }
  const items = bodyOf(fn, key);
  if (!items) {
    return;
  }
  const { values, starts } = table;
  const end = at(offsets, binary('add', name(row), number(1)));
  const inner = [
    declare(start, 'integer', at(offsets, name(row))),
    declare(size, 'integer', binary('subtract', end, name(start))),
    {
      ...declare(
        key,
        'array',
        node('NewArray', { length: slot(name(size)), fill: number(0) })
      ),
      elementsAssigned: true,
    },
    loop(cursor, name(size), [
      node('IndexAssignment', {
        name: key,
        index: slot(name(cursor)),
        value: at(data, binary('add', name(start), name(cursor))),
      }),
    ]),
    ...items,
  ];
  const statements = [
    vector(data, values),
    vector(offsets, starts),
    loop(row, number(starts.length - 1), inner),
  ];
  return { ...program, functions: [], main: { ...program.main, statements } };
}
