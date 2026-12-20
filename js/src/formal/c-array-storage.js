// Allocate run-time bounds and large constants outside the C call stack.
// Preserve the physical count separately from the logical byte-buffer length.
import lines from '../../../data/runtime/c-array.json' with { type: 'json' };
import results from '../../../data/runtime/c-array-results.json' with { type: 'json' };
import legacyAppend from '../../../data/runtime/c-array-append.json' with { type: 'json' };
import append from '../../../data/runtime/c-array-grow.json' with { type: 'json' };
import { add, name, node, number, rewrite, text, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

const base = 'ut_heap';
const wideBytes = '#define UT_WIDE_FILE_BYTES 1';
const routine = (prefix) => lines.join('\n').replaceAll('$HEAP$', prefix);
const appendRoutine = (prefix, template = append) =>
  template.join('\n').replaceAll('$HEAP$', prefix);
const typedArrays = new Map([
  ['array<text>', 'strings'],
  ['array<real>', 'reals'],
]);
const resultRoutine = (prefix, type) =>
  results.join('\n').replaceAll('$HEAP$', prefix).replaceAll('$INTEGER$', type);
const invalid = () => {
  throw new Error('Invalid C array storage');
};
const allocate = (item) => {
  if (item.kind !== 'Declaration' || item.value?.kind !== 'NewArray') {
    return false;
  }
  const bound = item.value.length;
  // A single named storage element represents a statically empty array.
  return bound.kind === 'Number'
    ? bound.value > 16384
    : bound.kind === 'Binary' &&
        bound.operator === 'add' &&
        bound.right.kind === 'Name';
};
const call = (callee, args) => node('Call', { callee, arguments: args });
const takes = (item, producers) =>
  item.kind === 'Declaration' &&
  item.value?.kind === 'Call' &&
  producers.has(item.value.callee);

// A local result must outlive the stack frame. Copy just the logical
// elements before the producing function's cleanup runs.
function returnArray(value, prefix, arrays, locals) {
  if (value.kind === 'ArrayLiteral') {
    const operation = value.elements.length ? 'literal' : 'empty';
    return call(`${prefix}_${operation}`, value.elements);
  }
  if (value.kind === 'Name' && locals.has(value.name)) {
    const source = arrays.has(value.name) ? 'heap' : 'array';
    return call(`${prefix}_from_${source}`, [value]);
  }
  throw new Error('Invalid C array result');
}

export function storeCArrays(program, syntax, files) {
  const unchanged = { program, prelude: '' };
  if (!['c', 'objc'].includes(syntax.id)) {
    return unchanged;
  }
  const bytes =
    files && syntax.types.integer === 'long long' ? `${wideBytes}\n` : '';
  const producers = new Set(
    program.functions
      .filter((fn) => syntax.id === 'c' && fn.body && fn.returnType === 'array')
      .map((fn) => fn.name)
  );
  let needed = producers.size > 0;
  let growth = false;
  walk(program, (item) => {
    needed ||= allocate(item);
    growth ||= item.growing === true;
  });
  if (!needed && !growth) {
    return { program, prelude: bytes };
  }
  const used = [...namesOf(program, (id) => id)];
  let prefix = base;
  for (let i = 2; used.some((id) => id.startsWith(prefix)); i++) {
    prefix = base + i;
  }
  const integer = syntax.types.integer === 'long long' ? 'i64' : 'i32';
  const write = (body, producer = false) => {
    const arrays = new Set();
    const results = new Set();
    const locals = new Set();
    walk(body, (item) => {
      if (item.growing || takes(item, producers)) {
        results.add(item.name);
      }
      if (allocate(item) || results.has(item.name)) {
        arrays.add(item.name);
        locals.add(item.name);
      } else if (
        item.kind === 'Declaration' &&
        ['NewArray', 'ArrayLiteral'].includes(item.value?.kind)
      ) {
        locals.add(item.name);
      }
    });
    if (!arrays.size && !producer) {
      return body;
    }
    return rewrite(body, (item) => {
      const result = writeResult(
        item,
        prefix,
        producers,
        producer,
        arrays,
        locals
      );
      if (result) {
        return result;
      }
      if (allocate(item)) {
        const bound = item.value.length;
        const type =
          item.type === 'array<text>'
            ? 'text'
            : item.type === 'array<real>'
              ? 'real'
              : integer;
        const args =
          bound.kind === 'Number'
            ? [bound, number(0)]
            : [bound.left, bound.right];
        return node('Evaluate', {
          expression: call(`${prefix}_${type}`, [name(item.name), ...args]),
        });
      }
      if (
        item.kind === 'Index' &&
        arrays.has(item.array.name) &&
        item.array.type === 'array<text>'
      ) {
        // Objective-C uses plain C pointers here, not Objpak containers.
        return { ...item, array: name(item.array.name) };
      }
      if (item.kind === 'Length' && arrays.has(item.array.name)) {
        const operation =
          growth && results.has(item.array.name) ? 'length' : 'size';
        return {
          ...call(`${prefix}_${operation}`, [item.array]),
          type: 'integer',
        };
      }
      if (
        item.kind === 'WriteFileBytes' &&
        arrays.has(item.arguments[1].name)
      ) {
        return { ...item, heapWriter: `${prefix}_write` };
      }
      return item;
    });
  };
  return {
    program: {
      ...program,
      main: write(program.main),
      functions: program.functions.map((fn) =>
        fn.body
          ? {
              ...fn,
              body: write(fn.body, producers.has(fn.name)),
              ...(producers.has(fn.name)
                ? { returnType: `source:${prefix}_result` }
                : {}),
            }
          : fn
      ),
    },
    prelude: `${bytes}${routine(prefix)}${producers.size || growth ? `\n${resultRoutine(prefix, syntax.types.integer)}` : ''}${growth ? `\n${appendRoutine(prefix)}` : ''}\n\n`,
  };
}

// Match the complete macro definitions including line continuations.
export function heapSource(source, syntax, start) {
  if (!['c', 'objc'].includes(syntax.id)) {
    return;
  }
  let tail = source.slice(start).trimStart();
  let bytes;
  if (tail.startsWith(wideBytes)) {
    tail = tail.slice(wideBytes.length);
    if (!/^\r?\n/u.test(tail)) {
      return invalid();
    }
    bytes = { end: source.length - tail.length };
    tail = tail.trimStart();
  }
  if (!tail.startsWith(lines[0])) {
    return bytes;
  }
  const prefix = /struct (ut_heap[0-9]*)_buffer/u.exec(tail)?.[1];
  if (!prefix) {
    return invalid();
  }
  const newline = tail.includes('\r\n') ? '\r\n' : '\n';
  let header = routine(prefix).replaceAll('\n', newline);
  let owned = false;
  for (const type of ['int', 'long long']) {
    const extended =
      header + newline + resultRoutine(prefix, type).replaceAll('\n', newline);
    if (tail.startsWith(extended)) {
      header = extended;
      owned = true;
      break;
    }
  }
  const template =
    owned &&
    [append, legacyAppend].find((candidate) =>
      tail.startsWith(
        newline + appendRoutine(prefix, candidate).replaceAll('\n', newline),
        header.length
      )
    );
  if (template) {
    header +=
      newline + appendRoutine(prefix, template).replaceAll('\n', newline);
  }
  if (!tail.startsWith(header) || !/^\r?\n/u.test(tail.slice(header.length))) {
    return invalid();
  }
  return {
    prefix,
    owned,
    growth: Boolean(template),
    typed: template === append,
    end: source.length - tail.length + header.length,
  };
}

function measured(array) {
  const size = (operand) => node('SizeOf', { operand });
  return node('Binary', {
    operator: 'divide',
    left: size(array),
    right: size(node('Index', { array, index: number(0) })),
  });
}

function takeResult(args, producers, arrays, locals, heap) {
  const [array, value] = args;
  if (
    args.length !== 2 ||
    array.kind !== 'Name' ||
    locals.has(array.name) ||
    value.kind !== 'Call'
  ) {
    return invalid();
  }
  let initial = value;
  if (!producers.has(value.callee)) {
    if (!heap.growth) {
      return invalid();
    }
    initial = restored(value, heap.prefix, arrays, locals);
    if (initial.kind !== 'ArrayLiteral') {
      return invalid();
    }
  }
  locals.add(array.name);
  arrays.add(array.name);
  return node('Declaration', {
    name: array.name,
    type: 'array',
    value: initial,
  });
}

function allocateLocal(args, type, storage, arrays, locals) {
  const [array, length, pad] = args;
  if (args.length !== 3 || array.kind !== 'Name' || locals.has(array.name)) {
    return invalid();
  }
  const constant = pad.kind === 'Number' && pad.value === 0;
  if (
    constant
      ? length.kind !== 'Number' || length.value <= 16384
      : pad.kind !== 'Name' || pad.name !== storage
  ) {
    return invalid();
  }
  arrays.add(array.name);
  locals.add(array.name);
  return node('Declaration', {
    name: array.name,
    type,
    value: node('NewArray', {
      length: constant ? length : add(length, pad),
      fill: type === 'array<text>' ? text('') : number(0),
    }),
  });
}

function restored(value, prefix, arrays, locals) {
  if (value?.kind !== 'Call') {
    return invalid();
  }
  const args = value.arguments;
  if (value.callee === prefix + (args.length ? '_literal' : '_empty')) {
    return node('ArrayLiteral', { elements: args });
  }
  const [array] = args;
  if (
    args.length !== 1 ||
    array.kind !== 'Name' ||
    !locals.has(array.name) ||
    value.callee !==
      prefix + (arrays.has(array.name) ? '_from_heap' : '_from_array')
  ) {
    return invalid();
  }
  return array;
}

function typedLiteral(expr, prefix, locals) {
  const [array, ...elements] = expr.arguments;
  for (const [type, suffix] of typedArrays) {
    const operation = elements.length ? suffix : `empty_${suffix}`;
    if (expr.callee === `${prefix}_${operation}`) {
      if (array?.kind !== 'Name' || locals.has(array.name)) {
        return invalid();
      }
      return node('Declaration', {
        name: array.name,
        type,
        value: node('ArrayLiteral', { elements, type }),
      });
    }
  }
}

// Restore only references to arrays declared in this function. The existing
// array-length reader can then verify the padding and companion arguments.
export function readHeapArrays(tree, heap, storage) {
  if (!heap?.prefix) {
    return tree;
  }
  const { prefix, owned, growth } = heap;
  const producers = new Set(
    tree.items
      .filter(
        (item) =>
          item.kind === 'Function' &&
          item.returnType === `source:${prefix}_result`
      )
      .map((item) => item.name)
  );
  if (owned !== Boolean(producers.size || growth)) {
    return invalid();
  }
  let found = owned;
  let pushed = false;
  const types = new Map([
    ['i32', 'array'],
    ['i64', 'array'],
    ['real', 'array<real>'],
    ['text', 'array<text>'],
  ]);
  const read = (body, producer = false) => {
    const arrays = new Set();
    const results = new Set();
    const locals = new Set();
    const declared = rewrite(body, (item) => {
      if (
        item.kind === 'Declaration' &&
        ['NewArray', 'ArrayLiteral'].includes(item.value?.kind)
      ) {
        locals.add(item.name);
      }
      if (producer && item.kind === 'Return') {
        return { ...item, value: restored(item.value, prefix, arrays, locals) };
      }
      const expr = item.expression;
      if (
        item.kind !== 'Evaluate' ||
        expr.kind !== 'Call' ||
        !expr.callee.startsWith(`${prefix}_`)
      ) {
        return item;
      }
      const literal = heap.typed && typedLiteral(expr, prefix, locals);
      if (literal) {
        locals.add(literal.name);
        arrays.add(literal.name);
        results.add(literal.name);
        return literal;
      }
      if (expr.callee === `${prefix}_take`) {
        const result = takeResult(
          expr.arguments,
          producers,
          arrays,
          locals,
          heap
        );
        results.add(result.name);
        return result;
      }
      if (growth && expr.callee === `${prefix}_push`) {
        pushed = true;
        return readAppend(expr.arguments, results);
      }
      const type = types.get(expr.callee.slice(prefix.length + 1));
      if (!type) {
        return item;
      }
      const declaration = allocateLocal(
        expr.arguments,
        type,
        storage,
        arrays,
        locals
      );
      found = true;
      return declaration;
    });
    const local = (array) => array.kind === 'Name' && arrays.has(array.name);
    const sizeOf = (array) =>
      prefix + (growth && results.has(array.name) ? '_length' : '_size');
    return rewrite(declared, (item) => {
      if (item.kind === 'SizeOf' && arrays.has(item.operand.name)) {
        return invalid();
      }
      if (item.kind !== 'Call') {
        return item;
      }
      const args = item.arguments;
      if (
        args.length === 1 &&
        local(args[0]) &&
        item.callee === sizeOf(args[0])
      ) {
        return measured(args[0]);
      }
      if (
        item.callee === `${prefix}_write` &&
        args.length === 2 &&
        local(args[1])
      ) {
        return { ...item, callee: 'ut_write_array' };
      }
      if (
        item.callee.startsWith(`${prefix}_`) ||
        (item.callee === 'ut_write_array' && arrays.has(args[1]?.name))
      ) {
        return invalid();
      }
      return item;
    });
  };
  const items = tree.items.map((item) =>
    item.kind === 'Function'
      ? {
          ...item,
          body: read(item.body, producers.has(item.name)),
          ...(producers.has(item.name) ? { returnType: 'array' } : {}),
        }
      : read(item)
  );
  if (!found || (growth && !pushed)) {
    return invalid();
  }
  return { ...tree, items };
}

function writeResult(item, prefix, producers, producer, arrays, locals) {
  if (item.localAppend) {
    return call(`${prefix}_push`, item.arguments);
  }
  if (item.growing || takes(item, producers)) {
    const suffix = typedArrays.get(item.type);
    if (suffix) {
      const { elements } = item.value;
      const operation = elements.length ? suffix : `empty_${suffix}`;
      return node('Evaluate', {
        expression: call(`${prefix}_${operation}`, [
          name(item.name),
          ...elements,
        ]),
      });
    }
    const value =
      item.value.kind === 'ArrayLiteral'
        ? returnArray(item.value, prefix, arrays, locals)
        : item.value;
    return node('Evaluate', {
      expression: call(`${prefix}_take`, [name(item.name), value]),
    });
  }
  if (producer && item.kind === 'Return') {
    return {
      ...item,
      value: returnArray(item.value, prefix, arrays, locals),
    };
  }
}

function readAppend(args, results) {
  const [array, value] = args;
  if (args.length !== 2 || array.kind !== 'Name' || !results.has(array.name)) {
    return invalid();
  }
  return node('ArrayAppend', { array, value });
}
