// Represent booleans by 0 and 1. Negation preserves that invariant, so
// the flow planner can check and execute the original branch at each call.
import { block, name, node, number, walk } from './tree.js';

function flag(expr, scope) {
  if (expr.kind === 'Boolean') {
    return number(Number(expr.value));
  }
  if (expr.kind === 'Name') {
    return scope.get(expr.name);
  }
  if (expr.kind === 'Unary' && expr.operator === 'not') {
    const right = flag(expr.operand, scope);
    return (
      right && node('Binary', { operator: 'subtract', left: number(1), right })
    );
  }
}

function printInteger(value) {
  if (
    value?.kind === 'Number' &&
    value.type === 'integer' &&
    Number.isSafeInteger(value.value) &&
    !Object.is(value.value, -0)
  ) {
    return node('Print', { value, newline: true });
  }
}

function outputs(items, scope) {
  const [first, ...tail] = items;
  if (first?.kind === 'Return' && !tail.length) {
    return printInteger(first.value);
  }
  if (
    first?.kind !== 'If' ||
    (first.otherwise && (tail.length || first.otherwise.kind !== 'Block'))
  ) {
    return;
  }
  const left = flag(first.condition, scope);
  const yes = outputs(first.then.statements, scope);
  const no = outputs(first.otherwise?.statements ?? tail, scope);
  if (left && yes && no) {
    return node('If', {
      condition: node('Binary', { operator: 'equal', left, right: number(1) }),
      then: block([yes]),
      otherwise: block([no]),
    });
  }
}

function printCall(item, fn, scope) {
  const call = item.value;
  if (
    item.kind !== 'Print' ||
    !item.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== fn.parameters.length
  ) {
    return;
  }
  const local = new Map();
  for (const [i, param] of fn.parameters.entries()) {
    const arg = flag(call.arguments[i], scope);
    if (!arg || local.has(param.name)) {
      return;
    }
    local.set(param.name, arg);
  }
  return outputs(fn.body.statements, local);
}

function booleanFunction(program) {
  const [fn] = program.functions;
  if (
    program.definitions?.length ||
    program.functions.length !== 1 ||
    fn.kind !== 'Function' ||
    fn.comments?.length ||
    fn.annotations?.length ||
    fn.returnType !== 'integer' ||
    !fn.parameters.length ||
    fn.parameters.some((p) => p.type !== 'boolean' || p.annotations?.length)
  ) {
    return;
  }
  return fn;
}

export function booleanCalls(program) {
  const fn = booleanFunction(program);
  if (!fn) {
    return booleanProcedures(program);
  }
  // Bound the amount of code copied at each call site.
  let size = 0;
  walk(fn.body, () => {
    size += 1;
  });
  if (size > 128 || program.main.statements.length > 128) {
    return;
  }
  const scope = new Map();
  const statements = [];
  let called = false;
  for (const item of program.main.statements) {
    if (
      item.kind === 'Declaration' &&
      !item.mutable &&
      item.type === 'boolean' &&
      !scope.has(item.name) &&
      item.name !== fn.name
    ) {
      const value = flag(item.value, scope);
      if (!value) {
        return;
      }
      const key = `utflag${scope.size}`;
      statements.push(
        node('Declaration', {
          name: key,
          type: 'integer',
          value,
          mutable: true,
        })
      );
      scope.set(item.name, name(key));
      continue;
    }
    const output = printCall(item, fn, scope);
    if (!output) {
      return;
    }
    statements.push(output);
    called = true;
  }
  if (called) {
    return { ...program, functions: [], main: { ...program.main, statements } };
  }
}

// A procedure's arguments are pure flags. A predicate may print before
// returning a flag, so keep its output inside the branch that calls it.
function bindCall(call, functions, scope, type) {
  const fn = functions.get(call.callee);
  if (
    call.kind !== 'Call' ||
    fn?.returnType !== type ||
    fn.parameters.length !== call.arguments.length
  ) {
    return;
  }
  const local = new Map();
  for (const [index, param] of fn.parameters.entries()) {
    const arg = flag(call.arguments[index], scope);
    if (!arg || local.has(param.name) || functions.has(param.name)) {
      return;
    }
    local.set(param.name, arg);
  }
  return { body: fn.body.statements, local };
}

