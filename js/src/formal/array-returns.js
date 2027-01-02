// These dialects allocate a filled array as a statement or declaration.
// Keep the allocation at the return site, inside the original control flow.
import { name, node, rewrite } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { spellName, forEachNamePart } from './names.js';

const targets = new Set([
  'ada',
  'bash',
  'pascal',
  'vb',
  'cpp',
  'd',
  'lua',
  'c',
  'objc',
  'javascript@es5',
]);
const prefix = 'utarrayresult';

export function lowerArrayReturns(program, to) {
  if (!targets.has(to)) {
    return program;
  }
  const used = new Set();
  forEachNamePart(program, (part) =>
    used.add(spellName(part, 'camel').toLowerCase())
  );
  let suffix = 0;
  return rewrite(program, (current) => {
    if (current.kind !== 'Block') {
      return current;
    }
    const statements = [];
    for (const statement of current.statements) {
      const value = statement.value;
      if (
        statement.kind !== 'Return' ||
        value?.kind !== 'NewArray' ||
        value.fill.kind !== 'Number'
      ) {
        statements.push(statement);
        continue;
      }
      let id;
      do {
        id = prefix + ++suffix;
      } while (used.has(id));
      const { type } = value;
      const local = node('Declaration', {
        name: id,
        value,
        type,
        mutable: false,
      });
      statements.push(
        inheritOrigin(local, statement),
        inheritOrigin({ ...statement, value: { ...name(id), type } }, statement)
      );
    }
    return { ...current, statements };
  });
}

// After fill loops have been raised, the private binding occurs exactly
// twice. Retain any declaration with a further use, assignment or shadow.
export function raiseArrayReturns(program, from) {
  if (!targets.has(from)) {
    return program;
  }
  const counts = new Map();
  forEachNamePart(program, (part) => {
    const id = part.toLowerCase();
    if (/^utarrayresult[1-9][0-9]*$/u.test(id)) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  });
  if (!counts.size) {
    return program;
  }
  return rewrite(program, (current) => {
    if (current.kind !== 'Block') {
      return current;
    }
    const statements = [];
    for (const statement of current.statements) {
      const previous = statements.at(-1);
      const id =
        statement.value?.kind === 'Name'
          ? statement.value.name.toLowerCase()
          : undefined;
      if (
        statement.kind === 'Return' &&
        statement.value?.kind === 'Name' &&
        counts.get(id) === 2 &&
        previous?.kind === 'Declaration' &&
        previous.name.toLowerCase() === id &&
        previous.value?.kind === 'NewArray' &&
        previous.value.fill.kind === 'Number'
      ) {
        statements.pop();
        statements.push({ ...statement, value: previous.value });
      } else {
        statements.push(statement);
      }
    }
    return { ...current, statements };
  });
}
