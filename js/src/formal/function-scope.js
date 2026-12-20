// An implicit assignment first seen in a branch can define a variable
// read after that branch. Keep each initializer in place and use the JS
// function scope only for bindings which cross a block boundary.
import { mapOrigins } from '../translation/source-origins.js';
import { neutralName } from '../meta/names.js';
import { rewrite, walk } from '../meta/tree.js';
import { machineTargets } from './machine-targets.js';

const flatScopes = new Set([
  'python',
  'ruby',
  'php',
  'julia',
  'r',
  'pascal',
  'fortran',
  'bash',
  'matlab',
  ...Object.keys(machineTargets),
]);

function mark(body) {
  const closed = new Set();
  const shared = new Set();
  // walk visits a block after its statements. A fresh declaration in a
  // sibling block takes precedence over that block's previous temporary.
  walk(body, (item) => {
    if (item.kind === 'Block') {
      for (const statement of item.statements) {
        if (statement.kind === 'Declaration') {
          closed.add(statement.name);
        }
      }
    } else if (item.kind === 'Declaration') {
      closed.delete(item.name);
    } else if (
      ['Name', 'Assignment'].includes(item.kind) &&
      closed.has(item.name)
    ) {
      shared.add(item.name);
    }
  });
  return shared.size
    ? rewrite(body, (item) =>
        item.kind === 'Declaration' && shared.has(item.name)
          ? { ...item, functionScoped: true }
          : item
      )
    : body;
}

export function functionScope(program, from, to) {
  if (!['javascript', 'typescript'].includes(to) || !flatScopes.has(from)) {
    return program;
  }
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: mark(item.body),
    })),
    main: mark(program.main),
  };
}

// A JS "for (let i ...)" and a separate declaration of i must not
// share a machine slot. Resolve this before raising any while loops.
export function counterBindings(body, parameters) {
  const conflicts = new Set(parameters);
  const counters = new Set();
  const used = new Set(parameters);
  walk(body, (item) => {
    if (item.kind === 'Declaration') {
      conflicts.add(item.name);
    }
    // A sibling loop may use the same index in the source language.
    // Only overlapping counters need distinct names.
    if (item.kind === 'CountingLoop' && !item.step) {
      if (counters.has(item.variable)) {
        walk(item.body, (inner) => {
          if (inner.variable === item.variable) {
            conflicts.add(item.variable);
          }
        });
      }
      counters.add(item.variable);
    }
    for (const id of [item.name, item.variable, item.callee]) {
      if (typeof id === 'string') {
        used.add(id);
      }
    }
  });
  if (![...counters].some((id) => conflicts.has(id))) {
    return undefined;
  }
  const reserved = new Set([...used].map(neutralName));
  return (loop) => {
    const id = loop.variable;
    if (loop.step || !conflicts.has(id) || !canRename(loop, id)) {
      return loop;
    }
    let fresh = `${id}_counter`;
    let suffix = 2;
    while (reserved.has(neutralName(fresh))) {
      fresh = `${id}_counter${suffix++}`;
    }
    reserved.add(neutralName(fresh));
    return {
      ...loop,
      variable: fresh,
      body: rewrite(loop.body, (item) =>
        item.kind === 'Name' && item.name === id
          ? { ...item, name: fresh }
          : item
      ),
    };
  };
}

// Only rename direct reads. Shadowing, writes, captures or a bound
// referencing the counter require a more general scope analysis.
function canRename(loop, id) {
  let safe = true;
  walk([loop.start, loop.end], (item) => {
    if (item.name === id) {
      safe = false;
    }
  });
  walk(loop.body, (item) => {
    if (
      item.variable === id ||
      (item.name === id && item.kind !== 'Name') ||
      String(item.name).startsWith(`${id}.`) ||
      item.callee === id ||
      String(item.callee).startsWith(`${id}.`) ||
      ['Lambda', 'BlockLambda', 'Function', 'Closure'].includes(item.kind)
    ) {
      safe = false;
    }
  });
  return safe;
}