const literalPrint = (item) =>
  item.kind === 'Print' &&
  item.newline &&
  (item.value.kind === 'Text' || Boolean(printInteger(item.value)));
const equals = (left, bit) =>
  node('Binary', { operator: 'equal', left, right: number(bit) });

function assignFlag(key, expr, functions, scope, depth = 0) {
  if (depth > 16) {
    return;
  }
  if (expr.kind === 'Binary' && ['and', 'or'].includes(expr.operator)) {
    const left = assignFlag(key, expr.left, functions, scope, depth + 1);
    const right = assignFlag(key, expr.right, functions, scope, depth + 1);
    if (left && right) {
      return [
        ...left,
        node('If', {
          condition: equals(name(key), Number(expr.operator === 'and')),
          then: block(right),
        }),
      ];
    }
    return;
  }
  const statements = [];
  let value = flag(expr, scope);
  if (expr.kind === 'Call') {
    const bound = bindCall(expr, functions, scope, 'boolean');
    if (
      bound?.body.at(-1)?.kind !== 'Return' ||
      !bound.body.slice(0, -1).every(literalPrint)
    ) {
      return;
    }
    statements.push(...bound.body.slice(0, -1));
    value = flag(bound.body.at(-1).value, bound.local);
  }
  if (value) {
    return [
      ...statements,
      node('Assignment', { name: key, operator: '=', value }),
    ];
  }
}

function booleanBranch(item, scope) {
  const left = flag(item.condition, scope);
  if (
    left &&
    item.then.statements.every(literalPrint) &&
    (!item.otherwise ||
      (item.otherwise.kind === 'Block' &&
        item.otherwise.statements.every(literalPrint)))
  ) {
    return { ...item, condition: equals(left, 1) };
  }
}

function procedureFunctions(program) {
  const functions = new Map(program.functions.map((fn) => [fn.name, fn]));
  if (
    !functions.size ||
    functions.size !== program.functions.length ||
    program.definitions?.length ||
    program.functions.some(
      (fn) =>
        fn.kind !== 'Function' ||
        fn.comments?.length ||
        fn.annotations?.length ||
        !['nothing', 'boolean'].includes(fn.returnType) ||
        fn.parameters.some((p) => p.type !== 'boolean' || p.annotations?.length)
    )
  ) {
    return;
  }
  let size = 0;
  walk(program, () => {
    size += 1;
  });
  if (size > 512 || !program.main.statements.length) {
    return;
  }
  return functions;
}

function flagBinding(item, local, functions) {
  return (
    item.kind === 'Declaration' &&
    item.type === 'boolean' &&
    !item.mutable &&
    !local.has(item.name) &&
    !functions.has(item.name)
  );
}

function booleanProcedures(program) {
  const functions = procedureFunctions(program);
  if (!functions) {
    return;
  }
  const statements = [];
  let count = 0;
  let budget = 1024;
  for (const action of program.main.statements) {
    if (action.kind !== 'Evaluate') {
      return;
    }
    const bound = bindCall(action.expression, functions, new Map(), 'nothing');
    if (!bound) {
      return;
    }
    for (const item of bound.body) {
      const start = statements.length;
      if (flagBinding(item, bound.local, functions)) {
        const key = `utflag${count++}`;
        const steps = assignFlag(key, item.value, functions, bound.local);
        if (!steps) {
          return;
        }
        statements.push(
          node('Declaration', {
            name: key,
            type: 'integer',
            mutable: true,
            value: number(0),
          }),
          ...steps
        );
        bound.local.set(item.name, name(key));
      } else if (item.kind === 'If') {
        const branch = booleanBranch(item, bound.local);
        if (!branch) {
          return;
        }
        statements.push(branch);
      } else {
        return;
      }
      walk(block(statements.slice(start)), () => {
        budget -= 1;
      });
      if (budget < 0) {
        return;
      }
    }
  }
  if (count) {
    return { ...program, functions: [], main: { ...program.main, statements } };
  }
}
