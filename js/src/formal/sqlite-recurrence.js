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
const instructionLimit = 24;
const branchLimit = 32;

const identifier = (parser) => asciiLowercase(parser.expectName());
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const stateBinding = (index) => `sqlite-state${index + 1}`;
const temporary = (index) => `sqlite-next${index + 1}`;
const recurrenceName = 'sqlite-recurrence';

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

const portableInteger = (expression, sql) =>
  expression?.kind === 'Number' &&
  expression.type !== 'real' &&
  Number.isSafeInteger(expression.value) &&
  (sql || !Object.is(expression.value, -0));

const sqlIntegerKinds = new Map([
  ['SqlBinary', 'Binary'],
  ['SqlUnary', 'Unary'],
  ['Number', 'Number'],
  ['Name', 'Name'],
  ['Choice', 'Choice'],
]);

function integerKind(expression, sql) {
  if (!sql) {
    const kind = expression?.kind;
    return kind === 'Choice' ? undefined : kind;
  }
  if (
    expression?.kind === 'Call' &&
    asciiLowercase(expression.callee) === 'abs'
  ) {
    return 'AbsoluteValue';
  }
  return sqlIntegerKinds.get(expression?.kind);
}

function negate(operand, sql, fail) {
  if (operand.kind !== 'Number') {
    return node('Unary', { operator: 'negate', operand });
  }
  if (!sql && operand.value === 0) {
    return fail('SQLite cannot preserve a negative zero literal');
  }
  return number(-operand.value || 0);
}

function stateName(expression, columns, sql) {
  if (expression.parts) {
    return undefined;
  }
  const spelling = sql ? asciiLowercase(expression.name) : expression.name;
  const binding = columns.get(spelling);
  return binding && name(binding);
}

function integerExpression(expression, columns, fail, sql = true) {
  const sub = (operand) => integerExpression(operand, columns, fail, sql);
  switch (integerKind(expression, sql)) {
    case 'Number':
      if (portableInteger(expression, sql)) {
        return number(expression.value || 0);
      }
      break;
    case 'Name': {
      const state = stateName(expression, columns, sql);
      if (state) {
        return state;
      }
      break;
    }
    case 'Binary':
      if (arithmetic.has(expression.operator)) {
        return binary(
          expression.operator,
          sub(expression.left),
          sub(expression.right)
        );
      }
      break;
    case 'Unary':
      if (expression.operator === 'negate') {
        return negate(sub(expression.operand), sql, fail);
      }
      break;
    case 'AbsoluteValue':
      if (expression.arguments.length === 1) {
        return node('AbsoluteValue', {
          arguments: [sub(expression.arguments[0])],
        });
      }
      break;
    case 'Choice':
      return choice(
        condition(expression.test, columns, fail),
        sub(expression.then),
        sub(expression.otherwise)
      );
  }
  return fail('expected portable integer arithmetic over the recursion state');
}

