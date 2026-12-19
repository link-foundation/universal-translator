// Plan and normalize a closed recursive SQLite query through portable integer
// expressions. Bounded evaluation proves numeric safety only.
import { isCompleteLineRange, restartOutput } from './counted-line-output.js';
import { planRepetitions, liftRepetitions } from './text-repetition.js';
import { planIntegerList, liftIntegerList } from './sqlite-list.js';
import { asciiLowercase } from './names.js';
import { sqliteWritesUnescaped } from './sql-values.js';
import { block, name, node, number, text, walk } from './tree.js';

const arithmetic = new Map([
  ['add', (left, right) => left + right],
  ['subtract', (left, right) => left - right],
  ['multiply', (left, right) => left * right],
  ['divide', (left, right) => Math.trunc(left / right)],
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
// Bound the original program's call stack as well as the emitted query.
const recursiveCallLimit = 512;
export const branchLimit = 32;

const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
export const stateBinding = (index) => `sqlite-state${index + 1}`;
const temporary = (index) => `sqlite-next${index + 1}`;
const recurrenceName = 'sqlite-recurrence';

export const operatorComplement = (operator) => comparisons.get(operator)?.[1];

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

export function integerExpression(expression, columns, fail, sql = true) {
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

export function condition(expression, columns, fail, sql = true) {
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

export function evaluateInteger(expression, values, fail) {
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
    return fail('integer overflow or zero divisor in recursive query');
  }
  return result;
}

export function evaluateCondition(condition_, evaluate) {
  const [test] = comparisons.get(condition_.operator);
  return test(evaluate(condition_.left), evaluate(condition_.right));
}

export function validateTransitions(
  { rows, bindings, guard, next, result, ordered = false },
  fail,
  requirePositiveZero = false
) {
  let remaining = transitionLimit;
  for (const { row } of rows) {
    let values = new Map(
      bindings.map((binding, index) => [binding, row[index]])
    );
    const evaluate = (expression) => evaluateInteger(expression, values, fail);
    while (true) {
      const takeStep = evaluateCondition(guard, evaluate);
      if (ordered ? takeStep : !takeStep) {
        const output = evaluate(result);
        if (requirePositiveZero && Object.is(output, -0)) {
          fail('SQLite cannot preserve a negative zero result');
        }
      }
      if (!takeStep) {
        break;
      }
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

export function liftRecursion({
  rows,
  bindings,
  guard,
  next,
  result,
  ordered,
}) {
  if (ordered) {
    const initializations = bindings.map((binding, index) =>
      node('Declaration', {
        name: binding,
        type: 'integer',
        value: number(rows[0].row[index]),
      })
    );
    const updates =
      bindings.length === 1
        ? [assignment(bindings[0], next[0])]
        : simultaneousUpdates(bindings, next);
    return node('Statements', {
      statements: [
        ...initializations,
        node('While', {
          condition: guard,
          body: block([
            node('Print', { value: result, newline: true }),
            ...updates,
          ]),
        }),
      ],
    });
  }
  const loop = node('While', {
    condition: guard,
    body: block(simultaneousUpdates(bindings, next)),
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

function simultaneousUpdates(bindings, next) {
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
  return declarations.concat(
    bindings.map((binding, index) =>
      assignment(binding, name(temporary(index)))
    )
  );
}

export const choice = (test, then, otherwise) => ({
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
  // Give the right operand its own instruction so only the reached side
  // of a short-circuit expression is evaluated, even for nested guards.
  const branch = (expression, yes, no) => {
    const op = expression.operator;
    if (expression.kind === 'Binary' && (op === 'and' || op === 'or')) {
      if (steps.length === instructionLimit) {
        return fail('too many instructions in the closed integer function');
      }
      const step = {};
      const next = steps.push(step);
      step.jump = branch(expression.right, yes, no);
      return op === 'and'
        ? branch(expression.left, next, no)
        : branch(expression.left, yes, next);
    }
    return choice(
      condition(expression, variables, fail, false),
      number(yes),
      number(no)
    );
  };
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
      step.jump = branch(statement.condition, whenTrue, whenFalse);
    } else if (statement.kind === 'While') {
      step.jump = branch(
        statement.condition,
        buildBlock(statement.body, location),
        successor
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

const plainIntegerFunction = (function_, returnType) =>
  function_?.kind === 'Function' &&
  function_.returnType === returnType &&
  !function_.comments?.length &&
  Object.keys(function_).every((field) => plainFunctionFields.has(field)) &&
  function_.parameters?.length &&
  function_.parameters.every(
    ({ type, annotations }) => type === 'integer' && !annotations?.length
  );

export function closedMain(program) {
  const { main } = program;
  if (
    ['definitions', 'imports', 'mainParameters'].some(
      (field) => program[field]?.length
    ) ||
    main?.parameters?.length
  ) {
    return undefined;
  }
  return main?.statements;
}

export function integerCallInputs(program, fail, returnType = 'integer') {
  const { functions } = program;
  const [function_] = functions ?? [];
  const statements = closedMain(program);
  if (
    functions?.length !== 1 ||
    !plainIntegerFunction(function_, returnType) ||
    !statements?.length
  ) {
    return undefined;
  }
  const rows = literalArguments(statements, function_, fail);
  return rows.length ? { function_, rows } : undefined;
}

const isName = (expression, spelling) =>
  expression?.kind === 'Name' &&
  expression.name === spelling &&
  !expression.parts;

function callsPreviousValue(call, callee, parameter) {
  if (
    call?.kind !== 'Call' ||
    call.callee !== callee ||
    call.arguments?.length !== 1
  ) {
    return false;
  }
  const [step] = call.arguments;
  return (
    step.kind === 'Binary' &&
    step.operator === 'subtract' &&
    isName(step.left, parameter) &&
    portableInteger(step.right, false) &&
    step.right.value === 1
  );
}

function reductionOperator(value, callee, parameter) {
  if (
    value?.kind !== 'Binary' ||
    !['multiply', 'add'].includes(value.operator)
  ) {
    return undefined;
  }
  const { left, right, operator } = value;
  if (
    (isName(left, parameter) && callsPreviousValue(right, callee, parameter)) ||
    (isName(right, parameter) && callsPreviousValue(left, callee, parameter))
  ) {
    return operator;
  }
  return undefined;
}

function countdownBase(stop, parameter) {
  const test = stop.condition;
  const baseCase = executable(stop.then?.statements);
  if (
    stop.then?.kind === 'Block' &&
    baseCase?.length === 1 &&
    baseCase[0].kind === 'Return' &&
    test?.kind === 'Binary' &&
    test.operator === 'lessOrEqual' &&
    isName(test.left, parameter)
  ) {
    return { lower: test.right, base: baseCase[0].value };
  }
  return undefined;
}

function countdownPlan(function_, inputs) {
  const { body, name: callee, parameters } = function_;
  const [parameter] = parameters;
  const statements = executable(body?.statements) ?? [];
  const [stop, recurse] = statements;
  if (
    parameters.length !== 1 ||
    parameter.name === callee ||
    body?.kind !== 'Block' ||
    statements.length !== 2 ||
    stop.kind !== 'If' ||
    stop.otherwise ||
    recurse.kind !== 'Return'
  ) {
    return undefined;
  }
  const bounds = countdownBase(stop, parameter.name);
  if (bounds) {
    const operator = reductionOperator(recurse.value, callee, parameter.name);
    return countdownReduction(inputs, bounds.lower, bounds.base, operator);
  }
  return undefined;
}

function countdownReduction(inputs, lower, base, operator) {
  // The positive terms and a nonnegative sum or positive product let us
  // regroup safely. validateTransitions checks every reached integer result.
  if (
    !operator ||
    !portableInteger(lower, false) ||
    lower.value < 0 ||
    !portableInteger(base, false) ||
    base.value < (operator === 'multiply' ? 1 : 0) ||
    inputs.some(
      ({ arguments: [seed] }) => seed - lower.value > recursiveCallLimit
    )
  ) {
    return undefined;
  }
  const bindings = [stateBinding(0), stateBinding(1)];
  const [remaining, accumulator] = bindings.map(name);
  return {
    bindings,
    rows: inputs.map(({ key, arguments: [seed] }) => ({
      key,
      row: [seed, base.value],
    })),
    guard: binary('greater', remaining, number(lower.value)),
    next: [
      binary('subtract', remaining, number(1)),
      binary(operator, remaining, accumulator),
    ],
    result: accumulator,
  };
}

// Reserve a state column for each leading local, then run its initializer
// as an ordinary instruction. Each initializer can see earlier bindings
// only. The zero seed is never observable, even when calls are interleaved.
function localPlan(fn, inputs, fail) {
  const statements = fn.body.statements.filter((item) => item.kind !== 'Blank');
  if (statements[0]?.kind !== 'Declaration') {
    return undefined;
  }
  const parameters = [...fn.parameters];
  const scope = new Map(parameters.map(({ name: key }) => [key, key]));
  const constants = new Set();
  const updates = [];
  for (const item of statements) {
    if (item.kind !== 'Declaration') {
      break;
    }
    const key = item.name;
    if (
      !key ||
      item.type !== 'integer' ||
      scope.has(key) ||
      parameters.length >= 12
    ) {
      return fail('expected a distinct local integer binding');
    }
    integerExpression(item.value, scope, fail, false);
    scope.set(key, key);
    parameters.push({ name: key, type: 'integer' });
    updates.push(assignment(key, item.value));
    if (item.mutable !== true) {
      constants.add(key);
    }
  }
  walk(fn.body, (item) => {
    if (item.kind === 'Assignment' && constants.has(item.name)) {
      fail('cannot reassign a constant local');
    }
  });
  const body = block([...updates, ...statements.slice(updates.length)]);
  const seeds = updates.map(() => 0);
  const rows = inputs.map(({ key, arguments: args }) => ({
    key,
    arguments: [...args, ...seeds],
  }));
  return controlPlan({ ...fn, parameters, body }, rows, fail);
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

function fixedCountingLoop(loop, scope) {
  return (
    loop.kind === 'CountingLoop' &&
    !loop.step &&
    loop.variable &&
    portableInteger(loop.start, false) &&
    loop.body?.kind === 'Block' &&
    (portableInteger(loop.end, false) ||
      (scope.has(loop.end?.name) && isName(loop.end, loop.end.name)))
  );
}

function loopAssignments(statements, scope, writable, addLocal, fail) {
  const updates = [];
  for (const statement of statements) {
    if (statement.kind === 'Blank') {
      continue;
    }
    integerExpression(statement.value, scope, fail, false);
    if (statement.kind === 'Declaration' && statement.type === 'integer') {
      addLocal(statement.name, 0, statement.mutable);
    } else if (
      statement.kind !== 'Assignment' ||
      statement.operator !== '=' ||
      !writable.has(statement.name)
    ) {
      return undefined;
    }
    updates.push(assignment(statement.name, statement.value));
  }
  return updates;
}

function integerSeed(statement) {
  return (
    statement.kind === 'Declaration' &&
    statement.type === 'integer' &&
    portableInteger(statement.value, false)
  );
}

// Flatten one counted loop into the existing instruction plan. A local is
// visible only after its declaration and loop locals cannot escape the body.
function countedPlan(function_, inputs, fail) {
  const statements = function_.body?.statements?.filter(
    ({ kind }) => kind !== 'Blank'
  );
  if (
    function_.body?.kind !== 'Block' ||
    !statements ||
    statements.length < 2
  ) {
    return undefined;
  }
  const loop = statements.at(-2);
  const result = statements.at(-1);
  const locals = statements.slice(0, -2);
  const parameters = [...function_.parameters];
  const scope = new Map(
    parameters.map(({ name: binding }) => [binding, binding])
  );
  if (
    result.kind !== 'Return' ||
    scope.size !== parameters.length ||
    !fixedCountingLoop(loop, scope) ||
    !locals.every(integerSeed)
  ) {
    return undefined;
  }

  const seeds = [];
  const writable = new Set();
  const addLocal = (binding, value, mutable) => {
    if (!binding || scope.has(binding) || parameters.length >= 12) {
      return fail('expected a distinct local integer binding');
    }
    scope.set(binding, binding);
    parameters.push({ name: binding, type: 'integer' });
    seeds.push(value);
    if (mutable === true) {
      writable.add(binding);
    }
  };
  for (const statement of locals) {
    addLocal(statement.name, statement.value.value, statement.mutable);
  }
  integerExpression(result.value, scope, fail, false);
  addLocal(loop.variable, loop.start.value, false);
  const updates = loopAssignments(
    loop.body.statements,
    scope,
    writable,
    addLocal,
    fail
  );
  if (!updates) {
    return undefined;
  }
  const cursor = name(loop.variable);
  updates.push(assignment(loop.variable, binary('add', cursor, number(1))));
  const body = block([
    node('While', {
      condition: binary('less', cursor, loop.end),
      body: block(updates),
    }),
    result,
  ]);
  const rows = inputs.map(({ key, arguments: args }) => ({
    key,
    arguments: [...args, ...seeds],
  }));
  return controlPlan({ ...function_, parameters, body }, rows, fail);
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

export const executable = (statements) =>
  statements?.filter(({ kind }) => kind !== 'Comment' && kind !== 'Blank');

function printedLoopPlans(program, fail) {
  if (program.functions?.length) {
    return undefined;
  }
  const statements = executable(closedMain(program));
  if (!statements?.length) {
    return undefined;
  }
  const plans = [];
  let first = 0;
  let offset = 0;
  for (let index = 0; index < statements.length; index++) {
    const loop = statements[index];
    if (loop.kind === 'Declaration') {
      continue;
    }
    const initials = statements.slice(first, index);
    const plan = printedLoopPlan(initials, loop, offset, fail);
    if (!plan) {
      return undefined;
    }
    validateTransitions(plan, fail, true);
    plans.push(plan);
    first = index + 1;
    offset += initials.length;
  }
  return first === statements.length ? plans : undefined;
}

// Each query reads one row per iteration, with every update based on that row.
function printedLoopPlan(initials, loop, offset, fail) {
  if (
    loop.kind !== 'While' ||
    !initials.length ||
    initials.some(
      ({ type, value }) => type !== 'integer' || !portableInteger(value, false)
    )
  ) {
    return undefined;
  }
  const body = executable(loop.body?.statements);
  const [output, ...updates] = body ?? [];
  if (output?.kind !== 'Print' || output.newline !== true) {
    return undefined;
  }
  const names = initials.map(({ name: binding }) => binding);
  const bindings = names.map((_, index) => stateBinding(offset + index));
  const variables = new Map(
    names.map((binding, index) => [binding, bindings[index]])
  );
  if (variables.size !== names.length) {
    return undefined;
  }
  const next = printedLoopUpdates(updates, names, variables, fail);
  return {
    ordered: true,
    rows: [{ key: 0, row: initials.map(({ value }) => value.value) }],
    bindings,
    guard: condition(loop.condition, variables, fail, false),
    next,
    result: integerExpression(output.value, variables, fail, false),
  };
}

function printedLoopUpdates(updates, names, variables, fail) {
  const assignedValue = (update, binding) => {
    if (
      update.kind !== 'Assignment' ||
      update.operator !== '=' ||
      update.name !== binding
    ) {
      fail('expected one assignment per state variable');
    }
    return update.value;
  };
  const integer = (expression) =>
    integerExpression(expression, variables, fail, false);
  if (names.length === 1 && updates.length === 1) {
    return [integer(assignedValue(updates[0], names[0]))];
  }
  if (updates.length !== names.length * 2) {
    return fail('expected simultaneous state updates');
  }
  const temporaries = new Set();
  return names.map((binding, index) => {
    const declaration = updates[index];
    const assignmentValue = assignedValue(
      updates[names.length + index],
      binding
    );
    if (
      declaration.kind !== 'Declaration' ||
      declaration.type !== 'integer' ||
      variables.has(declaration.name) ||
      temporaries.has(declaration.name) ||
      assignmentValue.kind !== 'Name' ||
      assignmentValue.name !== declaration.name
    ) {
      return fail('expected simultaneous state updates');
    }
    temporaries.add(declaration.name);
    return integer(declaration.value);
  });
}

export function planSqliteRecurrences(program) {
  const fail = (message) => {
    throw new UnsupportedRecurrence(message);
  };
  try {
    const inputs = integerCallInputs(program, fail);
    if (!inputs) {
      return printedLoopPlans(program, fail);
    }
    const { function_, rows } = inputs;
    const recurrence = recoveredPlan(function_, rows, fail);
    const plan =
      recurrence ??
      countdownPlan(function_, rows) ??
      countedPlan(function_, rows, fail) ??
      localPlan(function_, rows, fail) ??
      controlPlan(function_, rows, fail);
    if (plan) {
      validateTransitions(plan, fail, !recurrence);
    }
    return plan && [plan];
  } catch (error) {
    if (!(error instanceof UnsupportedRecurrence)) {
      throw error;
    }
    return undefined;
  }
}

export const sqlBinding = (binding) => binding.replaceAll('-', '_');

// Bound both the recursive row count and total work constructing text.
export function boundedCountedOutput({ start, end, position, limit, value }) {
  const rows = Math.max(0, end - start);
  const copies = Math.max(0, (limit ?? end - 1) - position);
  return (
    value.length > 0 &&
    !/[\0\r\n\uD800-\uDFFF]/u.test(value) &&
    rows * (copies + 1) <= 20000 &&
    rows * (copies + 1) * (copies * value.length + 1) <= 8000000
  );
}

const unitLoopBody = (loop) =>
  loop.kind === 'CountingLoop' && !loop.step
    ? executable(loop.body?.statements)
    : undefined;

const finishesLine = (statement) =>
  statement.kind === 'Print' &&
  statement.newline === true &&
  statement.value?.kind === 'Text' &&
  statement.value.value === '';

function countedOutputShape(program) {
  const statements = executable(closedMain(program));
  if (program.functions?.length || statements?.length !== 1) {
    return undefined;
  }
  const [outer] = statements;
  const outerBody = unitLoopBody(outer);
  if (outerBody?.length !== 2) {
    return undefined;
  }
  const [inner, flush] = outerBody;
  const body = unitLoopBody(inner);
  if (
    body?.length !== 1 ||
    body[0].kind !== 'Print' ||
    body[0].newline ||
    !finishesLine(flush)
  ) {
    return undefined;
  }
  return { outer, inner, written: body[0].value };
}

const nonnegativeBound = (part) =>
  portableInteger(part, false) && part.value >= 0 ? part.value : undefined;

const projectionIndex = 'sqlite-index';
const rejectProjection = (message) => {
  throw new UnsupportedRecurrence(message);
};

function projectionBranch(branch) {
  if (branch?.kind === 'If') {
    return branch;
  }
  const statements = executable(branch?.statements);
  return statements?.length === 1 ? statements[0] : undefined;
}

function projectedValue(statement, columns, depth) {
  const fail = rejectProjection;
  if (statement?.kind === 'Print' && statement.newline === true) {
    return statement.value.kind === 'Text'
      ? statement.value
      : integerExpression(statement.value, columns, fail, false);
  }
  if (depth && statement?.kind === 'If') {
    const yes = projectionBranch(statement.then);
    const no = projectionBranch(statement.otherwise);
    if (yes && no) {
      return choice(
        condition(statement.condition, columns, fail, false),
        projectedValue(yes, columns, depth - 1),
        projectedValue(no, columns, depth - 1)
      );
    }
  }
  return fail('expected one complete line in each branch of the range');
}

export function readProjection(expression, column, fail) {
  const columns = new Map([[column, projectionIndex]]);
  const convert = (value, depth) => {
    if (value.kind === 'Choice') {
      if (depth === 0) {
        return fail('too many nested SQLite projection branches');
      }
      return choice(
        condition(value.test, columns, fail),
        convert(value.then, depth - 1),
        convert(value.otherwise, depth - 1)
      );
    }
    return value.kind === 'Text'
      ? text(value.value)
      : integerExpression(value, columns, fail);
  };
  return convert(expression, branchLimit);
}

export function validateProjection({ start, end, result }, fail) {
  if (end - start > transitionLimit) {
    fail('too many rows in the SQLite range');
  }
  let remaining = 128;
  const pending = [result];
  while (pending.length) {
    const value = pending.pop();
    if (--remaining < 0 || value.operator === 'divide') {
      fail('expected a bounded SQLite projection without division');
    }
    if (value.kind === 'Text' && /[\0\uD800-\uDFFF]/u.test(value.value)) {
      fail('SQLite cannot preserve the projected text');
    }
    pending.push(
      ...[
        value.left,
        value.right,
        value.operand,
        value.test,
        value.then,
        value.otherwise,
      ].filter(Boolean),
      ...(value.arguments ?? [])
    );
  }
  const values = new Map();
  const evaluate = (value) => evaluateInteger(value, values, fail);
  let outputBudget = 8_000_000;
  for (let cursor = start; cursor < end; cursor++) {
    values.set(projectionIndex, cursor);
    let value = result;
    while (value.kind === 'Choice') {
      value = evaluateCondition(value.test, evaluate)
        ? value.then
        : value.otherwise;
    }
    const output = value.kind === 'Text' ? value.value : evaluate(value);
    if (
      Object.is(output, -0) ||
      (outputBudget -= String(output).length + 1) < 0
    ) {
      fail('SQLite cannot preserve the projected output within its budget');
    }
  }
}

function outputStatement(value) {
  if (value.kind === 'Choice') {
    return node('If', {
      condition: value.test,
      then: block([outputStatement(value.then)]),
      otherwise: block([outputStatement(value.otherwise)]),
    });
  }
  return node('Print', { value, newline: true });
}

export function liftProjection({ start, end, result }) {
  return node('CountingLoop', {
    variable: projectionIndex,
    start: number(start),
    end: number(end),
    body: block([outputStatement(result)]),
  });
}

export function planSqliteProjection(program) {
  const statements = executable(closedMain(program));
  if (program.functions?.length || statements?.length !== 1) {
    return undefined;
  }
  const [loop] = statements;
  const body = unitLoopBody(loop);
  if (body?.length !== 1) {
    return undefined;
  }
  const start = nonnegativeBound(loop.start);
  const end = nonnegativeBound(loop.end);
  if (start === undefined || end === undefined) {
    return undefined;
  }
  const columns = new Map([[loop.variable, projectionIndex]]);
  try {
    const result = projectedValue(body[0], columns, branchLimit);
    const plan = { start, end, result };
    validateProjection(plan, rejectProjection);
    return plan;
  } catch (error) {
    if (!(error instanceof UnsupportedRecurrence)) {
      throw error;
    }
    return undefined;
  }
}

export function planSqliteCountedOutput(program) {
  const shape = countedOutputShape(program);
  if (!shape) {
    return undefined;
  }
  const { outer, inner, written } = shape;
  if (
    written?.kind !== 'Text' ||
    asciiLowercase(outer.variable) === asciiLowercase(inner.variable)
  ) {
    return undefined;
  }
  const start = nonnegativeBound(outer.start);
  const end = nonnegativeBound(outer.end);
  const position = nonnegativeBound(inner.start);
  const limit = nonnegativeBound(inner.end);
  const dependent =
    inner.end.kind === 'Name' && inner.end.name === outer.variable;
  if (
    start === undefined ||
    end === undefined ||
    position === undefined ||
    (limit === undefined && !dependent)
  ) {
    return undefined;
  }
  const plan = {
    outer: outer.variable,
    inner: inner.variable,
    start,
    end,
    position,
    limit,
    value: written.value,
  };
  return boundedCountedOutput(plan) ? plan : undefined;
}

// Window evaluation may retain a partial row for every counter.
export function boundedPeriodicOutput({ start, end, period, separator }) {
  const rows = end - start;
  const width = String(end - 1).length + separator.length;
  return (
    isCompleteLineRange(start, end, period, separator) &&
    rows <= transitionLimit &&
    rows * Math.min(rows, period) * width <= 8000000 &&
    sqliteWritesUnescaped(separator)
  );
}

export function planSqlitePeriodicOutput(program) {
  const statements = executable(closedMain(program));
  if (program.functions?.length || statements?.length !== 1) {
    return undefined;
  }
  const match = restartOutput(statements[0]);
  if (!match) {
    return undefined;
  }
  const { start, end, period, separator } = match;
  const plan = { start, end, period, separator: separator.value };
  return boundedPeriodicOutput(plan) ? plan : undefined;
}

export function liftPeriodicOutput({ start, end, period, separator }) {
  const index = name(projectionIndex);
  const condition = binary(
    'equal',
    binary('remainder', index, number(period)),
    number(0)
  );
  const value = node('Interpolation', {
    parts: [index, text(separator)],
    type: 'text',
  });
  return node('CountingLoop', {
    variable: projectionIndex,
    start: number(start),
    end: number(end),
    body: block([
      node('If', {
        condition,
        then: block([
          node('Print', { value: index, newline: true }),
          node('LoopControl', { action: 'continue' }),
        ]),
      }),
      node('Print', { value, newline: false }),
    ]),
  });
}

export function normalizeSqliteRecurrence(program) {
  const repetitions = planRepetitions(program);
  if (repetitions) {
    const [fn, ...statements] = liftRepetitions(repetitions);
    return {
      ...program,
      functions: [fn],
      main: { ...program.main, statements },
    };
  }
  const list = planIntegerList(program);
  if (list) {
    return {
      ...program,
      functions: [],
      main: { ...program.main, statements: liftIntegerList(list) },
    };
  }
  const periodicOutput = planSqlitePeriodicOutput(program);
  if (periodicOutput) {
    return {
      ...program,
      main: {
        ...program.main,
        statements: [liftPeriodicOutput(periodicOutput)],
      },
    };
  }
  const projection = planSqliteProjection(program);
  if (projection) {
    return {
      ...program,
      main: { ...program.main, statements: [liftProjection(projection)] },
    };
  }
  const plans = planSqliteRecurrences(program);
  if (!plans) {
    return program;
  }
  const lifted = plans.flatMap((plan) => liftRecursion(plan).statements);
  const functions = plans[0].ordered ? [] : lifted.splice(0, 1);
  return {
    ...program,
    functions,
    main: { ...program.main, statements: lifted },
  };
}
