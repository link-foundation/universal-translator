// Allocate run-time bounds and large constants outside the C call stack.
// Preserve the physical count separately from the logical byte-buffer length.
import lines from '../../../data/runtime/c-array.json' with { type: 'json' };
import results from '../../../data/runtime/c-array-results.json' with { type: 'json' };
import replacement from '../../../data/runtime/c-array-replace.json' with { type: 'json' };
import legacyAppend from '../../../data/runtime/c-array-append.json' with { type: 'json' };
import append from '../../../data/runtime/c-array-grow.json' with { type: 'json' };
import { add, name, node, number, rewrite, text, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

const base = 'ut_heap';
const wideBytes = '#define UT_WIDE_FILE_BYTES 1';
const routine = (prefix) => lines.join('\n').replaceAll('$HEAP$', prefix);
const appendRoutine = (prefix, template = append) =>
  template.join('\n').replaceAll('$HEAP$', prefix);
// Mixed programs share the ownership transfer between two element types.
const mixedReplacement = replacement.map((line) =>
  line.replace('$HEAP$_element *$HEAP$_adopt', 'void *$HEAP$_adopt')
);
const replacementRoutine = (prefix, mixed) =>
  appendRoutine(prefix, mixed ? mixedReplacement : replacement);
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

function inputCount(parameters, input) {
  const index = parameters.findIndex(
    (p) => p.name === input && p.type === 'array'
  );
  const count = parameters[index + 1];
  if (index < 0 || !/^source:ut_array_length[0-9]*$/u.test(count?.type)) {
    return invalid();
  }
  return count.name;
}

const invalidReplacement = () => {
  throw new Error('Invalid C array result replacement');
};

// Only replace a unique local whose previous storage cannot be retained
// through another binding. A borrowed input stays owned by the caller.
function replacedLocals(body, producers, parameters, pointers, real) {
  const ids = new Set();
  walk(body, (item) => {
    if (item.kind === 'Assignment' && producers.has(item.value.callee)) {
      ids.add(item.name);
    }
  });
  if (!ids.size) {
    return ids;
  }
  const declared = new Map();
  walk(body, (item) => {
    if (
      ids.has(item.variable) ||
      (item.kind === 'ArrayAppend' && ids.has(item.array.name))
    ) {
      invalidReplacement();
    }
    if (item.kind !== 'Declaration' && item.kind !== 'Assignment') {
      return;
    }
    if (retainsPointer(item.value, pointers, ids)) {
      invalidReplacement();
    }
    if (ids.has(item.name)) {
      validateWriter(item, declared, producers, real);
    }
  });
  if (parameters.some((p) => ids.has(p.name))) {
    invalidReplacement();
  }
  return ids;
}

function retainsPointer(value, pointers, ids) {
  return (
    (value?.kind === 'Name' && ids.has(value.name)) ||
    (value?.kind === 'Call' &&
      pointers.has(value.callee) &&
      ids.has(value.arguments[0]?.name))
  );
}

function realBinding(item, real) {
  return item.value.kind === 'ArrayLiteral'
    ? real.size > 0 && item.type === 'array<real>'
    : real.has(item.value.callee);
}

function validateWriter(item, declared, producers, real) {
  const { name: id, value } = item;
  if (item.kind === 'Assignment') {
    if (
      declared.get(id) !== real.has(value.callee) ||
      item.operator !== '=' ||
      value.kind !== 'Call' ||
      !producers.has(value.callee)
    ) {
      invalidReplacement();
    }
    return;
  }
  if (
    declared.has(id) ||
    item.growing ||
    !(takes(item, producers) || ['Name', 'ArrayLiteral'].includes(value?.kind))
  ) {
    invalidReplacement();
  }
  declared.set(id, realBinding(item, real));
}

const pointerFunctions = (functions) =>
  new Set(
    functions
      .filter((fn) =>
        ['source:int *', 'source:long long *'].includes(fn.returnType)
      )
      .map((fn) => fn.name)
  );

// A local result must outlive the stack frame. Copy just the logical
// elements before the producing function's cleanup runs.
function returnArray(value, prefix, arrays, locals, producers) {
  // A direct return forwards ownership without a temporary or a second copy.
  if (producers?.has(value.callee)) {
    return value;
  }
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

function writeReplacement(item, basePrefix, parameters, arrays, locals, real) {
  const prefix =
    item.kind === 'Declaration' && realBinding(item, real)
      ? `${basePrefix}_real`
      : basePrefix;
  const args = [name(item.name), item.value];
  let operation = 'replace';
  if (item.kind === 'Declaration') {
    if (item.value.kind === 'Name') {
      operation = 'borrow';
      args.push(name(inputCount(parameters, item.value.name)));
    } else {
      operation = 'take';
      if (item.value.kind === 'ArrayLiteral') {
        args[1] = returnArray(item.value, prefix, arrays, locals);
      }
    }
  }
  return node('Evaluate', { expression: call(`${prefix}_${operation}`, args) });
}

// Both result types share the allocator, cleanup and local length metadata.
function realRoutine(prefix) {
  return resultRoutine('$HEAP$_real', 'double')
    .replaceAll(/\$HEAP\$_real_(buffer|allocate|lifetime|local)/gu, '$HEAP$_$1')
    .replaceAll('$HEAP$', prefix);
}

function resultTypes(program, producers, growth, integer) {
  const real = new Set(
    program.functions
      .filter((fn) => producers.has(fn.name) && fn.returnType === 'array<real>')
      .map((fn) => fn.name)
  );
  const mixed = real.size > 0 && (growth || real.size < producers.size);
  const element = real.size && !mixed ? 'double' : integer;
  return { mixed, real: mixed ? real : new Set(), element };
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
      .filter(
        (fn) => fn.body && ['array', 'array<real>'].includes(fn.returnType)
      )
      .map((fn) => fn.name)
  );
  let needed = producers.size > 0;
  const pointers = pointerFunctions(program.functions);
  let replacing = false;
  let growth = false;
  walk(program, (item) => {
    needed ||= allocate(item);
    growth ||= item.growing === true;
  });
  if (!needed && !growth) {
    return { program, prelude: bytes };
  }
  const { mixed, real, element } = resultTypes(
    program,
    producers,
    growth,
    syntax.types.integer
  );
  const used = [...namesOf(program, (id) => id)];
  let prefix = base;
  for (let i = 2; used.some((id) => id.startsWith(prefix)); i++) {
    prefix = base + i;
  }
  const integer = syntax.types.integer === 'long long' ? 'i64' : 'i32';
  const resultPrefix = (id) => (real.has(id) ? `${prefix}_real` : prefix);
  const write = (body, producer, parameters = []) => {
    const replaced = replacedLocals(
      body,
      producers,
      parameters,
      pointers,
      real
    );
    replacing ||= replaced.size > 0;
    const arrays = new Set();
    const results = new Set(replaced);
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
      const result = writeResult(item, prefix, producers, producer, {
        arrays,
        locals,
        replaced,
        parameters,
        resultPrefix,
        real,
      });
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
              body: write(
                fn.body,
                producers.has(fn.name) && fn.name,
                fn.parameters
              ),
              ...(producers.has(fn.name)
                ? { returnType: `source:${resultPrefix(fn.name)}_result` }
                : {}),
            }
          : fn
      ),
    },
    prelude: `${bytes}${routine(prefix)}${producers.size || growth ? `\n${resultRoutine(prefix, element)}` : ''}${mixed ? `\n${realRoutine(prefix)}` : ''}${replacing ? `\n${replacementRoutine(prefix, mixed)}` : ''}${growth ? `\n${appendRoutine(prefix)}` : ''}\n\n`,
  };
}

