// A target declaration may copy an array or move it out of its owner.
// Resolve storage while the source language is known. Bindings must be
// known on each path, including through conditional writes.
import { librarySpellings } from '../meta/ontology.js';
import { usedNames } from '../meta/for-each.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { add, name, number, rewrite, walk } from '../meta/tree.js';

const shared = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'perl',
  'lua',
  'java',
  'csharp',
  'kotlin',
  'dart',
  'scala',
  'groovy',
  'julia',
  'go',
  'd',
  'vb',
]);
const simple = new Set([
  'Declaration',
  'If',
  'Block',
  'ArrayLiteral',
  'IndexAssignment',
  'ArrayAppend',
  'Print',
  'Number',
  'Text',
  'Boolean',
  'Name',
  'Index',
  'Length',
  'Binary',
  'Unary',
]);

const scalar = new Set(['integer', 'real', 'text', 'boolean']);

// PHP copies the value at this point. Read current elements from the
// immediate source, even if that source was itself copied earlier.
function snapshot(source, literal, modified) {
  const { elements } = literal;
  if (
    !modified &&
    elements.every((e) => ['Number', 'Text', 'Boolean'].includes(e.kind))
  ) {
    return literal;
  }
  if (elements.some((e) => !scalar.has(e.type))) {
    return undefined;
  }
  return {
    ...literal,
    elements: elements.map(({ type }, value) => ({
      kind: 'Index',
      array: source,
      index: { kind: 'Number', value, type: 'integer' },
      type,
    })),
  };
}

function storage(lines, copy, functions) {
  const owners = new Map();
  const scalars = new Map();
  const literals = new Map();
  const stores = new Set();
  const aliases = new Map();
  const resized = new Set();
  const locals = { owners, scalars, stores, copy, literals, resized };
  let passed = false;
  for (const line of lines) {
    // A direct call can change elements but cannot reassign a caller's
    // binding. Argument passing later determines which elements can change.
    const call = line.expression;
    if (
      line.kind === 'Evaluate' &&
      call.kind === 'Call' &&
      functions.some((fn) => fn.name === call.callee) &&
      call.arguments.length === 1 &&
      call.arguments[0].kind === 'Name' &&
      owners.has(call.arguments[0].name)
    ) {
      passed = true;
      continue;
    }
    if (!localStatement(line, locals)) {
      return undefined;
    }
    if (line.kind === 'Declaration' && !declareLocal(line, locals, aliases)) {
      return undefined;
    }
  }
  if (!aliases.size || (!stores.size && !passed)) {
    return undefined;
  }
  // A name captured by a function cannot be removed from the outer scope.
  let captured = false;
  walk(functions, (item) => {
    captured ||= aliases.has(item.name);
  });
  return captured ? undefined : { aliases, stores };
}

function declareLocal(
  { name, value, type, mutable },
  { owners, scalars, stores, copy, literals, resized },
  aliases
) {
  if (!value || owners.has(name) || scalars.has(name)) {
    return false;
  }
  if (scalar.has(type) && value.type === type) {
    scalars.set(name, immutableIndex(value, mutable, scalars));
    return true;
  }
  if (!type?.startsWith('array')) {
    return false;
  }
  if (value.kind === 'ArrayLiteral') {
    owners.set(name, name);
    literals.set(name, value);
    return true;
  }
  const owner = value.kind === 'Name' && owners.get(value.name);
  if (!owner || resized.has(value.name)) {
    return false;
  }
  owners.set(name, owner);
  if (copy) {
    const literal = snapshot(
      value,
      literals.get(value.name),
      stores.has(value.name)
    );
    if (!literal) {
      return false;
    }
    literals.set(name, literal);
    aliases.set(name, literal);
  } else {
    aliases.set(name, owner);
  }
  return true;
}

