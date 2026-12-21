import { asciiLowercase } from './names.js';
import { block, name, node, number } from './tree.js';

const arithmetic = {
  add: ['+', (left, right) => left + right],
  subtract: ['-', (left, right) => left - right],
  multiply: ['*', (left, right) => left * right],
  remainder: ['%', (left, right) => left % right],
};
const comparisons = {
  equal: ['=', (left, right) => left === right],
  notEqual: ['<>', (left, right) => left !== right],
  less: ['<', (left, right) => left < right],
  lessOrEqual: ['<=', (left, right) => left <= right],
  greater: ['>', (left, right) => left > right],
  greaterOrEqual: ['>=', (left, right) => left >= right],
};

export const indexedBindings = ['array', 'pass', 'cursor', 'index'];
const phase = {
  reset: ['pass', 'cursor'],
  advance: ['pass', 'cursor'],
  guard: ['pass', 'cursor'],
  update: ['pass', 'cursor', 'array'],
  select: ['index', 'array'],
  output: ['index', 'array'],
};
const literalSlots = [
  'length',
  'fill',
  'firstpass',
  'initial',
  'lastpass',
  'firstindex',
  'lastindex',
];

const safeInteger = (value) =>
  Number.isSafeInteger(value) && !Object.is(value, -0);
const integerLiteral = (part) =>
  part?.kind === 'Number' && part.type !== 'real' && safeInteger(part.value);
const binary = (operator, left, right) =>
  node('Binary', { operator, left, right });
const index = (array, offset) =>
  node('Index', { array: name(array), index: offset });

function indexOperand(part, array, sameName, sql) {
  if (!sql) {
    return part.kind === 'Index' && sameName(part.array, array)
      ? part.index
      : undefined;
  }
  if (part.kind !== 'Call' || asciiLowercase(part.callee) !== 'json_extract') {
    return undefined;
  }
  const [column, path] = part.arguments;
  if (part.arguments.length !== 2 || !sameName(column, array)) {
    return undefined;
  }
  if (path.kind !== 'Call' || asciiLowercase(path.callee) !== 'printf') {
    return undefined;
  }
  const [format, offset] = path.arguments;
  return path.arguments.length === 2 &&
    format.kind === 'Text' &&
    format.value === '$[%d]'
    ? offset
    : undefined;
}

function portableArithmetic(part, sub, sql) {
  if (part.kind === (sql ? 'SqlBinary' : 'Binary')) {
    const left = sub(part.left);
    const right = sub(part.right);
    return left && right && Object.hasOwn(arithmetic, part.operator)
      ? binary(part.operator, left, right)
      : undefined;
  }
  if (
    part.kind === (sql ? 'SqlUnary' : 'Unary') &&
    part.operator === 'negate'
  ) {
    const operand = sub(part.operand);
    return operand && operand.kind !== 'Number'
      ? node('Unary', { operator: 'negate', operand })
      : undefined;
  }
  return undefined;
}

function portableExpression(part, bindings, allowed, sql, depth = 32) {
  if (!part || depth === 0) {
    return undefined;
  }
  const key = sql ? asciiLowercase : (value) => value;
  const sub = (value) =>
    portableExpression(value, bindings, allowed, sql, depth - 1);
  const sameName = (part, spelling) =>
    part?.kind === 'Name' && !part.parts && key(part.name) === key(spelling);

  if (integerLiteral(part)) {
    return number(part.value);
  }
  if (part.kind === 'Name') {
    const binding = allowed.find(
      (field) => field !== 'array' && sameName(part, bindings[field])
    );
    return binding && name(bindings[binding]);
  }
  if (allowed.includes('array')) {
    const offset = indexOperand(part, bindings.array, sameName, sql);
    if (offset) {
      const position = sub(offset);
      return position && index(bindings.array, position);
    }
  }
  return portableArithmetic(part, sub, sql);
}

