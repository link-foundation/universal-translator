// A target declaration may copy an array or move it out of its owner.
// Resolve storage while the source language is known. Only straight-line
// locals without escape, resize or shadowing are eligible.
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
  'ArrayLiteral',
  'IndexAssignment',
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

function storage(lines, copy) {
  const owners = new Map();
  const literals = new Map();
  const stores = new Set();
  for (const line of lines) {
    if (!localStatement(line, owners)) {
      return undefined;
    }
    const { kind, name, value, type } = line;
    if (kind === 'IndexAssignment') {
      stores.add(copy ? name : owners.get(name));
    }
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

function localStatement(line, owners) {
  let safe = true;
  walk(line, (current) => {
    safe &&=
      simple.has(current.kind) &&
      (!['Name', 'IndexAssignment'].includes(current.kind) ||
        owners.has(current.name));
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
  const bindings = copy ? program.main : separateBindings(program.main);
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
