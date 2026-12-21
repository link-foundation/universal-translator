// Fixed Ada arrays still cross subprogram and file boundaries. Only a local
// that owns its elements can use growable storage between these boundaries.
import { node, rewrite } from '../meta/tree.js';

export const vectors = [
  ['array', 'Ut_Integers', 'Long_Long_Integer', 'Integer_Array'],
  ['array<real>', 'Ut_Reals', 'Long_Float', 'Real_Array'],
  ['array<text>', 'Ut_Texts', 'Unbounded_String', 'Text_Array'],
];

export const instance = (type) => vectors.find(([kind]) => kind === type)[1];

function call(owner, method, args, type) {
  return node('Call', {
    library: 'standard',
    callee: `${owner}.${method}`,
    arguments: args,
    ...(type ? { type } : {}),
  });
}

function writeAccess(n) {
  const view = n.array;
  if (!view?.vectorView) {
    return n;
  }
  const [array] = view.arguments;
  const owner = instance(array.type);
  if (n.kind === 'ArrayAppend') {
    return node('Evaluate', {
      expression: call(owner, 'Push', [array, n.value]),
    });
  }
  if (n.kind === 'Length') {
    return call(owner, 'Count', [array], 'integer');
  }
  if (n.kind === 'Index') {
    return call(owner, 'Get', [array, n.index], n.type);
  }
  return n;
}

export function writeVectors(body, locals) {
  return rewrite(body, (n) => {
    if (n.kind === 'Declaration' && locals.has(n.name)) {
      return { ...n, growing: true };
    }
    if (n.kind === 'Name' && locals.has(n.name)) {
      return {
        ...call(instance(n.type), 'Items', [n], n.type),
        vectorView: true,
      };
    }
    return writeAccess(n);
  });
}

function readAccess(n, owners) {
  const push = n.kind === 'Evaluate';
  const expr = push ? n.expression : n;
  if (expr?.kind !== 'Call') {
    return n;
  }
  const [array, index] = expr.arguments;
  const owner = array?.kind === 'Name' && owners.get(array.name);
  if (!owner) {
    return n;
  }
  const operation = (method, count) =>
    expr.callee === `${owner}.${method}` && expr.arguments.length === count;
  if (push) {
    return operation('Push', 2)
      ? node('ArrayAppend', { array, value: index })
      : n;
  }
  if (operation('Items', 1)) {
    return array;
  }
  if (operation('Count', 1)) {
    return node('Length', { array });
  }
  return operation('Get', 2) ? node('Index', { array, index }) : n;
}

// Limit recognition to the vector instances and variables declared in this
// block. The parser has checked the import, generic arguments and initializer.
export function readVectors(statements) {
  const owners = new Map();
  for (const statement of statements) {
    if (statement.growing) {
      owners.set(statement.name, instance(statement.type));
      delete statement.growing;
    }
  }
  return owners.size
    ? rewrite(statements, (n) => readAccess(n, owners))
    : statements;
}
