// Read and write the SQL syntax of closed recursive SQLite queries.
import { asciiLowercase } from '../meta/names.js';
import {
  boundedCountedOutput,
  boundedPeriodicOutput,
  branchLimit,
  choice,
  condition,
  integerExpression,
  liftProjection,
  liftPeriodicOutput,
  liftRecursion,
  operatorComplement,
  readProjection,
  sqlBinding,
  stateBinding,
  validateProjection,
  validateTransitions,
} from '../meta/sql-recurrence.js';
import { block, name, node, number, text } from '../meta/tree.js';
import { SyntaxError } from './lexer.js';
import {
  boundedRepetitions,
  liftRepetitions,
} from '../meta/text-repetition.js';
import { readIntegerList } from '../meta/sqlite-list.js';
import { readIntegerFlow } from './sqlite-flow.js';
import { readIndexedArray } from './sqlite-indexed-array.js';
import { readDrawLoop } from './sqlite-draw-loop.js';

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
  skipNewlines(parser);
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
    skipNewlines(parser);
    branches.push({ test, then });
    if (branches.length > branchLimit) {
      return fail('too many SQLite CASE branches in one update');
    }
  } while (parser.is('when'));
  parser.expect('else');
  const otherwise = updateExpression(parser, fail, remaining - 1);
  skipNewlines(parser);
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
  const names = list(parser, (p) => p.expectName());
  const columns = names.map(asciiLowercase);
  parser.expect(')');
  parser.expect('as');
  parser.expect('(');
  if (new Set(columns).size !== columns.length) {
    fail('expected a row key and distinct state columns');
  }
  return { table, columns, names };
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
      increment.kind !== 'Number' ||
      increment.type === 'real' ||
      increment.value !== 1
    ) {
      fail('expected a row key increment of one');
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
  skipNewlines(parser);
  parser.expect('from');
  if (identifier(parser) !== state.table) {
    fail('expected the final selection to read the recursive table');
  }
  skipNewlines(parser);
  parser.expect('where');
  const stop = parser.expression();
  skipNewlines(parser);
  parser.expect('order');
  parser.expect('by');
  if (identifier(parser) !== state.columns[0]) {
    fail('expected terminal rows ordered by the seed key');
  }
  parser.accept('asc');
  parser.endStatement();
  return { result, stop };
}

function expectColumn(parser, expected, fail) {
  if (identifier(parser) !== expected) {
    fail(`expected the relation reference "${expected}"`);
  }
}

function readIndex(parser, fail) {
  const { type, value } = parser.next();
  const index = Number(value);
  if (
    type !== 'number' ||
    !/^\d+$/u.test(value) ||
    !Number.isSafeInteger(index)
  ) {
    fail('expected a nonnegative safe integer index');
  }
  return index;
}

function expectIndex(parser, expected, fail) {
  if (readIndex(parser, fail) !== expected) {
    fail(`expected the index ${expected}`);
  }
}

function expectText(parser, fail) {
  const value = parser.expression();
  if (value.kind !== 'Text') {
    fail('expected literal SQLite text');
  }
  return value.value;
}

function nextIndex(parser, column, fail) {
  expectColumn(parser, column, fail);
  parser.expect('+');
  expectIndex(parser, 1, fail);
}

function rangeQuery(parser, seed, fail) {
  const [outside] = seed.columns;
  parser.expect('select');
  const start = readIndex(parser, fail);
  parser.expect('where');
  expectIndex(parser, start, fail);
  parser.expect('<');
  const end = readIndex(parser, fail);
  parser.expect('union');
  parser.expect('all');
  parser.expect('select');
  nextIndex(parser, outside, fail);
  parser.expect('from');
  expectColumn(parser, seed.table, fail);
  parser.expect('where');
  nextIndex(parser, outside, fail);
  parser.expect('<');
  expectIndex(parser, end, fail);
  parser.expect(')');
  return { start, end };
}

