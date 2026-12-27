import { node, rewrite, text, walk } from '../meta/tree.js';
import { runtimeOperation } from '../meta/runtime-operations.js';
import { inheritOrigin, sourceOrigin } from '../translation/source-origins.js';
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

// All supported C++ int widths admit nonnegative counts below 16.
// Keep both operand and result in the portable positive int range.
function shifted(operator, a, b) {
  if (a >= 0 && b >= 0 && b < 16) {
    if (operator === 'rightShift') {
      return Math.floor(a / 2 ** b);
    }
    if (operator === 'leftShift') {
      return portable(a * 2 ** b);
    }
  }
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
    return shifted(item.operator, a, b);
  }
}

function field(part) {
  if (
    part.kind === 'Binary' &&
    ['rightShift', 'leftShift'].includes(part.operator)
  ) {
    const value = constant(part);
    return value === undefined
      ? part
      : node('Number', { type: 'integer', value });
  }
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
  if (to === 'cpp') {
    return program;
  }
  if (
    program.functions?.length &&
    program.imports?.includes('#include <string>')
  ) {
    const functions = program.functions.map((fn) =>
      concatFunction(program, fn)
    );
    program = inheritOrigin({ ...program, functions }, program);
  }
  return program.imports?.includes('#include <iostream>')
    ? rewrite(program, printed)
    : program;
}

// std::string::operator[] selects a byte. A scalar index selects that same
// byte only when the prefix through the selected character is ASCII.
function plainLiteral(item, sourceBytes, last) {
  if (
    item.kind !== 'Text' ||
    item.value.includes('\0') ||
    item.value.length <= last
  ) {
    return false;
  }
  const origin = sourceOrigin(item);
  if (!origin?.spans?.length) {
    return false;
  }
  if (!sourceBytes.has(origin.source)) {
    sourceBytes.set(
      origin.source,
      new globalThis.TextEncoder().encode(origin.source)
    );
  }
  const literal = sourceBytes.get(origin.source).subarray(...origin.spans[0]);
  // Escape spelling may carry byte-oriented semantics.
  if (literal.includes(92)) {
    return false;
  }
  for (let i = 0; i <= last; i++) {
    if (item.value.charCodeAt(i) > 127) {
      return false;
    }
  }
  return true;
}

function callersProve(program, fn, required) {
  let ok = true;
  let count = 0;
  const bytes = new Map();
  walk(program, (item) => {
    if (item.kind === 'Call' && item.callee === fn.name) {
      count++;
      ok &&=
        item.arguments.length === fn.parameters.length &&
        item.arguments.every((arg, i) =>
          plainLiteral(arg, bytes, required.get(fn.parameters[i].name) ?? -1)
        );
    } else if (item.kind !== 'Function' && item.name === fn.name) {
      ok = false;
    }
  });
  return ok && count > 0;
}

function collect(item, required, parts) {
  if (item.kind === 'CppCharacterConcat' && item.operator === 'add') {
    return (
      collect(item.left, required, parts) &&
      collect(item.right, required, parts)
    );
  }
  if (item.kind === 'Name' && required.has(item.name)) {
    parts.push(inheritOrigin({ ...item, type: 'text' }, item));
    return true;
  }
  if (item.kind === 'CppCharacter') {
    const code = characterCode(item.raw);
    if (!code) {
      return false;
    }
    parts.push(inheritOrigin(text(String.fromCharCode(code)), item));
    return true;
  }
  if (
    item.kind !== 'Index' ||
    item.array.kind !== 'Name' ||
    !required.has(item.array.name)
  ) {
    return false;
  }
  const n = item.index;
  if (
    n.kind !== 'Number' ||
    n.type !== 'integer' ||
    !Number.isSafeInteger(n.value) ||
    n.value < 0
  ) {
    return false;
  }
  required.set(
    item.array.name,
    Math.max(required.get(item.array.name), n.value)
  );
  const receiver = inheritOrigin({ ...item.array, type: 'text' }, item.array);
  parts.push(inheritOrigin(runtimeOperation('TextItem', [receiver, n]), item));
  return true;
}

function concatFunction(program, fn) {
  const statements = fn.body?.statements;
  const first = statements?.[0];
  if (
    fn.returnType !== 'text' ||
    statements?.length !== 1 ||
    first.kind !== 'Return' ||
    first.value?.kind !== 'CppCharacterConcat'
  ) {
    return fn;
  }
  if (
    !fn.parameters.every(
      (p) => p.type === 'text' || p.cppType === 'source:const std :: string &'
    ) ||
    program.functions.some((other) => other !== fn && other.name === fn.name)
  ) {
    return fn;
  }
  const required = new Map(fn.parameters.map((p) => [p.name, -1]));
  const parts = [];
  if (
    !collect(first.value, required, parts) ||
    !callersProve(program, fn, required)
  ) {
    return fn;
  }
  const value = inheritOrigin(
    { ...partsToValue(parts), type: 'text' },
    first.value
  );
  const result = inheritOrigin({ ...first, value }, first);
  const body = inheritOrigin({ ...fn.body, statements: [result] }, fn.body);
  const parameters = fn.parameters.map(({ name }) => ({ name, type: 'text' }));
  return inheritOrigin({ ...fn, parameters, body }, fn);
}
