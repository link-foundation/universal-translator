// Propagate parameter and result types through the independent fixture grammar.
export const system = {
  'read-line': ['String', 'StandardInput'],
  'read-character': ['String', 'StandardInput'],
  'read-file': ['String', 'FileText'],
  'read-file-lines': ['String[]', 'FileText'],
  'read-file-bytes': ['int[]', 'FileBytes'],
  'process-arguments': ['String[]', 'CommandLine'],
  'write-file': ['void', 'FileText'],
  'write-file-bytes': ['void', 'FileBytes'],
  'append-file': ['void', 'FileText'],
  'file-size': ['int', 'FileSystem'],
  'real-path': ['String', 'FileSystem'],
  'list-directory': ['String[]', 'FileSystem'],
  'is-file': ['boolean', 'FileSystem'],
  'is-directory': ['boolean', 'FileSystem'],
  'is-symlink': ['boolean', 'FileSystem'],
  'make-directory': ['void', 'FileSystem'],
  'remove-directory': ['void', 'FileSystem'],
  'remove-file': ['void', 'FileSystem'],
  'rename-path': ['void', 'FileSystem'],
  'try-truncate-file': ['boolean', 'FileSystem'],
};

const primitives = {
  'scalar-length': 'int',
  'scalar-compare': 'int',
  'scalar-slice': 'String',
  'scalar-at': 'String',
  'scalar-characters': 'String[]',
  'random-below': 'int',
  'format-integer-radix': 'String',
  'parse-integer-radix': 'int',
};
export const comparison = new Set([
  'and',
  'or',
  'not',
  'equal',
  'not-equal',
  'less',
  'greater',
  'less-or-equal',
  'greater-or-equal',
]);
const numeric = new Set([
  'subtract',
  'add',
  'multiply',
  'integer-divide',
  'remainder',
  'divide',
]);
export const functions = new Set(['function', 'function-without-parameters']);
export class BindingConflict extends Error {}

export const id = ([key, value]) => {
  if (
    key !== 'name' ||
    !/^(?:(?:var|pos)\d+|utid(?:x[a-f0-9]+)+var\d+)$/u.test(value)
  ) {
    throw new BindingConflict('Expected private variable');
  }
  return value;
};

function numericLiteral(data, language) {
  const real = /[.eE]/u.test(data);
  const max = language === 'machine' ? Number.MAX_SAFE_INTEGER : 2147483647;
  const overflow =
    language === 'fortran'
      ? !real &&
        (BigInt(data) > 9223372036854775807n ||
          BigInt(data) < -9223372036854775807n)
      : Math.abs(Number(data)) > max;
  if (!Number.isFinite(Number(data)) || overflow) {
    throw new Error('number outside int range');
  }
  return real ? 'double' : 'int';
}

export function literal(key, data, language = '') {
  if (Object.hasOwn(system, key)) {
    return system[key][0];
  }
  if (key === 'number') {
    return numericLiteral(data, language);
  }
  if (key === 'text' || key === 'join' || key === 'format-text') {
    return 'String';
  }
  if (key === 'bool' || comparison.has(key)) {
    return 'boolean';
  }
  if (key === 'length') {
    return 'int';
  }
}

function numericType(key, left, right) {
  if (key === 'add' && (left === 'String' || right === 'String')) {
    return 'String';
  }
  if (left && right) {
    if (key === 'divide' || [left, right].includes('double')) {
      return 'double';
    }
    return [left, right].includes('long') ? 'long' : 'int';
  }
}
function integerBindings(language, wide, rows) {
  const names = new Map(Object.entries(primitives));
  // A short input in a high base can still occupy all 53 integer bits.
  const narrow = ['c', 'cpp', 'java', 'java@1.4', 'csharp', 'kotlin'].includes(
    language
  );
  const integer = wide && narrow ? 'long' : 'int';
  if (narrow) {
    names.set('parse-integer-radix', 'long');
  }
  function scalar(key, data) {
    const kind = literal(key, data, wide ? 'machine' : language);
    if (longBytes && key === 'read-file-bytes') {
      return 'long[]';
    }
    return kind === 'int' ? integer : kind;
  }
  const longBytes = language === 'c' && wideFileBytes(rows, wide);
  return { names, integer, scalar };
}
// The C byte writer and byte reader share a single element typedef.
// A wide output therefore requires a wide pointer at every input call.
export const wideFileBytes = (rows, wide) =>
  wide &&
  rows.some(
    ([, kind, a]) =>
      kind === 'evaluate' && a.expression[0] === 'write-file-bytes'
  );

export function infer(rows, language = '', wide = false) {
  const { names, integer, scalar } = integerBindings(language, wide, rows);
  const parameters = new Map();
  for (const [, k, a] of rows) {
    if (functions.has(k)) {
      parameters.set(id(a.name), a.parameters?.[1].map(id) ?? []);
    }
  }
  let changed;
  function bind(key, type) {
    if (!type || names.get(key) === type) {
      return;
    }
    if (names.has(key)) {
      throw new BindingConflict(
        `inconsistent types for ${key} (${names.get(key)} and ${type})`
      );
    }
    names.set(key, type);
    changed = true;
  }
  function call(a) {
    const key = a.callee[1];
    const args = (a.arguments?.[1] ?? []).map(type);
    parameters.get(key)?.forEach((name, index) => bind(name, args[index]));
    return names.get(key);
  }
  function type([key, a]) {
    if (key === 'name') {
      return names.get(id([key, a]));
    }
    if (key === 'call' || key === 'call-without-arguments') {
      return call(a);
    }
    if (key === 'array' || key === 'new-array') {
      const element = type(a.fill ?? a.elements[1][0]);
      return element && `${element}[]`;
    }
    if (key === 'element') {
      // A library byte array may stay int[] when local arithmetic is
      // wide. Copy each element into the recipe's integer domain.
      const element = type(a.array)?.slice(0, -2);
      return element === 'int' ? integer : element;
    }
    if (key === 'negate') {
      return type(a.operand);
    }
    if (numeric.has(key)) {
      return numericType(key, type(a.left), type(a.right));
    }
    return scalar(key, a);
  }
  function visit(term) {
    if (!Array.isArray(term)) {
      return;
    }
    const [key, a] = term;
    if (key === 'call' || key === 'call-without-arguments') {
      call(a);
    }
    if (typeof a === 'object' && a !== null) {
      Object.values(a).forEach(visit);
    }
  }
  function bindLocal(key, a) {
    const name = id(a.name);
    const value = type(a.value);
    if (key === 'assign') {
      // An assignment can widen numbers but cannot cross into text.
      const target = names.get(name);
      if (target && value && (target === 'String' || value === 'String')) {
        bind(name, value);
      }
      return;
    }
    // Mutable counters initialized with a 32-bit helper result must also
    // accommodate later operations in the recipe's integer domain.
    const counter =
      value === 'int' &&
      a.value[0] === 'call' &&
      ['scalar-length', 'scalar-compare'].includes(a.value[1].callee[1]) &&
      rows.some(
        ([, kind, fields]) => kind === 'assign' && fields.name[1] === name
      );
    bind(name, counter ? integer : value);
  }
  do {
    changed = false;
    let current;
    for (const [, key, a] of rows) {
      if (functions.has(key)) {
        current = id(a.name);
      }
      Object.values(a).forEach(visit);
      if (key === 'declare' || key === 'assign') {
        bindLocal(key, a);
      }
      if (key === 'return-value') {
        bind(current, type(a.value));
      }
      if (key === 'for' || key === 'for-stepped') {
        bind(id(a.variable), integer);
      }
    }
  } while (changed);
  return type;
}