function readResultHeader(tail, prefix, newline, header) {
  let owned = false;
  let realResults = false;
  for (const type of ['int', 'long long', 'double']) {
    const extended =
      header + newline + resultRoutine(prefix, type).replaceAll('\n', newline);
    if (tail.startsWith(extended)) {
      header = extended;
      owned = true;
      realResults = type === 'double';
      break;
    }
  }
  const second = newline + realRoutine(prefix).replaceAll('\n', newline);
  const mixed = owned && !realResults && tail.startsWith(second, header.length);
  if (mixed) {
    header += second;
  }
  return { owned, realResults, mixed, header };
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
  const {
    owned,
    realResults,
    mixed,
    header: extended,
  } = readResultHeader(tail, prefix, newline, header);
  header = extended;
  const extension =
    newline + replacementRoutine(prefix, mixed).replaceAll('\n', newline);
  const replacing = tail.startsWith(extension, header.length);
  if (replacing) {
    header += extension;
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
    realResults,
    mixed,
    replacing,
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
    if (!heap.growth && !heap.replacing) {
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
    type: heap.realResults ? 'array<real>' : 'array',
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
      fill:
        type === 'array<text>'
          ? text('')
          : type === 'array<real>'
            ? { ...number(0), type: 'real' }
            : number(0),
    }),
  });
}

