// A target declaration may copy an array or move it out of its owner.
// Resolve storage while the source language is known. Bindings must be
// straight-line, but writes to the same allocations can be conditional.
import { librarySpellings } from '../meta/ontology.js';
import { usedNames } from '../meta/for-each.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { rewrite, walk } from '../meta/tree.js';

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

function invalidDeclaration(name, type, owners) {
  return owners.has(name) || !type?.startsWith('array');
}

function storedName(line, copy, owners) {
  if (line.kind === 'ArrayAppend') {
    return owners.get(line.array.name);
  }
  if (line.kind === 'IndexAssignment') {
    return copy ? line.name : owners.get(line.name);
  }
  return undefined;
}

function storage(lines, copy) {
  const owners = new Map();
  const literals = new Map();
  const stores = new Set();
  for (const line of lines) {
    if (!localStatement(line, owners, stores, copy)) {
      return undefined;
    }
    const { kind, name, value, type } = line;
    if (kind !== 'Declaration') {
      continue;
    }
    if (invalidDeclaration(name, type, owners)) {
      return undefined;
    }
    if (value?.kind === 'ArrayLiteral') {
      owners.set(name, name);
      literals.set(name, value);
      continue;
    }
    const owner = value?.kind === 'Name' && owners.get(value.name);
    if (!owner || (copy && stores.has(value.name))) {
      return undefined;
    }
    owners.set(name, owner);
  }
  return stores.size ? plan(owners, literals, stores, copy) : undefined;
}

function localStatement(line, owners, stores, copy) {
  let safe = true;
  walk(line, (current) => {
    safe &&=
      simple.has(current.kind) &&
      (current.kind !== 'Declaration' || current === line) &&
      (!['Name', 'IndexAssignment'].includes(current.kind) ||
        owners.has(current.name));
    const changed = storedName(current, copy, owners);
    if (changed) {
      stores.add(changed);
    }
  });
  return safe;
}

function plan(owners, literals, stores, copy) {
  // A PHP assignment takes a snapshot. Only duplicate a pristine literal
  // of scalar constants, never re-evaluate an expression.
  const aliases = new Map();
  for (const [name, owner] of owners) {
    if (name === owner) {
      continue;
    }
    const literal = literals.get(owner);
    if (
      copy &&
      !literal.elements.every((e) =>
        ['Number', 'Text', 'Boolean'].includes(e.kind)
      )
    ) {
      return undefined;
    }
    aliases.set(name, copy ? literal : owner);
  }
  return aliases.size ? { aliases, stores } : undefined;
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

export function resolveArrayAliases(program, language) {
  const copy = language === 'php';
  const lines = program.main?.statements;
  if (
    (!copy && !shared.has(language)) ||
    program.functions?.length ||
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
  const bindings = copy
    ? program.main
    : separateBindings(typedBindings(program.main, language));
  const changes = storage(bindings.statements, copy);
  if (!changes) {
    return program;
  }
  const { aliases, stores } = changes;
  const main = rewrite(bindings, (current) => {
    const alias = aliases.get(current.name);
    if (current.kind === 'Declaration') {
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