function localStatement(
  line,
  { owners, scalars, stores, copy, literals, resized }
) {
  let safe = true;
  walk(line, (current) => {
    safe &&=
      simple.has(current.kind) &&
      (current.kind !== 'Declaration' || current === line) &&
      (current.kind !== 'Name' ||
        owners.has(current.name) ||
        scalars.has(current.name));
    if (!safe || !['ArrayAppend', 'IndexAssignment'].includes(current.kind)) {
      return;
    }
    const name =
      current.kind === 'ArrayAppend' ? current.array.name : current.name;
    if (!owners.has(name)) {
      safe = false;
      return;
    }
    stores.add(copy ? name : owners.get(name));
    if (
      copy &&
      !inBounds(current.index, literals.get(name).elements.length, scalars)
    ) {
      resized.add(name);
    }
  });
  return safe;
}

// A scalar name can prove a store stays within the PHP snapshot only
// when its immutable initializer resolves to a known integer.
function immutableIndex(value, mutable, scalars) {
  return value.type === 'integer' && mutable === false
    ? numericIndex(value, scalars)
    : undefined;
}

function numericIndex(index, scalars) {
  if (index?.kind === 'Name') {
    return scalars.get(index.name);
  }
  return index?.kind === 'Number' ? index.value : undefined;
}

function inBounds(index, length, scalars) {
  const value = numericIndex(index, scalars);
  return Number.isInteger(value) && value >= 0 && value < length;
}

// Give each new allocation a separate local. Visit the initializer before
// changing the binding so earlier aliases retain the previous allocation.
function separateBindings(main) {
  if (!main.statements.some((s) => s.kind === 'Assignment')) {
    return main;
  }
  const used = usedNames(main, []);
  const active = new Map();
  let next = 0;
  return rewrite(main, (item) => {
    const { name } = item;
    if (item.kind === 'Declaration') {
      active.set(name, name);
    }
    if (['Name', 'IndexAssignment'].includes(item.kind) && active.has(name)) {
      item.name = active.get(name);
    }
    if (
      item.kind === 'Assignment' &&
      item.operator === '=' &&
      item.value.kind === 'ArrayLiteral' &&
      active.has(name)
    ) {
      while (used.has(`utarray${next}`)) {
        next++;
      }
      const fresh = `utarray${next++}`;
      active.set(name, fresh);
      return {
        kind: 'Declaration',
        name: fresh,
        value: item.value,
        type: item.value.type,
        mutable: false,
      };
    }
    return item;
  });
}

// Work backwards so an earlier rebind also redirects the condition and
// initializers of each later branch. Each split copies the continuation,
// so switch to buffer offsets beyond eight paths.
function bindingSplits(main) {
  const lines = main.statements;
  const splits = [];
  for (const [index, line] of lines.entries()) {
    if (
      line.kind === 'If' &&
      ['then', 'otherwise'].some((key) =>
        line[key]?.statements?.some((s) => s.kind === 'Assignment')
      )
    ) {
      splits.push(index);
    }
  }
  return splits;
}

function pathBindings(main, splits) {
  const lines = main.statements;
  if (!splits.length || splits.at(-1) === lines.length - 1) {
    return main;
  }
  const prefix = lines.slice(0, splits[0]);
  if (prefix.some((s) => s.kind === 'Assignment')) {
    return main;
  }
  const arrays = new Map(
    prefix
      .filter((s) => s.kind === 'Declaration' && s.type?.startsWith('array'))
      .map((s) => [s.name, s.type])
  );
  const used = usedNames(main, []);
  let end = lines.length;
  let tail = [];
  for (const split of splits.reverse()) {
    const suffix = [...lines.slice(split + 1, end), ...tail];
    const branch = inheritOrigin({ ...lines[split] }, lines[split]);
    for (const key of ['then', 'otherwise']) {
      const body = branch[key] ?? { kind: 'Block', statements: [] };
      if (body.kind !== 'Block') {
        return main;
      }
      const statements = pathStatements(
        body.statements,
        suffix,
        arrays,
        prefix,
        used
      );
      if (!statements) {
        return main;
      }
      branch[key] = inheritOrigin({ ...body, statements }, body);
    }
    tail = [branch];
    end = split;
  }
  return inheritOrigin({ ...main, statements: [...prefix, ...tail] }, main);
}

