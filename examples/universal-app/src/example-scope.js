// Machine targets require complete modules. Keep the selection intact
// inside a callable procedure, with visible inputs for each free variable.
import { block, node, walk } from '../../../js/src/meta/tree.js';
import { usedNames } from '../../../js/src/meta/for-each.js';

// Follow the path to the selected object, never a structurally identical
// occurrence elsewhere. Only earlier declarations in the same block count.
function environment(tree, part, outer = new Map()) {
  if (tree === part) {
    return outer;
  }
  if (!tree || typeof tree !== 'object') {
    return undefined;
  }
  if (tree.kind === 'Block') {
    return blockEnvironment(tree, part, new Map(outer));
  }
  for (const [key, child] of Object.entries(tree)) {
    let scope = outer;
    if (key === 'body' && tree.kind === 'Function') {
      scope = new Map(tree.parameters.map((p) => [p.name, p]));
    } else if (key === 'body' && tree.variable) {
      scope = new Map(outer);
      scope.set(tree.variable, { type: tree.type ?? 'integer' });
    }
    const found = environment(child, part, scope);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function blockEnvironment(tree, part, scope) {
  for (const statement of tree.statements) {
    const found = environment(statement, part, scope);
    if (found) {
      return found;
    }
    if (statement.kind === 'Declaration') {
      scope.set(statement.name, statement);
    }
  }
  return undefined;
}

function dependencies(meta, part) {
  const needed = new Set();
  function add(tree) {
    walk(tree, (item) => {
      if (item.kind === 'Call' && !needed.has(item.callee)) {
        needed.add(item.callee);
        const fn = meta.functions.find((x) => x.name === item.callee);
        if (fn) {
          add(fn.body);
        }
      }
    });
  }
  add(part);
  return meta.functions.filter((fn) => fn === part || needed.has(fn.name));
}

const mutations = new Set([
  'map-set',
  'queue-enqueue',
  'queue-dequeue',
  'stack-push',
  'stack-pop',
]);

// These collection handles cannot be passed as machine parameters. Replay
// the demo's constructor and earlier mutations, without incidental prints.
function setup(meta, part, collections) {
  const statements = [];
  for (const statement of meta.main.statements) {
    let selected = false;
    walk(statement, (item) => {
      selected ||= item === part;
    });
    if (selected) {
      break;
    }
    if (collections.get(statement.name) === statement) {
      statements.push(statement);
    }
    const call = statement.expression ?? statement.value;
    if (
      call?.kind === 'CollectionCall' &&
      collections.has(call.arguments[0]?.name) &&
      mutations.has(call.operation)
    ) {
      statements.push(node('Evaluate', { expression: call }));
    }
  }
  return statements;
}

function procedure(meta, kind, part) {
  const names = usedNames(part);
  const parameters = [];
  const collections = new Map();
  for (const [name, binding] of environment(meta, part)) {
    if (!names.has(name)) {
      continue;
    }
    if (['map', 'queue', 'stack'].includes(binding.type)) {
      collections.set(name, binding);
    } else {
      parameters.push({ name, type: binding.type });
    }
  }
  const statements = collections.size ? setup(meta, part, collections) : [];
  const selected =
    kind === 'Expression' ? node('Evaluate', { expression: part }) : part;
  statements.push(selected);
  let returnType = 'nothing';
  walk(selected, (item) => {
    if (item.kind === 'Return' && item.value) {
      returnType = item.value.type;
    }
  });
  // A selected branch may return early. Its enclosing function normally
  // provides the other result. Make that result another explicit input.
  if (selected.kind !== 'Return' && returnType !== 'nothing') {
    let name = 'fallthrough';
    while (names.has(name)) {
      name += 'Value';
    }
    parameters.push({ name, type: returnType });
    statements.push(
      node('Return', { value: node('Name', { name, type: returnType }) })
    );
  }
  let name = 'selection';
  while (meta.functions.some((fn) => fn.name === name) || names.has(name)) {
    name += 'Part';
  }
  return node('Function', {
    name,
    parameters,
    body: block(statements),
    comments: [],
    returnType,
  });
}

export function scopedPart(meta, kind, part) {
  const selected = kind === 'Function' ? part : procedure(meta, kind, part);
  const functions = dependencies(meta, selected);
  if (kind !== 'Function') {
    functions.push(selected);
  }
  return node('Program', {
    comments: [],
    imports: [],
    functions,
    main: block([]),
  });
}
