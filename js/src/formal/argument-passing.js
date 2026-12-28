// A write through an array index can escape the function. Propagate that
// effect through forwarding calls, including mutually recursive functions.
import { resolveArrayAliases } from './array-aliases.js';
import { conditionalGrowth } from './conditional-growth.js';
import { mapOrigins } from '../translation/source-origins.js';
import { rewrite, walk } from '../meta/tree.js';

const shared = new Set([
  'javascript',
  'typescript',
  'python',
  'ruby',
  'java',
  'csharp',
  'go',
  'kotlin',
  'scala',
  'dart',
  'groovy',
  'lua',
  'julia',
  'zig',
  'wat',
  'c',
  'objc',
  'pascal',
  'fortran',
  'd',
  'vb',
  'gml',
]);

function effects(body, signatures, sharedResize = true) {
  const names = new Set();
  walk(body, (item) => {
    if (item.kind === 'IndexAssignment') {
      names.add(item.name);
    }
    if (
      sharedResize &&
      item.kind === 'ArrayAppend' &&
      item.array.kind === 'Name'
    ) {
      names.add(item.array.name);
    }
    if (item.kind === 'Call') {
      signatures.get(item.callee)?.forEach((parameter, index) => {
        const value = item.arguments[index];
        if (
          parameter.passing === 'mutable-reference' &&
          value?.kind === 'Name'
        ) {
          names.add(value.name);
        }
      });
    }
  });
  return names;
}

export function argumentPassing(program, { from } = {}) {
  const language = from?.split('@')[0];
  program = conditionalGrowth(resolveArrayAliases(program, language));
  if (!program.functions?.length || !shared.has(language)) {
    return program;
  }
  const signatures = new Map();
  // A direct replacement (v = f(v)) already returns the changed
  // binding. Keep ownership when no other call needs a shared value.
  const replaced = new Map();
  walk(program, (item) => {
    if (
      item.kind === 'Assignment' &&
      item.operator === '=' &&
      item.value.kind === 'Call'
    ) {
      replaced.set(item.value, item.name);
    }
  });
  const calls = new Map();
  walk(program, (item) => {
    if (item.kind === 'Call') {
      const actual = calls.get(item.callee) ?? new Set();
      item.arguments.forEach((value, i) => {
        if (value.kind === 'Name' && value.name !== replaced.get(item)) {
          actual.add(i);
        }
      });
      calls.set(item.callee, actual);
    }
  });
  let changed;
  do {
    changed = false;
    for (const fn of program.functions) {
      // SetLength detaches a Pascal dynamic array, but indexed writes are shared.
      const written = effects(fn.body, signatures, language !== 'pascal');
      const parameters = signatures.get(fn.name) ?? fn.parameters;
      signatures.set(
        fn.name,
        parameters.map((p, index) => {
          if (
            p.passing ||
            !p.type?.startsWith('array') ||
            !written.has(p.name) ||
            (calls.has(fn.name) && !calls.get(fn.name).has(index))
          ) {
            return p;
          }
          changed = true;
          return { ...p, passing: 'mutable-reference' };
        })
      );
    }
  } while (changed);
  return {
    ...program,
    functions: mapOrigins(program.functions, (fn) => ({
      ...fn,
      parameters: signatures.get(fn.name),
    })),
  };
}

function replacementArgument(item, name) {
  if (
    item.kind !== 'Assignment' ||
    item.operator !== '=' ||
    item.value.kind !== 'Call' ||
    item.value.type !== 'array'
  ) {
    return undefined;
  }
  const [arg, ...others] = item.value.arguments;
  return arg?.kind === 'Name' &&
    arg.name === name &&
    others.every((v) => ['integer', 'real', 'boolean', 'text'].includes(v.type))
    ? arg
    : undefined;
}

