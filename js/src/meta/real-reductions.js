// A closed sum or sum of squares. Match the entire computation, including
// the call sites, so specialization cannot discard observable effects.
import { block, node, number, sameMeaning, walk } from './tree.js';
import { closedMain, executable } from './sql-recurrence.js';

const real = (value) => ({ ...number(value), type: 'real' });
const variable = (name, type = 'real') => node('Name', { name, type });
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right, type: 'real' });
const arrayType = 'array<real>';
const callee = 'reduce-vector';

function definition(squared, name, vector, sum, item) {
  const x = variable(item);
  const term = squared ? binary('multiply', x, x) : x;
  return node('Function', {
    name,
    parameters: [{ name: vector, type: arrayType }],
    returnType: 'real',
    comments: [],
    blankAfter: true,
    body: block([
      node('Declaration', {
        name: sum,
        type: 'real',
        value: real(0),
        mutable: true,
      }),
      node('ForEach', {
        variable: item,
        type: 'real',
        array: variable(vector, arrayType),
        body: block([
          node('Assignment', {
            name: sum,
            operator: '=',
            value: binary('add', variable(sum), term),
          }),
        ]),
      }),
      node('Return', { value: variable(sum) }),
    ]),
  });
}

function operation(fn) {
  const [param] = fn?.parameters ?? [];
  const [init, loop] = executable(fn?.body?.statements) ?? [];
  const names = [param?.name, init?.name, loop?.variable];
  if (
    param?.type !== arrayType ||
    fn.returnType !== 'real' ||
    !names.every(Boolean) ||
    new Set(names).size !== 3
  ) {
    return undefined;
  }
  return [false, true].find((squared) =>
    sameMeaning(fn, definition(squared, fn.name, ...names))
  );
}

// With 4096 elements, |x| <= 1024 and x a multiple of 2^-10, every
// partial sum times 2^20 is an integer of magnitude at most 2^52.
export function validVectors(rows) {
  let left = 4096;
  return (
    rows.length > 0 &&
    rows.length <= 256 &&
    rows.every((row) => {
      left -= row.length;
      return (
        left >= 0 &&
        row.every(
          (x) =>
            Math.abs(x) <= 1024 &&
            Number.isInteger(x * 1024) &&
            !Object.is(x, -0)
        )
      );
    })
  );
}

function literal(expr, constants) {
  if (
    expr?.kind === 'ArrayLiteral' &&
    expr.elements.length <= 4096 &&
    expr.elements.every(
      (item) =>
        item.kind === 'Number' ||
        (item.kind === 'Name' && constants?.has(item.name))
    )
  ) {
    return expr.elements.map((item) =>
      item.kind === 'Number' ? item.value : constants.get(item.name)
    );
  }
  if (
    expr?.kind === 'NewArray' &&
    expr.length?.kind === 'Number' &&
    expr.fill?.kind === 'Number'
  ) {
    const n = expr.length.value;
    if (Number.isInteger(n) && n >= 0 && n <= 4096) {
      return Array(n).fill(expr.fill.value);
    }
  }
  return undefined;
}

function printed(statement, fn, arrays) {
  const call = statement.value;
  if (
    statement.kind !== 'Print' ||
    !statement.newline ||
    call?.kind !== 'Call' ||
    call.callee !== fn.name ||
    call.arguments.length !== 1
  ) {
    return undefined;
  }
  const [arg] = call.arguments;
  return arg.kind === 'Name' && !arg.parts
    ? arrays.get(arg.name)
    : literal(arg);
}

function vectorDeclaration(statement, arrays) {
  return (
    statement.kind === 'Declaration' &&
    statement.type === arrayType &&
    !arrays.has(statement.name)
  );
}

export function planReduction(program) {
  if (program.functions?.length !== 1) {
    return undefined;
  }
  const [fn] = program.functions;
  const squared = operation(fn);
  const body = executable(closedMain(program));
  if (squared === undefined || !body?.length || body.length > 512) {
    return undefined;
  }
  const arrays = new Map();
  const rows = [];
  let budget = 4096;
  let outputs = 4096;
  for (const statement of body) {
    if (vectorDeclaration(statement, arrays)) {
      const row = literal(statement.value);
      if (!row || (budget -= row.length) < 0) {
        return undefined;
      }
      arrays.set(statement.name, row);
    } else {
      const row = printed(statement, fn, arrays);
      if (!row || (outputs -= row.length) < 0) {
        return undefined;
      }
      rows.push(row);
    }
  }
  return validVectors(rows) ? { squared, rows } : undefined;
}