// Allocate fresh storage before the branch, but evaluate nonconstant
// elements at the original write site, after any earlier alias stores.
function reserveElement(element, index, name, writes) {
  if (['Number', 'Text', 'Boolean'].includes(element.kind)) {
    return element;
  }
  writes.push(
    inheritOrigin(
      {
        kind: 'IndexAssignment',
        name,
        index: { kind: 'Number', type: 'integer', value: index },
        value: element,
      },
      element
    )
  );
  const { type } = element;
  if (type === 'text') {
    return { kind: 'Text', type, value: '' };
  }
  if (type === 'boolean') {
    return { kind: 'Boolean', type, value: false };
  }
  return { kind: 'Number', type, value: 0 };
}

function pathStatements(lines, suffix, arrays, prefix, used) {
  const split = lines.findIndex((s) => s.kind === 'Assignment');
  if (split < 0) {
    return [...lines, ...suffix];
  }
  const assignment = lines[split];
  const { name, value, operator } = assignment;
  if (
    operator !== '=' ||
    !arrays.has(name) ||
    arrays.get(name) !== value.type
  ) {
    return undefined;
  }
  const writes = [];
  let owner;
  if (value.kind === 'Name' && arrays.get(value.name) === value.type) {
    owner = value.name;
  } else if (
    value.kind === 'ArrayLiteral' &&
    value.elements.every((e) => scalar.has(e.type))
  ) {
    let next = 0;
    while (used.has(`utarray${next}`)) {
      next++;
    }
    owner = `utarray${next}`;
    used.add(owner);
    const elements = value.elements.map((e, i) =>
      reserveElement(e, i, owner, writes)
    );
    prefix.push(
      inheritOrigin(
        {
          kind: 'Declaration',
          name: owner,
          value: inheritOrigin({ ...value, elements }, value),
          type: value.type,
          mutable: false,
        },
        assignment
      )
    );
  } else {
    return undefined;
  }
  const tail = rewrite([...lines.slice(split + 1), ...suffix], (item) => {
    if (item.name === name && ['Name', 'IndexAssignment'].includes(item.kind)) {
      item.name = owner;
    }
    return item;
  });
  return [...lines.slice(0, split), ...writes, ...tail];
}

// Long chains use integer offsets into a single local buffer. Each literal
// has a unique slice because a loop-free program evaluates it at most once.
// Account for every array reference: offsets must never escape as values.
function bufferAccess(item, state) {
  if (item.kind === 'Index') {
    if (item.array.kind !== 'Name' || !state.arrays.has(item.array.name)) {
      return false;
    }
    state.references--;
  } else if (!state.arrays.has(item.name) || item.value.type !== 'integer') {
    return false;
  }
  if (!inBounds(item.index, 16384, state.scalars)) {
    return false;
  }
  state.maximum = Math.max(
    state.maximum,
    numericIndex(item.index, state.scalars)
  );
  return true;
}

function bufferBinding(item, state) {
  const { value } = item;
  if (
    item.kind === 'Assignment' &&
    (item.operator !== '=' || !state.arrays.has(item.name))
  ) {
    return false;
  }
  if (value?.type !== 'array') {
    return false;
  }
  state.references--;
  return (
    value.kind === 'ArrayLiteral' ||
    (value.kind === 'Name' && state.arrays.has(value.name))
  );
}

function bufferDeclaration(item, line, state) {
  return (
    item === line &&
    item.value?.type === item.type &&
    (scalar.has(item.type) ||
      (item.type === 'array' && bufferBinding(item, state)))
  );
}