export function indexedExpression(slot, part, bindings, sql = false) {
  if (literalSlots.includes(slot)) {
    return integerLiteral(part) ? number(part.value) : undefined;
  }
  const allowed = phase[slot];
  if (slot !== 'guard' && slot !== 'select') {
    return portableExpression(part, bindings, allowed, sql);
  }
  if (
    part?.kind !== (sql ? 'SqlBinary' : 'Binary') ||
    !Object.hasOwn(comparisons, part.operator)
  ) {
    return undefined;
  }
  const left = portableExpression(part.left, bindings, allowed, sql);
  const right = portableExpression(part.right, bindings, allowed, sql);
  return left && right ? binary(part.operator, left, right) : undefined;
}

export function validIndexedBindings(bindings) {
  const names = indexedBindings.map((key) => bindings[key]);
  return (
    names.every(
      (value) =>
        typeof value === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/u.test(value)
    ) &&
    new Set([...names.map(asciiLowercase), 'ut_position', 'ut_active']).size ===
      names.length + 2
  );
}

function evaluate(part, state, array) {
  const value = (sub) => {
    const result = evaluate(sub, state, array);
    return safeInteger(result) ? result : undefined;
  };
  switch (part.kind) {
    case 'Number':
      return part.value;
    case 'Name':
      return state.get(part.name);
    case 'Index':
      return array[value(part.index)];
    case 'Unary':
      return -value(part.operand);
    default: {
      const left = value(part.left);
      const right = value(part.right);
      if (!safeInteger(left) || !safeInteger(right)) {
        return undefined;
      }
      return (arithmetic[part.operator] ?? comparisons[part.operator])[1](
        left,
        right
      );
    }
  }
}

function boundedScan(index, state, value, budget) {
  for (let term = value('firstindex'); term < value('lastindex'); term += 1) {
    if (--budget < 0) {
      return false;
    }
    state.set(index, term);
    const selected = value('select');
    if (
      typeof selected !== 'boolean' ||
      (selected && !safeInteger(value('output')))
    ) {
      return false;
    }
  }
  return true;
}

// The verifier runs only closed, bounded integer state. All transitions remain
// in the emitted query. Cap both the number of steps and the copied row data.
export function boundedIndexedArray({ bindings, expressions }) {
  const { pass, cursor, index } = bindings;
  const length = expressions.length.value;
  if (length < 0 || length > 1024) {
    return false;
  }
  const array = Array(length).fill(expressions.fill.value);
  const state = new Map([[cursor, expressions.initial.value]]);
  const value = (field) => evaluate(expressions[field], state, array);
  let budget = Math.min(20_000, Math.floor(500_000 / Math.max(length, 1)));
  for (let term = value('firstpass'); term < value('lastpass'); term += 1) {
    if (--budget < 0) {
      return false;
    }
    state.set(pass, term);
    const initial = value('reset');
    if (!safeInteger(initial)) {
      return false;
    }
    state.set(cursor, initial);
    while (true) {
      const guard = value('guard');
      if (guard === false) {
        break;
      }
      const offset = state.get(cursor);
      if (guard !== true || --budget < 0 || offset < 0 || offset >= length) {
        return false;
      }
      const update = value('update');
      const advance = value('advance');
      if (!safeInteger(update) || !safeInteger(advance)) {
        return false;
      }
      array[offset] = update;
      state.set(cursor, advance);
    }
  }
  return boundedScan(index, state, value, budget);
}

const body = (statements) =>
  statements?.filter(({ kind }) => kind !== 'Comment' && kind !== 'Blank');
const cursorAssignment = (part, cursor) =>
  part.kind === 'Assignment' && part.name === cursor && part.operator === '=';
const cursorIndex = (part, cursor) =>
  part?.kind === 'Name' && part.name === cursor && !part.parts;

function indexedUpdate(changes, cursor, array) {
  const statements = body(changes.body?.statements);
  if (
    changes.kind !== 'CountingLoop' ||
    changes.step ||
    statements?.length !== 2
  ) {
    return undefined;
  }
  const [reset, loop] = statements;
  const inner = body(loop.body?.statements);
  if (
    !cursorAssignment(reset, cursor) ||
    loop.kind !== 'While' ||
    inner?.length !== 2
  ) {
    return undefined;
  }
  const [update, advance] = inner;
  if (
    update.kind !== 'IndexAssignment' ||
    update.name !== array ||
    !cursorIndex(update.index, cursor) ||
    !cursorAssignment(advance, cursor)
  ) {
    return undefined;
  }
  return {
    reset: reset.value,
    guard: loop.condition,
    update: update.value,
    advance: advance.value,
  };
}

