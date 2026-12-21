// Derive PHP examples from the Python fixtures, without the reference
// JavaScript, the translator's writer or the expected output.
import { files, symbols, operation } from './recipe-operations.mjs';
import { recipeTypes } from './recipe-types.mjs';
import { pairedFlags } from './paired-flags.mjs';
import { range } from './recipe-range.mjs';

export const phpProfiles = ['php', 'php@5'];

function closure(a, value) {
  const parameters = a.parameters?.[1].map(value) ?? [];
  const captured = new Set();
  function visit([key, fields]) {
    if (key === 'name' || key === 'literal-name') {
      const variable = `$${fields}`;
      if (!parameters.includes(variable)) {
        captured.add(variable);
      }
    } else if (typeof fields === 'object') {
      for (const [slot, term] of Object.entries(fields)) {
        if (slot !== 'callee') {
          visit(term);
        }
      }
    }
  }
  visit(a.body);
  const uses = captured.size ? ` use (${[...captured].join(', ')})` : '';
  return `function (${parameters.join(', ')})${uses} { return ${value(a.body)}; }`;
}

// The PHP common library prefixes operations that may shadow builtins.
const prefixed = new Set([
  'read-line',
  'read-file',
  'is-file',
  'is-directory',
  'is-symlink',
  'list-directory',
  'real-path',
  'file-size',
  'make-directory',
  'remove-file',
  'remove-directory',
  'rename-path',
  'try-truncate-file',
]);

function expressions(legacy, helpers, imports, typeOf) {
  function fn(name) {
    if (name === 'absolute-value') {
      return 'abs';
    }
    return operation(name, 'php', helpers, '//');
  }
  function call(key, a) {
    const args = a.arguments ? value(a.arguments) : '';
    switch (key) {
      case 'function-reference':
        return JSON.stringify(fn(a.name[1]));
      case 'invoke':
      case 'invoke-without-arguments':
        if (legacy && !['name', 'literal-name'].includes(a.target[0])) {
          return `call_user_func(${[value(a.target), args].filter(Boolean).join(', ')})`;
        }
        if (['lambda', 'lambda-without-parameters'].includes(a.target[0])) {
          return `(${value(a.target)})(${args})`;
        }
        return `${value(a.target)}(${args})`;
      case 'call':
      case 'call-without-arguments':
        return `${fn(a.callee[1])}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return closure(a, value);
      default:
        throw new Error(`Unknown PHP expression ${key}`);
    }
  }
  function complex(key, a) {
    switch (key) {
      case 'array':
        return legacy
          ? `array(${value(a.elements)})`
          : `[${value(a.elements)}]`;
      case 'new-array':
        if (value(a.length) === '0') {
          return legacy ? 'array()' : '[]';
        }
        return `array_fill(0, ${value(a.length)}, ${value(a.fill)})`;
      case 'length':
        return `count(${value(a.array)})`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'format-text':
        return `("" . ${value(a.value)})`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'integer-divide':
        return legacy
          ? `(int) (${value(a.left)} / ${value(a.right)})`
          : `intdiv(${value(a.left)}, ${value(a.right)})`;
      default:
        return call(key, a);
    }
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
      return `(${value(a.left)} . ${value(a.right)})`;
    }
    if (Object.hasOwn(symbols, key)) {
      return `(${value(a.left)} ${symbols[key]} ${value(a.right)})`;
    }
    if (files.has(key) || key === 'process-arguments') {
      const spelling = prefixed.has(key) ? `ut-${key}` : key;
      const name = spelling.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
      imports.add("require_once __DIR__ . '/common_library.php';");
      return `${name}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
      case 'literal-name':
        return `$${a}`;
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return JSON.stringify(a).replaceAll('$', '\\$');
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
      return `function ${a.name[1]}(${a.parameters ? v(a.parameters) : ''})`;
    case 'if':
    case 'while':
      return `${key} (${v(a.condition)})`;
    case 'else':
      return 'else';
    case 'for':
    case 'for-stepped':
      return range(a, v, '');
    default:
      return undefined;
  }
}

function statement(key, a, v) {
  switch (key) {
    case 'print-line':
      return `echo ${v(a.value)}, "\\n"`;
    case 'print':
      return `echo ${v(a.value)}`;
    case 'declare':
    case 'assign':
      return `${v(a.name)} = ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}[${v(a.index)}] = ${v(a.value)}`;
    case 'array-append':
      return `${v(a.array)}[] = ${v(a.value)}`;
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
      throw new Error(`Unknown PHP statement ${key}`);
  }
}

export function phpSource(rows, id) {
  if (!phpProfiles.includes(id)) {
    throw new Error(`Unknown PHP profile ${id}`);
  }
  const program = id === 'php@5' ? pairedFlags(rows) : rows;
  const imports = new Set();
  const helpers = new Map();
  const v = expressions(
    id === 'php@5',
    helpers,
    imports,
    recipeTypes(program).typeOf
  );
  const lines = [];
  let depth = 0;
  function close(target) {
    if (depth < target) {
      throw new Error('Invalid indentation');
    }
    while (depth > target) {
      depth--;
      lines.push(`${'  '.repeat(depth)}}`);
    }
  }
  for (const [indent, key, a] of program) {
    close(indent);
    const header = heading(key, a, v);
    lines.push(
      '  '.repeat(depth) + (header ? `${header} {` : `${statement(key, a, v)};`)
    );
    if (header) {
      depth++;
    }
  }
  close(0);
  return ['<?php', ...imports, ...helpers.values(), ...lines, ''].join('\n');
}
