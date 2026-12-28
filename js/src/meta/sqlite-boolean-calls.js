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
    return;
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
