// Independent R ports of the Python fixture trees. Keep numeric counters
// as doubles so that multiplication in the sieves cannot overflow Int32.
import {
  files,
  symbols,
  operation,
  lambdaSource,
} from './recipe-operations.mjs';
import { recipeTypes } from './recipe-types.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '%/%',
  remainder: '%%',
};
const comparison = new Set([
  'equal',
  'not-equal',
  'less',
  'greater',
  'less-or-equal',
  'greater-or-equal',
]);
const params = (a, v) => (a.parameters ? v(a.parameters) : '');
function expressions(helpers, imports, { typeOf, readsText }) {
  function fn(name) {
    return name === 'absolute-value'
      ? 'abs'
      : operation(
          name,
          readsText && name.startsWith('scalar-') ? 'r-input' : 'r',
          helpers,
          '#'
        );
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
        return `${fn(a.callee[1])}(${args})`;
      case 'lambda':
      case 'lambda-without-parameters':
        return lambdaSource(params(a, value), value(a.body), {
          separator: ' { return(',
          end: ') }',
        });
      default:
        throw new Error(`Unknown R expression ${key}`);
    }
  }
  function complex(key, a) {
    switch (key) {
      case 'array':
        return `c(${value(a.elements)})`;
      case 'new-array':
        return `rep(${value(a.fill)}, ${value(a.length)})`;
      case 'length':
        return `length(${value(a.array)})`;
      case 'element':
        // Scalar input helpers may return lists of raw and character
        // values. A single bracket would retain the list wrapper.
        if (readsText && typeOf(a.array) === 'texts') {
          return `${value(a.array)}[[${value(a.index)} + 1]]`;
        }
        return `${value(a.array)}[${value(a.index)} + 1]`;
      case 'format-text':
        return `paste0(${printed(a.value)})`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      default:
        return call(key, a);
    }
  }
  function binary(key, a) {
    const left = value(a.left),
      right = value(a.right);
    if (
      comparison.has(key) &&
      [typeOf(a.left), typeOf(a.right)].includes('text')
    ) {
      return `(${fn('scalar-compare')}(${left}, ${right}) ${operators[key]} 0)`;
    }
    return `(${left} ${operators[key]} ${right})`;
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
      return `paste0(${printed(a.left)}, ${printed(a.right)})`;
    }
    if (Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (files.has(key) || key === 'process-arguments') {
      imports.add(
        'source(Sys.getenv("UT_R_COMMON_LIBRARY", "common_library.R"))'
      );
      return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
      case 'literal-name':
      case 'number':
        return a;
      case 'text':
        return JSON.stringify(a);
      case 'bool':
        return a ? 'TRUE' : 'FALSE';
      case 'params':
      case 'items':
        return a.map(value).join(', ');
      default:
        return complex(key, a);
    }
  }
  function printed(term) {
    const text = value(term);
    return ['text', 'real'].includes(typeOf(term))
      ? text
      : `${fn('integer-text')}(${text})`;
  }
  function output(term, newline) {
    // NUL-bearing input is a raw vector. cat would print hexadecimal.
    if (readsText && typeOf(term) === 'text' && term[0] !== 'text') {
      return `${newline ? 'print_line' : 'write_text'}(${value(term)})`;
    }
    return `cat(${printed(term)}${newline ? ', "\\n"' : ''}, sep = "")`;
  }
  return { value, output };
}

function statement(key, a, v, output) {
  switch (key) {
    case 'print-line':
    case 'print':
      return output(a.value, key === 'print-line');
    case 'declare':
    case 'assign':
      return `${v(a.name)} <- ${v(a.value)}`;
    case 'set-element':
      return `${v(a.name)}[${v(a.index)} + 1] <- ${v(a.value)}`;
    case 'array-append':
      return `${v(a.array)} <- append(${v(a.array)}, ${v(a.value)})`;
    case 'evaluate':
      return v(a.expression);
    case 'break-loop':
      return 'break';
    case 'return':
      return 'return()';
    case 'return-value':
      return `return(${v(a.value)})`;
    default:
      throw new Error(`Unknown R statement ${key}`);
  }
}

// R's colon always produces at least one value, even for empty ranges.
// Snapshot Python's exclusive limit and step before the first iteration.
function loop(a, v, emit, serial) {
  const id = v(a.variable);
  if (a.last && (a.last[0] !== 'subtract' || v(a.last[1].right) !== '1')) {
    throw new Error('Unexpected inclusive range');
  }
  const step = a.step ? v(a.step) : '1';
  const limit = `limit${serial}`;
  const stride = `stride${serial}`;
  emit(`${id} <- ${v(a.start)}`);
  emit(`${limit} <- ${v(a.end ?? a.last[1].left)}`);
  emit(`${stride} <- ${step}`);
  const condition =
    !a.step || a.step[0] === 'number'
      ? `${id} ${step.startsWith('-') ? '>' : '<'} ${limit}`
      : `(${stride} > 0 && ${id} < ${limit}) || (${stride} < 0 && ${id} > ${limit})`;
  emit(`while (${condition}) {`);
  return `${id} <- ${id} + ${stride}`;
}

export function rSource(rows) {
  const helpers = new Map(),
    imports = new Set();
  const { value: v, output } = expressions(helpers, imports, recipeTypes(rows));
  const lines = [];
  const updates = [];
  const emit = (s) => lines.push('  '.repeat(updates.length) + s);
  function close(indent) {
    if (updates.length < indent) {
      throw new Error('Invalid indentation');
    }
    while (updates.length > indent) {
      if (updates.at(-1)) {
        emit(updates.at(-1));
      }
      updates.pop();
      emit('}');
    }
  }
  for (const [indent, key, a] of rows) {
    close(indent);
    if (key === 'function' || key === 'function-without-parameters') {
      emit(`${v(a.name)} <- function(${params(a, v)}) {`);
      updates.push(null);
      for (const param of a.parameters?.[1] ?? []) {
        emit(`base::force(${v(param)})`);
      }
    } else if (key === 'for' || key === 'for-stepped') {
      updates.push(loop(a, v, emit, lines.length));
    } else if (key === 'if' || key === 'while') {
      emit(`${key} (${v(a.condition)}) {`);
      updates.push(null);
    } else if (key === 'else') {
      lines[lines.length - 1] += ' else {';
      updates.push(null);
    } else {
      emit(statement(key, a, v, output));
    }
  }
  close(0);
  return [...imports, ...helpers.values(), ...lines, ''].join('\n');
}
