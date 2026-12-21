// Independent Julia syntax for the priority Python trees.
import { files, symbols, operation } from './recipe-operations.mjs';
import { endLines } from './recipe-range.mjs';
import { recipeTypes } from './recipe-types.mjs';

const operators = { ...symbols, equal: '==', 'not-equal': '!=' };
const quote = (text) => JSON.stringify(text).replaceAll('$', '\\$');
const params = (a, v) => (a.parameters ? v(a.parameters) : '');

function expressions(helpers, imports, { typeOf }) {
  function interpolation(t) {
    const [key, a] = t;
    if (key === 'join') {
      return interpolation(a.left) + interpolation(a.right);
    }
    if (key === 'text') {
      return quote(a).slice(1, -1);
    }
    return `$(${value(t)})`;
  }
  function call(key, a) {
    const args = a.arguments ? value(a.arguments) : '';
    switch (key) {
      case 'function-reference':
        return value(a.name);
      case 'invoke':
      case 'invoke-without-arguments':
        return `${value(a.target)}(${args})`;
      case 'call':
      case 'call-without-arguments':
        return `${value(a.callee)}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return `((${params(a, value)}) -> ${value(a.body)})`;
      default:
        throw new Error(`Unknown Julia expression ${key}`);
    }
  }
  function complex(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `fill(${value(a.fill)}, ${value(a.length)})`;
      case 'length':
        return `length(${value(a.array)})`;
      case 'element':
        return `${value(a.array)}[${value(a.index)} + 1]`;
      case 'format-text':
        return `"$(${value(a.value)})"`;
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
      return `div(${value(a.left)}, ${value(a.right)})`;
    }
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (files.has(key) || key === 'process-arguments') {
      imports.add('include("common_library.jl")');
      return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return operation(a, 'julia', helpers, '#');
      case 'literal-name':
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return quote(a);
      case 'params':
      case 'items':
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
      return `function ${v(a.name)}(${params(a, v)})`;
    case 'if':
    case 'while':
      return `${key} ${v(a.condition)}`;
    case 'else':
      return 'else';
    case 'for':
      return `for ${v(a.variable)} in ${v(a.start)}:${v(a.last)}`;
    case 'for-stepped': {
      const step = v(a.step);
      const last = Number(v(a.end)) + (step.startsWith('-') ? 1 : -1);
      return `for ${v(a.variable)} in ${v(a.start)}:${step}:${last}`;
    }
    default:
      return undefined;
  }
}
function statement(key, a, v) {
  switch (key) {
    case 'print-line':
      return `println(${v(a.value)})`;
    case 'print':
      return `print(${v(a.value)})`;
    case 'declare':
    case 'assign':
      return `${v(a.name)} = ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}[${v(a.index)} + 1] = ${v(a.value)}`;
    case 'array-append':
      return `push!(${v(a.array)}, ${v(a.value)})`;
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
      throw new Error(`Unknown Julia statement ${key}`);
  }
}

export function juliaSource(rows) {
  const imports = new Set();
  const helpers = new Map();
  const v = expressions(helpers, imports, recipeTypes(rows));
  // Julia's file scope would make updates inside loops ambiguous.
  const functions = [];
  const main = [];
  let block;
  for (const row of rows) {
    if (!row[0]) {
      block = row[1].startsWith('function') ? functions : main;
    }
    block.push(row);
  }
  const definitions = endLines(functions, v, heading, statement);
  const body = endLines(main, v, heading, statement).map((line) => `  ${line}`);
  return [
    ...imports,
    ...helpers.values(),
    ...definitions,
    'function main()',
    ...body,
    'end',
    'main()',
    '',
  ].join('\n');
}
