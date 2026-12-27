// C and Objective-C arrays adjust to pointers in parameters. Carry the
// length as an adjacent argument and reconstruct it only for a verified ABI.
import {
  add,
  name,
  node,
  number,
  rewrite,
  subtract,
  walk,
} from '../meta/tree.js';
import { closureSource, readCClosures, closurePrelude } from './c-closures.js';
import { writeSubprogramClosures } from './subprogram-closures.js';
import { widen } from './wide-accumulators.js';
import { heapSource, readHeapArrays, storeCArrays } from './c-array-storage.js';
import { bindingIs } from './runtime-operations.js';
import { namesOf } from './real-printing.js';

const marker = '/* Arrays carry their logical lengths. */';
const countType = 'ut_array_length';
const storageName = 'ut_empty_array';
const numeric = (type) => type === 'array' || type === 'array<real>';
const cFamily = (syntax) => (syntax.family ?? syntax.id) === 'c';
const logicalLength = (array) => node('Length', { array, type: 'integer' });
const zero = (value) => value?.kind === 'Number' && value.value === 0;
const refersTo = (value, array) =>
  value?.kind === 'Name' && value.name === array;
const invalid = (detail) => {
  throw new Error(`Invalid C array length: ${detail}`);
};

function fresh(base, used) {
  let candidate = base;
  for (let suffix = 2; used.has(candidate); suffix += 1) {
    candidate = base + suffix;
  }
  used.add(candidate);
  return candidate;
}

function bindingsOf(body, parameters = [], retainsType = () => false) {
  const local = new Map(parameters.map(({ name, type }) => [name, type]));
  walk(body, (current) => {
    if (current.kind === 'Declaration') {
      local.set(current.name, local.has(current.name) ? null : current.type);
    }
    if (current.kind === 'Assignment' && !retainsType(current)) {
      local.set(current.name, null);
    }
    if (current.kind === 'CountingLoop' || current.kind === 'ForEach') {
      local.set(current.variable, null);
    }
  });
  return local;
}

// An owned result replaces both the pointer and its length. Parameters
// still have a fixed caller-supplied count and cannot be reassigned.
function resultBindings(body, parameters, producers) {
  return bindingsOf(
    body,
    parameters,
    (item) =>
      item.operator === '=' &&
      item.value.kind === 'Call' &&
      producers.has(item.value.callee) &&
      !parameters.some((p) => p.name === item.name)
  );
}

function ownedResults(functions, borrowed) {
  return new Set(
    functions
      .filter(
        (fn) => fn.body && numeric(fn.returnType) && !borrowed.has(fn.name)
      )
      .map((fn) => fn.name)
  );
}

// A returned pointer can reuse its first argument's length only when
// every exit returns that argument and the binding itself stays fixed.
const pointer = (type) =>
  type === 'source:int *' || type === 'source:long long *';

function borrowedResults(functions, reading) {
  const borrowed = new Set();
  for (const fn of functions) {
    const input = fn.parameters?.[0];
    if (
      input?.type !== 'array' ||
      !fn.body ||
      !(reading ? pointer(fn.returnType) : fn.returnType === 'array')
    ) {
      continue;
    }
    const last = fn.body.statements.at(-1);
    let valid = last?.kind === 'Return';
    walk(fn.body, (n) => {
      if (n.kind === 'Return' && !refersTo(n.value, input.name)) {
        valid = false;
      }
    });
    if (
      valid &&
      bindingsOf(fn.body, fn.parameters).get(input.name) === 'array'
    ) {
      borrowed.add(fn.name);
    }
  }
  return borrowed;
}

// The original parameter is used exclusively to initialize this alias.
// This also makes the reverse mapping from a count to its owner unique.
function borrowedBinding(body, parameters, counts, borrowed, reading) {
  const first = body.statements?.[0];
  const input = first?.value?.name;
  if (
    !borrowed.size ||
    first?.kind !== 'Declaration' ||
    !(reading ? pointer(first.type) : first.type === 'array') ||
    !refersTo(first.value, input) ||
    !counts.has(input) ||
    !parameters.some((p) => p.name === input && p.type === 'array')
  ) {
    return;
  }
  const id = first.name;
  let reads = 0,
    writes = 0;
  walk(body, (n) => {
    if (refersTo(n, input)) {
      reads++;
    }
  });
  const retained = bindingsOf(body, parameters, (n) => {
    const call = n.value;
    if (
      n.name === id &&
      n.operator === '=' &&
      call.kind === 'Call' &&
      borrowed.has(call.callee) &&
      refersTo(call.arguments[0], id)
    ) {
      writes++;
      return true;
    }
    return false;
  });
  if (reads === 1 && writes && retained.get(id) === first.type) {
    return { id, input };
  }
}

