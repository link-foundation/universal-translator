// Fixed-point specialization for literals, a closed vector or pure real helpers.
// Keep arithmetic in the recursive query. Check that every intermediate
// is an exact multiple of 1/16 before using SQLite integer division.
import { node, number, name } from './tree.js';
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const exact = (value) => {
  if (
    !Number.isSafeInteger(value) ||
    Object.is(value, -0) ||
    Math.abs(value) > 1600000000
  ) {
    throw new RangeError('Inexact SQLite fixed point result');
  }
  return number(value);
};
function literal(expr) {
  if (expr?.kind !== 'Number' || typeof expr.value !== 'number') {
    throw new RangeError('Expected fixed point literal');
  }
  return exact(expr.value * 16);
}
const output = (left) =>
  node('Print', {
    value: binary('realDivide', left, { ...number(16), type: 'real' }),
    newline: true,
  });
function expression(expr, key, arg, depth = 0) {
  if (!expr || depth > 16) {
    throw new RangeError('Fixed point expression too deep');
  }
  if (expr.kind === 'Name' && expr.name === key) {
    return { value: arg.value, term: arg };
  }
  if (expr.kind !== 'Binary' || expr.right.kind !== 'Number') {
    throw new RangeError('Expected fixed point operation');
  }
  const { value, term } = expression(expr.left, key, arg, depth + 1);
  const op = expr.operator;
  const right = ['multiply', 'realDivide'].includes(op)
    ? exact(expr.right.value)
    : literal(expr.right);
  const n = right.value;
  const result = {
    add: value + n,
    subtract: value - n,
    multiply: value * n,
    realDivide: value / n,
  }[op];
  return {
    value: exact(result).value,
    term: binary(op === 'realDivide' ? 'divide' : op, term, right),
  };
}
function scalar(item, functions) {
  const call = item.value;
  if (item.kind !== 'Print' || !item.newline) {
    return;
  }
  if (!functions.size) {
    // SQLite prints a trailing .0 for integral REAL values.
    if (call?.type === 'real' && !Number.isInteger(call.value)) {
      return literal(call);
    }
    return;
  }
  if (call.kind !== 'Call' || call.arguments.length !== 1) {
    return;
  }
  const fn = functions.get(call.callee);
  if (
    !fn ||
    fn.returnType !== 'real' ||
    fn.parameters.length !== 1 ||
    fn.parameters[0].type !== 'real' ||
    fn.body.statements.length !== 1 ||
    fn.body.statements[0].kind !== 'Return'
  ) {
    return;
  }
  const { term } = expression(
    fn.body.statements[0].value,
    fn.parameters[0].name,
    literal(call.arguments[0])
  );
  return term;
}
function helper(item, functions, index) {
  const term = scalar(item, functions);
  if (!term) {
    return;
  }
  const key = `utreal${index}`;
  return [
    node('Declaration', {
      name: key,
      value: term,
      type: 'integer',
      mutable: true,
    }),
    output(name(key)),
  ];
}
const canScale = (first) =>
  first?.kind === 'Declaration' &&
  first.type === 'array<real>' &&
  first.value.kind === 'ArrayLiteral';
const constantIndex = (v) =>
  v.kind === 'Number' && v.type !== 'real' && Number.isSafeInteger(v.value);
function vector(items) {
  const refers = (v, key) => v.kind === 'Name' && v.name === key;
  const [first, ...rest] = items;
  if (!canScale(first)) {
    return;
  }
  const key = first.name;
  const elements = first.value.elements.map(literal);
  const statements = [
    node('Declaration', {
      name: key,
      type: 'array',
      value: node('ArrayLiteral', { elements }),
      mutable: false,
      ...(rest.some((i) => i.kind === 'IndexAssignment')
        ? { elementsAssigned: true }
        : {}),
    }),
  ];
  const access = (value) =>
    value.kind === 'Index' &&
    refers(value.array, key) &&
    constantIndex(value.index);
  for (const item of rest) {
    const v = item.value;
    if (
      item.kind === 'IndexAssignment' &&
      item.name === key &&
      constantIndex(item.index) &&
      v.kind === 'Binary' &&
      ['add', 'subtract'].includes(v.operator) &&
      access(v.left)
    ) {
      statements.push(
        node('IndexAssignment', {
          name: key,
          index: item.index,
          value: binary(v.operator, v.left, literal(v.right)),
        })
      );
    } else if (item.kind !== 'Print' || !item.newline) {
      return;
    } else if (access(v)) {
      statements.push(output(v));
    } else if (v.kind === 'Length' && refers(v.array, key)) {
      statements.push(item);
    } else {
      return;
    }
  }
  return statements;
}
function closed(program) {
  const { main } = program;
  if (
    !main?.statements ||
    main.parameters?.length ||
    program.mainParameters?.length ||
    program.definitions?.length ||
    program.imports?.length ||
    main.statements.length > 128
  ) {
    return;
  }
  return true;
}
export function fixedPoint(program) {
  if (!closed(program)) {
    return;
  }
  const { main, functions = [] } = program;
  const items = main.statements.filter(
    (v) => !['Comment', 'Blank'].includes(v.kind)
  );
  try {
    const table = new Map(functions.map((fn) => [fn.name, fn]));
    if (table.size !== functions.length) {
      return;
    }
    const statements =
      table.size || !canScale(items[0])
        ? items.flatMap((item, i) => helper(item, table, i))
        : vector(items);
    if (statements?.length && statements.every(Boolean)) {
      return { ...program, functions: [], main: { ...main, statements } };
    }
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
  }
}
