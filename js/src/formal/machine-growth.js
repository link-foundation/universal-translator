// A machine array has a fixed capacity. Give local, unaliased buffers an
// independent used length, and copy only when the next store would overflow.
import { arrayOperation } from '../meta/bound-operations.js';
import { node, rewrite, sameMeaning, walk } from '../meta/tree.js';
import { namesOf } from './real-printing.js';

const integerSource = (value) =>
  ['Name', 'Number'].includes(value.kind) &&
  (!value.type || value.type === 'integer');
const initialArray = (item) =>
  item.kind === 'Declaration' &&
  item.value?.kind === 'ArrayLiteral' &&
  (!item.type || item.type === 'array');

function local(program, array) {
  let declarations = 0;
  let references = 0;
  let appends = 0;
  let safe = true;
  walk(program, (item) => {
    if (item.name === array) {
      if (item.kind === 'Name') {
        references++;
      } else if (initialArray(item)) {
        declarations++;
      } else {
        safe = false;
      }
    }
    if (
      item.variable === array ||
      item.parameters?.some((p) => (p.name ?? p) === array)
    ) {
      safe = false;
    }
    if (item.array?.kind !== 'Name' || item.array.name !== array) {
      return;
    }
    if (item.kind === 'Length' || item.kind === 'Index') {
      references--;
    } else if (item.kind === 'ArrayAppend') {
      references--;
      appends++;
      safe &&= integerSource(item.value);
    }
  });
  // Any other occurrence can expose the spare capacity or retain the old
  // buffer. One static append site can run an arbitrary number of times.
  return safe && !references && declarations === 1 && appends === 1;
}

function bindings(array, suffix) {
  return {
    array,
    used: `utsize${suffix}`,
    next: `utnext${suffix}`,
    index: `utidx${suffix}`,
  };
}

function lower(program, names) {
  const { array } = names;
  const op = (key) => arrayOperation(key, names);
  return rewrite(program, (item) => {
    if (item.kind === 'Length' && item.array.name === array) {
      return op('used');
    }
    if (item.kind === 'Block') {
      item.statements = item.statements.flatMap((s) => {
        if (s.kind === 'Declaration' && s.name === array) {
          return [{ ...s, mutable: true }, op('start')];
        }
        if (s.kind === 'ArrayAppend' && s.array.name === array) {
          const store = node('IndexAssignment', {
            name: array,
            index: op('used'),
            value: s.value,
          });
          return [op('grow'), store, op('advance')];
        }
        return [s];
      });
    }
    return item;
  });
}

export function lowerMachineGrowth(program) {
  const arrays = new Set();
  walk(program, (item) => {
    if (item.kind === 'ArrayAppend' && item.array.kind === 'Name') {
      arrays.add(item.array.name);
    }
  });
  if (!arrays.size) {
    return program;
  }
  const reserved = namesOf(program, (name) => name.toLowerCase());
  let suffix = 0;
  for (const array of arrays) {
    if (local(program, array)) {
      let names;
      do {
        names = bindings(array, ++suffix);
      } while (
        [names.used, names.next, names.index].some((name) => reserved.has(name))
      );
      program = lower(program, names);
    }
  }
  return program;
}

function recover(program, names) {
  const { array, used } = names;
  let restored = false;
  const candidate = rewrite(program, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const result = [];
    const { statements } = item;
    for (let i = 0; i < statements.length; i++) {
      const s = statements[i];
      if (s.kind === 'Declaration' && s.name === used) {
        continue;
      }
      const store = statements[i + 1];
      if (
        s.kind === 'If' &&
        store?.kind === 'IndexAssignment' &&
        store.name === array &&
        store.index.name === used &&
        statements[i + 2]?.kind === 'Assignment'
      ) {
        result.push(
          node('ArrayAppend', {
            array: arrayOperation('array', names),
            value: store.value,
          })
        );
        restored = true;
        i += 2;
      } else {
        result.push(s);
      }
    }
    item.statements = result;
    return item;
  });
  if (!restored) {
    return program;
  }
  const original = rewrite(candidate, (item) =>
    item.kind === 'Name' && item.name === used
      ? arrayOperation('capacity', names)
      : item
  );
  // Validate every instruction, including all uses of the temporary names.
  const remaining = namesOf(original, (name) => name.toLowerCase());
  return ![used, names.next, names.index].some((name) => remaining.has(name)) &&
    local(original, array) &&
    sameMeaning(program, lower(original, names))
    ? original
    : program;
}

export function readMachineGrowth(program) {
  const buffers = [];
  walk(program, (item) => {
    if (
      item.kind === 'Declaration' &&
      /^utsize[1-9][0-9]*$/u.test(item.name) &&
      item.value?.kind === 'Length' &&
      item.value.array.kind === 'Name'
    ) {
      buffers.push(bindings(item.value.array.name, item.name.slice(6)));
    }
  });
  return buffers.reduce(recover, program);
}
