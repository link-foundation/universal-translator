// Independent Perl ports of the Python fixture trees.
import { files, symbols, operation } from './recipe-operations.mjs';
import { recipeTypes } from './recipe-types.mjs';
import { braceLines, range } from './recipe-range.mjs';

const operators = { ...symbols, equal: '==', 'not-equal': '!=' };
const comparisons = new Set([
  'equal',
  'not-equal',
  'less',
  'greater',
  'less-or-equal',
  'greater-or-equal',
]);
const unpack = (a, v) => (a.parameters ? `my (${v(a.parameters)}) = @_; ` : '');

function expressions(helpers, imports, typeOf) {
  function fn(name) {
    return name === 'absolute-value'
      ? 'abs'
      : operation(name, 'perl', helpers, '#');
  }
  function call(key, a) {
    const args = a.arguments ? value(a.arguments) : '';
    switch (key) {
      case 'function-reference':
        return `\\&${fn(a.name[1])}`;
      case 'invoke':
      case 'invoke-without-arguments':
        return `${value(a.target)}->(${args})`;
      case 'call':
      case 'call-without-arguments':
        return `${fn(a.callee[1])}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return `sub { ${unpack(a, value)}return ${value(a.body)}; }`;
      default:
        throw new Error(`Unknown Perl expression ${key}`);
    }
  }
  function complex(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `[(${value(a.fill)}) x ${value(a.length)}]`;
      case 'length':
        return `scalar(@{${value(a.array)}})`;
      case 'element':
        return `${value(a.array)}->[${value(a.index)}]`;
      case 'format-text':
        return `("" . ${value(a.value)})`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'integer-divide':
        return `int(${value(a.left)} / ${value(a.right)})`;
      default:
        return call(key, a);
    }
  }
  function binary(key, a) {
    const left = value(a.left);
    const right = value(a.right);
    if (
      comparisons.has(key) &&
      [typeOf(a.left), typeOf(a.right)].includes('text')
    ) {
      return `(${fn('scalar-compare')}(${left}, ${right}) ${operators[key]} 0)`;
    }
    return `(${left} ${operators[key]} ${right})`;
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
      return `(${value(a.left)} . ${value(a.right)})`;
    }
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (files.has(key) || key === 'process-arguments') {
      imports.add('require "common_library.pl";');
      return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
      case 'literal-name':
        return `$${a}`;
      case 'number':
        return a;
      case 'text':
        return JSON.stringify(a).replace(/[$@]/gu, '\\$&');
      case 'bool':
        return a ? '!(!1)' : '!(!0)';
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      default:
        return complex(key, a);
    }
  }
  return value;
}

function heading(key, a, v) {
  switch (key) {
    case 'function':
    case 'function-without-parameters':
      return `sub ${a.name[1]}`;
    case 'if':
    case 'while':
      return `${key} (${v(a.condition)})`;
    case 'else':
      return 'else';
    case 'for':
      return `for my ${v(a.variable)} (${v(a.start)} .. ${v(a.last)})`;
    case 'for-stepped':
      return range(a, v, 'my ');
    default:
      return undefined;
  }
}
function statement(key, a, v) {
  switch (key) {
    case 'print-line':
      return `print(${v(a.value)} . "\\n")`;
    case 'print':
      return `print(${v(a.value)})`;
    case 'declare':
      return `my ${v(a.name)} = ${v(a.value)}`;
    case 'assign':
      return `${v(a.name)} = ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}->[${v(a.index)}] = ${v(a.value)}`;
    case 'array-append':
      return `push(@{${v(a.array)}}, ${v(a.value)})`;
    case 'evaluate':
      return v(a.expression);
    case 'break-loop':
      return 'last';
    case 'continue-loop':
      return 'next';
    case 'return':
      return 'return';
    case 'return-value':
      return `return ${v(a.value)}`;
    default:
      throw new Error(`Unknown Perl statement ${key}`);
  }
}

export function perlSource(rows) {
  const imports = new Set(['use strict;', 'use warnings;']);
  const helpers = new Map();
  const v = expressions(helpers, imports, recipeTypes(rows).typeOf);
  const lines = braceLines(rows, v, heading, statement, (key, a) =>
    key === 'function' ? unpack(a, v).trimEnd() : ''
  );
  if (lines.some((line) => /[^\p{ASCII}]/u.test(line))) {
    imports.add('use utf8;');
    imports.add('use open qw(:std :encoding(UTF-8));');
  }
  return [...imports, ...helpers.values(), ...lines, ''].join('\n');
}
