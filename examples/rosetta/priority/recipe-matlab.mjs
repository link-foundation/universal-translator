// Independent Octave-compatible MATLAB scripts for the controlled recipes.
import printers from '../../../data/runtime/real-printing.json' with { type: 'json' };
import { files, operation, symbols } from './recipe-operations.mjs';
import { recipeTree } from './recipe-range.mjs';
import { encodeLiteral } from './recipe-signatures.mjs';
import { recipeTypes } from './recipe-types.mjs';

const operators = { ...symbols, equal: '==', 'not-equal': '~=' };
const comparisons = new Set([
  'equal',
  'not-equal',
  'less',
  'greater',
  'less-or-equal',
  'greater-or-equal',
]);
const common = new Set(['process-arguments', ...files]);
const library =
  "source(fullfile(fileparts(mfilename('fullpath')), 'common_library.m'));";
const functions = new Set(['function', 'function-without-parameters']);

function quote(text) {
  const raw = text.replaceAll("'", "''");
  if (!/[\n\t\r\0]/u.test(raw)) {
    return `'${raw}'`;
  }
  const zeros = [];
  const format = raw
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '%%')
    .replaceAll('\n', '\\n')
    .replaceAll('\t', '\\t')
    .replaceAll('\r', '\\r')
    .replaceAll('\0', () => {
      zeros.push('0');
      return '%c';
    });
  return `sprintf(${[`'${format}'`, ...zeros].join(', ')})`;
}

function number(value) {
  if (
    !/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(value) ||
    !Number.isFinite(Number(value)) ||
    (/^-?\d+$/u.test(value) && !Number.isSafeInteger(Number(value)))
  ) {
    throw new Error('Invalid MATLAB numeric literal');
  }
  return value;
}

function usesReals([key, a]) {
  return (
    key === 'divide' ||
    (key === 'number' && /[.eE]/u.test(a)) ||
    (typeof a === 'object' && Object.values(a).some(usesReals))
  );
}

function identifier(name, helpers) {
  if (/^[a-zA-Z][a-zA-Z0-9_]*$/u.test(name)) {
    return name;
  }
  if (
    name.startsWith('scalar-') ||
    name.endsWith('-integer-radix') ||
    name === 'random-below'
  ) {
    const helper = operation(name, 'matlab', helpers, '%');
    if (helper !== name) {
      return helper;
    }
  }
  throw new Error(`Unsupported MATLAB name ${name}`);
}

function expressions(rows, imports, helpers) {
  const { typeOf } = recipeTypes(rows);
  // The shared real formatter also represents integral results exactly.
  const reals = rows.some(([, key, a]) => usesReals([key, a]));
  function format(term, newline = false) {
    const args = [];
    function piece(part) {
      const [key, a] = part;
      if (key === 'join' || (key === 'add' && typeOf(part) === 'text')) {
        return piece(a.left) + piece(a.right);
      }
      if (key === 'format-text') {
        return piece(a.value);
      }
      const rendered = value(part);
      if (typeOf(part) === 'text') {
        args.push(rendered);
        return '%s';
      }
      if (reals) {
        helpers.set(
          'ut_real_text',
          printers.matlab.replaceAll('$TEXT$', 'ut_real_text')
        );
        args.push(`ut_real_text(${rendered})`);
        return '%s';
      }
      args.push(rendered);
      return '%d';
    }
    const pattern = piece(term) + (newline ? '\\n' : '');
    return [`'${pattern}'`, ...args].join(', ');
  }
  function indexed(array, index) {
    const base = value(array);
    const offset = `${value(index)} + 1`;
    return typeOf(array) === 'texts'
      ? `${base}{${offset}}`
      : `${base}(${offset})`;
  }
  function binary(key, a) {
    const left = value(a.left);
    const right = value(a.right);
    if (key === 'integer-divide') {
      return `fix(${left} / ${right})`;
    }
    if (key === 'remainder') {
      return `rem(${left}, ${right})`;
    }
    if (
      comparisons.has(key) &&
      [typeOf(a.left), typeOf(a.right)].includes('text')
    ) {
      return `(${identifier('scalar-compare', helpers)}(${left}, ${right}) ${operators[key]} 0)`;
    }
    return `(${left} ${operators[key]} ${right})`;
  }
  function value(term) {
    const [key, a] = term;
    if (
      key === 'join' ||
      key === 'format-text' ||
      (key === 'add' && typeOf(term) === 'text')
    ) {
      return `sprintf(${format(term)})`;
    }
    if (key === 'integer-divide' || Object.hasOwn(operators, key)) {
      return binary(key, a);
    }
    if (common.has(key)) {
      imports.add(library);
      return `${key.replaceAll('-', '_')}(${Object.values(a).map(value).join(', ')})`;
    }
    return atom(term);
  }
  function atom(term) {
    const [key, a] = term;
    switch (key) {
      case 'literal-name':
        return /^[a-zA-Z]+$/u.test(a) ? a : encodeLiteral(a);
      case 'name':
        return identifier(a, helpers);
      case 'number':
        return number(a);
      case 'text':
        return quote(a);
      case 'bool':
        return a ? 'true' : 'false';
      case 'params':
      case 'items':
        return a.map(value).join(', ');
      case 'not':
        return `(~(${value(a.operand)}))`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      default:
        return composite(term);
    }
  }
  function composite(term) {
    const [key, a] = term;
    switch (key) {
      case 'array':
        return typeOf(term) === 'texts'
          ? `{${value(a.elements)}}`
          : `[${value(a.elements)}]`;
      case 'new-array': {
        const fill = value(a.fill);
        return `repmat(${typeOf(term) === 'texts' ? `{${fill}}` : fill}, 1, ${value(a.length)})`;
      }
      case 'length':
        return `numel(${value(a.array)})`;
      case 'element':
        return indexed(a.array, a.index);
      default:
        return callable(key, a);
    }
  }
  function callable(key, a) {
    switch (key) {
      case 'call':
      case 'call-without-arguments':
        return `${value(a.callee)}(${a.arguments ? value(a.arguments) : ''})`;
      case 'invoke':
      case 'invoke-without-arguments':
        return `feval(${value(a.target)}${a.arguments ? `, ${value(a.arguments)}` : ''})`;
      case 'function-reference':
        return `@${value(a.name)}`;
      case 'lambda':
        return `@(${value(a.parameters)}) ${value(a.body)}`;
      default:
        throw new Error(`Unsupported MATLAB expression ${key}`);
    }
  }
  return { value, indexed, format };
}

