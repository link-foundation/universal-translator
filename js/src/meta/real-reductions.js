// A closed sum or sum of squares. Match the entire computation, including
// the call sites, so specialization cannot discard observable effects.
import { block, node, number, sameMeaning } from './tree.js';
import { closedMain, executable } from './sql-recurrence.js';

const real = (value) => ({ ...number(value), type: 'real' });
const variable = (name, type = 'real') => node('Name', { name, type });
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right, type: 'real' });
const arrayType = 'array<real>';
const callee = 'reduce-vector';

function definition(squared, name, vector, sum, item) {
  const x = variable(item);
  const term = squared ? binary('multiply', x, x) : x;
  return node('Function', {
    name,
    parameters: [{ name: vector, type: arrayType }],
    returnType: 'real',
    comments: [],
    blankAfter: true,
    body: block([
      node('Declaration', {
        name: sum,
        type: 'real',
        value: real(0),
        mutable: true,
      }),
      node('ForEach', {
        variable: item,
        type: 'real',
        array: variable(vector, arrayType),
        body: block([
          node('Assignment', {
            name: sum,
            operator: '=',
            value: binary('add', variable(sum), term),
          }),
        ]),
      }),
      node('Return', { value: variable(sum) }),
    ]),
  });
}

function operation(fn) {
  const [param] = fn?.parameters ?? [];
  const [init, loop] = executable(fn?.body?.statements) ?? [];
  const names = [param?.name, init?.name, loop?.variable];
  if (
    param?.type !== arrayType ||
    fn.returnType !== 'real' ||
    !names.every(Boolean) ||
    new Set(names).size !== 3
  ) {
    return undefined;
  }
  return [false, true].find((squared) =>
    sameMeaning(fn, definition(squared, fn.name, ...names))
  );
}

// With 4096 elements, |x| <= 1024 and x a multiple of 2^-10, every
// partial sum times 2^20 is an integer of magnitude at most 2^52.
export function validVectors(rows) {
  let left = 4096;
  return (
    rows.length > 0 &&
    rows.length <= 256 &&
    rows.every((row) => {
      left -= row.length;
      return (
        left >= 0 &&
        row.every(
          (x) =>
            Math.abs(x) <= 1024 &&
            Number.isInteger(x * 1024) &&
            !Object.is(x, -0)
        )
      );
    })
  );
}

function literal(expr) {
  if (
    expr?.kind === 'ArrayLiteral' &&
    expr.elements.length <= 4096 &&
    expr.elements.every((item) => item.kind === 'Number')
  ) {
    return expr.elements.map((item) => item.value);
  }
  if (
    expr?.kind === 'NewArray' &&
    expr.length?.kind === 'Number' &&
    expr.fill?.kind === 'Number'
  ) {
    const n = expr.length.value;
    if (Number.isInteger(n) && n >= 0 && n <= 4096) {
      return Array(n).fill(expr.fill.value);
    }
  }
  return undefined;
}

function printed(statement, fn, arrays) {
  const call = statement.value;
  if (
    statement.kind !== 'Print' ||
    !statement.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== 1
  ) {
    return undefined;
  }
  const [arg] = call.arguments;
  return arg.kind === 'Name' && !arg.parts
    ? arrays.get(arg.name)
    : literal(arg);
}

function vectorDeclaration(statement, arrays) {
  return (
    statement.kind === 'Declaration' &&
    statement.type === arrayType &&
    !arrays.has(statement.name)
  );
}

export function planReduction(program) {
  if (program.functions?.length !== 1) {
    return undefined;
  }
  const [fn] = program.functions;
  const squared = operation(fn);
  const body = executable(closedMain(program));
  if (squared === undefined || !body?.length || body.length > 512) {
    return undefined;
  }
  const arrays = new Map();
  const rows = [];
  let budget = 4096;
  let outputs = 4096;
  for (const statement of body) {
    if (vectorDeclaration(statement, arrays)) {
      const row = literal(statement.value);
      if (!row || (budget -= row.length) < 0) {
        return undefined;
      }
      arrays.set(statement.name, row);
    } else {
      const row = printed(statement, fn, arrays);
      if (!row || (outputs -= row.length) < 0) {
        return undefined;
      }
      rows.push(row);
    }
  }
  return validVectors(rows) ? { squared, rows } : undefined;
}

export function liftReduction({ squared, rows }) {
  const declarations = [];
  const outputs = [];
  for (const [index, row] of rows.entries()) {
    const name = `vector${index}`;
    const value = row.length
      ? node('ArrayLiteral', { elements: row.map(real), type: arrayType })
      : node('NewArray', {
          length: { ...number(0), type: 'integer' },
          fill: real(0),
          type: arrayType,
        });
    declarations.push(
      node('Declaration', { name, type: arrayType, value, mutable: false })
    );
    outputs.push(
      node('Print', {
        newline: true,
        value: node('Call', {
          callee,
          arguments: [variable(name, arrayType)],
          type: 'real',
        }),
      })
    );
  }
  return node('Program', {
    comments: [],
    imports: [],
    functions: [definition(squared, callee, 'vector', 'total', 'coordinate')],
    main: block([...declarations, ...outputs]),
  });
}

export function normalizeReduction(program, target) {
  const plan = ['bash', 'sql'].includes(target) && planReduction(program);
  return plan ? liftReduction(plan) : program;
}
