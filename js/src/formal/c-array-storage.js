// Allocate run-time bounds and large constants outside the C call stack.
// Preserve the physical count separately from the logical byte-buffer length.
import lines from '../../../data/runtime/c-array.json' with { type: 'json' };
import { add, name, node, number, rewrite, text, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

const base = 'ut_heap';
const wideBytes = '#define UT_WIDE_FILE_BYTES 1';
const routine = (prefix) => lines.join('\n').replaceAll('$HEAP$', prefix);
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

export function storeCArrays(program, syntax, files) {
  const unchanged = { program, prelude: '' };
  if (!['c', 'objc'].includes(syntax.id)) {
    return unchanged;
  }
  const bytes =
    files && syntax.types.integer === 'long long' ? `${wideBytes}\n` : '';
  let needed = false;
  walk(program, (item) => {
    needed ||= allocate(item);
  });
  if (!needed) {
    return { program, prelude: bytes };
  }
  const used = [...namesOf(program, (id) => id)];
  let prefix = base;
  for (let i = 2; used.some((id) => id.startsWith(prefix)); i++) {
    prefix = base + i;
  }
  const integer = syntax.types.integer === 'long long' ? 'i64' : 'i32';
  const write = (body) => {
    const arrays = new Set();
    walk(body, (item) => {
      if (allocate(item)) {
        arrays.add(item.name);
      }
    });
    if (!arrays.size) {
      return body;
    }
    return rewrite(body, (item) => {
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
        return { ...call(`${prefix}_size`, [item.array]), type: 'integer' };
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
        fn.body ? { ...fn, body: write(fn.body) } : fn
      ),
    },
    prelude: `${bytes}${routine(prefix)}\n\n`,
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
  const header = routine(prefix).replaceAll(
    '\n',
    tail.includes('\r\n') ? '\r\n' : '\n'
  );
  if (!tail.startsWith(header) || !/^\r?\n/u.test(tail.slice(header.length))) {
    return invalid();
  }
  return { prefix, end: source.length - tail.length + header.length };
}

function measured(array) {
  const size = (operand) => node('SizeOf', { operand });
  return node('Binary', {
    operator: 'divide',
    left: size(array),
    right: size(node('Index', { array, index: number(0) })),
  });
}

// Restore only references to arrays declared in this function. The existing
// array-length reader can then verify the padding and companion arguments.
export function readHeapArrays(tree, prefix, storage) {
  if (!prefix) {
    return tree;
  }
  let found = false;
  const types = new Map([
    ['i32', 'array'],
    ['i64', 'array'],
    ['real', 'array<real>'],
    ['text', 'array<text>'],
  ]);
  const read = (body) => {
    const arrays = new Set();
    const declared = rewrite(body, (item) => {
      const expr = item.expression;
      if (
        item.kind !== 'Evaluate' ||
        expr.kind !== 'Call' ||
        !expr.callee.startsWith(`${prefix}_`)
      ) {
        return item;
      }
      const type = types.get(expr.callee.slice(prefix.length + 1));
      if (!type) {
        return item;
      }
      const [array, length, pad] = expr.arguments;
      if (
        expr.arguments.length !== 3 ||
        array.kind !== 'Name' ||
        arrays.has(array.name)
      ) {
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
      found = true;
      return node('Declaration', {
        name: array.name,
        type,
        value: node('NewArray', {
          length: constant ? length : add(length, pad),
          fill: type === 'array<text>' ? text('') : number(0),
        }),
      });
    });
    const local = (array) => array.kind === 'Name' && arrays.has(array.name);
    return rewrite(declared, (item) => {
      if (item.kind === 'SizeOf' && arrays.has(item.operand.name)) {
        return invalid();
      }
      if (item.kind !== 'Call') {
        return item;
      }
      const args = item.arguments;
      if (
        item.callee === `${prefix}_size` &&
        args.length === 1 &&
        local(args[0])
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
    item.kind === 'Function' ? { ...item, body: read(item.body) } : read(item)
  );
  if (!found) {
    return invalid();
  }
  return { ...tree, items };
}
