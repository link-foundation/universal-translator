import { inheritOrigin } from '../translation/source-origins.js';
import { asciiLowercase } from './names.js';
import { name, node, number } from './tree.js';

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
  return binding && inheritOrigin(name(binding), expression);
}

export function integerExpression(expression, columns, fail, sql = true) {
  const sub = (operand) => integerExpression(operand, columns, fail, sql);
  switch (integerKind(expression, sql)) {
    case 'Number':
      if (portableInteger(expression, sql)) {
        return inheritOrigin(number(expression.value || 0), expression);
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

export const choice = (test, then, otherwise) => ({
  kind: 'Choice',
  test,
  then,
  otherwise,
});

export {
  transitionLimit,
  instructionLimit,
  recursiveCallLimit,
  binary,
  temporary,
  recurrenceName,
  portableInteger,
};
