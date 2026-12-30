// The for-each loop of the meta language: ForEach { variable, array, body }.
// Languages with a for-each syntax write it natively (the `forEach` template
// of their description in formal/languages.js). The others write the counting loop
// over a fresh index whose body starts by reading the element,
//
//   for index in 0..len(a): x = a[index]; ...
//
// and the rule that reads a program raises that loop back to a ForEach, so
// that every language round-trips to the same meta program.

import { block, node, number, rewrite, walk } from './tree.js';
import { inheritOrigin } from '../translation/source-origins.js';

// The names a function body and its parameters already use.
export function usedNames(body, parameters = []) {
  const used = new Set(parameters.map((parameter) => parameter.name));
  walk(body, (current) => {
    for (const key of ['name', 'variable']) {
      if (typeof current[key] === 'string') {
        used.add(current[key]);
      }
    }
  });
  return used;
}

// A name for a loop index that is not in `used`.
export function freshName(used) {
  const candidates = ['index', 'position', 'slot', 'place'];
  const free = candidates.find((candidate) => !used.has(candidate));
  if (free) {
    return free;
  }
  let count = 2;
  while (used.has(`index-${count}`)) {
    count++;
  }
  return `index-${count}`;
}

const mentions = (tree, identifier) => {
  let found = false;
  walk(tree, (current) => {
    if (current.kind === 'Name' && current.name === identifier) {
      found = true;
    }
  });
  return found;
};

// Whether a tree assigns or declares the name, or stores into the array of
// that name.
const changes = (tree, identifier) => {
  let found = false;
  walk(tree, (current) => {
    if (
      ['Assignment', 'Declaration', 'IndexAssignment'].includes(current.kind) &&
      current.name === identifier
    ) {
      found = true;
    }
  });
  return found;
};

// A loop that changes its own variable or the array it reads is written as
// a counting loop everywhere: the loop variable is read-only in many
// languages and the array may not change while it is being read.
export const isPlain = (loop) =>
  !changes(loop.body, loop.variable) && !changes(loop.body, loop.array.name);

// The ForEach written out as a counting loop over the index.
function lowered(loop, index, body) {
  const { variable, array } = loop;
  const type =
    /^(?:array|sequence|set)<(.+)>$/u.exec(array.type)?.[1] ?? 'integer';
  const element = node('Declaration', {
    name: variable,
    type,
    value: node('Index', { array, index: node('Name', { name: index }), type }),
    mutable: changes(loop.body, variable),
  });
  return node('CountingLoop', {
    variable: index,
    start: number(0),
    end: node('Length', { array, type: 'integer' }),
    body: block([element, ...body.statements]),
  });
}

// Every ForEach the `keep` test refuses becomes a counting loop. The index
// differs from every name of the function and from the index of the loops
// around it.
export function lowerForEach(program, keep) {
  // A counting loop reads the length and indexes the same array.
  // Evaluate literal elements once, even if the loop changes their inputs.
  let reserved;
  let next = 1;
  const bindLiteral = (loop) => {
    if (
      loop.kind !== 'ForEach' ||
      loop.array.kind !== 'ArrayLiteral' ||
      keep(loop)
    ) {
      return [loop];
    }
    reserved ??= usedNames(program);
    let name;
    do {
      name = `utiteration${next++}`;
    } while (reserved.has(name));
    const value = loop.array;
    const type = value.type ?? 'array';
    return [
      node('Declaration', { name, value, type, mutable: false }),
      inheritOrigin({ ...loop, array: node('Name', { name, type }) }, loop),
    ];
  };
  const expand = (tree, used, around) => {
    if (Array.isArray(tree)) {
      return tree.map((item) => expand(item, used, around));
    }
    if (!tree || typeof tree !== 'object' || !tree.kind) {
      return tree;
    }
    if (tree.kind === 'Block') {
      return inheritOrigin(
        {
          ...tree,
          statements: expand(
            tree.statements.flatMap(bindLiteral),
            used,
            around
          ),
        },
        tree
      );
    }
    if (tree.kind === 'ForEach' && !keep(tree)) {
      const index = freshName(new Set([...used, ...around]));
      return inheritOrigin(
        lowered(
          tree,
          index,
          expand(tree.body, used, new Set([...around, index]))
        ),
        tree
      );
    }
    return inheritOrigin(
      Object.fromEntries(
        Object.entries(tree).map(([key, value]) => [
          key,
          value && typeof value === 'object'
            ? expand(value, used, around)
            : value,
        ])
      ),
      tree
    );
  };
  const inside = (body, parameters = []) =>
    expand(body, usedNames(body, parameters), new Set());
  return {
    ...program,
    functions: program.functions.map((item) =>
      inheritOrigin(
        {
          ...item,
          body: inside(item.body, item.parameters),
        },
        item
      )
    ),
    main: inside(program.main),
  };
}

// Argument snapshots are stable, including when a machine target inlines them.
function sameIterationArray(array, indexed) {
  if (
    array.kind === 'ProcessArguments' ||
    indexed.kind === 'ProcessArguments'
  ) {
    return (
      array.kind === indexed.kind &&
      Boolean(array.includeProgram) === Boolean(indexed.includeProgram)
    );
  }
  return (
    array.kind === 'Name' &&
    indexed.kind === 'Name' &&
    array.name === indexed.name
  );
}

// `for index in 0..len(a): x = a[index]; ...` where the index is used for
// nothing else is the loop `for x in a`.
function raised(counting) {
  const [first, ...rest] = counting.body.statements;
  const { variable, start, end } = counting;
  const array = end.kind === 'Length' ? end.array : undefined;
  const reads = first?.value;
  if (
    !array ||
    start.kind !== 'Number' ||
    start.value !== 0 ||
    first?.kind !== 'Declaration' ||
    reads?.kind !== 'Index' ||
    !sameIterationArray(array, reads.array) ||
    reads.index.kind !== 'Name' ||
    reads.index.name !== variable
  ) {
    return undefined;
  }
  const remaining = block(rest);
  return mentions(remaining, variable) || changes(remaining, array.name)
    ? undefined
    : node('ForEach', {
        variable: first.name,
        type: first.type,
        array,
        body: remaining,
      });
}

const snapshot = /^utiteration[1-9][0-9]*$/u;

export function raiseForEach(program) {
  let possible = false;
  const raisedLoops = rewrite(program, (current) => {
    possible ||= current.kind === 'Declaration' && snapshot.test(current.name);
    return current.kind === 'CountingLoop' && !current.step
      ? (raised(current) ?? current)
      : current;
  });
  if (!possible) {
    return raisedLoops;
  }
  // A later use, mutation or shadowing declaration needs the named binding.
  const occurrences = new Map();
  walk(raisedLoops, (item) => {
    for (const id of [item.name, item.variable, item.callee]) {
      if (id && snapshot.test(id)) {
        occurrences.set(id, (occurrences.get(id) ?? 0) + 1);
      }
    }
  });
  return rewrite(raisedLoops, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const statements = [];
    for (const loop of item.statements) {
      const binding = statements.at(-1);
      if (
        loop.kind === 'ForEach' &&
        loop.array.kind === 'Name' &&
        binding?.kind === 'Declaration' &&
        binding.value?.kind === 'ArrayLiteral' &&
        binding.name === loop.array.name &&
        occurrences.get(binding.name) === 2
      ) {
        loop.array = statements.pop().value;
      }
      statements.push(loop);
    }
    item.statements = statements;
    return item;
  });
}
