// Crystal input fixtures built directly from the controlled Python recipes.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { operation, symbols } from './recipe-operations.mjs';
import { endLines } from './recipe-range.mjs';
import { callbackTypes, scopedRows } from './recipe-signatures.mjs';
import { resolveEmptyArrays } from './typed-arrays.mjs';
import { expandSteps } from './typed-braces.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '//',
};
const primitives = new Set([
  'scalar-length',
  'scalar-at',
  'scalar-slice',
  'scalar-compare',
  'scalar-characters',
  'random-below',
  'format-integer-radix',
  'parse-integer-radix',
]);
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

function ioCall(key, fields, helpers, value) {
  const [kind, ...parameters] = io[key];
  const name = `ut_${key.replaceAll('-', '_')}`;
  const body = runtime.crystal[kind].replaceAll('@NAME@', name);
  helpers.set(name, `# Universal Translator I/O operation: ${name}\n${body}`);
  return `${name}(${parameters.map((field) => value(fields[field])).join(', ')})`;
}

function identifier([key, name]) {
  if (key === 'name' && /^(?:var|pos)\d+$/u.test(name)) {
    return name;
  }
  if (key === 'literal-name' && /^\p{L}+$/u.test(name)) {
    // A leading uppercase letter declares a constant in Crystal.
    return /^\p{Lu}/u.test(name) ? `_${name}` : name;
  }
  throw new Error(`Unsupported Crystal name ${name}`);
}

function numeric(literal) {
  if (!/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(literal)) {
    throw new Error(`Unsupported Crystal number ${literal}`);
  }
  if (/[.eE]/u.test(literal)) {
    return literal;
  }
  // A plain small literal defaults to Int32, including Array.new's fill.
  const n = BigInt(literal);
  if (BigInt.asIntN(64, n) !== n) {
    throw new Error('Crystal recipe integer exceeds Int64');
  }
  return `${literal}_i64`;
}

const quoted = (text) => JSON.stringify(text).replaceAll('#{', '\\#{');

function interpolate([key, a], value) {
  if (key === 'join') {
    return interpolate(a.left, value) + interpolate(a.right, value);
  }
  if (key === 'text') {
    return quoted(a).slice(1, -1);
  }
  const term = key === 'format-text' ? a.value : [key, a];
  return `#{${value(term)}}`;
}

function referenceTypes(rows) {
  const { inputs, type } = callbackTypes(scopedRows(rows));
  const names = new Map();
  for (const targets of inputs.values()) {
    for (const fn of targets) {
      const args = (fn.parameters?.[1] ?? []).map((param) => {
        const spelling = {
          int: 'Int64',
          double: 'Float64',
          boolean: 'Bool',
          String: 'String',
        }[type(param)];
        if (!spelling) {
          throw new Error('Unsupported Crystal proc argument');
        }
        return spelling;
      });
      names.set(identifier(fn.name), args.length ? `(${args.join(', ')})` : '');
    }
  }
  return names;
}

function expressions(helpers, rows) {
  let signatures;
  function callable(key, a) {
    if (key === 'function-reference') {
      signatures ??= referenceTypes(rows);
      const name = identifier(a.name);
      if (!signatures.has(name)) {
        throw new Error('Unknown Crystal method reference');
      }
      return `->${name}${signatures.get(name)}`;
    }
    if (key === 'lambda') {
      const args = a.parameters[1];
      // The captured composition profile has a unary integer signature.
      if (args.length !== 1) {
        throw new Error('Unsupported Crystal closure arity');
      }
      return `->(${identifier(args[0])} : Int64) { ${value(a.body)} }`;
    }
    return `${value(a.target)}.call(${a.arguments ? value(a.arguments) : ''})`;
  }

  function call(a) {
    const callee = primitives.has(a.callee[1])
      ? operation(a.callee[1], 'crystal', helpers, '#')
      : identifier(a.callee);
    return `${callee}(${a.arguments ? value(a.arguments) : ''})`;
  }

  function compound([key, a]) {
    switch (key) {
      case 'call':
      case 'call-without-arguments':
        return call(a);
      case 'invoke':
      case 'invoke-without-arguments':
      case 'function-reference':
      case 'lambda':
        return callable(key, a);
      case 'array':
        if (!a.elements[1].length) {
          throw new Error('An empty Crystal array needs an element type');
        }
        return `[${value(a.elements)}]`;
      case 'new-array':
        return `Array.new(${value(a.length)}, ${value(a.fill)})`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'length':
        // Array#size returns Int32, including when used to seed a later array write.
        return `${value(a.array)}.size.to_i64`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'not':
        return `(!(${value(a.operand)}))`;
      default:
        throw new Error(`Unsupported Crystal expression ${key}`);
    }
  }

  function value(term) {
    const [key, a] = term;
    if (Object.hasOwn(operators, key)) {
      return `(${value(a.left)} ${operators[key]} ${value(a.right)})`;
    }
    if (Object.hasOwn(io, key)) {
      return ioCall(key, a, helpers, value);
    }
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
      case 'format-text':
      case 'join':
        return `"${interpolate(term, value)}"`;
      default:
        return compound(term);
    }
  }
  return value;
}

function heading(key, a, value) {
  switch (key) {
    case 'function':
    case 'function-without-parameters': {
      const parameters = a.parameters?.[1] ?? [];
      return `def ${identifier(a.name)}(${parameters.map(identifier).join(', ')})`;
    }
    case 'if':
    case 'while':
      return `${key} ${value(a.condition)}`;
    case 'else':
      return 'else';
    case 'for': {
      // The controlled recipe stores range(stop) as an inclusive stop - 1.
      const limit = a.end ?? a.last[1].left;
      return `(${value(a.start)}...${value(limit)}).each do |${identifier(a.variable)}|`;
    }
    default:
      return undefined;
  }
}

function statement(key, a, value) {
  switch (key) {
    case 'declare':
    case 'assign':
      return `${identifier(a.name)} = ${value(a.value)}`;
    case 'set-element':
      return `${identifier(a.name)}[${value(a.index)}] = ${value(a.value)}`;
    case 'array-append':
      return `${value(a.array)}.push(${value(a.value)})`;
    case 'evaluate':
      return value(a.expression);
    case 'break-loop':
      return 'break';
    case 'return-value':
      return `return ${value(a.value)}`;
    case 'print':
      return `print(${value(a.value)})`;
    case 'print-line':
      // puts suppresses a newline when the computed string already has
      // one. print with a separate terminator preserves both line breaks.
      return `print(${value(a.value)}, "\\n")`;
    default:
      throw new Error(`Unsupported Crystal statement ${key}`);
  }
}

function validateRange([, key, a]) {
  if (key === 'for' && !a.end) {
    const [op, bound] = a.last;
    if (
      op !== 'subtract' ||
      bound.right[0] !== 'number' ||
      bound.right[1] !== '1'
    ) {
      throw new Error('Expected an inclusive range ending at stop - 1');
    }
  }
}

export function crystalSource(input) {
  // A zero-length integer fill would specialize the called method for
  // Array(Int64), even when the loop body only ever handles strings.
  const rows = resolveEmptyArrays(input);
  rows.forEach(validateRange);
  const helpers = new Map();
  const value = expressions(helpers, rows);
  const program = rows.some(([, key]) => key === 'for-stepped')
    ? expandSteps(rows, 'crystal')
    : rows;
  const lines = endLines(program, value, heading, statement);
  return [...helpers.values(), ...lines, ''].join('\n');
}