function restored(value, prefix, arrays, locals, producers) {
  if (producers?.has(value?.callee)) {
    return value;
  }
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

function typedLiteral(expr, { prefix, typed }, locals) {
  if (!typed) {
    return;
  }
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

function readReplacement(expr, { prefix }, producers, parameters, bindings) {
  const [array, value, count] = expr.arguments;
  if (expr.callee === `${prefix}_borrow`) {
    if (
      expr.arguments.length !== 3 ||
      array.kind !== 'Name' ||
      bindings.locals.has(array.name) ||
      value.kind !== 'Name' ||
      count.kind !== 'Name' ||
      inputCount(parameters, value.name) !== count.name
    ) {
      return invalid();
    }
    for (const set of Object.values(bindings)) {
      set.add(array.name);
    }
    return node('Declaration', { name: array.name, type: 'array', value });
  }
  if (expr.callee === `${prefix}_replace`) {
    if (
      expr.arguments.length !== 2 ||
      array.kind !== 'Name' ||
      !bindings.replaceable.has(array.name) ||
      value.kind !== 'Call' ||
      !producers.has(value.callee)
    ) {
      return invalid();
    }
    return node('Assignment', { name: array.name, operator: '=', value });
  }
}

const allocationTypes = new Map([
  ['i32', 'array'],
  ['i64', 'array'],
  ['real', 'array<real>'],
  ['text', 'array<text>'],
]);

function resultFunctions(tree, heap) {
  const { prefix } = heap;
  const real = new Set(
    tree.items
      .filter(
        (item) =>
          heap.mixed &&
          item.kind === 'Function' &&
          item.returnType === `source:${prefix}_real_result`
      )
      .map((item) => item.name)
  );
  const producers = new Set(
    tree.items
      .filter(
        (item) =>
          item.kind === 'Function' &&
          (item.returnType === `source:${prefix}_result` || real.has(item.name))
      )
      .map((item) => item.name)
  );
  return { real, producers };
}

function readTake(
  expr,
  heap,
  producers,
  real,
  { arrays, locals, results, replaceable }
) {
  const { prefix } = heap;
  const realTake = heap.mixed && expr.callee === `${prefix}_real_take`;
  if (realTake || expr.callee === `${prefix}_take`) {
    const callee = expr.arguments[1]?.callee;
    if (
      producers.has(callee)
        ? Boolean(realTake) !== real.has(callee)
        : realTake && !heap.replacing
    ) {
      return invalid();
    }
    const result = takeResult(
      expr.arguments,
      producers,
      arrays,
      locals,
      realTake ? { ...heap, prefix: `${prefix}_real`, realResults: true } : heap
    );
    results.add(result.name);
    replaceable.add(result.name);
    return result;
  }
}

// Restore only references to arrays declared in this function. The existing
// array-length reader can then verify the padding and companion arguments.
export function readHeapArrays(tree, heap, storage) {
  if (!heap?.prefix) {
    return tree;
  }
  const { prefix, owned, growth } = heap;
  const { real, producers } = resultFunctions(tree, heap);
  if (owned !== Boolean(producers.size || growth)) {
    return invalid();
  }
  let found = owned;
  let pushed = false;
  let replaced = false;
  const pointers = pointerFunctions(tree.items);
  const read = (body, producer, parameters = []) => {
    const arrays = new Set();
    const results = new Set();
    const locals = new Set();
    const replaceable = new Set();
    const borrowed = new Set();
    const bindings = { locals, arrays, results, replaceable, borrowed };
    const resultPrefix = real.has(producer) ? `${prefix}_real` : prefix;
    const declared = rewrite(body, (item) => {
      if (
        item.kind === 'Declaration' &&
        ['NewArray', 'ArrayLiteral'].includes(item.value?.kind)
      ) {
        locals.add(item.name);
      }
      if (producer && item.kind === 'Return') {
        return {
          ...item,
          value: restored(item.value, resultPrefix, arrays, locals, producers),
        };
      }
      const expr = item.expression;
      if (!heapOperation(item, prefix, producers)) {
        return item;
      }
      const literal = typedLiteral(expr, heap, locals);
      if (literal) {
        locals.add(literal.name);
        arrays.add(literal.name);
        results.add(literal.name);
        return literal;
      }
      const change =
        heap.replacing &&
        readReplacement(expr, heap, producers, parameters, bindings);
      if (change) {
        replaced ||= change.kind === 'Assignment';
        return change;
      }
      const take = readTake(expr, heap, producers, real, bindings);
      if (take) {
        return take;
      }
      if (growth && expr.callee === `${prefix}_push`) {
        pushed = true;
        return readAppend(expr.arguments, results);
      }
      const type = allocationTypes.get(expr.callee.slice(prefix.length + 1));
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
    if (heap.replacing) {
      const ids = replacedLocals(
        declared,
        producers,
        parameters,
        pointers,
        real
      );
      if ([...borrowed].some((id) => !ids.has(id))) {
        return invalid();
      }
    }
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
          body: read(
            item.body,
            producers.has(item.name) && item.name,
            item.parameters
          ),
          ...(producers.has(item.name)
            ? {
                returnType:
                  heap.realResults || real.has(item.name)
                    ? 'array<real>'
                    : 'array',
              }
            : {}),
        }
      : read(item)
  );
  if (!found || (growth && !pushed) || (heap.replacing && !replaced)) {
    return invalid();
  }
  return { ...tree, items };
}

function heapOperation(item, prefix, producers) {
  if (item.kind === 'Assignment' && producers.has(item.value.callee)) {
    return invalid();
  }
  return (
    item.kind === 'Evaluate' &&
    item.expression.kind === 'Call' &&
    item.expression.callee.startsWith(`${prefix}_`)
  );
}

function writeResult(
  item,
  prefix,
  producers,
  producer,
  { arrays, locals, replaced, parameters, resultPrefix, real }
) {
  const operation = resultPrefix(
    item.kind === 'Return' ? producer : item.value?.callee
  );
  if (
    replaced.has(item.name) &&
    ['Assignment', 'Declaration'].includes(item.kind)
  ) {
    return writeReplacement(item, prefix, parameters, arrays, locals, real);
  }
  if (item.localAppend) {
    return call(`${prefix}_push`, item.arguments);
  }
  if (item.growing || takes(item, producers)) {
    const suffix = typedArrays.get(item.type);
    if (suffix && item.growing) {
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
      expression: call(`${operation}_take`, [name(item.name), value]),
    });
  }
  if (producer && item.kind === 'Return') {
    return {
      ...item,
      value: returnArray(item.value, operation, arrays, locals, producers),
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