export function liftReduction({ squared, rows }) {
  const declarations = [];
  const outputs = [];
  for (const [index, row] of rows.entries()) {
    const name = `vector${index}`;
    const value = row.length
      ? node('ArrayLiteral', { elements: row.map(real), type: arrayType })
      : node('NewArray', {
          length: { ...number(0), type: 'integer' },
          fill: real(0),
          type: arrayType,
        });
    declarations.push(
      node('Declaration', { name, type: arrayType, value, mutable: false })
    );
    outputs.push(
      node('Print', {
        newline: true,
        value: node('Call', {
          callee,
          arguments: [variable(name, arrayType)],
          type: 'real',
        }),
      })
    );
  }
  return node('Program', {
    comments: [],
    imports: [],
    functions: [definition(squared, callee, 'vector', 'total', 'coordinate')],
    main: block([...declarations, ...outputs]),
  });
}

export function normalizeReduction(program, target) {
  const plan = ['bash', 'sql'].includes(target) && planReduction(program);
  return plan ? liftReduction(plan) : program;
}

// Keep the original four-operation helper readable alongside the extended
// scalar helper. Codes are one-based and local to each awk definition.
export const bashOperators = {
  RealArithmetic: ['add', 'subtract', 'multiply', 'realDivide'],
  RealScalar: [
    'remainder',
    'power',
    'negate',
    'equal',
    'notEqual',
    'less',
    'lessOrEqual',
    'greater',
    'greaterOrEqual',
  ],
};

export function bashRealHelper(item) {
  if (
    item.kind === 'Unary' &&
    item.operator === 'negate' &&
    item.type === 'real'
  ) {
    return 'RealScalar';
  }
  if (item.kind !== 'Binary') {
    return undefined;
  }
  if (
    item.type === 'real' &&
    bashOperators.RealArithmetic.includes(item.operator)
  ) {
    return 'RealArithmetic';
  }
  const types = [item.left.type, item.right.type];
  if (
    // Named integer exponents can be negative. Only powers inferred as
    // integer-valued can safely stay in Bash arithmetic expansion.
    (types.includes('real') ||
      (item.operator === 'power' && item.type === 'real')) &&
    types.every((type) => ['integer', 'real'].includes(type)) &&
    bashOperators.RealScalar.includes(item.operator)
  ) {
    return 'RealScalar';
  }
  return undefined;
}
const arithmeticNodes = new Set([
  'Parameter',
  'Comment',
  'Blank',
  'Block',
  'Program',
  'Return',
  'Call',
  'Evaluate',
  'Print',
  'Length',
  'AbsoluteValue',
  'Name',
  'Declaration',
  'Assignment',
  'Text',
]);

function numericUpdate(update, element) {
  const sum = update.value;
  const term = sum?.right;
  return (
    update.kind === 'Assignment' &&
    sum?.operator === 'add' &&
    sum.left.name === update.name &&
    (term.name === element ||
      (term.operator === 'multiply' &&
        term.left.name === element &&
        term.right.name === element))
  );
}

function boundedVector(value, constants) {
  const row = literal(value, constants);
  return !!row && validVectors([row]);
}

// Array fill and for-each have already become counting loops here. A
// reduction may load one element and add it or its square to a local sum.
function numericLoop({ variable, start, end, body }) {
  if (start.kind !== 'Number' || start.value !== 0) {
    return false;
  }
  const steps = executable(body.statements);
  const [load, update] = steps;
  if (steps.length === 1 && load.kind === 'IndexAssignment') {
    return (
      load.index.name === variable &&
      boundedVector(node('NewArray', { length: end, fill: load.value }))
    );
  }
  return (
    steps.length === 2 &&
    end.type === 'integer' &&
    load.kind === 'Declaration' &&
    load.value?.kind === 'Index' &&
    load.value.index.name === variable &&
    numericUpdate(update, load.name)
  );
}

export function bashRealFormatter(item) {
  return (
    item.returnType === 'text' &&
    item.parameters.some((p) => ['real', arrayType].includes(p.type))
  );
}

