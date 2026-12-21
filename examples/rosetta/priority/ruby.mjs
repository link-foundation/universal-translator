// Independent Ruby ports of the Python fixture trees. The reference
// JavaScript and the translator's writer are not inputs to this module.
import { files, symbols, operation } from './recipe-operations.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '/',
};
const quoted = (text) => JSON.stringify(text).replace(/#(?=[{@$])/gu, '\\#');

function expressions(helpers, imports) {
  function interpolation(t) {
    const [key, a] = t;
    if (key === 'join') {
      return interpolation(a.left) + interpolation(a.right);
    }
    if (key === 'text') {
      return quoted(a).slice(1, -1);
    }
    return `#{${value(t)}}`;
  }
  function call(key, a) {
    const args = a.arguments ? value(a.arguments) : '';
    switch (key) {
      case 'function-reference':
        return `method(:${value(a.name)})`;
      case 'invoke':
      case 'invoke-without-arguments':
        return `${value(a.target)}.call(${args})`;
      case 'call':
      case 'call-without-arguments':
        if (a.callee[1] === 'absolute-value') {
          return `(${args}).abs`;
        }
        return `${value(a.callee)}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return `->(${a.parameters ? value(a.parameters) : ''}) { ${value(a.body)} }`;
      default:
        throw new Error(`Unknown Ruby expression ${key}`);
    }
  }
  function collection(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `Array.new(${value(a.length)}, ${value(a.fill)})`;
      case 'length':
        return `${value(a.array)}.length`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'format-text':
        return `"#{${value(a.value)}}"`;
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
    if (key === 'divide') {
      return `(1.0 * ${value(a.left)} / ${value(a.right)})`;
    }
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (files.has(key) || key === 'process-arguments') {
      imports.add('require_relative "common_library"');
      return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return operation(a, 'ruby', helpers, '#');
      case 'literal-name':
        return /^\p{Lu}/u.test(a) ? `_${a}` : a;
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return quoted(a);
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      case 'join':
        return `"${interpolation(term)}"`;
      default:
        return collection(key, a);
    }
  }
  return value;
}

function heading(key, a, v) {
  switch (key) {
    case 'function':
    case 'function-without-parameters':
      return `def ${v(a.name)}(${a.parameters ? v(a.parameters) : ''})`;
    case 'if':
    case 'while':
      return `${key} ${v(a.condition)}`;
    case 'else':
      return 'else';
    case 'for':
      return `for ${v(a.variable)} in ${v(a.start)}..${v(a.last)}`;
    case 'for-stepped': {
      const start = v(a.start);
      const end = v(a.end);
      const step = v(a.step);
      return step.startsWith('-')
        ? `(${start}).step(${Number(end) + 1}, ${step}) do |${v(a.variable)}|`
        : `(${start}...${end}).step(${step}) do |${v(a.variable)}|`;
    }
    default:
      return undefined;
  }
}
function statement(key, a, v) {
  switch (key) {
    case 'print-line':
      return `print(${v(a.value)}, "\\n")`;
    case 'print':
      return `print(${v(a.value)})`;
    case 'declare':
    case 'assign':
      return `${v(a.name)} = ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}[${v(a.index)}] = ${v(a.value)}`;
    case 'array-append':
      return `${v(a.array)}.push(${v(a.value)})`;
    case 'evaluate':
      return v(a.expression);
    case 'break-loop':
      return 'break';
    case 'continue-loop':
      return 'next';
    case 'return':
      return 'return';
    case 'return-value':
      return `return ${v(a.value)}`;
    default:
      throw new Error(`Unknown Ruby statement ${key}`);
  }
}

export function rubySource(rows) {
  const imports = new Set();
  const helpers = new Map();
  const v = expressions(helpers, imports);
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
    if (
      key === 'for-stepped' &&
      [a.start, a.end, a.step].some(([k]) => k !== 'number')
    ) {
      // Python range evaluates the bounds and stride once.
      const id = v(a.variable);
      const stride = v(a.step);
      const prefix = '  '.repeat(indent);
      const serial = lines.length;
      const limit = `limit${serial}`;
      const delta = `stride${serial}`;
      const test =
        a.step[0] === 'number'
          ? `${id} ${stride.startsWith('-') ? '>' : '<'} ${limit}`
          : `(${delta} > 0 && ${id} < ${limit}) || (${delta} < 0 && ${id} > ${limit})`;
      lines.push(
        `${prefix}${id} = ${v(a.start)}`,
        `${prefix}${limit} = ${v(a.end)}`,
        `${prefix}${delta} = ${stride}`,
        `${prefix}while ${test}`
      );
      depth++;
      updates.set(depth, `${id} = ${id} + ${delta}`);
      continue;
    }
    const header = heading(key, a, v);
    lines.push('  '.repeat(indent) + (header ?? statement(key, a, v)));
    if (header) {
      depth = indent + 1;
    }
  }
  close(0);
  return [...imports, ...helpers.values(), ...lines, ''].join('\n');
}
