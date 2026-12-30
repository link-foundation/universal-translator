// Independent Elixir fixtures from the controlled Python recipe rows.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { operation, symbols } from './recipe-operations.mjs';
import { recipeTypes } from './recipe-types.mjs';
import { expandSteps } from './typed-braces.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  and: 'and',
  or: 'or',
};
const io = {
  'read-line': ['ReadLine'],
  'read-character': ['ReadCharacter'],
  'append-file': ['AppendFile', 'path', 'contents'],
  'is-file': ['IsFile', 'path'],
  'is-directory': ['IsDirectory', 'path'],
  'is-symlink': ['IsSymlink', 'path'],
  'list-directory': ['ListDirectory', 'path'],
  'real-path': ['RealPath', 'path'],
  'file-size': ['FileSize', 'path'],
  'make-directory': ['MakeDirectory', 'path'],
  'remove-file': ['RemoveFile', 'path'],
  'remove-directory': ['RemoveDirectory', 'path'],
  'rename-path': ['RenamePath', 'path', 'destination'],
  'try-truncate-file': ['TryTruncateFile', 'path', 'size'],
  'read-file': ['ReadFile', 'path'],
  'read-file-lines': ['ReadFileLines', 'path'],
  'read-file-bytes': ['ReadFileBytes', 'path'],
  'write-file': ['WriteFile', 'path', 'contents'],
  'write-file-bytes': ['WriteFileBytes', 'path', 'contents'],
  'process-arguments': ['ProcessArguments', 'includeProgram'],
};

function identifier([kind, name]) {
  if (kind === 'name' && /^(?:var|pos|index)\d+$/u.test(name)) {
    return name;
  }
  if (kind === 'literal-name' && /^\p{L}+$/u.test(name)) {
    // A Latin prefix would turn a Greek variable into a mixed-script identifier.
    return /^\p{Script=Latin}+$/u.test(name) ? `local_${name}` : `_${name}`;
  }
  throw new Error(`Unsupported Elixir name ${name}`);
}

const quoted = (text) => JSON.stringify(text).replaceAll('#{', '\\#{');

function interpolate(term, value, typeOf) {
  const [key, a] = term;
  if (key === 'join' || (key === 'add' && typeOf(term) === 'text')) {
    return (
      interpolate(a.left, value, typeOf) + interpolate(a.right, value, typeOf)
    );
  }
  if (key === 'text') {
    return quoted(a).slice(1, -1);
  }
  return `#{${value(key === 'format-text' ? a.value : term)}}`;
}

function numeric(a) {
  if (!/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(a)) {
    throw new Error('Invalid Elixir number');
  }
  return a.replace(/^(-?\d+)([eE])/u, '$1.0$2');
}

