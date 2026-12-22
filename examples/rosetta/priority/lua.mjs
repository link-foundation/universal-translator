// Ports of the independent Python inputs. The fixture subset uses dense
// sequences, zero-based indices, scalar fills and integer loop controls.
import {
  files,
  symbols,
  operation,
  lambdaSource,
} from './recipe-operations.mjs';
import { recipeTypes } from './recipe-types.mjs';

export const luaProfiles = ['lua', 'lua@5.1'];
const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '~=',
  and: 'and',
  or: 'or',
};
const escaped = (id) =>
  id.replace(/\P{ASCII}/gu, (c) => `_u${c.codePointAt(0).toString(16)}_`);
const literal = (text) =>
  typeof text === 'string'
    ? `"${text
        .split('\0')
        .map((chunk) => JSON.stringify(chunk).slice(1, -1))
        .join('\\000')}"`
    : JSON.stringify(text);

function expressions(legacy, helpers, typeOf) {
  function call(key, a) {
    switch (key) {
      case 'function-reference':
        return value(a.name);
      case 'invoke':
      case 'call':
      case 'invoke-without-arguments':
      case 'call-without-arguments':
        return `${value(a.callee ?? a.target)}(${a.arguments ? value(a.arguments) : ''})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return lambdaSource(
          a.parameters ? value(a.parameters) : '',
          value(a.body),
          { separator: '\n    return ', end: '\nend' }
        );
      default:
        throw new Error(`Unsupported Lua expression ${key}`);
    }
  }
  function container(key, a) {
    switch (key) {
      case 'integer-divide':
        return legacy
          ? `math.floor(${value(a.left)} / ${value(a.right)})`
          : `(${value(a.left)} // ${value(a.right)})`;
      case 'array':
        return `{${value(a.elements)}}`;
      case 'new-array':
        if (value(a.length) !== '0') {
          throw new Error('Lua needs a local for a nonempty array');
        }
        return '{}';
      case 'length':
        return `#${value(a.array)}`;
      case 'element':
        return `${value(a.array)}[${value(a.index)} + 1]`;
      case 'process-arguments':
        return `common_library.process_arguments(${value(a.includeProgram)})`;
      case 'format-text': {
        // The reviewed single-field conversions are decimal integers.
        // Lua 5.1 otherwise preserves -0 and rounds long integer strings.
        const fn =
          legacy && typeOf(a.value) !== 'text'
            ? operation('integer-text', 'lua', helpers, '--')
            : 'tostring';
        return `${fn}(${value(a.value)})`;
      }
      case 'not':
        return `(not ${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      default:
        return call(key, a);
    }
  }
  function field(t) {
    const text = value(t);
    if (legacy && ['integer', 'wide'].includes(typeOf(t))) {
      const exact = operation('integer-text', 'lua', helpers, '--');
      return `${exact}(${text})`;
    }
    return text;
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
      return `(${field(a.left)} .. ${field(a.right)})`;
    }
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (files.has(key)) {
      return `common_library.${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return a === 'absolute-value'
          ? 'math.abs'
          : operation(a, 'lua', helpers, '--');
      case 'literal-name':
        return escaped(a);
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return literal(a);
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      default:
        return container(key, a);
    }
  }
  return value;
}

function heading(key, a, v) {
  switch (key) {
    case 'function':
    case 'function-without-parameters':
      return `local function ${v(a.name)}(${a.parameters ? v(a.parameters) : ''})`;
    case 'if':
      return `if ${v(a.condition)} then`;
    case 'while':
      return `while ${v(a.condition)} do`;
    case 'else':
      return 'else';
    case 'for':
      return `for ${v(a.variable)} = ${v(a.start)}, ${v(a.last)} do`;
    default:
      return undefined;
  }
}

function simple(key, a, v, legacy) {
  switch (key) {
    case 'print-line':
      return legacy
        ? `io.write(tostring(${v(a.value)}), "\\n")`
        : `print(${v(a.value)})`;
    case 'print':
      return `io.write(${v(a.value)})`;
    case 'declare':
      return `local ${v(a.name)} = ${v(a.value)}`;
    case 'assign':
      return `${v(a.name)} = ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}[${v(a.index)} + 1] = ${v(a.value)}`;
    case 'array-append':
      return `table.insert(${v(a.array)}, ${v(a.value)})`;
    case 'evaluate':
      return v(a.expression);
    case 'break-loop':
      return 'do break end';
    case 'return':
      return 'return';
    case 'return-value':
      return `return ${v(a.value)}`;
    default:
      throw new Error(`Unsupported Lua statement ${key}`);
  }
}
function statement(key, a, v, legacy) {
  if (
    ['declare', 'return-value'].includes(key) &&
    a.value[0] === 'new-array' &&
    v(a.value[1].length) !== '0'
  ) {
    const { length, fill } = a.value[1];
    const local = key === 'declare' ? v(a.name) : 'result';
    const lines = [
      `local ${local} = {}`,
      `for index = 0, ${v(length)} - 1 do`,
      `  ${local}[index + 1] = ${v(fill)}`,
      'end',
    ];
    if (key === 'return-value') {
      lines.push('return result');
    }
    return lines;
  }
  return [simple(key, a, v, legacy)];
}

function stepped(a, v, lines, prefix, serial) {
  const variable = v(a.variable);
  const step = v(a.step);
  // Variable strides here advance positive sieve indices. Snapshot both
  // controls on entry, as Python range evaluates them before iteration.
  const start = v(a.start);
  const end = v(a.end);
  if ([a.start, a.step, a.end].every(([type]) => type === 'number')) {
    const last = Number(end) - Math.sign(Number(step));
    lines.push(`${prefix}for ${variable} = ${start}, ${last}, ${step} do`);
  } else {
    const op = step.startsWith('-') ? '>' : '<';
    lines.push(
      `${prefix}local ${variable} = ${start}`,
      `${prefix}local limit${serial} = ${end}`,
      `${prefix}local stride${serial} = ${step}`,
      `${prefix}while ${variable} ${op} limit${serial} do`
    );
    return `${variable} = ${variable} + stride${serial}`;
  }
  return undefined;
}

export function luaSource(rows, id) {
  if (!luaProfiles.includes(id)) {
    throw new Error(`Unknown Lua profile ${id}`);
  }
  const legacy = id === 'lua@5.1';
  const helpers = new Map();
  const { forward, typeOf } = recipeTypes(rows);
  const v = expressions(legacy, helpers, typeOf);
  const lines = [];
  const updates = new Map();
  let depth = 0;
  function close(target) {
    if (depth < target) {
      throw new Error('Invalid indentation');
    }
    while (depth > target) {
      if (updates.has(depth)) {
        lines.push('  '.repeat(depth) + updates.get(depth));
        updates.delete(depth);
      }
      depth--;
      lines.push(`${'  '.repeat(depth)}end`);
    }
  }
  for (const [indent, key, a] of rows) {
    close(indent + (key === 'else' ? 1 : 0));
    const prefix = '  '.repeat(indent);
    if (key === 'for-stepped') {
      const update = stepped(a, v, lines, prefix, lines.length);
      if (update) {
        updates.set(depth + 1, update);
      }
      depth++;
      continue;
    }
    const header = heading(key, a, v);
    if (header) {
      lines.push(
        prefix +
          (a.name && forward.has(a.name[1])
            ? header.replace(/^local /u, '')
            : header)
      );
      depth = indent + 1;
    } else if (legacy && key === 'print-line' && typeOf(a.value) === 'wide') {
      const exact = operation('integer-text', 'lua', helpers, '--');
      lines.push(`${prefix}io.write(${exact}(${v(a.value)}), "\\n")`);
    } else {
      for (const line of statement(key, a, v, legacy)) {
        lines.push(prefix + line);
      }
    }
  }
  close(0);
  const imports = lines.some((line) => line.includes('common_library.'))
    ? ['local common_library = require("common_library")']
    : [];
  return [
    ...imports,
    ...helpers.values(),
    ...[...forward].map((name) => `local ${name}`),
    ...lines,
    '',
  ].join('\n');
}