// Even if the callee never measures the input, a physical {0} must
// remain distinguishable from the empty list it stands for.
function passesEmpty(program, call, counted) {
  if (call.kind !== 'Call') {
    return false;
  }
  return call.arguments.some((arg, index) => {
    if (arg.kind !== 'ArrayLiteral' || arg.elements.length) {
      return false;
    }
    const fn = program.functions.find((item) => item.name === call.callee);
    return counted(fn?.parameters[index]?.type);
  });
}

function needsLengths(program, counted, producers) {
  return program.functions.some((fn) => {
    const arrays = new Set(
      fn.parameters.filter(({ type }) => counted(type)).map(({ name }) => name)
    );
    let needed = false;
    const aliases = new Set();
    const replaced = new Set();
    walk(fn.body, (current) => {
      needed ||= current.kind === 'Length' && arrays.has(current.array.name);
      if (
        current.kind === 'Declaration' &&
        current.value?.kind === 'Name' &&
        arrays.has(current.value.name)
      ) {
        aliases.add(current.name);
      }
      if (
        current.kind === 'Assignment' &&
        producers.has(current.value.callee)
      ) {
        replaced.add(current.name);
      }
    });
    return needed || [...aliases].some((id) => replaced.has(id));
  });
}

// A C variable length array needs a positive physical size even if the
// runtime length is zero. Reserve one extra slot and exclude it from sizeof.
const mayBeEmpty = (bound) => bound.kind !== 'Number' || zero(bound);
const markedBound = (bound, storage) =>
  refersTo(bound, storage) ||
  (bound.kind === 'Binary' &&
    bound.operator === 'add' &&
    refersTo(bound.right, storage));
const storedArray = (type) => numeric(type) || type === 'array<text>';

function emptyStorage(current, match) {
  return (
    current.kind === 'Declaration' &&
    storedArray(current.type) &&
    current.value?.kind === 'NewArray' &&
    (zero(current.value.fill) ||
      (current.value.fill?.kind === 'Text' &&
        current.value.fill.value === '')) &&
    match(current.value.length)
  );
}

function emptyBindings(body, local, match) {
  const empty = new Set();
  walk(body, (current) => {
    if (emptyStorage(current, match)) {
      if (!storedArray(local.get(current.name))) {
        invalid('an empty array is shadowed or reassigned');
      }
      empty.add(current.name);
    }
  });
  return empty;
}

function withBound(declaration, length) {
  return { ...declaration, value: { ...declaration.value, length } };
}

function writeEmptyStorage(body, local, storage) {
  const empty = emptyBindings(body, local, mayBeEmpty);
  if (!empty.size) {
    return body;
  }
  // Keep the logical zero alongside the sentinel when a caller owns a copy.
  const returned = new Set();
  walk(body, (item) => {
    if (item.kind === 'Return' && item.value?.kind === 'Name') {
      returned.add(item.value.name);
    }
  });
  return rewrite(body, (current) => {
    if (emptyStorage(current, mayBeEmpty)) {
      const bound = current.value.length;
      return withBound(
        current,
        zero(bound) && !returned.has(current.name)
          ? name(storage)
          : add(bound, name(storage))
      );
    }
    if (current.kind === 'Length' && empty.has(current.array.name)) {
      return subtract(current, number(1));
    }
    return current;
  });
}

function sizedArgument(actual, type, local, counts) {
  if (actual.kind === 'Name' && local.get(actual.name) === type) {
    const count = counts.get(actual.name);
    return [actual, count ? name(count) : logicalLength(actual)];
  }
  if (
    actual.kind !== 'ArrayLiteral' ||
    (actual.elements.length && actual.type !== type)
  ) {
    return invalid(
      'the array argument needs a matching element type and length'
    );
  }
  const count = number(actual.elements.length);
  const elements = actual.elements.length
    ? actual.elements
    : type === 'array<text>'
      ? [node('Text', { value: '', type: 'text' })]
      : [{ ...number(0), type: type === 'array<real>' ? 'real' : 'integer' }];
  return [{ ...actual, type, elements }, count];
}