function bufferItem(item, line, state) {
  switch (item.kind) {
    case 'If':
      return (
        item.then?.kind === 'Block' &&
        (!item.otherwise || item.otherwise.kind === 'Block')
      );
    case 'Declaration':
      return bufferDeclaration(item, line, state);
    case 'Assignment':
      return bufferBinding(item, state);
    case 'Index':
    case 'IndexAssignment':
      return bufferAccess(item, state);
    case 'Name':
      if (state.arrays.has(item.name)) {
        state.references++;
        return true;
      }
      return state.scalars.has(item.name);
    case 'ArrayLiteral':
      state.references++;
      state.minimum = Math.min(state.minimum, item.elements.length);
      state.size += item.elements.length;
      return item.elements.every((e) => e.type === 'integer');
    default:
      return (
        simple.has(item.kind) && !['Length', 'ArrayAppend'].includes(item.kind)
      );
  }
}

function safeBuffer(lines) {
  const arrays = new Set();
  const scalars = new Map();
  const state = {
    arrays,
    scalars,
    minimum: Infinity,
    maximum: -1,
    size: 0,
    references: 0,
  };
  for (const line of lines) {
    let safe = true;
    walk(line, (item) => {
      safe &&= bufferItem(item, line, state);
    });
    if (!safe || state.references || state.size > 16384) {
      return false;
    }
    if (line.kind === 'Declaration') {
      if (arrays.has(line.name) || scalars.has(line.name)) {
        return false;
      }
      if (line.type === 'array') {
        arrays.add(line.name);
      } else {
        scalars.set(
          line.name,
          immutableIndex(line.value, line.mutable, scalars)
        );
      }
    }
  }
  return state.maximum >= 0 && state.maximum < state.minimum;
}

function bufferBlock(block, elements, buffer) {
  block.statements = block.statements.flatMap((line) =>
    bufferStatement(line, elements, buffer)
  );
}

function bufferStatement(line, elements, buffer) {
  if (line.kind === 'Block') {
    bufferBlock(line, elements, buffer);
  } else if (line.kind === 'If') {
    bufferBlock(line.then, elements, buffer);
    if (line.otherwise) {
      bufferBlock(line.otherwise, elements, buffer);
    }
  }
  if (
    !['Assignment', 'Declaration'].includes(line.kind) ||
    line.value?.type !== 'array'
  ) {
    return [line];
  }
  const writes = [];
  if (line.value.kind === 'Name') {
    line.value.type = 'integer';
  } else {
    const start = elements.length;
    for (const element of line.value.elements) {
      elements.push(reserveElement(element, elements.length, buffer, writes));
    }
    line.value = { ...number(start), type: 'integer' };
  }
  if (line.kind === 'Declaration') {
    line.type = 'integer';
    delete line.elementsAssigned;
  }
  // Complete all computed elements while the old binding is still live.
  return [...writes, line];
}

function bufferBindings(main) {
  if (!safeBuffer(main.statements)) {
    return undefined;
  }
  const used = usedNames(main);
  let next = 0;
  while (used.has(`utbuffer${next}`)) {
    next++;
  }
  const buffer = `utbuffer${next}`;
  const elements = [];
  const changed = rewrite(main, (item) => {
    if (item.kind === 'Index' || item.kind === 'IndexAssignment') {
      const base = item.kind === 'Index' ? item.array.name : item.name;
      item.index = {
        ...add({ ...name(base), type: 'integer' }, item.index),
        type: 'integer',
      };
      if (item.kind === 'Index') {
        item.array.name = buffer;
      } else {
        item.name = buffer;
      }
    }
    return item;
  });
  bufferBlock(changed, elements, buffer);
  changed.statements.unshift({
    kind: 'Declaration',
    name: buffer,
    type: 'array',
    mutable: false,
    elementsAssigned: true,
    value: { kind: 'ArrayLiteral', type: 'array', elements },
  });
  return changed;
}