function numericFunction(item) {
  const formatter = bashRealFormatter(item);
  let prints = false;
  if (formatter || item.parameters.some((p) => p.type === arrayType)) {
    walk(item.body, (child) => {
      prints ||= child.kind === 'Print';
    });
  }
  return (
    !prints &&
    item.parameters.every((p) =>
      ['integer', 'real', 'array', arrayType].includes(p.type)
    ) &&
    (['integer', 'real', 'array', arrayType].includes(item.returnType) ||
      formatter)
  );
}

function numericBinary(item) {
  if (!bashRealHelper(item)) {
    return (
      item.type !== 'real' &&
      item.left.type === 'integer' &&
      item.right.type === 'integer'
    );
  }
  return (
    !['realDivide', 'remainder'].includes(item.operator) ||
    (item.right.kind === 'Number' && item.right.value !== 0)
  );
}

// An elif test has no preceding statement in which to lift a call.
function numericCondition({ condition, otherwise }) {
  return (
    condition.type === 'boolean' &&
    !(otherwise?.kind === 'If' && bashRealHelper(otherwise.condition))
  );
}

// From a finite literal, division by at least two drops below one in
// at most 1024 iterations. Return the number of loops this proves safe.
function scalingLoops({ condition, body }, bounds) {
  const { left, right, operator } = condition;
  const steps = executable(body.statements);
  if (
    !['greater', 'greaterOrEqual'].includes(operator) ||
    left.kind !== 'Name' ||
    left.type !== 'real' ||
    !bounds.has(left.name) ||
    right.kind !== 'Number' ||
    right.value < 1
  ) {
    return 0;
  }
  const [scale, count] = steps;
  if (
    shrinksValue(scale, left.name) &&
    (steps.length === 1 ||
      (steps.length === 2 &&
        bounds.get(count.name) === 0 &&
        unitCounter(count)))
  ) {
    return 1;
  }
  return digitSteps(steps, left.name, bounds) ? 2 : 0;
}

// The inner loop may only count and subtract the current place. Since
// place >= 1 and the remainder is bounded by 1024, all passes together
// can execute at most 1024 subtractions.
function digitSteps(steps, place, bounds) {
  const [init, loop, append, mark] = steps;
  return (
    (steps.length === 4 || steps.length === 5) &&
    init.kind === 'Declaration' &&
    init.type === 'integer' &&
    init.value?.kind === 'Number' &&
    init.value.value === 0 &&
    loop.kind === 'While' &&
    new Set([place, init.name, append.name, loop.condition.left?.name]).size ===
      4 &&
    subtractsPlace(loop, place, init.name, bounds) &&
    appendsField(append, init.name) &&
    (steps.length === 4 || appendsMark(mark, append.name, place)) &&
    shrinksValue(steps.at(-1), place)
  );
}

function subtractsPlace({ condition, body }, place, digit, bounds) {
  const { left, right, operator } = condition;
  if (
    operator !== 'greaterOrEqual' ||
    left.kind !== 'Name' ||
    left.type !== 'real' ||
    right.kind !== 'Name' ||
    right.name !== place ||
    !validVectors([[bounds.get(left.name)]])
  ) {
    return false;
  }
  const steps = executable(body.statements);
  const [count, update] = steps;
  return (
    steps.length === 2 &&
    count.name === digit &&
    unitCounter(count) &&
    update.kind === 'Assignment' &&
    update.name === left.name &&
    update.value?.operator === 'subtract' &&
    sameMeaning(update.value.left, left) &&
    sameMeaning(update.value.right, right)
  );
}

function appendsField(item, digit) {
  const parts = item.value?.parts;
  return (
    item.kind === 'Assignment' &&
    item.value?.kind === 'Interpolation' &&
    parts.length === 2 &&
    parts[0].kind === 'Name' &&
    parts[0].name === item.name &&
    (digit === undefined
      ? parts[1].kind === 'Text'
      : parts[1].kind === 'Name' && parts[1].name === digit)
  );
}

function appendsMark(item, text, place) {
  if (
    item.kind !== 'If' ||
    item.otherwise ||
    item.condition.operator !== 'equal' ||
    item.condition.left.kind !== 'Name' ||
    item.condition.left.name !== place ||
    item.condition.right.kind !== 'Number'
  ) {
    return false;
  }
  const steps = executable(item.then.statements);
  return steps.length === 1 && steps[0].name === text && appendsField(steps[0]);
}

