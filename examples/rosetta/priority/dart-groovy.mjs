// Independent ports of the Python recipe trees. Both languages support
// list literals, interpolation, C-style loops and first-class functions.
import { escaped, files, symbols, operation } from './recipe-operations.mjs';
import { braceLines, range } from './recipe-range.mjs';

import { emptyList, recipeTypes } from './recipe-types.mjs';
const types = {
  integer: 'int',
  wide: 'int',
  real: 'double',
  boolean: 'bool',
  text: 'String',
  integers: 'List<int>',
  reals: 'List<double>',
  texts: 'List<String>',
};
const comparison = new Set([
  'equal',
  'not-equal',
  'less',
  'greater',
  'less-or-equal',
  'greater-or-equal',
]);
export const braceProfiles = ['dart', 'groovy'];
const operators = { ...symbols, equal: '==', 'not-equal': '!=' };
const camel = (key) => key.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
const params = (a, v) => (a.parameters ? v(a.parameters) : '');

function expressions(language, helpers, imports, { typeOf }) {
  const dart = language === 'dart';
  function interpolation(t) {
    const [key, a] = t;
    if (key === 'join') {
      return interpolation(a.left) + interpolation(a.right);
    }
    if (key === 'text') {
      return value(t).slice(1, -1);
    }
    return '$' + `{${value(t)}}`;
  }
  function call(key, a) {
    const args = (a.arguments?.[1] ?? [])
      .map((arg) => (dart && emptyList(arg) ? '[]' : value(arg)))
      .join(', ');
    switch (key) {
      case 'function-reference':
        return (dart ? '' : 'this.&') + value(a.name);
      case 'invoke':
      case 'invoke-without-arguments':
        return `${value(a.target)}${dart ? '' : '.call'}(${args})`;
      case 'call':
      case 'call-without-arguments':
        return `${value(a.callee)}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return dart
          ? `((${params(a, value)}) => ${value(a.body)})`
          : `{ ${params(a, value)} -> ${value(a.body)} }`;
      default:
        throw new Error(`Unknown ${language} expression ${key}`);
    }
  }
  function composite(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return dart
          ? `List.filled(${value(a.length)}, ${value(a.fill)}, growable: true)`
          : `([${value(a.fill)}] * ${value(a.length)})`;
      case 'length':
        return `${value(a.array)}.${dart ? 'length' : 'size()'}`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'format-text':
        return `"${interpolation(a.value)}"`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      default:
        return call(key, a);
    }
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
      return `"${interpolation(a.left)}${interpolation(a.right)}"`;
    }
    if (key === 'integer-divide') {
      return dart
        ? `(${value(a.left)} ~/ ${value(a.right)})`
        : `(${value(a.left)}).intdiv(${value(a.right)})`;
    }
    if (
      comparison.has(key) &&
      [typeOf(a.left), typeOf(a.right)].includes('text')
    ) {
      const compare = operation('scalar-compare', language, helpers, '//');
      return `(${compare}(${value(a.left)}, ${value(a.right)}) ${operators[key]} 0)`;
    }
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (files.has(key) || key === 'process-arguments') {
      imports.add('library');
      if (key === 'process-arguments') {
        imports.add('args');
      }
      return `${dart ? '' : 'CommonLibrary.'}${camel(key)}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return operation(a, language, helpers, '//');
      case 'literal-name':
        return dart ? escaped(a) : a;
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return JSON.stringify(a).replaceAll('$', '\\$');
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      default:
        return composite(key, a);
    }
  }
  return value;
}

function blocks(rows, v, dart, imports, { typeOf, resultOf }) {
  function signature(a) {
    if (!dart) {
      return `def ${v(a.name)}(${params(a, v)})`;
    }
    const args = (a.parameters?.[1] ?? []).map((term) =>
      types[typeOf(term)] ? `${types[typeOf(term)]} ${v(term)}` : v(term)
    );
    return `${types[resultOf(a.name)] ?? 'dynamic'} ${v(a.name)}(${args.join(', ')})`;
  }
  const keyword = dart ? 'var' : 'def';
  function heading(key, a) {
    switch (key) {
      case 'function':
      case 'function-without-parameters':
        return signature(a);
      case 'if':
      case 'while':
        return `${key} (${v(a.condition)})`;
      case 'else':
        return 'else';
      case 'for':
      case 'for-stepped':
        return range(a, v, keyword + ' ');
      default:
        return undefined;
    }
  }
  function statement(key, a) {
    switch (key) {
      case 'print-line':
        return `${dart ? 'print' : 'println'}(${v(a.value)})`;
      case 'print':
        imports.add('stdout');
        return `${dart ? 'stdout.write' : 'print'}(${v(a.value)})`;
      case 'declare':
        return `${keyword} ${v(a.name)} = ${v(a.value)}`;
      case 'assign':
        return `${v(a.name)} = ${v(a.value)}`;
      case 'set-element':
        return `${v(a.name)}[${v(a.index)}] = ${v(a.value)}`;
      case 'array-append':
        return dart
          ? `${v(a.array)}.add(${v(a.value)})`
          : `${v(a.array)} = CommonLibrary.appendValue(${v(a.array)}, ${v(a.value)})`;
      case 'evaluate':
        return v(a.expression);
      case 'break-loop':
        return 'break';
      case 'continue-loop':
        return 'continue';
      case 'return':
        return 'return';
      case 'return-value':
        return `return ${v(a.value)}`;
      default:
        throw new Error(`Unknown statement ${key}`);
    }
  }
  return braceLines(rows, v, heading, statement);
}

export function braceSource(rows, language) {
  if (!braceProfiles.includes(language)) {
    throw new Error(`Unknown profile ${language}`);
  }
  const dart = language === 'dart';
  const helpers = new Map();
  const imports = new Set();
  const hints = recipeTypes(rows, { numbers: true });
  const v = expressions(language, helpers, imports, hints);
  const functions = [];
  const main = [];
  let target;
  for (const row of rows) {
    if (row[0] === 0) {
      target = ['function', 'function-without-parameters'].includes(row[1])
        ? functions
        : main;
    }
    target.push(row);
  }
  const declarations = blocks(functions, v, dart, imports, hints);
  const statements = blocks(main, v, dart, imports, hints);
  const args = imports.has('args');
  if (args) {
    statements.unshift(
      dart
        ? 'utSetProcessArguments(utNativeArgs);'
        : 'CommonLibrary.setProcessArguments(this, args);'
    );
  }
  const prefix = [];
  if (dart && imports.has('stdout')) {
    prefix.push("import 'dart:io';");
  }
  if (dart && imports.has('library')) {
    prefix.push("import 'common_library.dart';");
  }
  // The random helper also declares a Dart import. Keep that directive
  // ahead of scalar helper functions, independent of first-use order.
  if (dart && helpers.has('ut_random_below')) {
    prefix.push(helpers.get('ut_random_below'));
    helpers.delete('ut_random_below');
  }
  const body = dart
    ? [
        `void main(${args ? 'List<String> utNativeArgs' : ''}) {`,
        ...statements.map((s) => '  ' + s),
        '}',
      ]
    : statements;
  return [...prefix, ...helpers.values(), ...declarations, ...body, ''].join(
    '\n'
  );
}