function rowQuery(parser, seed, state, fail) {
  const [outside, inside, row] = state.columns;
  if (
    state.columns.length !== 3 ||
    state.table === seed.table ||
    outside !== seed.columns[0]
  ) {
    fail('expected a distinct row relation carrying the range index');
  }
  parser.expect('select');
  expectColumn(parser, outside, fail);
  parser.expect(',');
  const position = readIndex(parser, fail);
  parser.expect(',');
  if (expectText(parser, fail) !== '') {
    fail('expected each row to start empty');
  }
  parser.expect('from');
  expectColumn(parser, seed.table, fail);
  parser.expect('union');
  parser.expect('all');
  parser.expect('select');
  expectColumn(parser, outside, fail);
  parser.expect(',');
  nextIndex(parser, inside, fail);
  parser.expect(',');
  expectColumn(parser, row, fail);
  parser.expect('||');
  const value = expectText(parser, fail);
  parser.expect('from');
  expectColumn(parser, state.table, fail);
  parser.expect('where');
  expectColumn(parser, inside, fail);
  parser.expect('<');
  let limit;
  if (parser.peek().type === 'name') {
    expectColumn(parser, outside, fail);
  } else {
    limit = readIndex(parser, fail);
  }
  parser.expect(')');
  return { position, limit, value };
}

function countedOutput(parser, seed, state, bounds, fail) {
  const row = rowQuery(parser, seed, state, fail);
  const [outside, inside, output] = state.columns;
  const terminal = terminalRow(parser, state, fail);
  const { result, stop } = terminal;
  const limit = row.limit === undefined ? name(outside) : number(row.limit);
  const equivalent = (node, name) =>
    node?.kind === 'Name' && asciiLowercase(node.name) === name;
  if (
    !equivalent(result, output) ||
    stop.kind !== 'SqlBinary' ||
    stop.operator !== 'greaterOrEqual' ||
    !equivalent(stop.left, inside) ||
    (limit.kind === 'Name'
      ? !equivalent(stop.right, outside)
      : stop.right.kind !== 'Number' ||
        stop.right.type === 'real' ||
        stop.right.value !== limit.value)
  ) {
    fail('expected only the first complete result for each row');
  }
  const plan = {
    ...bounds,
    ...row,
    outer: seed.names[0],
    inner: state.names[1],
  };
  if (!boundedCountedOutput(plan)) {
    fail('expected bounded text output');
  }
  const inner = countingLoop(
    plan.inner,
    plan.position,
    row.limit === undefined ? name(plan.outer) : limit,
    [node('Print', { value: text(plan.value), newline: false })]
  );
  return countingLoop(plan.outer, plan.start, number(plan.end), [
    inner,
    node('Print', { value: text(''), newline: true }),
  ]);
}

function periodicOutput(parser, seed, state, bounds, fail) {
  const [index, result] = state.columns;
  if (state.table === seed.table || index !== seed.columns[0]) {
    fail('expected a separate line relation carrying the range index');
  }
  parser.expect('select');
  expectColumn(parser, index, fail);
  parser.expect(',');
  parser.expect('group_concat');
  parser.expect('(');
  expectColumn(parser, index, fail);
  parser.expect(',');
  const separator = expectText(parser, fail);
  parser.expect(')');
  parser.expect('over');
  parser.expect('(');
  parser.expect('partition');
  parser.expect('by');
  parser.expect('(');
  expectColumn(parser, index, fail);
  parser.expect('+');
  const offset = readIndex(parser, fail);
  parser.expect(')');
  parser.expect('/');
  const period = readIndex(parser, fail);
  parser.expect('order');
  parser.expect('by');
  expectColumn(parser, index, fail);
  parser.accept('asc');
  parser.expect(')');
  parser.expect('from');
  expectColumn(parser, seed.table, fail);
  parser.expect(')');
  if (offset !== period - 1) {
    fail('expected the period minus one as the group offset');
  }

  skipNewlines(parser);
  parser.expect('select');
  expectColumn(parser, result, fail);
  parser.expect('from');
  expectColumn(parser, state.table, fail);
  parser.expect('where');
  expectColumn(parser, index, fail);
  parser.expect('%');
  expectIndex(parser, period, fail);
  parser.expect('=');
  expectIndex(parser, 0, fail);
  parser.expect('order');
  parser.expect('by');
  expectColumn(parser, index, fail);
  parser.accept('asc');
  parser.endStatement();
  const plan = { ...bounds, period, separator };
  if (!boundedPeriodicOutput(plan)) {
    fail('expected bounded text output ending at a flush');
  }
  return liftPeriodicOutput(plan);
}