function shrinksValue(scale, name) {
  const value = scale?.value;
  return (
    scale?.kind === 'Assignment' &&
    scale.name === name &&
    value?.operator === 'realDivide' &&
    value.left.kind === 'Name' &&
    value.left.name === name &&
    value.right.kind === 'Number' &&
    value.right.value >= 2
  );
}

function unitCounter(count) {
  const value = count.value;
  return (
    count.kind === 'Assignment' &&
    value?.type === 'integer' &&
    ['add', 'subtract'].includes(value.operator) &&
    value.left.kind === 'Name' &&
    value.left.name === count.name &&
    value.right.kind === 'Number' &&
    value.right.value === 1
  );
}

// A successful comparison bounds the assigned product by the limit.
// Keep the new upper bound for subsequent loops. Only values already
// at least one can grow, so a zero bound still proves a fresh counter.
function growingScale({ condition, body }, bounds) {
  const { operator, left, right } = condition;
  const steps = executable(body.statements);
  const [update] = steps;
  if (
    !['greater', 'greaterOrEqual'].includes(operator) ||
    !['Name', 'Number'].includes(left.kind) ||
    right.operator !== 'multiply' ||
    right.left.kind !== 'Name' ||
    right.left.type !== 'real' ||
    right.right.kind !== 'Number' ||
    steps.length !== 1 ||
    update.kind !== 'Assignment' ||
    update.name !== right.left.name ||
    !sameMeaning(update.value, right)
  ) {
    return false;
  }
  const start = bounds.get(update.name);
  const limit = left.kind === 'Number' ? left.value : bounds.get(left.name);
  const maximum = growthBound(start, limit, right.right.value);
  if (maximum === undefined) {
    return false;
  }
  bounds.set(update.name, maximum);
  return true;
}

function growthBound(start, limit, factor) {
  const maximum = Math.max(start, limit);
  // The final failed test also multiplies. Require exact integers even there.
  return start >= 1 &&
    factor >= 2 &&
    [start, limit, factor, maximum * factor].every(Number.isSafeInteger)
    ? maximum
    : undefined;
}

function checkedLoops({ statements }) {
  let checked = 0;
  const bounds = new Map();
  for (const item of executable(statements)) {
    if (item.kind === 'While') {
      if (growingScale(item, bounds)) {
        checked++;
        continue;
      }
      checked += scalingLoops(item, bounds);
    }
    if (item.kind === 'Declaration' && item.value?.kind === 'Number') {
      rememberLiteral(bounds, item);
    } else {
      bounds.clear();
    }
  }
  return checked;
}

// A single real is formatted for a common library write. Its expression
// must still pass the normal arithmetic checks as the tree is walked.
function arithmeticInterpolation(parts) {
  return (
    (parts.length === 1 && parts[0].type === 'real') ||
    parts.every((part) => ['Text', 'Name'].includes(part.kind))
  );
}

function arithmeticNode(item, constants) {
  switch (item.kind) {
    case 'CountingLoop':
      return numericLoop(item);
    case 'Interpolation':
      return arithmeticInterpolation(item.parts);
    case 'If':
      return numericCondition(item);
    case 'Function':
      return numericFunction(item);
    case 'Index':
    case 'IndexAssignment':
      // Lowering array fills and for-each introduces untyped loop counters.
      return (
        item.index.type === 'integer' ||
        (item.index.kind === 'Name' && !item.index.type)
      );
    case 'ArrayLiteral':
      return item.type !== arrayType || boundedVector(item, constants);
    case 'Unary':
      return !!bashRealHelper(item);
    case 'Binary':
      return numericBinary(item);
    case 'Number':
      return Number.isFinite(item.value);
    default:
      return arithmeticNodes.has(item.kind);
  }
}
function integerPower(item) {
  return (
    item.kind === 'Binary' &&
    item.operator === 'power' &&
    item.type === 'real' &&
    item.left.type === 'integer' &&
    item.right.type === 'integer'
  );
}

function rememberLiteral(constants, item) {
  if (item.kind !== 'Declaration') {
    return;
  }
  if (item.value?.kind === 'Number') {
    constants.set(item.name, item.value.value);
  } else {
    constants.delete(item.name);
  }
}

