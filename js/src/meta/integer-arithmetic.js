// Rounding modes are semantic operations; helpers lower them to native ones.
import { planActions } from './sqlite-actions.js';
import data from '../../../data/integer-arithmetic.json' with { type: 'json' };
import { node, number, rewrite, walk, sameMeaning } from './tree.js';

const helperBodies = Object.entries(data.helpers).map(
  ([operator, template]) => [
    operator,
    [
      template.body,
      // Legacy helpers spell the local "result", which Nim reserves.
      rewrite(template.body, (item) =>
        item.name === 'quotient' ? { ...item, name: 'result' } : item
      ),
    ],
  ]
);

export const floorDivision = (id) => data.floorDivision.includes(id);
export const floorModulo = (id) => data.floorModulo.includes(id);

const C_ZERO_OPERATORS = ['divide', 'remainder'];
const MACHINE_ZERO_OPERATORS = [...C_ZERO_OPERATORS, 'multiply'];
const hasSignedZero = (id) => ['javascript', 'typescript'].includes(id);
const normalizesSourceIntegerZero = (from, to) =>
  ['c', 'cpp', 'objc'].includes(from) && hasSignedZero(to);

function mayProduceNegativeZero({ operator, left, right }) {
  if (left.kind !== 'Number' || right.kind !== 'Number') {
    return true;
  }
  const dividend = left.value + 0;
  const divisor = right.value + 0;
  const values = {
    divide: () => Math.trunc(dividend / divisor),
    remainder: () => dividend % divisor,
    multiply: () => dividend * divisor,
  };
  return Object.is(values[operator](), -0);
}

function normalizeIntegerZero(item) {
  // In JavaScript, -0 + 0 is +0 and evaluates the integer operation once.
  return item.type === 'integer' && mayProduceNegativeZero(item)
    ? node('Binary', {
        operator: 'add',
        left: item,
        right: { ...number(0), type: 'integer' },
        type: 'integer',
      })
    : item;
}

function normalizeIntegerZeros(program, operators) {
  return rewrite(program, (item) =>
    item.kind === 'Binary' && operators.includes(item.operator)
      ? normalizeIntegerZero(item)
      : item
  );
}

export function normalizeMachineIntegerZero(program, id) {
  return hasSignedZero(id)
    ? normalizeIntegerZeros(program, MACHINE_ZERO_OPERATORS)
    : program;
}

export function normalizeSourceIntegerZero(program, from, to) {
  return normalizesSourceIntegerZero(from, to)
    ? normalizeIntegerZeros(program, C_ZERO_OPERATORS)
    : program;
}

const native = (operator, id, type) => {
  switch (operator) {
    case 'power':
      return type !== 'integer' || !data.integerPower.includes(id);
    case 'divide':
      return !floorDivision(id);
    case 'floorDivide':
      return floorDivision(id);
    case 'remainder':
      return !floorModulo(id);
    case 'modulo':
      return floorModulo(id);
    default:
      return true;
  }
};

export function lowerIntegerArithmetic(program, { from, to: id, target }) {
  if (
    id === 'sql' &&
    planActions(program)?.some(({ op }) => op === 'scalar-floorDivide')
  ) {
    return program;
  }
  const used = new Set();
  walk(program, (current) => {
    if (current.name) {
      used.add(current.name);
    }
    if (current.variable) {
      used.add(current.variable);
    }
    if (current.kind === 'Call') {
      used.add(current.callee);
    }
    if (current.kind === 'Function') {
      current.parameters.forEach((p) => used.add(p.name));
    }
    if (['Lambda', 'BlockLambda'].includes(current.kind)) {
      current.parameters.forEach((p) => used.add(p));
    }
  });
  const names = new Map();
  const functions = [];
  const helper = (operator) => {
    if (names.has(operator)) {
      return names.get(operator);
    }
    const template = data.helpers[operator];
    let callee = template.name;
    for (let suffix = 2; used.has(callee); suffix += 1) {
      callee = `${template.name}-${suffix}`;
    }
    used.add(callee);
    names.set(operator, callee);
    // The helper already corrects signed zero. Keep its algorithm recognizable.
    const definition = lower({ ...template, name: callee }, false);
    functions.push(definition);
    return callee;
  };
  const lower = (tree, normalizeZero) =>
    rewrite(tree, (current) => {
      if (
        normalizeZero &&
        current.kind === 'Binary' &&
        C_ZERO_OPERATORS.includes(current.operator)
      ) {
        return normalizeIntegerZero(current);
      }
      if (
        current.kind !== 'Binary' ||
        native(current.operator, id, current.type)
      ) {
        return current;
      }
      if (current.type === 'real') {
        if (current.operator === 'remainder') {
          return current;
        }
        throw new Error(
          `Real ${current.operator} has no verified lowering for ${target}`
        );
      }
      if (
        id === 'sql' &&
        ['modulo', 'floorDivide'].includes(current.operator)
      ) {
        return current;
      }
      return node('Call', {
        callee: helper(current.operator),
        arguments: [current.left, current.right],
        type: 'integer',
      });
    });
  const lowered = lower(program, normalizesSourceIntegerZero(from, id));
  return functions.length
    ? { ...lowered, functions: [...functions, ...lowered.functions] }
    : lowered;
}

// Recognize the full algorithm, not its name. Reject rebinding and escaping.
export function raiseIntegerArithmetic(program) {
  let current = program;
  for (;;) {
    const candidates = new Map();
    const definitions = new Map();
    for (const item of current.functions ?? []) {
      definitions.set(item.name, (definitions.get(item.name) ?? 0) + 1);
      if (
        !item.name.startsWith('ut-integer-') ||
        item.documentation ||
        item.parameters.length !== 2 ||
        item.parameters.some((p, i) => p.name !== ['first', 'second'][i]) ||
        item.returnType !== 'integer'
      ) {
        continue;
      }
      for (const [operator, bodies] of helperBodies) {
        if (bodies.some((body) => sameMeaning(item.body, body))) {
          candidates.set(item.name, operator);
        }
      }
    }
    for (const [name, count] of definitions) {
      if (count !== 1) {
        candidates.delete(name);
      }
    }
    walk(current, (item) => {
      if (
        [
          'Name',
          'FunctionReference',
          'Declaration',
          'Assignment',
          'Catch',
        ].includes(item.kind)
      ) {
        candidates.delete(item.name);
      }
      if (item.variable) {
        candidates.delete(item.variable);
      }
      if (item.kind === 'Function') {
        item.parameters.forEach((p) => candidates.delete(p.name));
      }
      if (['Lambda', 'BlockLambda'].includes(item.kind)) {
        item.parameters.forEach((p) => candidates.delete(p));
      }
      if (item.kind === 'Call') {
        const exponent = item.arguments[1];
        // The integer helper returns 1 for negative exponents. A source
        // function outside the literal domain must retain that behavior.
        if (
          item.arguments.length !== 2 ||
          (candidates.get(item.callee) === 'power' &&
            (exponent.kind !== 'Number' ||
              exponent.type === 'real' ||
              !Number.isSafeInteger(exponent.value) ||
              exponent.value < 0))
        ) {
          candidates.delete(item.callee);
        }
      }
    });
    if (!candidates.size) {
      return current;
    }
    current = rewrite(
      {
        ...current,
        functions: current.functions.filter((f) => !candidates.has(f.name)),
      },
      (item) =>
        item.kind === 'Call' && candidates.has(item.callee)
          ? node('Binary', {
              operator: candidates.get(item.callee),
              left: item.arguments[0],
              right: item.arguments[1],
              type: 'integer',
            })
          : item
    );
  }
}