function indexedScan(scan) {
  const statements = body(scan.body?.statements);
  if (scan.kind !== 'CountingLoop' || scan.step || statements?.length !== 1) {
    return undefined;
  }
  const [select] = statements;
  const selected = body(select.then?.statements);
  if (select.kind !== 'If' || select.otherwise || selected?.length !== 1) {
    return undefined;
  }
  const [output] = selected;
  return output.kind === 'Print' && output.newline === true
    ? { select: select.condition, output: output.value }
    : undefined;
}

function indexedShape(program) {
  const main = body(program.main?.statements);
  const outsideMain = [
    program.functions,
    program.definitions,
    program.imports,
    program.mainParameters,
  ];
  if (main?.length !== 4 || outsideMain.some((entries) => entries?.length)) {
    return undefined;
  }
  const [array, cursor, changes, scan] = main;
  if (
    array.kind !== 'Declaration' ||
    array.value?.kind !== 'NewArray' ||
    cursor.kind !== 'Declaration'
  ) {
    return undefined;
  }
  const update = indexedUpdate(changes, cursor.name, array.name);
  const selection = indexedScan(scan);
  if (!update || !selection) {
    return undefined;
  }
  return {
    bindings: {
      array: array.name,
      cursor: cursor.name,
      pass: changes.variable,
      index: scan.variable,
    },
    expressions: {
      length: array.value.length,
      fill: array.value.fill,
      initial: cursor.value,
      firstpass: changes.start,
      lastpass: changes.end,
      ...update,
      firstindex: scan.start,
      lastindex: scan.end,
      ...selection,
    },
  };
}

export function planIndexedArray(program) {
  const shape = indexedShape(program);
  if (!shape || !validIndexedBindings(shape.bindings)) {
    return undefined;
  }
  const expressions = {};
  for (const slot of [...literalSlots, ...Object.keys(phase)]) {
    expressions[slot] = indexedExpression(
      slot,
      shape.expressions[slot],
      shape.bindings
    );
    if (!expressions[slot]) {
      return undefined;
    }
  }
  const plan = { bindings: shape.bindings, expressions };
  return boundedIndexedArray(plan) ? plan : undefined;
}

export function liftIndexedArray({ bindings, expressions: part }) {
  const { array, cursor, pass, index } = bindings;
  const declare = (name, value, type, mutable) =>
    node('Declaration', { name, value, type, mutable });
  const setCursor = (value) =>
    node('Assignment', { name: cursor, value, operator: '=' });
  const counted = (variable, start, end, statements) =>
    node('CountingLoop', { variable, start, end, body: block(statements) });
  return node('Statements', {
    statements: [
      declare(
        array,
        node('NewArray', { length: part.length, fill: part.fill }),
        'array',
        true
      ),
      declare(cursor, part.initial, 'integer', true),
      counted(pass, part.firstpass, part.lastpass, [
        setCursor(part.reset),
        node('While', {
          condition: part.guard,
          body: block([
            node('IndexAssignment', {
              name: array,
              index: name(cursor),
              value: part.update,
            }),
            setCursor(part.advance),
          ]),
        }),
      ]),
      counted(index, part.firstindex, part.lastindex, [
        node('If', {
          condition: part.select,
          then: block([node('Print', { value: part.output, newline: true })]),
        }),
      ]),
    ],
  });
}

export function writeIndexedExpression(part, identifier) {
  const text = (value) => writeIndexedExpression(value, identifier);
  switch (part.kind) {
    case 'Number':
      return String(part.value);
    case 'Name':
      return identifier(part.name);
    case 'Index':
      return `json_extract(${text(part.array)}, printf('$[%d]', ${text(part.index)}))`;
    case 'Unary':
      return `-(${text(part.operand)})`;
    default: {
      const [operator] =
        arithmetic[part.operator] ?? comparisons[part.operator];
      return `(${text(part.left)} ${operator} ${text(part.right)})`;
    }
  }
}
