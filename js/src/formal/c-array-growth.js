// Consecutive appends and append loops over literal ranges have an exact final
// length. Allocate that many slots. No code can observe the unused tail
// while the loop is running, and sizeof is correct after it terminates.
import {
  add,
  block,
  name,
  node,
  number,
  rewrite,
  subtract,
  walk,
} from '../meta/tree.js';
import { javaIndexOperand } from './wide-accumulators.js';
import { writeVectors } from './ada-vectors.js';
import { namesOf } from './real-printing.js';
import { SyntaxError } from '../translation/source-syntax.js';
import { sourceOrigin } from '../translation/source-origins.js';

export const usesFixedAppendStorage = (language) =>
  [
    'c',
    'objc',
    'fortran',
    'matlab',
    'gml',
    'java',
    'csharp',
    'vb',
    'kotlin',
    'scala',
    'groovy',
    'd',
  ].includes(language);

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

const countingLoop = (s) => (s?.kind === 'CountingLoop' ? s : null);

function lower(statements, start, used) {
  const declaration = statements[start];
  const next = statements[start + 1];
  const loop = countingLoop(next);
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
  let more = false;
  walk(block(statements.slice(end)), (n) => {
    more ||= targets(n);
  });
  if (more) {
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
  const loop = countingLoop(statements[offset]);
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

// Match JVM storage before inference normalizes the synthetic cursor name.
// Use the unwrapped indices only if raise proves the exact capacity, cursor
// updates and initialized reads. Otherwise keep every original conversion.
function checkedIndex(item) {
  const key = item.kind === 'NewArray' ? 'length' : 'index';
  if (!['NewArray', 'Index', 'IndexAssignment'].includes(item.kind)) {
    return item;
  }
  const operand = javaIndexOperand(item[key]);
  return operand ? { ...item, [key]: operand } : item;
}

const isCursor = (n) =>
  n.kind === 'Declaration' && n.name.startsWith('ut_used_');

export function boundedGrowth(
  program,
  reading,
  { untyped = false, checkedIndices = false } = {}
) {
  let needed = false;
  walk(program, (n) => {
    needed ||= reading ? isCursor(n) : n.kind === 'ArrayAppend';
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
    const candidate =
      checkedIndices && statements.some(isCursor)
        ? rewrite(statements, checkedIndex)
        : statements;
    const result = [];
    for (let i = 0; i < statements.length;) {
      const match = reading
        ? raise(candidate, i, untyped)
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

// A resize can move the backing store. Only grow a local that owns its
// storage. An argument or alias may still point at the old allocation.
export function ownedResult(fn, untyped = false) {
  if ((!untyped && fn.returnType !== 'array') || !fn.body) {
    return false;
  }
  const fresh = new Set();
  const forbidden = new Set(fn.parameters.map((p) => p.name));
  const returns = [];
  walk(fn.body, (n) => {
    if (
      n.kind === 'Assignment' ||
      (n.kind === 'Declaration' && fresh.has(n.name))
    ) {
      forbidden.add(n.name);
    }
    if (
      n.kind === 'Declaration' &&
      ['ArrayLiteral', 'NewArray'].includes(n.value?.kind)
    ) {
      fresh.add(n.name);
    }
    if (n.kind === 'Return') {
      returns.push(n.value);
    }
  });
  return (
    returns.length &&
    returns.every(
      (v) =>
        v?.kind === 'ArrayLiteral' ||
        (v?.kind === 'Name' && fresh.has(v.name) && !forbidden.has(v.name))
    )
  );
}

function excludeReferences(n, excluded, producers) {
  if (n.variable) {
    excluded.add(n.variable);
  }
  if (n.kind === 'ForEach' && n.array?.kind === 'Name') {
    // A replacement array is safe before iteration. Growing the array
    // being traversed could change which elements the loop visits.
    walk(n.body, (item) => {
      if (item.kind === 'ArrayAppend' && named(item.array, n.array.name)) {
        excluded.add(n.array.name);
      }
    });
  }
  if (n.kind === 'Call' && elementType(n.type) && !producers.has(n.callee)) {
    for (const arg of n.arguments) {
      if (arg.kind === 'Name') {
        excluded.add(arg.name);
      }
    }
  }
}

const elementTypes = new Map([
  ['array', 'integer'],
  ['array<text>', 'text'],
  ['array<ut-key>', 'text'],
  ['array<real>', 'real'],
]);
const elementType = (type) => elementTypes.get(type);

const freshArray = (value, target) =>
  value?.kind === 'ArrayLiteral' ||
  (['fortran', 'zig'].includes(target) && value?.kind === 'NewArray') ||
  (target === 'fortran' &&
    [
      'ReadFileLines',
      'ProcessArguments',
      'ListDirectory',
      'TextCharacters',
    ].includes(value?.kind));

const ownsArray = (n, producers, reading, target) =>
  ((elementType(n.type) || (reading && !n.type)) &&
    freshArray(n.value, target)) ||
  ((n.type === 'array' || (reading && !n.type)) &&
    n.value?.kind === 'Call' &&
    producers.has(n.value.callee));

// Both sides of a Fortran integer(8) array constructor must be
// unambiguous before inference, which runs after syntax recovery.
export function integerAppendValue(value, typeOf) {
  switch (value.kind) {
    case 'Name':
      return typeOf(value) === 'integer';
    case 'Number':
      return value.type !== 'real' && Number.isInteger(value.value);
    case 'Index':
      return typeOf(value.array) === 'array';
    case 'Call':
      return (
        typeOf(value) === 'integer' &&
        value.arguments.every((arg) => integerAppendValue(arg, typeOf))
      );
    case 'Binary':
      return (
        ['add', 'subtract', 'multiply', 'divide', 'remainder'].includes(
          value.operator
        ) &&
        integerAppendValue(value.left, typeOf) &&
        integerAppendValue(value.right, typeOf)
      );
    default:
      return false;
  }
}

// A constructor that was not lifted to an owned append makes a new
// array. Never expose the parser's private marker as a user function.
export function checkFortranAppends(program) {
  walk(program, (n) => {
    if (n.kind === 'Call' && n.callee === linkedAppend.get('fortran')) {
      throw new SyntaxError(
        'Fortran append requires an owned local array',
        sourceOrigin(n)?.lines[0]
      );
    }
  });
  return program;
}

function writableAppend(n, target) {
  if (target === 'fortran' && n.array.type !== 'array') {
    return n.array.type === 'array<text>' && n.value.type === 'text';
  }
  if (
    target === 'fortran' &&
    !integerAppendValue(
      n.value,
      (v) => ['Name', 'Call'].includes(v.kind) && v.type
    )
  ) {
    return false;
  }
  return elementType(n.array.type) === n.value.type;
}

function growableLocals(body, parameters, producers, reading, target) {
  const declared = new Set(parameters.map((p) => p.name));
  const excluded = new Set();
  const local = new Set();
  const appended = new Set();
  walk(body, (n) => {
    excludeReferences(n, excluded, producers);
    if (n.kind === 'Assignment' || n.kind === 'Declaration') {
      if (n.kind === 'Assignment' || declared.has(n.name)) {
        excluded.add(n.name);
      }
      declared.add(n.name);
      if (n.value?.kind === 'Name') {
        excluded.add(n.value.name);
      }
      if (ownsArray(n, producers, reading, target)) {
        local.add(n.name);
      }
    }
    if (n.kind === 'ArrayAppend' && n.array.kind === 'Name') {
      const id = n.array.name;
      appended.add(id);
      if (
        (!reading && !writableAppend(n, target)) ||
        (!['ada', 'pascal', 'd', 'zig', 'lean', 'bash'].includes(target) &&
          namesOf(n.value, (s) => s).has(id))
      ) {
        excluded.add(id);
      }
    }
  });
  return new Set(
    [...appended].filter((id) => local.has(id) && !excluded.has(id))
  );
}

// A D slice can move on concatenation. An alias still has its original
// length, so only lift a single addition to an independently owned array.
export function validateDAppends(tree, language, tokens) {
  if (language !== 'd' || !tokens.some((token) => token.value === '~=')) {
    return;
  }
  const functions = tree.items.filter((item) => item.kind === 'Function');
  const producers = new Set(
    functions.filter((fn) => ownedResult(fn)).map((fn) => fn.name)
  );
  const fragment = block(tree.items.filter((item) => item.kind !== 'Function'));
  for (const { body, parameters = [] } of [...functions, { body: fragment }]) {
    if (!body) {
      continue;
    }
    const locals = growableLocals(body, parameters, producers, true, 'd');
    walk(body, (n) => {
      if (n.kind === 'ArrayAppend' && !locals.has(n.array.name)) {
        throw new SyntaxError(
          'D append requires an owned local array',
          sourceOrigin(n)?.lines[0]
        );
      }
    });
  }
}

// Only the statement a = appendValue(a, item) may change the logical
// length. Other uses return an independent array and must stay as calls.
export const linkedAppend = new Map([
  ['lean', 'Array.push'],
  ['gml', 'array_length'],
  ['matlab', 'numel'],
  ['fortran', '$fortranAppend'],
  ['pascal', 'System.Insert'],
  ['zig', 'common_library.appendValue'],
  ['csharp', 'global::UniversalTranslator.CommonLibrary.Arrays.AppendValue'],
  ['vb', 'CommonLibrary.AppendValue'],
  ['kotlin', 'utAppendValue'],
  ['java@1.4', 'CommonLibrary.appendValue'],
  ['java@5', 'CommonLibrary.appendValue'],
  ['scala', 'CommonLibrary.appendValue'],
  ['groovy', 'CommonLibrary.appendValue'],
]);

// Free Pascal uses zero-based insertion for dynamic arrays. A different
// position, even the length of another array, is not an append.
function readPascalInsert(n) {
  const call = n.expression;
  if (
    n.kind !== 'Evaluate' ||
    call?.callee !== 'System.Insert' ||
    call.arguments.length !== 3
  ) {
    return n;
  }
  const [value, array, position] = call.arguments;
  return array.kind === 'Name' &&
    position.callee === 'System.Length' &&
    position.arguments.length === 1 &&
    named(position.arguments[0], array.name)
    ? node('ArrayAppend', { array, value })
    : n;
}

// IndexAssignment uses a zero-based offset, also after lifting Octave's
// one-based subscripts. Only a store exactly at the current end can grow.
const indexedAppend = (helper) =>
  helper === 'array_length' || helper === 'numel';
function endStore(n, helper) {
  if (n.kind !== 'IndexAssignment') {
    return;
  }
  const index = n.index;
  const receiver =
    index.kind === 'Length'
      ? index.array
      : index.kind === 'Call' &&
        index.callee === helper &&
        index.arguments.length === 1 &&
        index.arguments[0];
  return named(receiver, n.name) ? receiver : undefined;
}

function readGrowth(body, helper) {
  if (indexedAppend(helper)) {
    return rewrite(body, (n) => {
      const array = endStore(n, helper);
      return array ? node('ArrayAppend', { array, value: n.value }) : n;
    });
  }
  if (helper === 'System.Insert') {
    return rewrite(body, readPascalInsert);
  }
  if (!helper) {
    return readJavaGrowth(body);
  }
  return rewrite(body, (n) => {
    if (
      n.kind === 'Assignment' &&
      n.operator === '=' &&
      n.value.kind === 'Call' &&
      n.value.callee === helper &&
      (helper !== linkedAppend.get('zig') || n.value.zigAppend) &&
      n.value.arguments.length === 2 &&
      named(n.value.arguments[0], n.name)
    ) {
      const [array, value] = n.value.arguments;
      return node('ArrayAppend', { array, value });
    }
    return n;
  });
}

function writeLinkedGrowth(body, locals, helper) {
  return rewrite(body, (n) => {
    if (n.kind === 'Declaration' && locals.has(n.name)) {
      return { ...n, mutable: true };
    }
    if (n.kind === 'ArrayAppend' && locals.has(n.array.name)) {
      if (indexedAppend(helper)) {
        return node('IndexAssignment', {
          name: n.array.name,
          index: node('Length', { array: n.array, type: 'integer' }),
          value: n.value,
        });
      }
      if (helper === '~=' || helper === '+=') {
        return node('Assignment', {
          name: n.array.name,
          operator: helper,
          value: n.value,
        });
      }
      if (
        helper === linkedAppend.get('fortran') &&
        n.array.type === 'array<text>'
      ) {
        return node('Evaluate', {
          expression: node('Call', {
            callee: 'ut_append_text',
            library: 'standard',
            arguments: [n.array, n.value],
          }),
        });
      }
      if (helper === 'System.Insert') {
        const end = node('Call', {
          callee: 'System.Length',
          library: 'standard',
          arguments: [n.array],
          type: 'integer',
        });
        return node('Evaluate', {
          expression: node('Call', {
            callee: helper,
            library: 'standard',
            arguments: [n.value, n.array, end],
          }),
        });
      }
      return node('Assignment', {
        name: n.array.name,
        operator: '=',
        value: node('Call', {
          callee: helper,
          ...(helper === 'Array.push' ? { library: 'standard' } : {}),
          arguments: [n.array, n.value],
          type: n.array.type,
        }),
      });
    }
    return n;
  });
}

function shadowsAppend(program, target, helper) {
  if (target === 'csharp') {
    return false; // Fully qualified from the global namespace.
  }
  const [binding] = helper.split('.');
  const matches = (id) =>
    target === 'vb' || target === 'pascal'
      ? id?.toLowerCase?.() === binding.toLowerCase()
      : id === binding;
  let shadowed = program.imports?.some(
    (text) => text.split(/[^a-zA-Z0-9_]+/u).some(matches) || text.endsWith('.*')
  );
  walk(program, (n) => {
    shadowed ||=
      (n.kind !== 'Name' && matches(n.name)) ||
      matches(n.variable) ||
      n.parameters?.some((p) => matches(p.name ?? p));
  });
  return shadowed;
}

export function localGrowth(program, target, reading = false) {
  let helper = linkedAppend.get(target);
  if (
    !helper &&
    target !== 'java' &&
    (reading || !['c', 'objc', 'ada', 'd', 'bash'].includes(target))
  ) {
    return program;
  }
  let needed = false;
  walk(program, (n) => {
    // All Java editions use a common reader. Before Java 6 there was
    // no Arrays.copyOf, so an append uses the linked overload instead.
    if (
      reading &&
      target === 'java' &&
      n.callee === linkedAppend.get('java@5')
    ) {
      helper = n.callee;
    }
    needed ||= reading
      ? indexedAppend(helper)
        ? endStore(n, helper)
        : n.callee === (helper ?? javaCopy)
      : n.kind === 'ArrayAppend';
  });
  if (!needed || (helper && shadowsAppend(program, target, helper))) {
    return program;
  }
  const producers = new Set(
    program.functions
      .filter((f) =>
        ownedResult(
          reading && f.body ? { ...f, body: readGrowth(f.body, helper) } : f,
          reading && indexedAppend(helper) && !f.returnType
        )
      )
      .map((f) => f.name)
  );
  function adapt(body, parameters = []) {
    const candidate = reading ? readGrowth(body, helper) : body;
    const locals = growableLocals(
      candidate,
      parameters,
      producers,
      reading,
      target
    );
    if (reading) {
      let valid = true;
      walk(candidate, (n) => {
        if (n.kind === 'ArrayAppend' && !locals.has(n.array.name)) {
          valid = false;
        }
      });
      return valid ? candidate : body;
    }
    if (!locals.size) {
      return body;
    }
    if (target === 'ada') {
      return writeVectors(body, locals);
    }
    if (helper || target === 'd' || target === 'bash') {
      return writeLinkedGrowth(
        body,
        locals,
        helper ?? (target === 'bash' ? '+=' : '~=')
      );
    }
    if (target === 'java') {
      return writeJavaGrowth(body, locals);
    }
    return rewrite(body, (n) => {
      if (n.kind === 'Declaration' && locals.has(n.name)) {
        return { ...n, growing: true };
      }
      if (n.kind === 'ArrayAppend' && locals.has(n.array.name)) {
        return node('Evaluate', {
          expression: node('Call', {
            callee: '$append',
            localAppend: true,
            arguments: [n.array, n.value],
          }),
        });
      }
      return n;
    });
  }
  return {
    ...program,
    main: adapt(program.main, program.mainParameters),
    functions: program.functions.map((f) =>
      f.body ? { ...f, body: adapt(f.body, f.parameters) } : f
    ),
  };
}

// Keep the observable Java array exactly sized. This preserves the ABI for
// array parameters, array results and byte writers at every intermediate step.
const javaCopy = 'java.util.Arrays.copyOf';
function writeJavaGrowth(body, locals) {
  return rewrite(body, (n) => {
    if (n.kind === 'Declaration' && locals.has(n.name)) {
      return { ...n, mutable: true };
    }
    if (n.kind !== 'Block') {
      return n;
    }
    const statements = n.statements.flatMap((s) => {
      if (s.kind !== 'ArrayAppend' || !locals.has(s.array.name)) {
        return [s];
      }
      const { array, value } = s;
      const length = node('Length', { array, type: 'integer' });
      const copy = node('Call', {
        callee: javaCopy,
        library: 'standard',
        arguments: [array, integer(add(length, literal(1)))],
        type: array.type,
      });
      return [
        node('Assignment', { name: array.name, operator: '=', value: copy }),
        node('IndexAssignment', {
          name: array.name,
          index: integer(subtract(length, literal(1))),
          value,
        }),
      ];
    });
    return { ...n, statements };
  });
}

function javaOffset(expression, op, id) {
  if (
    expression?.kind === 'Call' &&
    expression.callee === 'Math.toIntExact' &&
    expression.arguments.length === 1
  ) {
    [expression] = expression.arguments;
  }
  return (
    expression?.kind === 'Binary' &&
    expression.operator === op &&
    expression.left.kind === 'Length' &&
    named(expression.left.array, id) &&
    natural(expression.right) &&
    expression.right.value === 1
  );
}

function readPair(s, next) {
  if (
    s.kind !== 'Assignment' ||
    s.operator !== '=' ||
    s.value.kind !== 'Call' ||
    s.value.callee !== javaCopy ||
    s.value.arguments.length !== 2
  ) {
    return;
  }
  const [array, length] = s.value.arguments;
  if (
    named(array, s.name) &&
    javaOffset(length, 'add', s.name) &&
    next?.kind === 'IndexAssignment' &&
    next.name === s.name &&
    javaOffset(next.index, 'subtract', s.name)
  ) {
    return node('ArrayAppend', { array, value: next.value });
  }
}

function readJavaGrowth(body) {
  return rewrite(body, (n) => {
    if (n.kind !== 'Block') {
      return n;
    }
    const statements = [];
    for (let i = 0; i < n.statements.length; i++) {
      const s = n.statements[i];
      const push = readPair(s, n.statements[i + 1]);
      statements.push(push ?? s);
      if (push) {
        i++;
      }
    }
    return { ...n, statements };
  });
}