function orderedSelection(parser, seed, fail) {
  const [column] = seed.columns;
  skipNewlines(parser);
  parser.expect('select');
  const selection = updateExpression(parser, fail);
  skipNewlines(parser);
  parser.expect('from');
  expectColumn(parser, seed.table, fail);
  skipNewlines(parser);
  parser.expect('order');
  parser.expect('by');
  expectColumn(parser, column, fail);
  parser.accept('asc');
  parser.endStatement();
  return selection;
}

function projectedOutput(parser, seed, bounds, fail) {
  const [column] = seed.columns;
  const selection = orderedSelection(parser, seed, fail);
  const result = readProjection(selection, column, fail);
  const plan = { ...bounds, result };
  validateProjection(plan, fail);
  return liftProjection(plan);
}

const countingLoop = (variable, start, end, statements) =>
  node('CountingLoop', {
    variable,
    start: number(start),
    end,
    body: block(statements),
  });

export function readSqliteRecurrence(
  parser,
  reserveStateBindings,
  markIndexed,
  markDrawLoop
) {
  const { line } = parser.expect('with');
  const fail = (message, cause) => {
    const error = new SyntaxError(
      `Unsupported recursive SQLite query: ${message}`,
      line
    );
    if (cause) {
      error.cause = cause;
    }
    throw error;
  };
  parser.expect('recursive');
  const seed = cte(parser, fail);
  if (
    seed.table === 'ut_repeat' &&
    seed.columns.join(',') === 'ut_key,ut_text,ut_left,ut_line'
  ) {
    return readRepetitions(parser, fail);
  }
  if (
    seed.table === 'ut_list' &&
    seed.columns.join(',') === 'ut_index,ut_value'
  ) {
    const values = seedRows(parser, seed, fail).map(({ row }) => row[0]);
    const statements = readIntegerList(
      values,
      orderedSelection(parser, seed, fail),
      fail
    );
    parser.flowItems = statements.length;
    return node('Statements', { statements });
  }
  if (
    seed.table === 'ut_run' &&
    seed.columns.slice(0, 3).join(',') === 'ut_tick,ut_pc,ut_row'
  ) {
    const flow = readIntegerFlow(parser, seed.columns, fail);
    parser.flowItems = flow.statements.length;
    return flow;
  }
  if (seed.columns.length === 3 && parser.is('select')) {
    markDrawLoop();
    return readDrawLoop(parser, seed, fail);
  }
  return readDeterministicRecurrence(
    parser,
    seed,
    fail,
    reserveStateBindings,
    markIndexed
  );
}

