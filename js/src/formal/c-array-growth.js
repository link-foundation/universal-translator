// Consecutive appends and append loops over literal ranges have an exact final
// length. Allocate that many slots. No code can observe the unused tail
// while the loop is running, and sizeof is correct after it terminates.
import { add, block, name, node, number, rewrite, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

export const usesFixedAppendStorage = (language) =>
  ['c', 'java', 'csharp', 'kotlin', 'scala', 'groovy', 'dart', 'd'].includes(
    language
  );

const integer = (value) => ({ ...value, type: 'integer' });
const literal = (n) => integer(number(n));
const variable = (id) => integer(name(id));
const natural = (v) =>
  v?.kind === 'Number' &&
  v.type !== 'real' &&
  Number.isSafeInteger(v.value) &&
  v.value >= 0;
const named = (v, id) => v?.kind === 'Name' && v.name === id;
const cursor = (array) => `ut_used_${array}`;

function initialized(index, loop, seeds) {
  if (natural(index)) {
    return index.value < seeds;
  }
  const { variable: i, start } = loop;
  if (start.value >= seeds) {
    return false;
  }
  return (
    named(index, i) ||
    (index.kind === 'Binary' &&
      index.operator === 'subtract' &&
      named(index.left, i) &&
      natural(index.right) &&
      index.right.value <= start.value)
  );
}

function safe(value, loop, array, seeds) {
  if (value.kind === 'Index') {
    return named(value.array, array) && initialized(value.index, loop, seeds);
  }
  if (
    value.kind === 'Binary' &&
    ['add', 'subtract', 'multiply'].includes(value.operator)
  ) {
    return (
      safe(value.left, loop, array, seeds) &&
      safe(value.right, loop, array, seeds)
    );
  }
  return natural(value) || named(value, loop.variable);
}

function capacity(loop, array, elements, values) {
  if (
    loop?.kind !== 'CountingLoop' ||
    loop.step ||
    !natural(loop.start) ||
    !natural(loop.end) ||
    loop.end.value > 2147483647 ||
    loop.variable === array ||
    loop.variable === cursor(array) ||
    !elements.length ||
    !elements.every(natural) ||
    !values.length ||
    !values.every((v) => safe(v, loop, array, elements.length))
  ) {
    return;
  }
  const length =
    elements.length + (loop.end.value - loop.start.value) * values.length;
  // Bound automatic storage independently of any runtime input.
  if (length > elements.length && length <= 16384) {
    return length;
  }
}

// A straight-line initializer must not expose the unfinished array or
// capture the synthetic counter. Reject calls and non-integer elements.
function directCapacity(array, elements, values) {
  const size = elements.length + values.length;
  const independent = (v) =>
    natural(v) ||
    (v.kind === 'Index' &&
      [undefined, 'integer'].includes(v.type) &&
      v.array.kind === 'Name' &&
      ![array, cursor(array)].includes(v.array.name) &&
      natural(v.index));
  if (
    values.length &&
    size <= 16384 &&
    elements.every(independent) &&
    values.every(independent)
  ) {
    return size;
  }
}

function lower(statements, start, used) {
  const declaration = statements[start];
  const next = statements[start + 1];
  const loop = next?.kind === 'CountingLoop' ? next : null;
  const array = declaration.name;
  if (
    declaration.kind !== 'Declaration' ||
    declaration.type !== 'array' ||
    declaration.value?.kind !== 'ArrayLiteral' ||
    used.has(cursor(array))
  ) {
    return;
  }
  const targets = (s) => s?.kind === 'ArrayAppend' && named(s.array, array);
  let end = start + 1;
  if (loop) {
    end++;
  } else {
    while (targets(statements[end])) {
      end++;
    }
  }
  const pushes = loop ? loop.body.statements : statements.slice(start + 1, end);
  if (!pushes.every(targets)) {
    return;
  }
  const { elements } = declaration.value;
  const values = pushes.map((s) => s.value);
  const length = loop
    ? capacity(loop, array, elements, values)
    : directCapacity(array, elements, values);
  if (!length) {
    return;
  }
  const id = cursor(array);
  const store = (value, index) =>
    node('IndexAssignment', { name: array, index, value });
  const writes = pushes.flatMap(({ value }) => [
    store(value, variable(id)),
    node('Assignment', {
      name: id,
      operator: '=',
      value: integer(add(variable(id), literal(1))),
    }),
  ]);
  return {
    end,
    items: [
      {
        ...declaration,
        value: node('NewArray', {
          length: literal(length),
          fill: literal(0),
          type: 'array',
        }),
      },
      ...elements.map((v, i) => store(v, literal(i))),
      node('Declaration', {
        name: id,
        type: 'integer',
        mutable: true,
        value: literal(elements.length),
      }),
      ...(loop ? [{ ...loop, body: block(writes) }] : writes),
    ],
  };
}

function storage(declaration, untyped) {
  const { kind, type, value } = declaration;
  return (
    kind === 'Declaration' &&
    (type === 'array' || (untyped && type === undefined)) &&
    value?.kind === 'NewArray' &&
    natural(value.length) &&
    natural(value.fill) &&
    value.fill.value === 0
  );
}

const stores = (s, array) => s?.kind === 'IndexAssignment' && s.name === array;

function writtenValues(writes, array, id) {
  const values = [];
  for (let j = 0; j < writes.length; j += 2) {
    const store = writes[j],
      update = writes[j + 1];
    if (
      !stores(store, array) ||
      !named(store.index, id) ||
      update?.kind !== 'Assignment' ||
      update.name !== id ||
      update.operator !== '=' ||
      update.value.kind !== 'Binary' ||
      update.value.operator !== 'add' ||
      !named(update.value.left, id) ||
      !natural(update.value.right) ||
      update.value.right.value !== 1
    ) {
      return;
    }
    values.push(store.value);
  }
  return values;
}

function readPrefix(statements, start, array, id, untyped) {
  let i = start + 1;
  const elements = [];
  while (stores(statements[i], array)) {
    const { index, value } = statements[i++];
    if (!natural(index) || index.value !== elements.length) {
      return;
    }
    elements.push(value);
  }
  const counter = statements[i++];

  if (
    counter?.kind !== 'Declaration' ||
    counter.name !== id ||
    (counter.type !== 'integer' && !(untyped && counter.type === undefined)) ||
    !natural(counter.value) ||
    counter.value.value !== elements.length
  ) {
    return;
  }
  return { elements, offset: i };
}

function raise(statements, start, untyped) {
  const declaration = statements[start];
  if (!storage(declaration, untyped)) {
    return;
  }
  const array = declaration.name;
  const id = cursor(array);
  const prefix = readPrefix(statements, start, array, id, untyped);
  if (!prefix) {
    return;
  }
  const { elements, offset } = prefix;
  const loop =
    statements[offset]?.kind === 'CountingLoop' ? statements[offset] : null;
  const size = declaration.value.length.value;
  if (size <= elements.length || size > 16384) {
    return;
  }
  const end = loop ? offset + 1 : offset + (size - elements.length) * 2;
  const writes = loop ? loop.body.statements : statements.slice(offset, end);
  const values = writtenValues(writes, array, id);
  if (!values) {
    return;
  }
  const expected = loop
    ? capacity(loop, array, elements, values)
    : directCapacity(array, elements, values);
  if (
    expected !== size ||
    namesOf(block(statements.slice(end)), (s) => s).has(id)
  ) {
    return;
  }
  const pushes = values.map((value) =>
    node('ArrayAppend', { array: name(array), value })
  );
  return {
    end,
    items: [
      { ...declaration, value: node('ArrayLiteral', { elements }) },
      ...(loop ? [{ ...loop, body: block(pushes) }] : pushes),
    ],
  };
}

export function boundedGrowth(program, reading, { untyped = false } = {}) {
  let needed = false;
  walk(program, (n) => {
    needed ||= reading
      ? n.kind === 'Declaration' && n.name.startsWith('ut_used_')
      : n.kind === 'ArrayAppend';
  });
  if (!needed) {
    return program;
  }
  const used = reading ? null : namesOf(program, (s) => s);
  return rewrite(program, (current) => {
    if (current.kind !== 'Block') {
      return current;
    }
    const { statements } = current;
    const result = [];
    for (let i = 0; i < statements.length; ) {
      const match = reading
        ? raise(statements, i, untyped)
        : lower(statements, i, used);
      if (match) {
        result.push(...match.items);
        i = match.end;
      } else {
        result.push(statements[i++]);
      }
    }
    return { ...current, statements: result };
  });
}
