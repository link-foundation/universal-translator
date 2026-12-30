import {
  i32AddProcedure,
  i32SubtractProcedure,
  signedRemainderProcedure,
} from './machine-reader-shared.js';
import { i32MultiplyProcedure, i32Procedure } from './machine-reader-i32.js';

const minInt = -2147483648n;
const maxInt = 2147483647n;

export function readJvmIntegerConversion(body, opcode) {
  if (opcode === 0x85) {
    const { value } = body.pop('int');
    body.push({
      type: 'long',
      width: 2,
      value,
      bounds: value === undefined ? [minInt, maxInt] : undefined,
    });
    return;
  }
  const { value, bounds } = body.pop('long');
  const [lower, upper] = value === undefined ? (bounds ?? []) : [value, value];
  if (lower === undefined || lower < minInt || upper > maxInt) {
    throw body.reader.error('l2i requires a proven signed 32-bit value');
  }
  // The target already represents these values as portable integers.
  body.push({ type: 'int', width: 1, value });
}

export function pushJvmLongBounds(body, bounds, instruction) {
  const [lower, upper] = bounds;
  if (lower === upper) {
    body.pushInteger('long', lower, instruction, true);
    return;
  }
  const maximum = BigInt(Number.MAX_SAFE_INTEGER);
  if (lower < -maximum || upper > maximum) {
    throw body.reader.error('integer result exceeds the portable signed range');
  }
  body.push({ type: 'long', width: 2, bounds });
  body.code.push(instruction);
  body.materialize();
}

export function readJvmLongAddition(body) {
  const right = body.pop('long');
  const left = body.pop('long');
  const [leftLower, leftUpper] = left.bounds ?? [left.value, left.value];
  const [rightLower, rightUpper] = right.bounds ?? [right.value, right.value];
  if (leftLower === undefined || rightLower === undefined) {
    throw body.reader.error('arithmetic with variable integers is unsupported');
  }
  pushJvmLongBounds(
    body,
    [leftLower + rightLower, leftUpper + rightUpper],
    ['arithmetic', 'add']
  );
}

export const addHelper = 'jvm_i32_add';
export const subtractHelper = 'jvm_i32_subtract';
export const multiplyHelper = 'jvm_i32_multiply';
export const divideHelper = 'jvm_i32_divide';
export const remainderHelper = 'jvm_i32_remainder';

export const binaryOperations = new Map([
  [0x60, ['add', (a, b) => a + b]],
  [0x64, ['subtract', (a, b) => a - b]],
  [0x68, ['multiply', (a, b) => a * b]],
  [0x6c, ['divide', (a, b) => a / b]],
  [0x70, ['remainder', (a, b) => a % b]],
]);
export const wrappingI32Opcodes = new Set([0x60, 0x64, 0x68]);
export const doubleOperators = new Map([
  [0x63, 'add'],
  [0x67, 'subtract'],
  [0x6b, 'multiply'],
]);

function jvmIntegerDivision() {
  return i32Procedure(
    divideHelper,
    ['dividend', 'divisor'],
    [
      ['load', 1],
      ['push', 0],
      ['compare-jump', 'notEqual', 'nonzero'],
      ['trap'],
      ['jump', 'checked'],
      ['label', 'nonzero'],
      ['label', 'checked'],
      // The JVM wraps this quotient to the signed minimum.
      ['load', 1],
      ['push', -1],
      ['compare-jump', 'notEqual', 'ordinary'],
      ['push', 0],
      ['load', 0],
      ['call', subtractHelper, 2],
      ['return'],
      ['jump', 'finished'],
      ['label', 'ordinary'],
      ['label', 'finished'],
      ['load', 0],
      ['load', 1],
      ['arithmetic', 'divide'],
      ['push', 0],
      ['arithmetic', 'add'],
      ['return'],
    ]
  );
}

export function jvmArithmeticProcedures(body) {
  const procedures = [];
  if (body.usesI32Add) {
    procedures.push(i32AddProcedure(addHelper));
  }
  if (body.usesI32Subtract) {
    procedures.push(i32SubtractProcedure(subtractHelper, addHelper));
  }
  if (body.usesI32Multiply) {
    procedures.push(i32MultiplyProcedure(multiplyHelper, addHelper));
  }
  if (body.usesI32Divide) {
    procedures.push(jvmIntegerDivision());
  }
  if (body.usesI32Remainder) {
    procedures.push(signedRemainderProcedure(remainderHelper));
  }
  return procedures;
}