// For a = update(a), a fresh input can be handed to successive calls
// if its original binding is dead and the new binding never escapes.
function ownedUpdates(fn, direct) {
  const [alias, ...rest] = fn.body?.statements ?? [];
  if (
    alias?.kind !== 'Declaration' ||
    alias.type !== 'array' ||
    alias.value?.kind !== 'Name'
  ) {
    return [];
  }
  const source = alias.value.name;
  const index = fn.parameters.findIndex((p) => p.name === source);
  if (
    index < 0 ||
    !direct(fn.name, index) ||
    fn.parameters.some((p) => p.name === alias.name)
  ) {
    return [];
  }
  const uses = new Set();
  const updates = [];
  let valid = true;
  walk(rest, (item) => {
    if (
      item.name === source ||
      item.variable === source ||
      item.variable === alias.name
    ) {
      valid = false;
    }
    if (item.kind === 'Index' || item.kind === 'Length') {
      uses.delete(item.array);
    }
    if (item.name !== alias.name) {
      return;
    }
    if (item.kind === 'Name') {
      uses.add(item);
    } else if (item.kind !== 'IndexAssignment') {
      const arg = replacementArgument(item, alias.name);
      if (!arg) {
        valid = false;
        return;
      }
      uses.delete(arg);
      updates.push(arg);
    }
  });
  return valid && !uses.size ? updates : [];
}

// A local binding can own an array if every call creates a fresh value.
// Indirect calls and externally supplied parameters cannot prove ownership.
export function freshArrayArguments(program) {
  const calls = new Map();
  const indirect = new Set();
  walk(program, (item) => {
    if (item.kind === 'FunctionReference') {
      indirect.add(item.name);
    }
    if (item.kind === 'Call') {
      const args = calls.get(item.callee) ?? [];
      args.push(item.arguments);
      calls.set(item.callee, args);
    }
  });
  const owned = (name, index, updates) =>
    !indirect.has(name) &&
    calls
      .get(name)
      ?.every(
        (args) =>
          ['ArrayLiteral', 'NewArray'].includes(args[index]?.kind) ||
          updates?.has(args[index])
      );
  const updates = new Set(
    program.functions.flatMap((fn) => ownedUpdates(fn, owned))
  );
  return (name, index) => owned(name, index, updates);
}

export function borrowArguments(program, to) {
  if (!['rust', 'cpp', 'swift', 'nim'].includes(to)) {
    return program;
  }
  const signatures = new Map(
    program.functions.map((fn) => [fn.name, fn.parameters])
  );
  if (
    ![...signatures.values()].some((ps) =>
      ps.some((p) => p.passing === 'mutable-reference')
    )
  ) {
    return program;
  }
  function scope(body, parameters = []) {
    const written = effects(body, signatures);
    const borrowed = new Set(
      parameters
        .filter((p) => p.passing === 'mutable-reference')
        .map((p) => p.name)
    );
    return rewrite(body, (item) => {
      if (
        to === 'rust' &&
        item.kind === 'Return' &&
        item.value?.kind === 'Name' &&
        borrowed.has(item.value.name)
      ) {
        return {
          ...item,
          value: { ...item.value, passing: 'clone' },
        };
      }
      if (item.kind === 'Declaration' && written.has(item.name)) {
        return { ...item, elementsAssigned: true };
      }
      if (
        item.kind !== 'Call' ||
        !signatures.has(item.callee) ||
        !['rust', 'swift'].includes(to)
      ) {
        return item;
      }
      const params = signatures.get(item.callee);
      return {
        ...item,
        arguments: item.arguments.map((value, i) => {
          if (params[i]?.passing !== 'mutable-reference') {
            return value;
          }
          return {
            ...value,
            passing: borrowed.has(value.name)
              ? 'reborrow'
              : 'mutable-reference',
          };
        }),
      };
    });
  }
  return {
    ...program,
    main: scope(program.main),
    functions: mapOrigins(program.functions, (fn) => ({
      ...fn,
      body: scope(fn.body, fn.parameters),
    })),
  };
}