function returnsValue(items) {
  return items.some(
    ({ kind, body }) => kind === 'return-value' || returnsValue(body)
  );
}

function stepped(item, v, write, serial) {
  const id = v(item.variable);
  const step = v(item.step);
  if (item.step[0] === 'number' && Number(step) === 0) {
    throw new Error('Zero MATLAB stride');
  }
  if (
    [item.start, item.step, item.end].every(
      ([key, n]) =>
        key === 'number' &&
        Number.isInteger(Number(n)) &&
        Math.abs(Number(n)) < 2147483647
    )
  ) {
    const last = Number(v(item.end)) - Math.sign(Number(step));
    write(`for ${id} = ${v(item.start)}:${step}:${last}`);
    return undefined;
  }
  // Snapshot all controls once, including the signed step, before
  // assigning the counter. The body may change any of its inputs.
  const first = `first${serial}`;
  const limit = `limit${serial}`;
  const stride = `stride${serial}`;
  write(`${first} = ${v(item.start)};`);
  write(`${limit} = ${v(item.end)};`);
  write(`${stride} = ${step};`);
  write(`${id} = ${first};`);
  write(
    `while (${stride} > 0 && ${id} < ${limit}) || (${stride} < 0 && ${id} > ${limit})`
  );
  return `${id} = ${id} + ${stride};`;
}

export function matlabSource(rows) {
  if (!rows.length) {
    throw new Error('Empty MATLAB recipe');
  }
  const imports = new Set();
  const helpers = new Map();
  const { value: v, indexed, format } = expressions(rows, imports, helpers);
  const lines = [];
  function statement(item, write) {
    const { kind, body } = item;
    if (body.length) {
      throw new Error('Unexpected MATLAB statement block');
    }
    switch (kind) {
      case 'declare':
      case 'assign':
        write(`${v(item.name)} = ${v(item.value)};`);
        break;
      case 'set-element':
        write(`${indexed(item.name, item.index)} = ${v(item.value)};`);
        break;
      case 'array-append': {
        const next = ['length', { array: item.array }];
        write(`${indexed(item.array, next)} = ${v(item.value)};`);
        break;
      }
      case 'print':
      case 'print-line':
        write(`fprintf(${format(item.value, kind === 'print-line')});`);
        break;
      case 'evaluate':
        write(`${v(item.expression)};`);
        break;
      case 'break-loop':
        write('break;');
        break;
      case 'return-value':
        write(`result = ${v(item.value)};`);
        write('return;');
        break;
      default:
        throw new Error(`Unsupported MATLAB statement ${kind}`);
    }
  }
  function signature(item) {
    const output = returnsValue(item.body) ? 'result = ' : '';
    const args = item.parameters ? v(item.parameters) : '';
    return `function ${output}${v(item.name)}(${args})`;
  }
  function emit(items, depth) {
    const write = (line) => lines.push('  '.repeat(depth) + line);
    for (const [index, item] of items.entries()) {
      const { kind, body } = item;
      let update;
      if (functions.has(kind)) {
        write(signature(item));
      } else if (kind === 'if' || kind === 'while') {
        write(`${kind} ${v(item.condition)}`);
      } else if (kind === 'else') {
        if (items[index - 1]?.kind !== 'if') {
          throw new Error('Unmatched MATLAB else');
        }
        write('else');
      } else if (kind === 'for') {
        write(`for ${v(item.variable)} = ${v(item.start)}:${v(item.last)}`);
      } else if (kind === 'for-stepped') {
        update = stepped(item, v, write, lines.length);
      } else {
        statement(item, write);
        continue;
      }
      emit(body, depth + 1);
      if (update) {
        write(`  ${update}`);
      }
      if (kind !== 'if' || items[index + 1]?.kind !== 'else') {
        write('end');
      }
    }
  }
  const top = recipeTree(rows);
  emit(
    top.filter(({ kind }) => functions.has(kind)),
    0
  );
  emit(
    top.filter(({ kind }) => !functions.has(kind)),
    0
  );
  return ['1;', ...imports, ...helpers.values(), ...lines, ''].join('\n');
}
