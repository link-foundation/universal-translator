// Languages without a boolean type (Perl, and machine code) return truth
// values as the integers 0 and 1. A function reads as returning a boolean
// when every value it returns is 0, 1 or a truth value and every call to it
// is used as a condition. A function nobody calls must return at least one
// truth value besides 0 and 1: `return 1` alone is a number. Its literal
// returns then become false and true.

import { inheritOrigin } from '../translation/source-origins.js';
import { node, number, rewrite, walk } from './tree.js';

const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
]);

const isZero = (expression) =>
  expression?.kind === 'Number' && expression.value === 0;

const isBit = (expression) =>
  expression?.kind === 'Number' && [0, 1].includes(expression.value);

function isTruthValue(expression, truthFunctions) {
  switch (expression?.kind) {
    case 'Boolean':
      return true;
    case 'Unary':
      return expression.operator === 'not';
    case 'Call':
      return truthFunctions.has(expression.callee);
    case 'Binary':
      return (
        comparisons.has(expression.operator) ||
        ['and', 'or'].includes(expression.operator)
      );
    default:
      return false;
  }
}

// `call != 0` and `call == 0` test a truth value written as an integer.
const isZeroTest = (expression) =>
  expression?.kind === 'Binary' &&
  ['equal', 'notEqual'].includes(expression.operator) &&
  expression.left?.kind === 'Call' &&
  isZero(expression.right);

// Count each use per function name. The same call node may occur in
// both a condition and a value expression.
function callUses(program, zeroOnly) {
  const asCondition = new Map();
  const count = (map, callee) => map.set(callee, (map.get(callee) ?? 0) + 1);
  const conditions = (expression) => {
    if (!zeroOnly && expression?.kind === 'Call') {
      count(asCondition, expression.callee);
    } else if (isZeroTest(expression)) {
      count(asCondition, expression.left.callee);
    }
  };
  const all = new Map();
  walk(program, (current) => {
    if (current.kind === 'Call') {
      count(all, current.callee);
    }
    if (['If', 'While'].includes(current.kind)) {
      conditions(current.condition);
    }
    if (current.kind === 'Unary' && current.operator === 'not') {
      conditions(current.operand);
    }
    if (current.kind === 'Binary' && ['and', 'or'].includes(current.operator)) {
      conditions(current.left);
      conditions(current.right);
    }
  });
  // A direct recursive return forwards the result unchanged. There must
  // still be a real condition use and a nonrecursive base case.
  for (const fn of program.functions ?? []) {
    if (
      !asCondition.has(fn.name) ||
      all.get(fn.name) === asCondition.get(fn.name)
    ) {
      continue;
    }
    const values = returnedValues(fn.body);
    const recursive = values.filter((value) => selfCall(value, fn.name));
    if (recursive.length < values.length) {
      asCondition.set(fn.name, asCondition.get(fn.name) + recursive.length);
    }
  }
  return new Set(
    [...all]
      .filter(([callee, total]) => asCondition.get(callee) !== total)
      .map(([callee]) => callee)
  );
}

function selfCall(value, name) {
  return value?.kind === 'Call' && value.callee === name;
}

function returnedValues(body) {
  const values = [];
  walk(body, (current) => {
    if (current.kind === 'Return') {
      values.push(current.value);
    }
  });
  return values;
}

// An explicit numeric test can be compared with the recovered predicate
// only if no caller observes the number and no path can fall through.
function integerPredicate(item, called) {
  return (
    called.has(item.name) &&
    item.returnType === 'integer' &&
    item.body.statements.at(-1)?.kind === 'Return' &&
    returnedValues(item.body).every((v) => isBit(v) || selfCall(v, item.name))
  );
}

export function raiseTruthFunctions(program, { zeroOnly = false } = {}) {
  const functions = program.functions ?? [];
  const usedOtherwise = callUses(program, zeroOnly);
  const called = new Set();
  walk(program, (current) => {
    if (current.kind === 'Call') {
      called.add(current.callee);
    }
  });
  const candidates = functions.filter(
    (item) =>
      !usedOtherwise.has(item.name) &&
      (!zeroOnly || integerPredicate(item, called)) &&
      ['integer', 'boolean', undefined].includes(item.returnType)
  );
  // A function may return the result of another truth function, so the set
  // shrinks until every member returns only bits and truth values.
  let truthFunctions = new Set(candidates.map((item) => item.name));
  for (;;) {
    const kept = new Set(
      candidates
        .filter((item) => truthFunctions.has(item.name))
        .filter((item) => {
          const values = returnedValues(item.body);
          const truth = (value) => isTruthValue(value, truthFunctions);
          return (
            values.length > 0 &&
            values.every((value) => isBit(value) || truth(value)) &&
            (called.has(item.name) || values.some(truth))
          );
        })
        .map((item) => item.name)
    );
    if (kept.size === truthFunctions.size) {
      break;
    }
    truthFunctions = kept;
  }
  if (truthFunctions.size === 0) {
    return program;
  }
  const raiseReturns = (body) =>
    rewrite(body, (current) =>
      current.kind === 'Return' && isBit(current.value)
        ? {
            ...current,
            value: node('Boolean', { value: current.value.value === 1 }),
          }
        : current
    );
  const raiseTests = (tree) =>
    rewrite(tree, (current) => {
      if (!isZeroTest(current) || !truthFunctions.has(current.left.callee)) {
        return current;
      }
      return current.operator === 'notEqual'
        ? current.left
        : node('Unary', { operator: 'not', operand: current.left });
    });
  return raiseTests({
    ...program,
    functions: functions.map((item) =>
      truthFunctions.has(item.name)
        ? {
            ...item,
            body: raiseReturns(item.body),
            ...(item.returnType && { returnType: 'boolean' }),
          }
        : item
    ),
  });
}