// Pre-inference growth recognition deliberately leaves calls on names of
// unknown type alone. Recover only standalone, typed alias calls here.
// Storage analysis must still prove the whole receiver chain is local.
function aliasAppend(line, methods, aliases) {
  const call = line.expression;
  if (
    line.kind !== 'Evaluate' ||
    call?.kind !== 'Call' ||
    call.arguments.length !== 1
  ) {
    return line;
  }
  const [name, method, ...tail] = call.callee.split('.');
  const type = aliases.get(name);
  const element = type === 'array' ? 'integer' : type?.slice(6, -1);
  const [value] = call.arguments;
  if (
    !type ||
    tail.length ||
    !methods.includes(method) ||
    value.type !== element
  ) {
    return line;
  }
  return inheritOrigin(
    {
      kind: 'ArrayAppend',
      array: { kind: 'Name', name, type },
      value,
      sourceMember: call.callee,
    },
    line
  );
}

function typedBindings(main, language) {
  if (
    !['javascript', 'typescript', 'python', 'ruby'].includes(language) ||
    !main.statements.some((s) => ['Evaluate', 'If'].includes(s.kind))
  ) {
    return main;
  }
  const methods = librarySpellings('library-array-append', 'method', language);
  const aliases = new Map();
  const statements = main.statements.map((line) => {
    if (
      line.kind === 'Declaration' &&
      line.value?.kind === 'Name' &&
      line.type?.startsWith('array')
    ) {
      aliases.set(line.name, line.type);
    }
    if (line.kind === 'Assignment') {
      aliases.delete(line.name);
    }
    if (line.kind === 'If') {
      return rewrite(line, (item) => aliasAppend(item, methods, aliases));
    }
    return aliasAppend(line, methods, aliases);
  });
  return inheritOrigin({ ...main, statements }, main);
}

function supportsAliasResolution(language, functions) {
  return functions.length
    ? ['javascript', 'typescript'].includes(language)
    : language === 'php' || shared.has(language);
}

export function resolveArrayAliases(program, language) {
  const copy = language === 'php';
  const lines = program.main?.statements;
  const functions = program.functions ?? [];
  if (
    !supportsAliasResolution(language, functions) ||
    !lines?.some((s) => s.kind === 'Declaration' && s.value?.kind === 'Name')
  ) {
    return program;
  }
  // Preserve growth checks for calls already recognized on the owner.
  let existingAppend = false;
  walk(lines, (item) => {
    existingAppend ||= item.kind === 'ArrayAppend';
  });
  if (existingAppend) {
    return program;
  }
  const simpleScope = copy || functions.length > 0;
  const typed = simpleScope
    ? program.main
    : typedBindings(program.main, language);
  const splits = simpleScope ? [] : bindingSplits(typed);
  if (splits.length > 3) {
    const lowered = bufferBindings(typed);
    return lowered
      ? inheritOrigin({ ...program, main: lowered }, program)
      : program;
  }
  const bindings = simpleScope
    ? typed
    : separateBindings(pathBindings(typed, splits));
  const changes = storage(bindings.statements, copy, functions);
  if (!changes) {
    return program;
  }
  const { aliases, stores } = changes;
  const main = rewrite(bindings, (current) => {
    const alias = aliases.get(current.name);
    if (current.kind === 'Declaration' && !scalar.has(current.type)) {
      if (alias) {
        if (!copy) {
          return undefined;
        }
        current.value = rewrite(alias, (item) => item);
      }
      current.mutable = false;
      delete current.elementsAssigned;
      if (stores.has(current.name)) {
        current.elementsAssigned = true;
      }
    }
    if (!copy && alias && ['Name', 'IndexAssignment'].includes(current.kind)) {
      current.name = alias;
    }
    return current;
  });
  return inheritOrigin({ ...program, main }, program);
}
