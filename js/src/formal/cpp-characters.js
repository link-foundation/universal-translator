import { node, rewrite, text } from '../meta/tree.js';
import { inheritOrigin } from '../translation/source-origins.js';
import { partsToValue } from './print-rules.js';

const escapes = new Map(
  Object.entries({
    a: 7,
    b: 8,
    f: 12,
    n: 10,
    r: 13,
    t: 9,
    v: 11,
    "'": 39,
    '"': 34,
    '?': 63,
    '\\': 92,
  })
);

// Above ASCII, a byte need not be a scalar and plain char may be signed.
// A multicharacter literal has implementation-defined integer semantics.
export function characterCode(raw) {
  if (raw.length === 1 && raw !== '\\' && raw.codePointAt(0) < 128) {
    return raw.codePointAt(0);
  }
  if (!raw.startsWith('\\')) {
    return;
  }
  const escape = raw.slice(1);
  if (escapes.has(escape)) {
    return escapes.get(escape);
  }
  const hex = /^x[0-9a-fA-F]+$/u.test(escape);
  if (!hex && !/^[0-7]{1,3}$/u.test(escape)) {
    return;
  }
  const code = hex
    ? Number.parseInt(escape.slice(1), 16)
    : Number.parseInt(escape, 8);
  return code < 128 ? code : undefined;
}

function portable(n) {
  return Number.isInteger(n) && Math.abs(n) <= 32767 ? n : undefined;
}

function constant(item) {
  if (item.kind === 'CppCharacter') {
    return characterCode(item.raw);
  }
  if (item.kind === 'Number' && item.type === 'integer') {
    return portable(item.value);
  }
  if (item.kind === 'CppIntegralCast') {
    const value = constant(item.operand);
    if (item.castType === 'int') {
      return value;
    }
    if (item.castType === 'char' && value >= 0 && value < 128) {
      return value;
    }
  }
  if (item.kind === 'Binary') {
    const a = constant(item.left);
    const b = constant(item.right);
    if (item.operator === 'add') {
      return portable(a + b);
    }
    if (item.operator === 'subtract') {
      return portable(a - b);
    }
    if (item.operator === 'multiply') {
      return portable(a * b);
    }
  }
}

function field(part) {
  if (part.kind === 'SizeOf') {
    const { operand } = part;
    if (
      (operand.kind === 'Name' && operand.name === 'char') ||
      (operand.kind === 'CppCharacter' &&
        characterCode(operand.raw) !== undefined)
    ) {
      return node('Number', { value: 1, type: 'integer' });
    }
  }
  if (!['CppCharacter', 'CppIntegralCast'].includes(part.kind)) {
    return part;
  }
  const value = constant(part);
  if (value === undefined) {
    return part;
  }
  return part.castType === 'int'
    ? node('Number', { value, type: 'integer' })
    : text(String.fromCharCode(value));
}

// Apply conversions only to the direct operands of the output stream.
// Character arithmetic, function overloads and C++ re-emission keep their types.
function printed(item) {
  if (item.kind !== 'Print') {
    return item;
  }
  const source =
    item.value.kind === 'Interpolation' ? item.value.parts : [item.value];
  const parts = source.map((part) => inheritOrigin(field(part), part));
  if (parts.every((part, i) => part === source[i])) {
    return item;
  }
  let { newline } = item;
  const last = parts.at(-1);
  if (!newline && last.kind === 'Text' && last.value.endsWith('\n')) {
    newline = true;
    parts[parts.length - 1] = inheritOrigin(
      text(last.value.slice(0, -1)),
      last
    );
  }
  const value = partsToValue(parts);
  if (value.kind === 'Text' || value.kind === 'Interpolation') {
    value.type = 'text';
  }
  return { ...item, value: inheritOrigin(value, item.value), newline };
}

export function lowerCppCharacters(program, to) {
  return to !== 'cpp' && program.imports?.includes('#include <iostream>')
    ? rewrite(program, printed)
    : program;
}