// File reads return managed pointers. sizeof yields the element count only
// for local arrays and compound literals, never for a pointer.
function prepareBuffers(body, parameters) {
  const managed = new Set();
  const local = new Set();
  const empty = (value) =>
    value?.kind === 'ArrayLiteral' &&
    value.type !== 'array<text>' &&
    !value.elements.length;
  const buffer = (value) =>
    [
      'ReadFileBytes',
      'ReadFileLines',
      'TextCharacters',
      'ListDirectory',
    ].includes(value?.kind) ||
    value?.operation === 'map-keys' ||
    (value?.kind === 'ProcessArguments' &&
      value.callee === 'process_arguments') ||
    empty(value) ||
    (value?.kind === 'Name' && managed.has(value.name));
  walk(body, (item) => {
    if (item.kind === 'Declaration') {
      if (!item.growing && buffer(item.value)) {
        managed.add(item.name);
      } else if (
        ['ArrayLiteral', 'NewArray'].includes(item.value?.kind) ||
        (numeric(item.type) && item.value?.kind === 'Call')
      ) {
        local.add(item.name);
      }
    }
  });
  const types = bindingsOf(
    body,
    parameters,
    (item) => managed.has(item.name) && buffer(item.value)
  );
  const bytes = (value) =>
    empty(value)
      ? node('Call', { callee: 'ut_empty_bytes', arguments: [], type: 'array' })
      : value;
  return rewrite(body, (item) => {
    // Even a statically empty byte vector needs its logical length. An
    // ordinary sizeof-based write would expose the uninitialized sentinel.
    if (emptyStorage(item, (bound) => bound.kind === 'Name')) {
      return withBound(item, add(number(0), item.value.length));
    }
    if (item.kind === 'Assignment' && managed.has(item.name)) {
      return { ...item, value: bytes(item.value) };
    }
    if (item.kind === 'Declaration' && managed.has(item.name)) {
      if (!['array', 'array<text>'].includes(types.get(item.name))) {
        invalid('a file buffer is shadowed or reassigned');
      }
      return { ...item, fileBuffer: true, value: bytes(item.value) };
    }
    if (item.kind === 'Length' && buffer(item.array)) {
      return node('Call', {
        callee: 'ut_file_length',
        arguments: [bytes(item.array)],
        type: 'integer',
      });
    }
    if (item.kind === 'WriteFileBytes') {
      const [path, values] = item.arguments;
      if (buffer(values)) {
        return { ...item, arguments: [path, bytes(values)] };
      }
      if (
        values.kind !== 'ArrayLiteral' &&
        !(local.has(values.name) && types.get(values.name) === 'array')
      ) {
        invalid('missing byte-buffer length');
      }
      return { ...item, localArray: true };
    }
    return item;
  });
}

export function prepareFileBytes(program, syntax) {
  if (!cFamily(syntax)) {
    return program;
  }
  let needed = false;
  walk(program, (item) => {
    needed ||=
      [
        'ReadFileBytes',
        'ReadFileLines',
        'TextCharacters',
        'ListDirectory',
        'WriteFileBytes',
      ].includes(item.kind) ||
      item.operation === 'map-keys' ||
      (item.kind === 'ProcessArguments' && syntax.id === 'c');
  });
  if (!needed) {
    return program;
  }
  return {
    ...program,
    main: prepareBuffers(program.main, program.mainParameters),
    functions: program.functions.map((fn) =>
      fn.body ? { ...fn, body: prepareBuffers(fn.body, fn.parameters) } : fn
    ),
  };
}

