import { splitVersion } from './versions.js';
// An implicit assignment first seen in a branch can define a variable
// read after that branch. Keep each initializer in place and use the JS
// function scope only for bindings which cross a block boundary.
import { inheritOrigin, mapOrigins } from '../translation/source-origins.js';
import { declaredNames, neutralName } from '../meta/names.js';
import { librarySpellings } from '../meta/ontology.js';
import { stableLoopBound } from '../meta/loop-control.js';
import { inferTypes } from '../meta/types.js';
import { node, number, rewrite, walk } from '../meta/tree.js';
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

function sharedLocals(body) {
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
  return shared;
}

function mark(body) {
  const shared = sharedLocals(body);
  return shared.size
    ? rewrite(body, (item) =>
        item.kind === 'Declaration' && shared.has(item.name)
          ? { ...item, functionScoped: true }
          : item
      )
    : body;
}

// A Python integer assigned only inside a branch has function scope. A
// zero initializer would silently turn an unbound read into a valid value.
// Use the portable empty/singleton array operations instead. Both Rust
// and Go check the index on every read, including the first iteration.
function localCells(body, parameters) {
  const names = sharedLocals(body);
  if (!names.size) {
    return body;
  }
  for (const parameter of parameters) {
    names.delete(parameter.name);
  }
  walk(body, (item) => {
    if (['Lambda', 'Function', 'BlockLambda', 'Closure'].includes(item.kind)) {
      names.clear();
    }
    names.delete(item.variable);
    if (['Declaration', 'Assignment'].includes(item.kind)) {
      if (item.value?.type !== 'integer') {
        names.delete(item.name);
      }
    } else if (item.kind !== 'Name') {
      names.delete(item.name);
    }
  });
  if (!names.size) {
    return body;
  }
  const array = (elements) => node('ArrayLiteral', { elements, type: 'array' });
  const lowered = rewrite(body, (item) => {
    if (!names.has(item.name)) {
      return item;
    }
    if (item.kind === 'Name') {
      return node('Index', {
        array: { ...item, type: 'array' },
        index: number(0),
        type: 'integer',
      });
    }
    return node('Assignment', {
      name: item.name,
      operator: '=',
      value: array([item.value]),
    });
  });
  const cells = [...names].sort().map((name) =>
    node('Declaration', {
      name,
      type: 'array',
      value: array([]),
      mutable: true,
    })
  );
  return { ...lowered, statements: [...cells, ...lowered.statements] };
}

export function lowerBranchLocals(program, from, to) {
  if (from !== 'python' || !['go', 'rust'].includes(to)) {
    return program;
  }
  const main = localCells(program.main, program.mainParameters ?? []);
  let changed = main !== program.main;
  const functions = mapOrigins(program.functions, (item) => {
    const body = localCells(item.body, item.parameters);
    if (body === item.body) {
      return item;
    }
    changed = true;
    // Inference may have missed a return type when the only reachable
    // declaration was in an inner block.
    return {
      ...item,
      body,
      returnType: item.returnType === 'nothing' ? undefined : item.returnType,
    };
  });
  return changed ? inferTypes({ ...program, functions, main }) : program;
}

export function functionScope(program, from, to) {
  if (['go', 'rust'].includes(to)) {
    return lowerBranchLocals(program, from, to);
  }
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
export function counterBindings(body, parameters, neutral = false) {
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
    if (neutral) {
      fresh = neutralName(fresh);
    }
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

// Reading back a JS lexical loop separates its counter from a local
// declared elsewhere, even if the source used one spelling for both.
// Apply the same capture-avoiding change of bound names before comparison.
export function lexicalReadBack(program, to) {
  const { id, version } = splitVersion(to);
  if (version === 'es5' || !['javascript', 'typescript'].includes(id)) {
    return program;
  }
  const separate = (body, parameters) => {
    const bind = counterBindings(
      body,
      parameters.map(({ name }) => name),
      true
    );
    return bind
      ? rewrite(body, (item) =>
          item.kind === 'CountingLoop' ? bind(item) : item
        )
      : body;
  };
  return {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: separate(item.body, item.parameters),
    })),
    main: separate(program.main, program.mainParameters ?? []),
  };
}

// A range evaluates its arguments once, in source order. Hoist changing
// ends before emitting a classic for loop, whose comparison runs repeatedly.
// A classic loop with the same writes has already been read as a While.
function changingRange(item, lengthMethods) {
  return (
    item.kind === 'CountingLoop' &&
    !item.step &&
    item.end.kind !== 'Number' &&
    !stableLoopBound(
      item.variable,
      item.end,
      item.body.statements,
      lengthMethods
    )
  );
}

export function captureRangeBounds(program, { from } = {}) {
  const lengthMethods =
    from && splitVersion(from).id === 'rust'
      ? librarySpellings('library-array-length', 'method', 'rust')
      : [];
  let needed = false;
  walk(program, (item) => {
    needed ||= changingRange(item, lengthMethods);
  });
  if (!needed) {
    return program;
  }
  const used = new Set([...declaredNames(program)].map(neutralName));
  function capture(value, base, statements) {
    if (value.kind === 'Number') {
      return value;
    }
    let id = base;
    let suffix = 2;
    while (used.has(neutralName(id))) {
      id = `${base}${suffix++}`;
    }
    used.add(neutralName(id));
    statements.push(
      inheritOrigin(node('Declaration', { name: id, value }), value)
    );
    return inheritOrigin(node('Name', { name: id }), value);
  }
  return rewrite(program, (item) => {
    if (item.kind !== 'Block') {
      return item;
    }
    const statements = [];
    for (const statement of item.statements) {
      if (changingRange(statement, lengthMethods)) {
        const start = capture(statement.start, 'range_start', statements);
        const end = capture(statement.end, 'range_end', statements);
        statements.push(inheritOrigin({ ...statement, start, end }, statement));
      } else {
        statements.push(statement);
      }
    }
    return { ...item, statements };
  });
}
