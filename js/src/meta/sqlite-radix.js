// Expand integer formatting after closed calls have become ordinary rows.
// The integer planner checks every value and subscript on the actual path.
import radix from '../../../data/runtime/integer-radix.json' with { type: 'json' };
import { flowLimit } from './sqlite-flow.js';
import { block, name, node, number, rewrite, text, walk } from './tree.js';

const bin = (operator, left, right) =>
  node('Binary', { operator, left, right });
const declare = (key, type, value) =>
  node('Declaration', { name: key, type, value, mutable: true });
const set = (key, value) =>
  node('Assignment', { name: key, operator: '=', value });
const branch = (condition, ...statements) =>
  node('If', { condition, then: block(statements) });
const join = (...parts) => node('Interpolation', { parts, type: 'text' });

function format(item, digits, fresh) {
  const [input, base] = item.value.arguments;
  const n = fresh();
  const result = fresh();
  const negative = bin('less', input, number(0));
  const valid = bin(
    'and',
    bin('greaterOrEqual', base, number(2)),
    bin('lessOrEqual', base, number(36))
  );
  const digit = node('Index', {
    array: name(digits),
    index: bin('remainder', name(n), base),
  });
  return [
    declare(result, 'text', text('')),
    declare(n, 'integer', input),
    branch(
      valid,
      branch(negative, set(n, bin('subtract', number(0), input))),
      branch(bin('equal', name(n), number(0)), set(result, text('0'))),
      node('While', {
        condition: bin('greater', name(n), number(0)),
        body: block([
          set(result, join(digit, name(result))),
          set(n, bin('divide', name(n), base)),
        ]),
      }),
      branch(negative, set(result, join(text('-'), name(result))))
    ),
    { ...item, value: join(name(result)) },
  ];
}

export function lowerRadix(program) {
  if (program.functions?.length || !program.main?.statements) {
    return program;
  }
  const used = new Set();
  let count = 0;
  function candidate(item) {
    return (
      ['Declaration', 'Assignment', 'Print'].includes(item.kind) &&
      item.value?.kind === 'FormatIntegerRadix' &&
      item.value.arguments.length === 2 &&
      item.value.arguments.every((arg) => ['Number', 'Name'].includes(arg.kind))
    );
  }
  walk(program.main, (item) => {
    if (candidate(item)) {
      count++;
    }
    used.add(item.name);
    used.add(item.variable);
  });
  // Each site emits at least 12 steps in the 128-step planner.
  if (!count || count * 12 > flowLimit) {
    return program;
  }
  let id = 0;
  function fresh() {
    while (used.has(`utradix${id}`)) {
      id++;
    }
    return `utradix${id++}`;
  }
  const digits = fresh();
  const main = rewrite(program.main, (item) => {
    if (item.statements) {
      item.statements = item.statements.flatMap((row) =>
        candidate(row) ? format(row, digits, fresh) : [row]
      );
    }
    return item;
  });
  const elements = [...'0123456789abcdefghijklmnopqrstuvwxyz'].map(text);
  main.statements.unshift(
    declare(digits, 'array<text>', node('ArrayLiteral', { elements }))
  );
  return { ...program, main };
}

// Replace only a pure forwarding body, keeping the call target for
// validation by the same closed-input checker as other text procedures.
export function expandRadixParser(fn) {
  const rows = fn.body.statements;
  const { parameters } = fn;
  if (
    parameters.length !== 2 ||
    fn.returnType !== 'integer' ||
    parameters[0].type !== 'text' ||
    parameters[1].type !== 'integer' ||
    parameters[0].name === parameters[1].name ||
    !forwardsResult(rows)
  ) {
    return fn;
  }
  const value = rows[0].value;
  if (
    value?.kind !== 'ParseIntegerRadix' ||
    value.arguments.length !== 2 ||
    !value.arguments.every(
      (arg, i) => arg.kind === 'Name' && arg.name === parameters[i].name
    )
  ) {
    return fn;
  }
  return { ...radix.ParseIntegerRadix, name: fn.name };
}

function forwardsResult(rows) {
  if (rows.length === 1) {
    return rows[0].kind === 'Return';
  }
  return (
    rows.length === 2 &&
    rows[0].kind === 'Declaration' &&
    rows[1].kind === 'Return' &&
    rows[1].value?.kind === 'Name' &&
    rows[1].value.name === rows[0].name
  );
}