export function carryCArrayLengths(program, syntax) {
  if (!cFamily(syntax)) {
    return { program, prelude: '' };
  }
  const counted = syntax.id === 'c' ? storedArray : numeric;
  const borrowed = borrowedResults(
    syntax.id === 'c' ? program.functions : [],
    false
  );
  const pointerType = `source:${syntax.types?.integer ?? 'int'} *`;
  const producers = ownedResults(
    syntax.id === 'c' ? program.functions : [],
    borrowed
  );
  let needsCounts =
    borrowed.size > 0 || needsLengths(program, counted, producers);
  let needsEmpty = false;
  walk(program, (current) => {
    needsEmpty ||= emptyStorage(current, mayBeEmpty);
    needsCounts ||= passesEmpty(program, current, counted);
  });
  if (!needsCounts && !needsEmpty) {
    return { program, prelude: '' };
  }
  const used = namesOf(program, (spelling) => spelling);
  const alias = fresh(countType, used);
  const storage = needsEmpty && fresh(storageName, used);
  const signatures = new Map(
    program.functions
      .filter(
        ({ parameters }) =>
          needsCounts && parameters.some(({ type }) => counted(type))
      )
      .map(({ name, parameters }) => [
        name,
        parameters.map((param) => ({
          ...param,
          count: counted(param.type) ? fresh('ut_count', used) : undefined,
        })),
      ])
  );
  function bodyOf(body, parameters = [], scope = '') {
    const local = resultBindings(body, parameters, producers);
    const counts = new Map(
      (signatures.get(scope) ?? [])
        .filter(({ count }) => count)
        .map(({ name, count }) => [name, count])
    );
    for (const array of counts.keys()) {
      if (!storedArray(local.get(array))) {
        invalid('an array parameter is shadowed or reassigned');
      }
    }
    const binding = borrowedBinding(body, parameters, counts, borrowed, false);
    if (binding) {
      local.set(binding.id, 'array');
      counts.set(binding.id, counts.get(binding.input));
    }
    const calls = rewrite(body, (current) => {
      if (
        binding &&
        current.kind === 'Declaration' &&
        current.name === binding.id
      ) {
        return { ...current, type: pointerType };
      }
      if (current.kind === 'Length' && counts.has(current.array.name)) {
        return { ...name(counts.get(current.array.name)), type: 'integer' };
      }
      if (
        current.kind === 'FunctionReference' &&
        signatures.has(current.name)
      ) {
        return invalid('a counted array function requires a direct call');
      }
      const signature =
        current.kind === 'Call' && signatures.get(current.callee);
      if (!signature) {
        return current;
      }
      if (current.arguments.length !== signature.length) {
        return invalid(
          'incorrect number of arguments for a counted array function'
        );
      }
      const args = current.arguments.flatMap((actual, index) => {
        const { type, count } = signature[index];
        return count ? sizedArgument(actual, type, local, counts) : [actual];
      });
      return { ...current, arguments: args };
    });
    return storage ? writeEmptyStorage(calls, local, storage) : calls;
  }
  return {
    program: {
      ...program,
      functions: program.functions.map((fn) => ({
        ...fn,
        ...(borrowed.has(fn.name) ? { returnType: pointerType } : {}),
        body: bodyOf(fn.body, fn.parameters, fn.name),
        parameters:
          signatures
            .get(fn.name)
            ?.flatMap(({ count, ...parameter }) =>
              count
                ? [parameter, { name: count, type: `source:${alias}` }]
                : [parameter]
            ) ?? fn.parameters,
      })),
      main: bodyOf(program.main, program.mainParameters),
    },
    prelude: [
      marker,
      `typedef int ${alias};`,
      ...(storage ? [`enum { ${storage} = 1 };`] : []),
      '',
      '',
    ].join('\n'),
  };
}

export function cArrayLengthSource(source, syntax) {
  const match =
    cFamily(syntax) &&
    /^\/\* (?:Numeric arrays|Arrays) carry their logical lengths\. \*\/\r?\ntypedef int (ut_array_length[0-9]*);(?:\r?\nenum \{ (ut_empty_array[0-9]*) = 1 \};)?/u.exec(
      source
    );
  const start = match ? match[0].length : 0;
  const heap = heapSource(source, syntax, start);
  const position = heap?.end ?? start;
  const closures = closureSource(source, syntax, position);
  const end = closures ?? position;
  if (!end) {
    return { source, definitions: [] };
  }
  return {
    source: source.slice(0, end).replace(/[^\r\n]/gu, ' ') + source.slice(end),
    alias: match ? `source:${match[1]}` : undefined,
    storage: match?.[2],
    heap,
    closures,
    definitions: [[0, end]],
  };
}

function readSignature(parameters, alias) {
  const logical = [];
  for (const parameter of parameters) {
    if (parameter.type !== alias) {
      logical.push({ ...parameter });
      continue;
    }
    const previous = logical.at(-1);
    if (!previous || !storedArray(previous.type) || previous.count) {
      return invalid('a length parameter has no preceding array');
    }
    previous.count = parameter.name;
  }
  return logical;
}

