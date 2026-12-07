// Read and write the SQL syntax of closed recursive SQLite queries.
import { asciiLowercase } from '../meta/names.js';
import {
  branchLimit,
  choice,
  condition,
  integerExpression,
  liftRecursion,
  operatorComplement,
  sqlBinding,
  stateBinding,
  validateTransitions,
} from '../meta/sql-recurrence.js';
import { SyntaxError } from './lexer.js';

const identifier = (parser) => asciiLowercase(parser.expectName());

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

function updateExpression(parser, fail, remaining = branchLimit) {
  if (!parser.accept('case')) {
    return parser.expression();
  }
  if (remaining === 0) {
    return fail('too many nested SQLite CASE updates');
  }
  const branches = [];
  do {
    parser.expect('when');
    const test = parser.expression();
    parser.expect('then');
    const then = updateExpression(parser, fail, remaining - 1);
    branches.push({ test, then });
    if (branches.length > branchLimit) {
      return fail('too many SQLite CASE branches in one update');
    }
  } while (parser.is('when'));
  parser.expect('else');
  const otherwise = updateExpression(parser, fail, remaining - 1);
  parser.expect('end');
  return branches.reduceRight(
    (fallback, { test, then }) => choice(test, then, fallback),
    otherwise
  );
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
    fail('expected the recursive term to carry the row key');
  }
  const ordered = parser.accept('+');
  if (ordered) {
    const increment = parser.expression();
    if (
      state.columns.length !== 2 ||
      increment.kind !== 'Number' ||
      increment.type === 'real' ||
      increment.value !== 1
    ) {
      fail('expected a scalar state and a row key increment of one');
    }
  }
  parser.expect(',');
  const next = list(parser, (p) =>
    ordered ? p.expression() : updateExpression(p, fail)
  );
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
  return { next, guard, ordered };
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
    .map((column, index) => [column, stateBinding(index)]);
  const columns = new Map(entries);
  const bindings = entries.map(([, binding]) => binding);
  const { ordered } = recursive;
  if (ordered && (rows.length !== 1 || rows[0].key !== 0)) {
    fail('expected one ordered seed with row key zero');
  }
  const next = recursive.next.map((item) =>
    integerExpression(item, columns, fail)
  );
  const guard = condition(recursive.guard, columns, fail);
  const stop = condition(terminal.stop, columns, fail);
  const selection = ordered
    ? guard
    : { ...guard, operator: operatorComplement(guard.operator) };
  if (JSON.stringify(stop) !== JSON.stringify(selection)) {
    fail(
      ordered
        ? 'expected the ordered selection to match the recursive guard'
        : 'expected the final selection to be the complement of the recursive guard'
    );
  }
  const result = integerExpression(terminal.result, columns, fail);
  const plan = { rows, bindings, guard, next, result, ordered };
  validateTransitions(plan, fail, ordered);
  return liftRecursion(plan);
}

const spellings = new Map([
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
  ['divide', '/'],
  ['remainder', '%'],
  ['equal', '='],
  ['notEqual', '<>'],
  ['less', '<'],
  ['lessOrEqual', '<='],
  ['greater', '>'],
  ['greaterOrEqual', '>='],
]);

function writeChoice(value) {
  const cases = [];
  let branch = value;
  while (branch.kind === 'Choice' && cases.length < branchLimit) {
    cases.push(
      `WHEN ${writeValue(branch.test)} THEN ${writeValue(branch.then)}`
    );
    branch = branch.otherwise;
  }
  return `CASE ${cases.join(' ')} ELSE ${writeValue(branch)} END`;
}

function writeValue(expression) {
  switch (expression.kind) {
    case 'Number':
      return String(expression.value);
    case 'Name':
      return sqlBinding(expression.name);
    case 'Unary':
      return `(-(${writeValue(expression.operand)}))`;
    case 'AbsoluteValue':
      return `abs(${writeValue(expression.arguments[0])})`;
    case 'Choice':
      return writeChoice(expression);
    default:
      return `(${writeValue(expression.left)} ${spellings.get(expression.operator)} ${writeValue(expression.right)})`;
  }
}

export function writeSqliteRecurrence({
  rows,
  bindings,
  guard,
  next,
  result,
  ordered,
}) {
  const columns = ['ut_key', ...bindings.map(sqlBinding)].join(', ');
  const values = rows.map(({ key, row }) => `(${[key, ...row].join(', ')})`);
  const selection = ordered
    ? guard
    : { ...guard, operator: operatorComplement(guard.operator) };
  const keyUpdate = ordered ? 'ut_key + 1' : 'ut_key';
  return [
    'WITH RECURSIVE',
    `  ut_seed(${columns}) AS (VALUES ${values.join(', ')}),`,
    `  ut_step(${columns}) AS (`,
    `    SELECT ${columns} FROM ut_seed`,
    '    UNION ALL',
    `    SELECT ${keyUpdate}, ${next.map(writeValue).join(', ')}`,
    `    FROM ut_step WHERE ${writeValue(guard)}`,
    '  )',
    `SELECT ${writeValue(result)} FROM ut_step WHERE ${writeValue(selection)} ORDER BY ut_key;`,
  ].join('\n');
}
