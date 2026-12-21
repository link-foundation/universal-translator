// SQLite VALUES rows have no guaranteed order. Keep an explicit position
// column even for duplicates and preserve the predicate as a CASE expression.
import { asciiLowercase } from './names.js';
import { sqliteWritesUnescaped } from './sql-values.js';
import { evaluateGuard, flowGuard } from './sqlite-flow.js';
import {
  closedMain,
  evaluateInteger,
  integerCallInputs,
} from './sql-recurrence.js';
import { block, name, node, number, text } from './tree.js';

const item = 'sqlite-value';
const list = 'sqlite-values';

const fail = () => {
  throw new RangeError('Unsupported ordered SQLite input');
};

function line(value) {
  if (
    value?.kind !== 'Text' ||
    !sqliteWritesUnescaped(value.value) ||
    /[\uD800-\uDFFF]/u.test(value.value)
  ) {
    fail();
  }
  return value.value;
}

function checked(values, selection, key, sql) {
  if (
    !values.length ||
    values.length > 4096 ||
    !values.every((n) => Number.isSafeInteger(n) && !Object.is(n, -0))
  ) {
    fail();
  }
  if (!selection) {
    return { values };
  }
  const yes = line(selection.then);
  const no = line(selection.otherwise);
  if (Math.max(yes.length, no.length) * values.length > 8_000_000) {
    fail();
  }
  const guard = flowGuard(selection.test, new Map([[key, item]]), fail, sql);
  const state = new Map();
  for (const n of values) {
    state.set(item, n);
    evaluateGuard(guard, (expr) => evaluateInteger(expr, state, fail));
  }
  return { values, guard, yes, no };
}

function calls(program) {
  const inputs = integerCallInputs(program, fail, 'text');
  if (inputs?.function_.parameters.length !== 1) {
    return undefined;
  }
  const { function_: fn, rows } = inputs;
  const [branch, fallback, extra] = fn.body.statements;
  const body = branch?.then?.statements;
  if (
    extra ||
    branch?.kind !== 'If' ||
    branch.otherwise ||
    body?.length !== 1 ||
    body[0].kind !== 'Return' ||
    fallback?.kind !== 'Return'
  ) {
    return undefined;
  }
  return checked(
    rows.map((row) => row.arguments[0]),
    {
      test: branch.condition,
      then: body[0].value,
      otherwise: fallback.value,
    },
    fn.parameters[0].name,
    false
  );
}

function output(statement) {
  if (statement?.kind !== 'Print' || statement.newline !== true) {
    fail();
  }
  return statement.value;
}

function selectionOf(body, variable) {
  if (body?.length !== 1) {
    fail();
  }
  const [statement] = body;
  if (
    statement.kind === 'If' &&
    statement.then?.statements?.length === 1 &&
    statement.otherwise?.statements?.length === 1
  ) {
    return {
      test: statement.condition,
      then: output(statement.then.statements[0]),
      otherwise: output(statement.otherwise.statements[0]),
    };
  }
  const value = output(statement);
  if (value?.kind !== 'Name' || value.parts || value.name !== variable) {
    fail();
  }
  return undefined;
}

function array(program) {
  const statements = closedMain(program);
  if (statements?.length !== 2) {
    return undefined;
  }
  const [init, loop] = statements;
  if (
    init.kind !== 'Declaration' ||
    init.type !== 'array' ||
    init.value?.kind !== 'ArrayLiteral' ||
    loop.kind !== 'ForEach' ||
    loop.array?.kind !== 'Name' ||
    loop.array.parts ||
    loop.array.name !== init.name
  ) {
    return undefined;
  }
  const values = init.value.elements.map((n) =>
    n.kind === 'Number' && n.type !== 'real' ? n.value : fail()
  );
  return checked(
    values,
    selectionOf(loop.body.statements, loop.variable),
    loop.variable,
    false
  );
}

export function planIntegerList(program) {
  try {
    return program.functions?.length ? calls(program) : array(program);
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return undefined;
  }
}

export function readIntegerList(values, expr, invalid) {
  const direct =
    expr.kind === 'Name' &&
    !expr.parts &&
    asciiLowercase(expr.name) === 'ut_value';
  if (!direct && expr.kind !== 'Choice') {
    return invalid('expected a value column or conditional text');
  }
  try {
    return liftIntegerList(
      checked(values, direct ? undefined : expr, 'ut_value', true)
    );
  } catch (error) {
    if (!(error instanceof RangeError)) {
      throw error;
    }
    return invalid('expected bounded ordered integer output');
  }
}

export function liftIntegerList({ values, guard, yes, no }) {
  const print = (value) => node('Print', { value, newline: true });
  const result = guard
    ? node('If', {
        condition: guard,
        then: block([print(text(yes))]),
        otherwise: block([print(text(no))]),
      })
    : print(name(item));
  return [
    node('Declaration', {
      name: list,
      type: 'array',
      mutable: false,
      value: node('ArrayLiteral', { elements: values.map((n) => number(n)) }),
    }),
    node('ForEach', {
      variable: item,
      array: name(list),
      body: block([result]),
    }),
  ];
}