function readsSizeOf(count, array) {
  if (
    count?.kind !== 'Binary' ||
    count.operator !== 'divide' ||
    count.left.kind !== 'SizeOf' ||
    count.right.kind !== 'SizeOf'
  ) {
    return false;
  }
  const index = count.right.operand;
  return (
    refersTo(count.left.operand, array) &&
    index.kind === 'Index' &&
    refersTo(index.array, array) &&
    index.index.kind === 'Number' &&
    index.index.value === 0
  );
}

function readEmptyStorage(body, empty, storage) {
  if (!storage) {
    return body;
  }
  const marked = (bound) => markedBound(bound, storage);
  const normalized = rewrite(body, (current) => {
    if (emptyStorage(current, marked)) {
      const bound = current.value.length;
      return withBound(
        current,
        refersTo(bound, storage) ? number(0) : bound.left
      );
    }
    if (
      current.kind === 'Binary' &&
      current.operator === 'subtract' &&
      current.right.kind === 'Number' &&
      current.right.value === 1
    ) {
      const array = current.left.left?.operand?.name;
      if (empty.has(array) && readsSizeOf(current.left, array)) {
        return logicalLength(name(array));
      }
    }
    return current;
  });
  walk(normalized, (current) => {
    if ([current.name, current.variable, current.callee].includes(storage)) {
      invalid(
        'the empty storage constant is used outside an empty array bound'
      );
    }
    if (current.kind === 'SizeOf') {
      const operand = current.operand;
      if (empty.has(operand.name ?? operand.array?.name)) {
        invalid(
          'the length of an empty array must exclude its storage element'
        );
      }
    }
  });
  return normalized;
}

function readLiteralArgument(actual, count) {
  const [sentinel] = actual.elements;
  if (count.value === actual.elements.length) {
    return actual;
  }
  if (
    count.value === 0 &&
    actual.elements.length === 1 &&
    (actual.type === 'array<text>'
      ? sentinel.kind === 'Text' && sentinel.value === ''
      : zero(sentinel))
  ) {
    return { ...actual, elements: [] };
  }
  return undefined;
}

function readSizedArgument(actual, count, type, scope) {
  if (actual?.kind === 'Name' && scope.local.get(actual.name) === type) {
    const hidden = scope.counts.get(actual.name);
    if (
      hidden ? refersTo(count, hidden) : readsLocalLength(count, actual, scope)
    ) {
      return actual;
    }
  }
  if (
    actual?.kind === 'ArrayLiteral' &&
    (actual.type ?? 'array') === type &&
    count?.kind === 'Number'
  ) {
    const literal = readLiteralArgument(actual, count);
    if (literal) {
      return literal;
    }
  }
  return invalid('the call does not pass the length of its array argument');
}

function readsLocalLength(count, actual, scope) {
  if (scope.buffers.has(actual.name)) {
    return (
      count?.kind === 'Call' &&
      count.callee === 'ut_file_length' &&
      count.arguments.length === 1 &&
      refersTo(count.arguments[0], actual.name)
    );
  }
  if (scope.empty.has(actual.name)) {
    return count?.kind === 'Length' && refersTo(count.array, actual.name);
  }
  return (
    !scope.parameterNames.has(actual.name) && readsSizeOf(count, actual.name)
  );
}

function withoutCount(slot) {
  const parameter = { ...slot };
  delete parameter.count;
  return parameter;
}

