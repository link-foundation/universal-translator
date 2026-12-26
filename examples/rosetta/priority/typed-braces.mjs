// Compile the CPython fixture grammar independently of either translator.
// Bind the recipe's local variable names and function results
// by propagating types through calls until the declarations stabilize.
import { braceLines, range } from './recipe-range.mjs';
import { operation, symbols } from './recipe-operations.mjs';

const system = {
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
function linked(key, a, cs, value) {
  const method = key.replace(/(^|-)([a-z])/gu, (_, sep, l) => l.toUpperCase());
  const prefix = cs
    ? `global::UniversalTranslator.CommonLibrary.${system[key][1]}.${method}`
    : `CommonLibrary.${method[0].toLowerCase()}${method.slice(1)}`;
  return `${prefix}(${Object.values(a).map(value).join(', ')})`;
}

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
const comparison = new Set([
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
const functions = new Set(['function', 'function-without-parameters']);
const id = ([key, value]) => {
  if (key !== 'name' || !/^(?:var|pos)\d+$/u.test(value)) {
    throw new Error('Expected private variable');
  }
  return value;
};

function literal(key, data) {
  if (Object.hasOwn(system, key)) {
    return system[key][0];
  }
  if (key === 'number') {
    if (!Number.isFinite(Number(data)) || Math.abs(Number(data)) > 2147483647) {
      throw new Error('number outside int range');
    }
    return /[.eE]/u.test(data) ? 'double' : 'int';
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
    return key === 'divide' || left === 'double' || right === 'double'
      ? 'double'
      : 'int';
  }
}
function infer(rows) {
  const names = new Map(Object.entries(primitives));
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
      throw new Error('inconsistent types');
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
      return type(a.array)?.slice(0, -2);
    }
    if (key === 'negate') {
      return type(a.operand);
    }
    if (numeric.has(key)) {
      return numericType(key, type(a.left), type(a.right));
    }
    return literal(key, a);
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
  do {
    changed = false;
    let current;
    for (const [, key, a] of rows) {
      if (functions.has(key)) {
        current = id(a.name);
      }
      Object.values(a).forEach(visit);
      if (key === 'declare') {
        bind(id(a.name), type(a.value));
      }
      if (key === 'return-value') {
        bind(current, type(a.value));
      }
      if (key === 'for' || key === 'for-stepped') {
        bind(id(a.variable), 'int');
      }
    }
  } while (changed);
  return type;
}

function expressions(rows, language) {
  const cs = language === 'csharp';
  const cpp = language === 'cpp';
  const types = infer(rows);
  const helpers = new Map();
  function spelling(term) {
    const type = types(term);
    if (!type) {
      throw new Error('unknown type');
    }
    if (cpp) {
      const base = type
        .replace('boolean', 'bool')
        .replace('String', 'std::string');
      return base.endsWith('[]') ? `std::vector<${base.slice(0, -2)}>` : base;
    }
    return cs
      ? type.replace('boolean', 'bool').replace('String', 'string')
      : type;
  }
  function binary(key, a) {
    const left = value(a.left),
      right = value(a.right);
    if (
      cpp &&
      (key === 'join' || (key === 'add' && types(a.left) === 'String'))
    ) {
      return `(${text(a.left)} + ${text(a.right)})`;
    }
    if (key === 'join') {
      return `(${text(a.left)} + ${right})`;
    }
    if (
      key === 'divide' &&
      types(a.left) === 'int' &&
      types(a.right) === 'int'
    ) {
      throw new Error('needs explicit real conversion');
    }
    const op =
      key === 'integer-divide'
        ? '/'
        : symbols[key].replace('===', '==').replace('!==', '!=');
    if (
      (!cs || !['equal', 'not-equal'].includes(key)) &&
      comparison.has(key) &&
      types(a.left) === 'String'
    ) {
      return `(${operation('scalar-compare', language, helpers, '//')}(${
        left
      }, ${right}) ${op} 0)`;
    }
    return `(${left} ${op} ${right})`;
  }
  function text(term) {
    if (cpp) {
      if (term[0] === 'text') {
        return `std::string(${value(term)})`;
      }
      if (types(term) === 'int') {
        return `std::to_string(${value(term)})`;
      }
      if (types(term) !== 'String') {
        throw new Error('unsupported conversion');
      }
    }
    if (types(term) === 'String') {
      return value(term);
    }
    return `("" + ${value(term)})`;
  }
  function value(term) {
    const [key, a] = term;
    if (
      Object.hasOwn(symbols, key) ||
      key === 'integer-divide' ||
      key === 'join'
    ) {
      return binary(key, a);
    }
    switch (key) {
      case 'name':
        return id(term);
      case 'number':
        literal(key, a);
        return a;
      case 'text':
      case 'bool':
        return JSON.stringify(a);
      case 'not':
      case 'negate':
        return `(${key === 'not' ? '!' : '-'}(${value(a.operand)}))`;
      case 'format-text':
        return text(a.value);
      default:
        return complex(term);
    }
  }
  function allocation(a) {
    if (cpp) {
      throw new Error('expected a vector declaration');
    }
    if (a.fill[0] !== 'number' || Number(a.fill[1]) !== 0) {
      throw new Error('nonzero fill');
    }
    return `new ${spelling(a.fill)}[${value(a.length)}]`;
  }
  function complex(term) {
    const [key, a] = term;
    if (Object.hasOwn(system, key)) {
      if (cpp) {
        throw new Error('unsupported system call');
      }
      return linked(key, a, cs, value);
    }
    switch (key) {
      case 'array':
        if (cpp) {
          return `{${a.elements[1].map(value).join(', ')}}`;
        }
        return `new ${spelling(term)} { ${a.elements[1]
          .map(value)
          .join(', ')} }`;
      case 'new-array':
        return allocation(a);
      case 'length':
        if (cpp) {
          return `(int) ${value(a.array)}.size()`;
        }
        return value(a.array) + (cs ? '.Length' : '.length');
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'call':
      case 'call-without-arguments': {
        const fn = operation(a.callee[1], language, helpers, '//');
        if (!/^\w+$/u.test(fn)) {
          throw new Error('unsupported operation');
        }
        return `${fn}(${(a.arguments?.[1] ?? []).map(value).join(', ')})`;
      }
      default:
        throw new Error(`unsupported expression ${key}`);
    }
  }
  return { spelling, value, helpers, cs };
}
export function typedSource(rows, language) {
  const cpp = language === 'cpp';
  if (!['cpp', 'java', 'java@1.4', 'csharp', 'csharp@5'].includes(language)) {
    throw new Error('Unsupported typed recipe language');
  }
  const { spelling, value, helpers, cs } = expressions(
    rows,
    language === 'csharp@5' ? 'csharp' : language
  );
  function heading(key, a) {
    if (functions.has(key)) {
      const params = (a.parameters?.[1] ?? []).map(
        (p) => `${spelling(p)} ${id(p)}`
      );
      return `${cpp ? '' : 'static '}${spelling(a.name)} ${id(a.name)}(${params.join(', ')})`;
    }
    if (key === 'if' || key === 'while') {
      return `${key} (${value(a.condition)})`;
    }
    if (key === 'else') {
      return key;
    }
    if (key === 'for' || key === 'for-stepped') {
      return range(a, value, 'int ');
    }
  }
  function declaration(a) {
    if (cpp && a.value[0] === 'new-array') {
      const { length, fill } = a.value[1];
      return `${spelling(a.name)} ${id(a.name)}(${value(length)}, ${value(
        fill
      )})`;
    }
    return `${!cs && a.value[0] === 'file-size' ? 'long' : spelling(a.name)} ${id(a.name)} = ${value(a.value)}`;
  }
  function statement(key, a) {
    switch (key) {
      case 'declare':
        return declaration(a);
      case 'assign':
        return `${id(a.name)} = ${value(a.value)}`;
      case 'set-element':
        return `${id(a.name)}[${value(a.index)}] = ${value(a.value)}`;
      case 'evaluate':
        return value(a.expression);
      case 'break-loop':
        return 'break';
      case 'return-value':
        return `return ${value(a.value)}`;
      case 'print-line':
      case 'print': {
        const newline = key === 'print-line';
        if (cpp) {
          return `std::cout << ${value(a.value)}${newline ? ' << std::endl' : ''}`;
        }
        const method = cs
          ? newline
            ? 'System.Console.WriteLine'
            : 'System.Console.Write'
          : newline
            ? 'System.out.println'
            : 'System.out.print';
        return `${method}(${value(a.value)})`;
      }
      default:
        throw new Error(`unsupported statement ${key}`);
    }
  }
  const main = rows.findIndex(([depth, key]) => !depth && !functions.has(key));
  if (main < 0) {
    throw new Error('no main');
  }
  const render = (part) => braceLines(part, value, heading, statement);
  const methods = render(rows.slice(0, main)),
    body = render(rows.slice(main));
  if (
    !cs &&
    body.some((line) => line.includes('CommonLibrary.processArguments('))
  ) {
    body.unshift('CommonLibrary.setProcessArguments(args);');
  }
  if (cpp) {
    return [
      '#include <iostream>',
      '#include <string>',
      '#include <vector>',
      ...helpers.values(),
      ...methods,
      'int main() {',
      ...body.map((line) => `  ${line}`),
      '  return 0;',
      '}',
      '',
    ].join('\n');
  }
  const header = cs
    ? 'using System;\npublic class Program {'
    : 'public final class Main {';
  const start = cs
    ? 'public static void Main() {'
    : 'public static void main(String[] args) {';
  const inside = [...methods, start, ...body.map((line) => `  ${line}`), '}'];
  return [
    header,
    ...helpers.values(),
    ...inside.map((line) => `  ${line}`),
    '}',
    '',
  ].join('\n');
}
