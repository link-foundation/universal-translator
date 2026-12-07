// A closed linear recursive CTE starts with constant rows and updates each
// row independently until its guard is false. Lift the actual loop and its
// simultaneous updates. Bounded evaluation proves numeric safety only.
import { block, name, node, number } from '../meta/tree.js';
import { asciiLowercase, SyntaxError } from './lexer.js';

const arithmetic = new Map([
  ['add', (left, right) => left + right],
  ['subtract', (left, right) => left - right],
  ['multiply', (left, right) => left * right],
  ['remainder', (left, right) => left % right],
]);
const comparisons = new Map([
  ['equal', [(left, right) => left === right, 'notEqual']],
  ['notEqual', [(left, right) => left !== right, 'equal']],
  ['less', [(left, right) => left < right, 'greaterOrEqual']],
  ['lessOrEqual', [(left, right) => left <= right, 'greater']],
  ['greater', [(left, right) => left > right, 'lessOrEqual']],
  ['greaterOrEqual', [(left, right) => left >= right, 'less']],
]);
const transitionLimit = 20000;

const identifier = (parser) => asciiLowercase(parser.expectName());
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });

function skipNewlines(parser) {
  while (parser.peek().type === 'newline') {
    parser.next();
  }
}

function list(parser, item) {
  const items = [item(parser)];
  while (parser.accept(',')) {
    items.push(item(parser));
  }
  return items;
}

function cte(parser, fail) {
  skipNewlines(parser);
  const table = identifier(parser);
  parser.expect('(');
  const columns = list(parser, identifier);
  parser.expect(')');
  parser.expect('as');
  parser.expect('(');
  if (columns.length < 2 || new Set(columns).size !== columns.length) {
    fail('expected a row key and distinct state columns');
  }
  return { table, columns };
}

function seedRows(parser, seed, fail) {
  parser.expect('values');
  const keySet = new Set();
  const rows = list(parser, () => {
    parser.expect('(');
    const values = list(parser, (p) => p.expression());
    parser.expect(')');
    if (
      values.length !== seed.columns.length ||
      values.some(
        (value) =>
          value.kind !== 'Number' ||
          value.type === 'real' ||
          !Number.isSafeInteger(value.value)
      )
    ) {
      fail('expected safe integer literals for every seed column');
    }
    const [key, ...row] = values.map(({ value }) => value || 0);
    if (keySet.has(key)) {
      fail('expected a distinct seed key for every row');
    }
    keySet.add(key);
    return { key, row };
  });
  parser.expect(')');
  return rows.sort((left, right) => left.key - right.key);
}

function integerExpression(expression, columns, fail) {
  if (
    expression.kind === 'Number' &&
    expression.type !== 'real' &&
    Number.isSafeInteger(expression.value)
  ) {
    return number(expression.value || 0);
  }
  if (expression.kind === 'Name' && !expression.parts) {
    const binding = columns.get(asciiLowercase(expression.name));
    if (binding) {
      return name(binding);
    }
  }
  const sub = (operand) => integerExpression(operand, columns, fail);
  if (expression.kind === 'SqlBinary' && arithmetic.has(expression.operator)) {
    return binary(
      expression.operator,
      sub(expression.left),
      sub(expression.right)
    );
  }
  if (expression.kind === 'SqlUnary' && expression.operator === 'negate') {
    return node('Unary', {
      operator: 'negate',
      operand: sub(expression.operand),
    });
  }
  if (
    expression.kind === 'Call' &&
    asciiLowercase(expression.callee) === 'abs' &&
    expression.arguments.length === 1
  ) {
    return node('AbsoluteValue', { arguments: [sub(expression.arguments[0])] });
  }
  return fail('expected portable integer arithmetic over the recursion state');
}

function condition(expression, columns, fail) {
  if (
    expression.kind !== 'SqlBinary' ||
    !comparisons.has(expression.operator)
  ) {
    fail('expected an integer comparison for the recursion guard');
  }
  return binary(
    expression.operator,
    integerExpression(expression.left, columns, fail),
    integerExpression(expression.right, columns, fail)
  );
}

function recursion(parser, seed, state, fail) {
  if (
    state.table === seed.table ||
    state.columns.length !== seed.columns.length
  ) {
    fail('expected a separate recursive table with the seed arity');
  }
  parser.expect('select');
  const initial = list(parser, identifier);
  parser.expect('from');
  if (
    identifier(parser) !== seed.table ||
    initial.length !== seed.columns.length ||
    initial.some((column, index) => column !== seed.columns[index])
  ) {
    fail('expected the recursive seed to project every seed column in order');
  }
  parser.expect('union');
  parser.expect('all');
  parser.expect('select');
  if (identifier(parser) !== state.columns[0]) {
    fail('expected the recursive term to preserve the row key');
  }
  parser.expect(',');
  const next = list(parser, (p) => p.expression());
  parser.expect('from');
  if (
    identifier(parser) !== state.table ||
    next.length + 1 !== state.columns.length
  ) {
    fail('expected one update per state column from the recursive table');
  }
  parser.expect('where');
  const guard = parser.expression();
  parser.expect(')');
  return { next, guard };
}