// Keep the concrete parse of the physical signature. Only the semantic
// tree loses the verified companion parameters and arguments.
export function readCArrayLengths(parsed, { alias, storage, heap, closures }) {
  const tree = readHeapArrays(
    closures ? readCClosures(parsed) : parsed,
    heap,
    storage
  );
  if (!alias) {
    return tree;
  }
  const signatures = new Map();
  const usedCounts = new Set();
  const borrowed = borrowedResults(tree.items, true);
  const producers = ownedResults(tree.items, borrowed);
  for (const item of tree.items) {
    if (item.kind === 'Function') {
      const signature = readSignature(item.parameters, alias);
      for (const { count } of signature.filter(({ count }) => count)) {
        if (usedCounts.has(count)) {
          invalid('a length parameter is shared by two arrays');
        }
        usedCounts.add(count);
      }
      if (signature.some(({ count }) => count)) {
        signatures.set(item.name, signature);
      }
    }
  }
  if (!signatures.size && !storage) {
    invalid('the length declaration has no counted arrays');
  }
  const bufferCalls = new Set([
    'readFileBytes',
    'readFileLines',
    'listDirectory',
    'read_file_bytes',
    'read_file_lines',
    'list_directory',
    'process_arguments',
    'ut_empty_bytes',
    ...(tree.textOperationBindings ?? []).filter((id) =>
      bindingIs('TextCharacters', id)
    ),
  ]);
  let seenEmpty = false;
  const read = (body, parameters, signature) => {
    const counts = new Map(
      (signature ?? [])
        .filter(({ count }) => count)
        .map(({ name, count }) => [name, count])
    );
    const arrays = new Map([...counts].map(([array, count]) => [count, array]));
    const local = resultBindings(body, parameters, producers);
    const parameterNames = new Set(parameters.map(({ name }) => name));
    const empty = storage
      ? emptyBindings(body, local, (bound) => markedBound(bound, storage))
      : new Set();
    seenEmpty ||= empty.size > 0;
    const buffers = new Set();
    walk(body, (item) => {
      if (
        item.kind === 'Declaration' &&
        item.value?.kind === 'Call' &&
        bufferCalls.has(item.value.callee)
      ) {
        buffers.add(item.name);
      }
    });
    const scope = { local, counts, parameterNames, empty, buffers };
    for (const [array, count] of counts) {
      if (!storedArray(local.get(array)) || local.get(count) !== alias) {
        invalid('an array parameter or its length is shadowed or reassigned');
      }
    }
    const binding = borrowedBinding(body, parameters, counts, borrowed, true);
    if (binding) {
      const count = counts.get(binding.input);
      local.set(binding.id, 'array');
      counts.set(binding.id, count);
      arrays.set(count, binding.id);
    }
    const arraysRestored = readEmptyStorage(body, empty, storage);
    const calls = rewrite(arraysRestored, (current) => {
      if (
        binding &&
        current.kind === 'Declaration' &&
        current.name === binding.id
      ) {
        return { ...current, type: 'array' };
      }
      const callee = current.kind === 'Call' && signatures.get(current.callee);
      if (!callee) {
        return current;
      }
      let slot = 0;
      const args = callee.map(({ type, count }) => {
        const actual = current.arguments[slot++];
        return count
          ? readSizedArgument(actual, current.arguments[slot++], type, scope)
          : actual;
      });
      if (slot !== current.arguments.length || args.some((arg) => !arg)) {
        return invalid(
          'incorrect number of arguments for a counted array function'
        );
      }
      return { ...current, arguments: args };
    });
    return rewrite(calls, (current) => {
      if (current.kind === 'Name' && arrays.has(current.name)) {
        return logicalLength(name(arrays.get(current.name)));
      }
      if (
        current.type === alias ||
        usedCounts.has(current.name) ||
        usedCounts.has(current.variable) ||
        usedCounts.has(current.callee)
      ) {
        return invalid('the length binding is used outside its array');
      }
      return current;
    });
  };
  const logical = {
    ...tree,
    items: tree.items.map((item) => {
      if (item.kind !== 'Function') {
        return read(item, [], undefined);
      }
      const signature = signatures.get(item.name);
      return {
        ...item,
        ...(borrowed.has(item.name) ? { returnType: 'array' } : {}),
        parameters: signature?.map(withoutCount) ?? item.parameters,
        body: read(item.body, item.parameters, signature),
      };
    }),
  };
  if (storage && !seenEmpty) {
    invalid('the empty storage declaration has no empty arrays');
  }
  return logical;
}

// Array storage follows scalar widening. The reader verifies each header
// in the same order as the writer joins them.
export function prepareStorage(program, scalar, syntax) {
  const carried = carryCArrayLengths(program, scalar);
  const files = prepareFileBytes(carried.program, syntax);
  const stored = storeCArrays(
    widen(files, scalar),
    scalar,
    files !== carried.program
  );
  return {
    program: writeSubprogramClosures(stored.program),
    prelude: carried.prelude + stored.prelude + closurePrelude(program, scalar),
  };
}