// An integer inferred for an array element or an unresolved call is a
// fallback. A missing element or a failed match can still be nullish.
function dynamicValue(value, names) {
  return (
    value.kind === 'Index' ||
    (value.kind === 'Call' && !value.type) ||
    (value.kind === 'Name' && names.has(value.name))
  );
}

function dynamicNames(scope) {
  const names = new Set(['undefined', 'null']);
  const aliases = new Map();
  walk(scope, (item) => {
    if (!['Declaration', 'Assignment'].includes(item.kind) || !item.value) {
      return;
    }
    const { value, name } = item;
    if (dynamicValue(value, names)) {
      names.add(name);
    } else if (value.kind === 'Name') {
      const list = aliases.get(value.name) ?? [];
      list.push(name);
      aliases.set(value.name, list);
    }
  });
  // Set iteration includes newly discovered aliases and terminates on cycles.
  for (const name of names) {
    for (const alias of aliases.get(name) ?? []) {
      names.add(alias);
    }
  }
  return names;
}

export function normalizeNumericTests(program, language) {
  if (!['javascript', 'typescript'].includes(language)) {
    return normalizeScope(program, language);
  }
  const normalize = (scope) =>
    normalizeScope(scope, language, dynamicNames(scope));
  const { functions } = program;
  if (!functions?.length) {
    return normalize(program);
  }
  const main = normalize(inheritOrigin({ ...program, functions: [] }, program));
  main.functions = functions.map(normalize);
  return main;
}

// Test each operand only in a truth context. Replacing the operands of
// an ordinary Python or JavaScript `a or b` would change its returned value.
function normalizeScope(program, language, names) {
  function predicate(value) {
    if (value.kind === 'Binary' && ['and', 'or'].includes(value.operator)) {
      value.left = predicate(value.left);
      value.right = predicate(value.right);
    }
    if (
      (names && dynamicValue(value, names)) ||
      (value.type !== 'integer' &&
        !(language === 'objc' && value.type === 'real'))
    ) {
      return value;
    }
    return inheritOrigin(
      node('Binary', {
        operator: 'notEqual',
        left: value,
        right: { ...number(0), type: 'integer' },
        type: 'boolean',
      }),
      value
    );
  }
  return rewrite(program, (current) => {
    if (['If', 'While', 'Query'].includes(current.kind) && current.condition) {
      current.condition = predicate(current.condition);
    } else if (current.kind === 'Unary' && current.operator === 'not') {
      current.operand = predicate(current.operand);
    }
    return current;
  });
}

// Perl stores both bits and predicates in scalars. Double negation makes
// the Boolean intent explicit without turning ordinary counters into flags.
function mapBindings(current, transform) {
  if (current.kind === 'Call') {
    current.arguments = current.arguments.map(transform);
  } else if (current.kind === 'Binary') {
    current.left = transform(current.left);
    current.right = transform(current.right);
  } else if (
    ['Declaration', 'Assignment'].includes(current.kind) &&
    current.value
  ) {
    current.value = transform(current.value);
  }
  return current;
}

export function spellTruthBindings(program, words) {
  const negate = (operand) => node('Unary', { operator: 'not', operand });
  function spell(value) {
    if (value.kind !== 'Boolean') {
      return value;
    }
    const bit = Number(value.value);
    return words?.[value.value] === String(bit)
      ? inheritOrigin(negate(negate(number(bit))), value)
      : value;
  }
  return rewrite(program, (current) => mapBindings(current, spell));
}

const negation = (v) => v?.kind === 'Unary' && v.operator === 'not';

// Read the predicate itself wherever it occurs, including return expressions
// and collection elements. Only the literal bits carry this spelling.
export function readTruthBinding(value) {
  if (
    negation(value) &&
    negation(value.operand) &&
    value.operand.operand.kind === 'Number' &&
    [0, 1].includes(value.operand.operand.value)
  ) {
    return inheritOrigin(
      node('Boolean', { value: value.operand.operand.value === 1 }),
      value
    );
  }
  return value;
}
