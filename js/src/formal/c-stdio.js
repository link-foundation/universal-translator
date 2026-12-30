import { isNaturalTarget } from '../meta/ontology.js';
import { runtimeOperation } from '../meta/runtime-operations.js';
import { node } from '../meta/tree.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
import { supportsRuntimeOperation } from './runtime-operations.js';

const named = (item, name) => item?.kind === 'Name' && item.name === name;
const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
]);

// Unsigned and narrow declarations can lose EOF. The normalized integer
// type alone does not prove the original C declaration was a signed int.
function streamLocal(item) {
  if (
    item.kind !== 'Declaration' ||
    item.type !== 'integer' ||
    (item.value && item.value.kind !== 'Number')
  ) {
    return false;
  }
  const origin = sourceOrigin(item);
  const span = origin?.spans?.[0];
  if (!span) {
    return false;
  }
  const bytes = new globalThis.TextEncoder().encode(origin.source);
  const declaration = new globalThis.TextDecoder().decode(
    bytes.subarray(...span)
  );
  return (
    declaration.split(/[=;]/u, 1)[0].trim().split(/\s+/u).join(' ') ===
    `int ${item.name}`
  );
}

function input(condition, name) {
  if (condition.kind !== 'Binary' || condition.operator !== 'notEqual') {
    return;
  }
  const { left, right } = condition;
  const assignment = named(right, 'EOF')
    ? left
    : named(left, 'EOF')
      ? right
      : undefined;
  if (assignment?.kind !== 'AssignmentExpression' || assignment.name !== name) {
    return;
  }
  const call = assignment.value;
  if (call.kind !== 'Call') {
    return;
  }
  const args = call.arguments;
  if (
    (call.callee === 'getchar' && !args.length) ||
    (['getc', 'fgetc'].includes(call.callee) &&
      args.length === 1 &&
      named(args[0], 'stdin'))
  ) {
    return inheritOrigin(runtimeOperation('ReadByte', []), call);
  }
}

function byteValue(item, name) {
  return (
    named(item, name) ||
    (item.kind === 'Number' &&
      item.type === 'integer' &&
      Number.isInteger(item.value) &&
      item.value >= 0 &&
      item.value <= 255)
  );
}

function write(call, name) {
  if (call.kind !== 'Call') {
    return;
  }
  const { callee, arguments: args } = call;
  if (!(
    (callee === 'putchar' && args.length === 1) ||
    (['putc', 'fputc'].includes(callee) &&
      args.length === 2 &&
      named(args[1], 'stdout'))
  )) {
    return;
  }
  const [value] = args;
  if (
    byteValue(value, name) ||
    (value.kind === 'Binary' &&
      ['add', 'subtract'].includes(value.operator) &&
      byteValue(value.left, name) &&
      byteValue(value.right, name))
  ) {
    return inheritOrigin(runtimeOperation('WriteByte', [value]), call);
  }
}

// The next read at the loop latch must execute on every continuing path.
// In particular, a continue or a mutation of the input binding is not safe.
function bodyStatement(item, name) {
  if (['Blank', 'Comment'].includes(item.kind)) {
    return item;
  }
  if (item.kind === 'Evaluate') {
    const expression = write(item.expression, name);
    return expression && inheritOrigin({ ...item, expression }, item);
  }
  if (item.kind === 'If') {
    const test = item.condition;
    if (
      test.kind !== 'Binary' ||
      !comparisons.has(test.operator) ||
      !byteValue(test.left, name) ||
      !byteValue(test.right, name)
    ) {
      return;
    }
    const result = { ...item };
    for (const key of ['then', 'otherwise']) {
      if (item[key]) {
        result[key] = body(item[key], name);
        if (!result[key]) {
          return;
        }
      }
    }
    return inheritOrigin(result, item);
  }
}

function body(block, name) {
  if (block.kind !== 'Block') {
    return;
  }
  const statements = block.statements.map((item) => bodyStatement(item, name));
  return (
    statements.every(Boolean) && inheritOrigin({ ...block, statements }, block)
  );
}

function lowerLoop(local, loop) {
  if (!streamLocal(local) || loop?.kind !== 'While') {
    return;
  }
  const { name } = local;
  const read = input(loop.condition, name);
  const block = read && body(loop.body, name);
  if (!block) {
    return;
  }
  const variable = inheritOrigin(
    node('Name', { name, type: 'integer' }),
    loop.condition
  );
  const sentinel = inheritOrigin(
    node('Number', { value: -1, type: 'integer' }),
    loop.condition
  );
  const condition = inheritOrigin(
    { ...loop.condition, left: variable, right: sentinel },
    loop.condition
  );
  block.statements.push(
    inheritOrigin(
      node('Assignment', { name, operator: '=', value: read }),
      loop.condition
    )
  );
  return [
    inheritOrigin({ ...local, value: read, mutable: true }, local),
    inheritOrigin({ ...loop, condition, body: block }, loop),
  ];
}

export function lowerCStdio(program, to) {
  if (
    ['c', 'cpp', 'objc'].includes(to) ||
    program.imports?.length !== 1 ||
    program.imports[0] !== '#include <stdio.h>' ||
    !program.main ||
    program.functions?.length ||
    program.mainParameters?.length ||
    !(isNaturalTarget(to) || supportsRuntimeOperation('ReadByte', to))
  ) {
    return program;
  }
  const statements = [];
  const source = program.main.statements;
  for (let i = 0; i < source.length; i++) {
    if (['Blank', 'Comment'].includes(source[i].kind)) {
      statements.push(source[i]);
      continue;
    }
    const pair = lowerLoop(source[i], source[i + 1]);
    if (!pair) {
      return program;
    }
    statements.push(...pair);
    i++;
  }
  return inheritOrigin(
    {
      ...program,
      main: inheritOrigin({ ...program.main, statements }, program.main),
    },
    program
  );
}