function expressions(helpers, typeOf, functions) {
  function callback(key, a) {
    if (key === 'lambda') {
      return `fn ${a.parameters[1].map(identifier).join(', ')} -> ${value(a.body)} end`;
    }
    if (key === 'function-reference') {
      const name = identifier(a.name);
      const fn = functions.find((item) => item.name === name);
      if (!fn) {
        throw new Error(`Unknown Elixir function ${name}`);
      }
      return `&${name}/${fn.params.length}`;
    }
    return `${value(a.target)}.(${a.arguments ? value(a.arguments) : ''})`;
  }
  function call(a) {
    const id = a.callee[1];
    if (
      (id === 'format-integer-radix' && !runtime.elixir.FormatIntegerRadix) ||
      (id === 'parse-integer-radix' && !runtime.elixir.ParseIntegerRadix)
    ) {
      throw new Error(`Missing Elixir radix operation ${id}`);
    }
    const name = [
      'scalar-length',
      'scalar-at',
      'scalar-slice',
      'scalar-compare',
      'scalar-characters',
      'random-below',
      'format-integer-radix',
      'parse-integer-radix',
    ].includes(id)
      ? operation(id, 'elixir', helpers, '#')
      : identifier(a.callee);
    return `${name}(${a.arguments ? value(a.arguments) : ''})`;
  }
  function value(term) {
    const [key, a] = term;
    if (key === 'integer-divide' || key === 'remainder') {
      return `${key === 'remainder' ? 'rem' : 'div'}(${value(a.left)}, ${value(a.right)})`;
    }
    if (
      key === 'join' ||
      key === 'format-text' ||
      (key === 'add' && typeOf(term) === 'text')
    ) {
      return `"${interpolate(term, value, typeOf)}"`;
    }
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (
      [
        'invoke',
        'invoke-without-arguments',
        'lambda',
        'function-reference',
      ].includes(key)
    ) {
      return callback(key, a);
    }
    if (Object.hasOwn(io, key)) {
      const [kind, ...args] = io[key];
      if (!runtime.elixir[kind]) {
        throw new Error(`Missing Elixir I/O operation ${kind}`);
      }
      const name = `ut_${key.replaceAll('-', '_')}`;
      helpers.set(
        name,
        `# Universal Translator I/O operation: ${name}\n${runtime.elixir[kind].replaceAll('@NAME@', name)}`
      );
      return `${name}(${args.map((field) => value(a[field])).join(', ')})`;
    }
    return compound(term);
  }
  function compound(term) {
    const [key, a] = term;
    switch (key) {
      case 'name':
      case 'literal-name':
        return identifier(term);
      case 'number':
        return numeric(a);
      case 'bool':
      case 'text':
        return quoted(a);
      case 'items':
        return a.map(value).join(', ');
      case 'call':
      case 'call-without-arguments':
        return call(a);
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `List.duplicate(${value(a.fill)}, ${value(a.length)})`;
      case 'element':
        return `Enum.fetch!(${value(a.array)}, ${value(a.index)})`;
      case 'length':
        return `length(${value(a.array)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'not':
        return `(not (${value(a.operand)}))`;
      default:
        throw new Error(`Unsupported Elixir expression ${key}`);
    }
  }
  return value;
}

function statement(key, a, value, loop) {
  switch (key) {
    case 'declare':
    case 'assign':
      return `${identifier(a.name)} = ${value(a.value)}`;
    case 'set-element':
      return `${identifier(a.name)} = List.replace_at(${identifier(a.name)}, ${value(a.index)}, ${value(a.value)})`;
    case 'array-append':
      return `${identifier(a.array)} = List.insert_at(${identifier(a.array)}, -1, ${value(a.value)})`;
    case 'evaluate':
      return value(a.expression);
    case 'break-loop':
      if (!loop) {
        throw new Error('Elixir break outside loop');
      }
      return `throw({:ut_loop, {:halt, ${loop}}})`;
    case 'print':
    case 'print-line':
      return `IO.${key === 'print' ? 'write' : 'puts'} ${value(a.value)}`;
    default:
      throw new Error(`Unsupported Elixir statement ${key}`);
  }
}

// Collect only updates to bindings that exist on entry. A declaration in
// either arm of an if must never appear in the other arm's result tuple.
function state(rows, scope) {
  const changed = new Set();
  for (const [, key, a] of rows) {
    if (!['assign', 'set-element', 'array-append'].includes(key)) {
      continue;
    }
    const name = identifier(a.name ?? a.array);
    if (scope.has(name)) {
      changed.add(name);
    }
  }
  return `{${[...changed].join(', ')}}`;
}
const indent = (lines) => lines.map((line) => `  ${line}`);
function range(a, value) {
  const last = a.last ? value(a.last) : `${value(a.end)} - 1`;
  return `${value(a.start)}..(${last})//1`;
}
function loopLines(key, a, value, tuple, body, control) {
  const counting = key === 'for';
  const variable = counting ? identifier(a.variable) : '_';
  const sequence = counting ? `(${range(a, value)})` : 'Stream.cycle([nil])';
  if (counting && !control) {
    return [
      `${tuple} = for ${variable} <- ${range(a, value)}, reduce: ${tuple} do`,
      `  ${tuple} ->`,
      ...indent(indent([...body, tuple])),
      'end',
    ];
  }
  let lines = [...body, `{:cont, ${tuple}}`];
  if (!counting) {
    lines = [
      `if ${value(a.condition)} do`,
      ...indent(lines),
      'else',
      `  {:halt, ${tuple}}`,
      'end',
    ];
  }
  if (control) {
    lines = [
      'try do',
      ...indent(lines),
      'catch',
      '  {:ut_loop, result} -> result',
      'end',
    ];
  }
  return [
    `${tuple} = Enum.reduce_while ${sequence}, ${tuple}, fn ${variable}, ${tuple} ->`,
    ...indent(lines),
    'end',
  ];
}

function endOfBlock(rows, i) {
  const depth = rows[i][0];
  while (rows[i + 1]?.[0] > depth) {
    i++;
  }
  return i;
}

function block(rows, value, bindings = [], loop, fn = false) {
  const scope = new Set(bindings);
  const lines = [];
  for (let i = 0; i < rows.length; i++) {
    const [depth, key, a] = rows[i];
    if (key === 'return-value') {
      const result = value(a.value);
      lines.push(
        fn && i === rows.length - 1 ? result : `throw({:ut_return, ${result}})`
      );
      continue;
    }
    if (!['if', 'while', 'for'].includes(key)) {
      lines.push(statement(key, a, value, loop));
      if (key === 'declare') {
        scope.add(identifier(a.name));
      }
      continue;
    }
    const start = i + 1;
    i = endOfBlock(rows, i);
    const body = rows.slice(start, i + 1);
    if (key === 'if') {
      const hasElse = rows[i + 1]?.[1] === 'else' && rows[i + 1][0] === depth;
      const other = i + 2;
      if (hasElse) {
        i = endOfBlock(rows, i + 1);
      }
      const tuple = state(rows.slice(start, i + 1), scope);
      lines.push(
        `${tuple} = if ${value(a.condition)} do`,
        ...indent([...block(body, value, scope, loop), tuple]),
        'else',
        ...indent([
          ...block(rows.slice(other, i + 1), value, scope, loop),
          tuple,
        ]),
        'end'
      );
    } else {
      const tuple = state(body, scope);
      const control = body.some(([, kind]) => kind === 'break-loop');
      lines.push(
        ...loopLines(
          key,
          a,
          value,
          tuple,
          block(body, value, scope, tuple),
          control
        )
      );
    }
  }
  return lines;
}

// Elixir generators introduce fresh bindings even when a later generator
// or declaration uses the same Python counter name. Resolve each reference
// inside the body, leaving both bounds in the enclosing scope.
function bindCounters(rows) {
  const counters = [];
  function resolve(term) {
    if (Array.isArray(term)) {
      if (term[0] === 'name') {
        return (
          counters.findLast((item) => item.name === term[1])?.variable ?? term
        );
      }
      return term.map(resolve);
    }
    if (term && typeof term === 'object') {
      return Object.fromEntries(
        Object.entries(term).map(([key, item]) => [key, resolve(item)])
      );
    }
    return term;
  }
  return rows.map(([depth, key, fields], i) => {
    while (counters.length && counters.at(-1).depth >= depth) {
      counters.pop();
    }
    const args = counters.length ? resolve(fields) : fields;
    if (key !== 'for') {
      return [depth, key, args];
    }
    const variable = ['name', `index${i}`];
    counters.push({ depth, name: identifier(fields.variable), variable });
    return [depth, key, { ...args, variable }];
  });
}

export function elixirSource(input) {
  const rows = bindCounters(input);
  const program = rows.some(([, key]) => key === 'for-stepped')
    ? expandSteps(rows, 'elixir')
    : rows;
  const helpers = new Map();
  const functions = [];
  const main = [];
  for (let i = 0; i < program.length; i++) {
    const row = program[i];
    if (!['function', 'function-without-parameters'].includes(row[1])) {
      main.push(row);
      continue;
    }
    const name = identifier(row[2].name);
    const params = (row[2].parameters?.[1] ?? []).map(identifier);
    const start = i + 1;
    i = endOfBlock(program, i);
    functions.push({ name, params, body: program.slice(start, i + 1) });
  }
  const value = expressions(helpers, recipeTypes(program).typeOf, functions);
  const defs = [];
  for (const { name, params, body } of functions) {
    const lines = block(body, value, params, undefined, true);
    defs.push(`def ${name}(${params.join(', ')}) do`, ...indent(lines));
    if (
      lines.some((line) => line.trimStart().startsWith('throw({:ut_return,'))
    ) {
      defs.push('catch', '  {:ut_return, value} -> value');
    }
    defs.push('end');
  }
  const lines = block(main, value);
  if (!defs.length && !helpers.size) {
    return [...lines, ''].join('\n');
  }
  const library = [...helpers.values()].flatMap((body) => body.split('\n'));
  return [
    'defmodule Main do',
    ...indent([...library, ...defs, 'def main() do', ...indent(lines), 'end']),
    'end',
    'Main.main()',
    '',
  ].join('\n');
}