function terminalRow(parser, state, fail) {
  skipNewlines(parser);
  parser.expect('select');
  const result = parser.expression();
  parser.expect('from');
  if (identifier(parser) !== state.table) {
    fail('expected the final selection to read the recursive table');
  }
  parser.expect('where');
  const stop = parser.expression();
  parser.expect('order');
  parser.expect('by');
  if (identifier(parser) !== state.columns[0]) {
    fail('expected terminal rows ordered by the seed key');
  }
  parser.accept('asc');
  parser.endStatement();
  return { result, stop };
}

function evaluateInteger(expression, values, fail) {
  let result;
  const evaluate = (operand) => evaluateInteger(operand, values, fail);
  switch (expression.kind) {
    case 'Number':
      result = expression.value;
      break;
    case 'Name':
      result = values.get(expression.name);
      break;
    case 'Unary':
      result = -evaluate(expression.operand);
      break;
    case 'AbsoluteValue':
      result = Math.abs(evaluate(expression.arguments[0]));
      break;
    default:
      result = arithmetic.get(expression.operator)(
        evaluate(expression.left),
        evaluate(expression.right)
      );
  }
  if (!Number.isSafeInteger(result)) {
    return fail(
      'integer overflow or zero remainder divisor in recursive query'
    );
  }
  return result;
}

function validateTransitions(rows, bindings, guard, next, result, fail) {
  let remaining = transitionLimit;
  const [test] = comparisons.get(guard.operator);
  for (const { row } of rows) {
    let values = new Map(
      bindings.map((binding, index) => [binding, row[index]])
    );
    const evaluate = (expression) => evaluateInteger(expression, values, fail);
    while (test(evaluate(guard.left), evaluate(guard.right))) {
      remaining -= 1;
      if (remaining < 0) {
        fail(
          'could not prove termination within the recursive query analysis budget'
        );
      }
      const evaluated = next.map(evaluate);
      values = new Map(
        bindings.map((binding, index) => [binding, evaluated[index]])
      );
    }
    evaluate(result);
  }
}

function liftRecursion(rows, bindings, guard, next, result) {
  const callee = 'sqliteRecurrence';
  const temporary = (index) => `sqliteNext${index + 1}`;
  const declarations = next.map((value, index) =>
    node('Declaration', { name: temporary(index), value, type: 'integer' })
  );
  const assignments = bindings.map((binding, index) =>
    node('Assignment', {
      name: binding,
      operator: '=',
      value: name(temporary(index)),
    })
  );
  const loop = node('While', {
    condition: guard,
    body: block([...declarations, ...assignments]),
  });
  // SQLite outputs positive zero for integer results, including a signed
  // remainder with zero magnitude. The supported operations ignore its sign.
  const value = binary('add', result, number(0));
  const function_ = node('Function', {
    name: callee,
    parameters: bindings.map((binding) => ({ name: binding, type: 'integer' })),
    returnType: 'integer',
    body: block([loop, node('Return', { value })]),
  });
  const prints = rows.map(({ row }) =>
    node('Print', {
      value: node('Call', { callee, arguments: row.map(number) }),
      newline: true,
    })
  );
  return node('Statements', { statements: [function_, ...prints] });
}

export function readSqliteRecurrence(parser) {
  const { line } = parser.expect('with');
  const fail = (message) => {
    throw new SyntaxError(
      `Unsupported recursive SQLite query: ${message}`,
      line
    );
  };
  parser.expect('recursive');
  const seed = cte(parser, fail);
  const rows = seedRows(parser, seed, fail);
  parser.expect(',');
  const state = cte(parser, fail);
  const recursive = recursion(parser, seed, state, fail);
  const terminal = terminalRow(parser, state, fail);
  const entries = state.columns
    .slice(1)
    .map((column, index) => [column, `sqliteState${index + 1}`]);
  const columns = new Map(entries);
  const bindings = entries.map(([, binding]) => binding);
  const next = recursive.next.map((item) =>
    integerExpression(item, columns, fail)
  );
  const guard = condition(recursive.guard, columns, fail);
  const stop = condition(terminal.stop, columns, fail);
  const [, inverse] = comparisons.get(guard.operator);
  if (
    JSON.stringify(stop) !== JSON.stringify({ ...guard, operator: inverse })
  ) {
    fail(
      'expected the final selection to be the complement of the recursive guard'
    );
  }
  const result = integerExpression(terminal.result, columns, fail);
  validateTransitions(rows, bindings, guard, next, result, fail);
  return liftRecursion(rows, bindings, guard, next, result);
}
