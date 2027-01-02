import { splitVersion } from './versions.js';
// An implicit assignment first seen in a branch can define a variable
// read after that branch. Keep each initializer in place and use the JS
// function scope only for bindings which cross a block boundary.
import { inheritOrigin, mapOrigins } from '../translation/source-origins.js';
import { declaredNames, neutralName } from '../meta/names.js';
import { captureRangeBounds as captureBounds } from '../meta/counting-loops.js';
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
  return separateLexicalCounters(program, to, true);
}

function separateLexicalCounters(program, to, neutral) {
  const { id, version } = splitVersion(to);
  if (version === 'es5' || !['javascript', 'typescript'].includes(id)) {
    return program;
  }
  const separate = (body, parameters) => {
    const bind = counterBindings(
      body,
      parameters.map(({ name }) => name),
      neutral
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

export function captureRangeBounds(program, { from } = {}) {
  return captureBounds(program, from && splitVersion(from).id);
}

// Add the names a tree reads to a set.
function addReadNames(tree, names) {
  walk(tree, (current) => {
    if (current.kind === 'Name') {
      names.add(current.name);
    }
  });
}

// A write to a tuple binding targets an existing local even when it
// shadows an immutable parameter. Keep it out of parameter-copy inference.
function tupleStore(statement, names, added) {
  if (statement.kind === 'RattlePatternBinding') {
    walk(statement.pattern, (item) => {
      if (
        ['name', 'bind'].includes(item.mode) &&
        item.name !== '_' &&
        !names.has(item.name)
      ) {
        names.add(item.name);
        added.push(item.name);
      }
    });
  }
  if (statement.kind === 'RattleTupleBinding') {
    for (const binding of statement.bindings) {
      if (binding.name !== '_' && !names.has(binding.name)) {
        names.add(binding.name);
        added.push(binding.name);
      }
    }
  }
  if (
    statement.kind === 'Assignment' &&
    statement.operator === '=' &&
    names.has(statement.name)
  ) {
    return node('RattleStore', {
      target: node('Name', { name: statement.name }),
      value: statement.value,
    });
  }
  return statement;
}

// Languages without declarations (Python, Ruby, PHP) declare a variable by
// assigning it for the first time. A variable read before its first
// assignment (`x = x + 1`, or `if x > 0` above `x = 0`) is not declared
// there: it comes from outside, as in a statement translated on its own.
export function declareOnFirstAssignment(program, { from } = {}) {
  const { id, version } = splitVersion(from ?? '');
  const lexical =
    version !== 'es5' && ['javascript', 'typescript'].includes(id);
  // Declaration inference also sees classic for initializers when an
  // update or a changing bound requires a while loop. A prior loop's
  // local counter cannot provide storage for that initializer.
  const blockScoped =
    lexical ||
    ['go', 'c', 'cpp', 'objc', 'csharp', 'java', 'dart', 'd'].includes(id);
  const freshCounters =
    blockScoped ||
    [
      'python',
      'ruby',
      'crystal',
      'elixir',
      'matlab',
      'php',
      'julia',
      'r',
      'fortran',
    ].includes(id);
  const declareIn = (body, known) => {
    const scope = new Set(known);
    const tupleNames = new Set();
    const read = new Set();
    const visitBlock = (current) => {
      // A later initializer cannot reuse a declaration from a closed
      // block. Keep existing outer bindings and preceding reads.
      const introduced = [];
      const added = [];
      const statements = mapOrigins(current.statements, (original) => {
        const statement = tupleStore(original, tupleNames, added);
        const local =
          blockScoped &&
          statement.kind === 'Declaration' &&
          !statement.functionScoped &&
          !scope.has(statement.name) &&
          !read.has(statement.name);
        const next = visitStatement(statement);
        if (
          local ||
          (statement.kind === 'Assignment' && next.kind === 'Declaration')
        ) {
          introduced.push(next.name);
        }
        return next;
      });
      for (const name of added) {
        tupleNames.delete(name);
      }
      for (const name of introduced) {
        scope.delete(name);
        read.delete(name);
      }
      return { ...current, statements };
    };
    const visitLoop = (statement) => {
      const { variable, start, end, step, array } = statement;
      addReadNames([start, end, step, array], read);
      // A later simple assignment can introduce a new target binding
      // after the loop. Keep outer bindings and preceding reads.
      const fresh =
        freshCounters && !scope.has(variable) && !read.has(variable);
      scope.add(variable);
      const loop = { ...statement, body: visitBlock(statement.body) };
      if (fresh) {
        scope.delete(variable);
        read.delete(variable);
      }
      return loop;
    };
    const visitStatement = (statement) => {
      if (statement.kind === 'If') {
        addReadNames(statement.condition, read);
        return {
          ...statement,
          then: visitBlock(statement.then),
          otherwise:
            statement.otherwise &&
            (statement.otherwise.kind === 'Block'
              ? visitBlock(statement.otherwise)
              : visitStatement(statement.otherwise)),
        };
      }
      if (statement.kind === 'While') {
        addReadNames(statement.condition, read);
        return { ...statement, body: visitBlock(statement.body) };
      }
      if (statement.kind === 'CountingLoop' || statement.kind === 'ForEach') {
        return visitLoop(statement);
      }
      // The value is read before the variable is assigned.
      addReadNames(statement, read);
      if (
        statement.kind === 'Assignment' &&
        statement.operator === '=' &&
        !scope.has(statement.name) &&
        !read.has(statement.name)
      ) {
        scope.add(statement.name);
        // A Python hint (`total: int = 0`) gives the declared type.
        return node('Declaration', {
          name: statement.name,
          ...(statement.type ? { type: statement.type } : {}),
          value: statement.value,
          mutable: true,
        });
      }
      if (statement.kind === 'Declaration') {
        scope.add(statement.name);
      }
      return statement;
    };
    return visitBlock(body);
  };
  const declared = {
    ...program,
    functions: mapOrigins(program.functions, (item) => ({
      ...item,
      body: declareIn(
        item.body,
        item.parameters.map((parameter) => parameter.name)
      ),
    })),
    main: declareIn(
      program.main,
      (program.mainParameters ?? []).map(({ name }) => name)
    ),
  };
  // A lowered classic loop may gain its declaration during inference.
  // Check for collisions only after all such declarations are visible.
  return separateLexicalCounters(declared, from ?? '', false);
}

// Flat targets allocate one slot per name per procedure. Distinguish lexical
// declarations with incompatible storage after type inference, before lowering.
export function separateTypedLocals(program, { from } = {}) {
  const { id, version } = splitVersion(from ?? '');
  if (
    version === 'es5' ||
    ![
      'rust',
      'javascript',
      'typescript',
      'go',
      'c',
      'cpp',
      'objc',
      'csharp',
      'java',
      'dart',
      'd',
      'swift',
      'kotlin',
      'zig',
    ].includes(id)
  ) {
    return program;
  }
  let reserved;
  const separate = (body) => {
    const types = new Map();
    const conflicts = new Set();
    const otherBindings = new Set();
    walk(body, (item) => {
      if (item.kind === 'Declaration' && !item.functionScoped && item.type) {
        const first = types.get(item.name);
        if (first && first !== item.type) {
          conflicts.add(item.name);
        }
        types.set(item.name, item.type);
      } else if (['Catch', 'Declaration'].includes(item.kind)) {
        otherBindings.add(item.name);
      }
      if (item.variable) {
        otherBindings.add(item.variable);
      }
      for (const parameter of item.parameters ?? []) {
        otherBindings.add(parameter.name ?? parameter);
      }
    });
    for (const bound of otherBindings) {
      conflicts.delete(bound);
    }
    if (!conflicts.size) {
      return body;
    }
    reserved ??= declaredNames(program);
    walk(body, (item) => {
      for (const id of [item.name, item.callee]) {
        if (typeof id === 'string') {
          reserved.add(id);
        }
      }
    });
    const seen = new Set();
    const visit = (item, scope) => {
      if (Array.isArray(item)) {
        return item.map((value) => visit(value, scope));
      }
      if (!item?.kind) {
        return item;
      }
      const inner = item.kind === 'Block' ? new Map(scope) : scope;
      const copy = { ...item };
      // Follow the same field order as the Rust tree, including sibling branches.
      for (const key of Object.keys(item).sort()) {
        if (typeof item[key] === 'object') {
          copy[key] = visit(item[key], inner);
        }
      }
      // Initializers can refer to the previous binding in Rust.
      if (item.kind === 'Declaration' && conflicts.has(item.name)) {
        if (seen.has(item.name)) {
          const base = `${item.name}-local`;
          let fresh = base;
          let suffix = 2;
          while (reserved.has(fresh)) {
            fresh = base + suffix++;
          }
          reserved.add(fresh);
          scope.set(item.name, fresh);
          copy.name = fresh;
        }
        seen.add(item.name);
      } else if (
        [
          'Name',
          'Assignment',
          'AssignmentExpression',
          'IndexAssignment',
        ].includes(item.kind) &&
        scope.has(item.name)
      ) {
        copy.name = scope.get(item.name);
      }
      return inheritOrigin(copy, item);
    };
    return visit(body, new Map());
  };
  const functions = mapOrigins(program.functions, (fn) => ({
    ...fn,
    body: separate(fn.body),
  }));
  const main = separate(program.main);
  return reserved ? { ...program, functions, main } : program;
}