function readDeterministicRecurrence(
  parser,
  seed,
  fail,
  reserveStateBindings,
  markIndexed
) {
  if (
    seed.table === 'ut_fill' &&
    seed.columns.length === 2 &&
    seed.columns[0] === 'ut_position' &&
    parser.is('select')
  ) {
    markIndexed();
    return readIndexedArray(parser, seed.names[1], fail);
  }
  if (seed.columns.length === 1) {
    const bounds = rangeQuery(parser, seed, fail);
    skipNewlines(parser);
    if (!parser.accept(',')) {
      return projectedOutput(parser, seed, bounds, fail);
    }
    const state = cte(parser, fail);
    return state.columns.length === 2
      ? periodicOutput(parser, seed, state, bounds, fail)
      : countedOutput(parser, seed, state, bounds, fail);
  }
  const rows = seedRows(parser, seed, fail);
  parser.expect(',');
  const state = cte(parser, fail);
  const recursive = recursion(parser, seed, state, fail);
  const terminal = terminalRow(parser, state, fail);
  const { ordered } = recursive;
  if (ordered && (rows.length !== 1 || rows[0].key !== 0)) {
    fail('expected one ordered seed with row key zero');
  }
  const offset = ordered ? reserveStateBindings(state.columns.length - 1) : 0;
  const entries = state.columns
    .slice(1)
    .map((column, index) => [column, stateBinding(offset + index)]);
  const columns = new Map(entries);
  const bindings = entries.map(([, binding]) => binding);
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

export function writeIntegerList({ values, guard, yes, no }, quote) {
  const rows = values.map((n, i) => `(${i}, ${n})`);
  const result = guard
    ? `CASE WHEN ${writeIntegerValue(guard, () => 'ut_value')} THEN ${quote(yes)} ELSE ${quote(no)} END`
    : 'ut_value';
  return `WITH RECURSIVE ut_list(ut_index, ut_value) AS (VALUES ${rows.join(', ')})\nSELECT ${result} FROM ut_list ORDER BY ut_index;`;
}

function writeRange(start, end) {
  return [
    'WITH RECURSIVE ut_range(sqlite_index) AS (',
    `  SELECT ${start} WHERE ${start} < ${end}`,
    '  UNION ALL',
    `  SELECT sqlite_index + 1 FROM ut_range WHERE sqlite_index + 1 < ${end}`,
    ')',
  ].join('\n');
}

export function writeSqliteProjection({ start, end, result }, quote) {
  const render = (part) => {
    if (part.kind === 'Text') {
      return quote(part.value);
    }
    return part.kind === 'Choice'
      ? writeChoice(part, render)
      : writeValue(part);
  };
  return `${writeRange(start, end)}\nSELECT ${render(result)} FROM ut_range ORDER BY sqlite_index ASC;`;
}

export function writeSqlitePeriodicOutput(
  { start, end, period, separator },
  quote
) {
  return [
    `${writeRange(start, end)}, ut_lines(sqlite_index, ut_text) AS (`,
    `  SELECT sqlite_index, group_concat(sqlite_index, ${quote(separator)}) OVER (`,
    `    PARTITION BY (sqlite_index + ${period - 1}) / ${period} ORDER BY sqlite_index ASC`,
    '  )',
    '  FROM ut_range',
    ')',
    `SELECT ut_text FROM ut_lines WHERE sqlite_index % ${period} = 0 ORDER BY sqlite_index ASC;`,
  ].join('\n');
}

// The first relation enumerates rows. The second retains one terminal text
// value per outer index, including rows whose inner loop has no iterations.
export function writeSqliteCountedOutput(plan, identifier, quote) {
  const outside = identifier(plan.outer);
  const inside = identifier(plan.inner);
  let column = 'ut_text';
  while (
    [plan.outer, plan.inner].some((name) => asciiLowercase(name) === column)
  ) {
    column += '_';
  }
  const { start, end, position, value } = plan;
  const limit = plan.limit ?? outside;
  return [
    'WITH RECURSIVE',
    `  ut_range(${outside}) AS (`,
    `    SELECT ${start} WHERE ${start} < ${end}`,
    '    UNION ALL',
    `    SELECT ${outside} + 1 FROM ut_range WHERE ${outside} + 1 < ${end}`,
    `  ), ut_lines(${outside}, ${inside}, ${column}) AS (`,
    `    SELECT ${outside}, ${position}, '' FROM ut_range`,
    '    UNION ALL',
    `    SELECT ${outside}, ${inside} + 1, ${column} || ${quote(value)}`,
    `    FROM ut_lines WHERE ${inside} < ${limit}`,
    '  )',
    `SELECT ${column} FROM ut_lines WHERE ${inside} >= ${limit} ORDER BY ${outside} ASC;`,
  ].join('\n');
}

const spellings = new Map([
  ['and', 'AND'],
  ['or', 'OR'],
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

function writeChoice(value, render) {
  const cases = [];
  let branch = value;
  while (branch.kind === 'Choice' && cases.length < branchLimit) {
    cases.push(`WHEN ${render(branch.test)} THEN ${render(branch.then)}`);
    branch = branch.otherwise;
  }
  return `CASE ${cases.join(' ')} ELSE ${render(branch)} END`;
}

function writeValue(expression) {
  return writeIntegerValue(expression, sqlBinding);
}

export function writeIntegerValue(expression, binding) {
  const render = (value) => writeIntegerValue(value, binding);
  switch (expression.kind) {
    case 'Number':
      return String(expression.value);
    case 'Name':
      return binding(expression.name);
    case 'Unary':
      return `(-(${render(expression.operand)}))`;
    case 'AbsoluteValue':
      return `abs(${render(expression.arguments[0])})`;
    case 'NewArray':
      if (expression.length.kind !== 'Number') {
        return `printf('[%s]', rtrim(replace(hex(zeroblob(${render(expression.length)})), '00', printf('%d,', ${render(expression.fill)})), ','))`;
      }
      return `printf('[%s%d]', replace(hex(zeroblob(${render(expression.length)} - 1)), '00', printf('%d,', ${render(expression.fill)})), ${render(expression.fill)})`;
    case 'ArrayLiteral':
      return `json_array(${expression.elements.map(render).join(', ')})`;
    case 'Length':
      return `json_array_length(${render(expression.array)})`;
    case 'Index':
      return `json_extract(${render(
        expression.array
      )}, printf('$[%d]', ${render(expression.index)}))`;
    case 'IndexAssignment':
      return `json_set(${binding(expression.name)}, printf('$[%d]', ${render(
        expression.index
      )}), ${render(expression.value)})`;
    case 'Choice':
      return writeChoice(expression, render);
    default:
      if (expression.lazy) {
        const left = render(expression.left);
        const right = render(expression.right);
        return expression.operator === 'and'
          ? `iif(${left}, ${right}, 0)`
          : `iif(${left}, 1, ${right})`;
      }
      return `(${render(expression.left)} ${spellings.get(expression.operator)} ${render(expression.right)})`;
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

function readRepetitions(parser, fail) {
  parser.expect('values');
  const inputs = new Map();
  do {
    parser.expect('(');
    const key = readIndex(parser, fail);
    if (inputs.has(key)) {
      fail('expected distinct SQLite row keys');
    }
    parser.expect(',');
    const word = expectText(parser, fail);
    parser.expect(',');
    const count = readIndex(parser, fail);
    parser.expect(',');
    if (expectText(parser, fail) !== '') {
      fail('expected an empty initial result');
    }
    parser.expect(')');
    inputs.set(key, [word, count]);
  } while (parser.accept(','));
  const rows = [...inputs].sort(([a], [b]) => a - b).map(([, row]) => row);
  if (!boundedRepetitions(rows)) {
    fail('unbounded or unsafe SQLite text repetition');
  }
  for (const token of [
    'union',
    'all',
    'select',
    'ut_key',
    ',',
    'ut_text',
    ',',
    'ut_left',
    '-',
  ]) {
    parser.expect(token);
  }
  expectIndex(parser, 1, fail);
  for (const token of [
    ',',
    'ut_line',
    '||',
    'ut_text',
    'from',
    'ut_repeat',
    'where',
    'ut_left',
    '>',
  ]) {
    parser.expect(token);
  }
  expectIndex(parser, 0, fail);
  parser.expect(')');
  skipNewlines(parser);
  parser.expect('select');
  expectColumn(parser, 'ut_line', fail);
  parser.expect('from');
  expectColumn(parser, 'ut_repeat', fail);
  parser.expect('where');
  expectColumn(parser, 'ut_left', fail);
  parser.expect('=');
  expectIndex(parser, 0, fail);
  parser.expect('order');
  parser.expect('by');
  expectColumn(parser, 'ut_key', fail);
  parser.accept('asc');
  parser.endStatement();
  const statements = liftRepetitions(rows);
  parser.flowItems = statements.length;
  return node('Statements', { statements });
}

export function writeRepetitions(rows, quote) {
  const values = rows.map(
    ([word, count], i) => `(${i}, ${quote(word)}, ${count}, '')`
  );
  return `WITH RECURSIVE ut_repeat(ut_key, ut_text, ut_left, ut_line) AS (
  VALUES ${values.join(', ')}
  UNION ALL
  SELECT ut_key, ut_text, ut_left - 1, ut_line || ut_text FROM ut_repeat WHERE ut_left > 0
)
SELECT ut_line FROM ut_repeat WHERE ut_left = 0 ORDER BY ut_key;`;
}