function condition(expression, columns, fail, sql = true) {
  if (
    expression?.kind !== (sql ? 'SqlBinary' : 'Binary') ||
    !comparisons.has(expression.operator)
  ) {
    fail('expected an integer comparison for the recursion guard');
  }
  return binary(
    expression.operator,
    integerExpression(expression.left, columns, fail, sql),
    integerExpression(expression.right, columns, fail, sql)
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
  const next = list(parser, (p) => updateExpression(p, fail));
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
    case 'Choice':
      return evaluate(
        evaluateCondition(expression.test, evaluate)
          ? expression.then
          : expression.otherwise
      );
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

function evaluateCondition(condition_, evaluate) {
  const [test] = comparisons.get(condition_.operator);
  return test(evaluate(condition_.left), evaluate(condition_.right));
}

function validateTransitions(
  { rows, bindings, guard, next, result },
  fail,
  requirePositiveZero = false
) {
  let remaining = transitionLimit;
  for (const { row } of rows) {
    let values = new Map(
      bindings.map((binding, index) => [binding, row[index]])
    );
    const evaluate = (expression) => evaluateInteger(expression, values, fail);
    while (evaluateCondition(guard, evaluate)) {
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
    const output = evaluate(result);
    if (requirePositiveZero && Object.is(output, -0)) {
      fail('SQLite cannot preserve a negative zero result');
    }
  }
}

function assignment(binding, value) {
  return node('Assignment', { name: binding, operator: '=', value });
}

function updateStatement(binding, value) {
  if (value.kind !== 'Choice') {
    return assignment(binding, value);
  }
  return node('If', {
    condition: value.test,
    then: block([updateStatement(binding, value.then)]),
    otherwise: block([updateStatement(binding, value.otherwise)]),
  });
}

function liftRecursion({ rows, bindings, guard, next, result }) {
  const declarations = next.flatMap((value, index) => {
    const binding = temporary(index);
    const conditional = value.kind === 'Choice';
    const declaration = node('Declaration', {
      name: binding,
      value: conditional ? number(0) : value,
      type: 'integer',
    });
    return conditional
      ? [declaration, updateStatement(binding, value)]
      : [declaration];
  });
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
    name: recurrenceName,
    parameters: bindings.map((binding) => ({ name: binding, type: 'integer' })),
    returnType: 'integer',
    body: block([loop, node('Return', { value })]),
  });
  const prints = rows.map(({ row }) =>
    node('Print', {
      value: node('Call', {
        callee: recurrenceName,
        arguments: row.map(number),
      }),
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
    .map((column, index) => [column, stateBinding(index)]);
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
  const plan = { rows, bindings, guard, next, result };
  validateTransitions(plan, fail);
  return liftRecursion(plan);
}

const choice = (test, then, otherwise) => ({
  kind: 'Choice',
  test,
  then,
  otherwise,
});

// Each instruction computes its next location and changes at most one
// register. SQL computes all next columns from the previous recursive row.
function instructions(body, variables, result, fail) {
  const steps = [];
  const integer = (expression) =>
    integerExpression(expression, variables, fail, false);
  const test = (expression) => condition(expression, variables, fail, false);
  const buildBlock = (body_, successor) => {
    if (body_?.kind !== 'Block') {
      return fail('expected a closed integer block');
    }
    return body_.statements.reduceRight(
      (next, statement) => buildStep(statement, next),
      successor
    );
  };
  const buildStep = (statement, successor) => {
    if (statement.kind === 'Blank') {
      return successor;
    }
    if (steps.length === instructionLimit) {
      return fail('too many instructions in the closed integer function');
    }
    const location = steps.length + 1;
    const step = { jump: number(successor) };
    steps.push(step);
    if (statement.kind === 'Assignment') {
      if (statement.operator !== '=' || !variables.has(statement.name)) {
        return fail('expected assignment to a function parameter');
      }
      step.write = {
        binding: variables.get(statement.name),
        value: integer(statement.value),
      };
    } else if (statement.kind === 'Return') {
      step.write = { binding: result, value: integer(statement.value) };
      step.jump = number(0);
    } else if (statement.kind === 'If') {
      const { otherwise } = statement;
      const whenTrue = buildBlock(statement.then, successor);
      let whenFalse = successor;
      if (otherwise) {
        whenFalse =
          otherwise.kind === 'If'
            ? buildStep(otherwise, successor)
            : buildBlock(otherwise, successor);
      }
      step.jump = choice(
        test(statement.condition),
        number(whenTrue),
        number(whenFalse)
      );
    } else if (statement.kind === 'While') {
      step.jump = choice(
        test(statement.condition),
        number(buildBlock(statement.body, location)),
        number(successor)
      );
    } else {
      return fail('unsupported statement in a closed integer function');
    }
    return location;
  };
  // Falling off the end is unsupported. The unmatched location cannot
  // reach the terminal row, so transition validation will reject it.
  const entry = buildBlock(body, -1);
  return { entry, steps };
}

function literalArguments(statements, function_, fail) {
  const { name: callee, parameters } = function_;
  return statements
    .filter(({ kind }) => kind !== 'Blank')
    .map((statement, key) => {
      const call = statement.value;
      if (
        statement.kind !== 'Print' ||
        statement.newline !== true ||
        call?.kind !== 'Call' ||
        call.callee !== callee ||
        call.arguments?.length !== parameters.length ||
        !call.arguments.every((argument) => portableInteger(argument, false))
      ) {
        return fail('expected ordered output of calls with integer literals');
      }
      return { key, arguments: call.arguments.map(({ value }) => value) };
    });
}

const plainFunctionFields = new Set([
  'kind',
  'name',
  'parameters',
  'returnType',
  'body',
  'comments',
  'blankAfter',
]);

const plainIntegerFunction = (function_) =>
  function_?.kind === 'Function' &&
  function_.returnType === 'integer' &&
  !function_.comments?.length &&
  Object.keys(function_).every((field) => plainFunctionFields.has(field)) &&
  function_.parameters?.length &&
  function_.parameters.every(
    ({ type, annotations }) => type === 'integer' && !annotations?.length
  );

function recurrenceInputs(program, fail) {
  const { functions, main } = program;
  const [function_] = functions ?? [];
  if (
    functions?.length !== 1 ||
    !plainIntegerFunction(function_) ||
    ['definitions', 'imports', 'mainParameters'].some(
      (field) => program[field]?.length
    ) ||
    main?.parameters?.length ||
    !main?.statements?.length
  ) {
    return undefined;
  }
  const rows = literalArguments(main.statements, function_, fail);
  return rows.length ? { function_, rows } : undefined;
}

function controlPlan(function_, inputs, fail) {
  if (function_.parameters.length > 12) {
    return undefined;
  }
  const bindings = Array.from(
    { length: function_.parameters.length + 2 },
    (_, index) => stateBinding(index)
  );
  const variables = new Map(
    function_.parameters.map(({ name: binding }, index) => [
      binding,
      bindings[index],
    ])
  );
  if (variables.size !== function_.parameters.length) {
    return undefined;
  }
  const location = name(bindings.at(-1));
  const result = name(bindings.at(-2));
  const { entry, steps } = instructions(
    function_.body,
    variables,
    result.name,
    fail
  );
  const next = bindings.map((binding) =>
    steps.reduceRight((fallback, step, index) => {
      let update;
      if (binding === location.name) {
        update = step.jump;
      } else if (step.write?.binding === binding) {
        update = step.write.value;
      }
      return update
        ? choice(binary('equal', location, number(index + 1)), update, fallback)
        : fallback;
    }, name(binding))
  );
  return {
    rows: inputs.map(({ key, arguments: values }) => ({
      key,
      row: [...values, 0, entry],
    })),
    bindings,
    guard: binary('notEqual', location, number(0)),
    next,
    result,
  };
}

class UnsupportedRecurrence extends Error {}

function recoverUpdate(statement, binding, variables, fail) {
  if (statement?.kind === 'If') {
    const { statements: then = [] } = statement.then ?? {};
    const { statements: otherwise = [] } = statement.otherwise ?? {};
    if (then.length === 1 && otherwise.length === 1) {
      return choice(
        condition(statement.condition, variables, fail, false),
        recoverUpdate(then[0], binding, variables, fail),
        recoverUpdate(otherwise[0], binding, variables, fail)
      );
    }
  }
  if (
    statement?.kind === 'Assignment' &&
    statement.operator === '=' &&
    statement.name === binding
  ) {
    return integerExpression(statement.value, variables, fail, false);
  }
  return fail('expected a simultaneous update of the recursion state');
}

function recoveredBody(function_) {
  const statements = function_.body?.statements ?? [];
  if (statements.length !== 2) {
    return undefined;
  }
  const [loop, returned] = statements;
  const output = returned.value;
  if (
    loop.kind !== 'While' ||
    returned.kind !== 'Return' ||
    output?.kind !== 'Binary' ||
    output.operator !== 'add' ||
    output.right?.kind !== 'Number' ||
    !Object.is(output.right.value, 0) ||
    !loop.body?.statements
  ) {
    return undefined;
  }
  return {
    body: loop.body.statements,
    guard: loop.condition,
    result: output.left,
  };
}

function recoveredPlan(function_, inputs, fail) {
  const spelling =
    function_.name === recurrenceName ? (binding) => binding : sqlBinding;
  if (function_.name !== spelling(recurrenceName)) {
    return undefined;
  }
  const bindings = function_.parameters.map((_, index) => stateBinding(index));
  const recovered = recoveredBody(function_);
  if (
    !recovered ||
    !bindings.every(
      (binding, index) => function_.parameters[index].name === spelling(binding)
    )
  ) {
    return undefined;
  }
  const { body, guard, result } = recovered;
  const variables = new Map(
    bindings.map((binding) => [spelling(binding), binding])
  );
  let index = 0;
  const next = bindings.map((_, offset) => {
    const binding = spelling(temporary(offset));
    const declaration = body[index++];
    if (declaration?.kind !== 'Declaration' || declaration.name !== binding) {
      return fail('expected a temporary for every recursion column');
    }
    if (
      declaration.value?.kind === 'Number' &&
      Object.is(declaration.value.value, 0) &&
      body[index]?.kind === 'If'
    ) {
      return recoverUpdate(body[index++], binding, variables, fail);
    }
    return integerExpression(declaration.value, variables, fail, false);
  });
  if (
    body.length !== index + bindings.length ||
    bindings.some((binding, offset) => {
      const update = body[index + offset];
      return (
        update.kind !== 'Assignment' ||
        update.name !== spelling(binding) ||
        update.operator !== '=' ||
        update.value?.kind !== 'Name' ||
        update.value.name !== spelling(temporary(offset))
      );
    })
  ) {
    return fail('expected simultaneous state updates');
  }
  return {
    rows: inputs.map(({ key, arguments: row }) => ({ key, row })),
    bindings,
    guard: condition(guard, variables, fail, false),
    next,
    result: integerExpression(result, variables, fail, false),
  };
}

export function planSqliteRecurrence(program) {
  const fail = (message) => {
    throw new UnsupportedRecurrence(message);
  };
  try {
    const inputs = recurrenceInputs(program, fail);
    if (!inputs) {
      return undefined;
    }
    const { function_, rows } = inputs;
    const recurrence = recoveredPlan(function_, rows, fail);
    const plan = recurrence ?? controlPlan(function_, rows, fail);
    if (plan) {
      validateTransitions(plan, fail, !recurrence);
    }
    return plan;
  } catch (error) {
    if (!(error instanceof UnsupportedRecurrence)) {
      throw error;
    }
    return undefined;
  }
}

const spellings = new Map([
  ['add', '+'],
  ['subtract', '-'],
  ['multiply', '*'],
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

const sqlBinding = (binding) => binding.replaceAll('-', '_');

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

export function writeSqliteRecurrence({ rows, bindings, guard, next, result }) {
  const columns = ['ut_key', ...bindings.map(sqlBinding)].join(', ');
  const values = rows.map(({ key, row }) => `(${[key, ...row].join(', ')})`);
  const [, inverse] = comparisons.get(guard.operator);
  const stop = { ...guard, operator: inverse };
  return [
    'WITH RECURSIVE',
    `  ut_seed(${columns}) AS (VALUES ${values.join(', ')}),`,
    `  ut_step(${columns}) AS (`,
    `    SELECT ${columns} FROM ut_seed`,
    '    UNION ALL',
    `    SELECT ut_key, ${next.map(writeValue).join(', ')}`,
    `    FROM ut_step WHERE ${writeValue(guard)}`,
    '  )',
    `SELECT ${writeValue(result)} FROM ut_step WHERE ${writeValue(stop)} ORDER BY ut_key;`,
  ].join('\n');
}

export function normalizeSqliteRecurrence(program) {
  const plan = planSqliteRecurrence(program);
  if (!plan) {
    return program;
  }
  const [function_, ...statements] = liftRecursion(plan).statements;
  return {
    ...program,
    functions: [function_],
    main: { ...program.main, statements },
  };
}