// Only lift integer powers whose operands can be resolved in declaration
// order. Reject singular, overflowing and underflowing results before awk.
function boundedPowers(program) {
  const constants = new Map();
  function read(operand) {
    if (operand.kind === 'Number') {
      return operand.value;
    }
    if (operand.kind === 'Name') {
      return constants.get(operand.name);
    }
    // An exponent can itself be an integer power evaluated by Bash.
    // Check every intermediate before allowing the outer awk call.
    if (
      operand.kind === 'Binary' &&
      operand.operator === 'power' &&
      operand.type === 'integer'
    ) {
      const base = read(operand.left);
      const degree = read(operand.right);
      if (
        Number.isSafeInteger(base) &&
        Number.isSafeInteger(degree) &&
        degree >= 0
      ) {
        return base ** degree;
      }
    }
  }
  if (!program.main || program.functions?.length) {
    return false;
  }
  for (const statement of executable(program.main?.statements) ?? []) {
    if (!['Declaration', 'Print'].includes(statement.kind)) {
      return false;
    }
    let safe = true;
    walk(statement, (item) => {
      if (!integerPower(item)) {
        return;
      }
      const base = read(item.left);
      const degree = read(item.right);
      const result = base ** degree;
      safe &&=
        Number.isSafeInteger(base) &&
        Number.isSafeInteger(degree) &&
        Number.isFinite(result) &&
        Math.abs(result) <= Number.MAX_SAFE_INTEGER &&
        (result !== 0 || base === 0);
    });
    if (!safe) {
      return false;
    }
    rememberLiteral(constants, statement);
  }
  return true;
}

const formattedTypes = new Set(['text', 'integer', 'real', 'array', arrayType]);

function formattedBinary(item) {
  return (
    numericBinary(item) ||
    (item.operator === 'realDivide' && item.right.kind !== 'Number') ||
    (['and', 'or', 'equal', 'notEqual'].includes(item.operator) &&
      item.left.type === 'boolean' &&
      item.right.type === 'boolean')
  );
}

const formattedNodes = {
  Function: (item) =>
    item.parameters.every((p) => formattedTypes.has(p.type)) &&
    formattedTypes.has(item.returnType),
  ArrayLiteral: (item) =>
    item.type !== arrayType ||
    item.elements.every((e) => ['real', 'integer'].includes(e.type)),
  Binary: formattedBinary,
  Unary: (item) =>
    item.operator === 'negate' && ['real', 'integer'].includes(item.type),
  Interpolation: (item) =>
    item.parts.every((part) => ['integer', 'text'].includes(part.type)),
  Print: (item) => item.value.type === 'text',
};

function iterativeFormatter(fn) {
  if (!bashRealFormatter(fn)) {
    return false;
  }
  let iterates = false;
  walk(fn.body, (item) => {
    iterates ||= ['CountingLoop', 'While'].includes(item.kind);
  });
  return iterates;
}

// Numeric kernels can consume and produce non-dyadic values when their
// output is formatted by the program itself. Keep binary64 intermediates
// in awk and never expose the shell's decimal spelling as user output.
function formattedArithmetic(program) {
  if (!program.functions?.some(iterativeFormatter)) {
    return false;
  }
  let supported = true;
  let output = false;
  walk(program, (item) => {
    output ||= ['WriteFile', 'Print'].includes(item.kind);
    if (
      ![
        'CountingLoop',
        'While',
        'LoopControl',
        'TextCompare',
        'TextLength',
        'TextItem',
        'WriteFile',
      ].includes(item.kind)
    ) {
      supported &&= (formattedNodes[item.kind] ?? arithmeticNode)(item);
    }
  });
  return supported && output;
}

export function bashArithmetic(program) {
  let supported = true;
  let checkPowers = false;
  let unchecked = 0;
  // Only resolve earlier numeric bindings in a single straight-line scope.
  // The emitter still writes the variable, preserving its type on readback.
  const constants = new Map();
  const straight =
    !program.functions?.length &&
    program.main &&
    executable(program.main.statements).every(({ kind }) =>
      ['Declaration', 'IndexAssignment', 'Print'].includes(kind)
    );
  walk(program, (item) => {
    if (straight) {
      rememberLiteral(constants, item);
    }
    // Walk visits children first. Only a containing block can prove
    // the starting value, so an isolated loop remains unsupported.
    if (item.kind === 'While') {
      unchecked++;
      return;
    }
    if (unchecked && item.kind === 'Block') {
      unchecked -= checkedLoops(item);
    }
    supported &&= arithmeticNode(item, constants);
    checkPowers ||= integerPower(item);
  });
  return (
    ((supported && unchecked === 0) || formattedArithmetic(program)) &&
    (!checkPowers || boundedPowers(program))
  );
}
