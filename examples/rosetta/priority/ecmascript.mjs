// Independent ports of the Python examples. No source or expected result
// from the JavaScript reference is available to this renderer.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
export const ecmaProfiles = ['typescript', 'javascript@es5'];
const symbols = {
  add: '+',
  subtract: '-',
  multiply: '*',
  divide: '/',
  remainder: '%',
  less: '<',
  'less-or-equal': '<=',
  greater: '>',
  'greater-or-equal': '>=',
  equal: '===',
  'not-equal': '!==',
  and: '&&',
  or: '||',
};
const operations = {
  'scalar-length': 'TextLength',
  'scalar-at': 'TextItem',
  'scalar-compare': 'TextCompare',
  'scalar-slice': 'TextSlice',
  'scalar-characters': 'TextCharacters',
  'format-integer-radix': 'FormatIntegerRadix',
  'parse-integer-radix': 'ParseIntegerRadix',
  'random-below': 'RandomBelow',
  trunc: 'Truncate',
};
const files = new Set([
  'read-line',
  'read-character',
  'read-file',
  'read-file-lines',
  'read-file-bytes',
  'file-size',
  'is-file',
  'is-directory',
  'is-symlink',
  'list-directory',
  'real-path',
  'remove-file',
  'remove-directory',
  'make-directory',
  'write-file',
  'append-file',
  'write-file-bytes',
  'try-truncate-file',
  'rename-path',
]);

function expressions(es5, helpers, imports) {
  function name(id) {
    if (id === 'absolute-value') {
      return 'Math.abs';
    }
    if (!Object.hasOwn(operations, id)) {
      return id;
    }
    const fn = `ut_${id.replaceAll('-', '_')}`;
    const language = es5 ? 'javascript' : 'typescript';
    const family =
      id === 'trunc'
        ? 'rounding'
        : id === 'random-below'
          ? 'bounded random'
          : id.endsWith('-radix')
            ? 'integer radix'
            : 'Unicode scalar';
    const body = runtime[language][operations[id]].replaceAll('@NAME@', fn);
    helpers.set(
      fn,
      `// Universal Translator ${family} operation: ${fn}\n${body}`
    );
    return fn;
  }
  function text(term) {
    if (term[0] === 'text' || term[0] === 'join') {
      return value(term);
    }
    return `String(${value(term)})`;
  }
  function value([key, a]) {
    if (Object.hasOwn(symbols, key)) {
      return `(${value(a.left)} ${symbols[key]} ${value(a.right)})`;
    }
    if (files.has(key)) {
      const fn = key.replace(/-([a-z])/gu, (_, c) => c.toUpperCase());
      imports.add(fn);
      return `${es5 ? 'utCommon.' : ''}${fn}(${Object.values(a).map(value).join(', ')})`;
    }
    switch (key) {
      case 'name':
        return name(a);
      case 'literal-name':
        return a;
      case 'number':
        return a;
      case 'text':
      case 'bool':
        return JSON.stringify(a)
          .replaceAll('\u2028', '\\u2028')
          .replaceAll('\u2029', '\\u2029');
      case 'items':
      case 'params':
        return a.map(value).join(', ');
      default:
        return arithmetic(key, a);
    }
  }

  function arithmetic(key, a) {
    switch (key) {
      case 'integer-divide':
        return `${es5 ? name('trunc') : 'Math.trunc'}(${value(a.left)} / ${value(a.right)})`;
      case 'not':
        return `(!${value(a.operand)})`;
      case 'negate':
        return `(-(${value(a.operand)}))`;
      case 'join':
        return `(${text(a.left)} + ${text(a.right)})`;
      case 'format-text':
        return `String(${value(a.value)})`;
      default:
        return collection(key, a);
    }
  }

  function collection(key, a) {
    switch (key) {
      case 'array':
        return `[${value(a.elements)}]`;
      case 'new-array':
        if (value(a.length) === '0') {
          return '[]';
        }
        if (es5) {
          throw new Error('ES5 needs a local for a nonempty array');
        }
        return `new Array(${value(a.length)}).fill(${value(a.fill)})`;
      case 'length':
        return `${value(a.array)}.length`;
      case 'element':
        return `${value(a.array)}[${value(a.index)}]`;
      case 'process-arguments':
        if (value(a.includeProgram) !== 'false') {
          throw new Error('Unexpected program argument');
        }
        if (es5) {
          return 'process.argv.slice(2)';
        }
        imports.add('processArguments');
        return 'processArguments(false)';
      default:
        return callable(key, a);
    }
  }

  function callable(key, a) {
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
        return `function(${a.parameters ? value(a.parameters) : ''}) { return ${value(a.body)}; }`;
      default:
        throw new Error(`Unsupported expression ${key}`);
    }
  }
  return value;
}

function range(a, value, keyword) {
  const id = value(a.variable);
  const step = a.step ? value(a.step) : '1';
  // Variable strides here are positive sieve increments.
  const op = step.startsWith('-') ? '>' : '<';
  if (a.last && (a.last[0] !== 'subtract' || value(a.last[1].right) !== '1')) {
    throw new Error('Unexpected inclusive range');
  }
  const end = a.end ?? a.last[1].left;
  const update =
    step === '1' ? `${id}++` : step === '-1' ? `${id}--` : `${id} += ${step}`;
  return `for (${keyword} ${id} = ${value(a.start)}; ${id} ${op} ${value(end)}; ${update})`;
}

function heading(key, a, value, keyword) {
  switch (key) {
    case 'function':
    case 'function-without-parameters':
      return `function ${value(a.name)}(${a.parameters ? value(a.parameters) : ''})`;
    case 'if':
    case 'while':
      return `${key} (${value(a.condition)})`;
    case 'else':
      return 'else';
    case 'for':
    case 'for-stepped': {
      return range(a, value, keyword);
    }
    default:
      return undefined;
  }
}

function statement(key, a, value, keyword) {
  switch (key) {
    case 'print-line':
      return `console.log(${value(a.value)})`;
    case 'print':
      return `process.stdout.write(String(${value(a.value)}))`;
    case 'declare':
      return `${keyword} ${value(a.name)} = ${value(a.value)}`;
    case 'assign':
      return `${value(a.name)} = ${value(a.value)}`;
    case 'set-element':
      return `${value(a.name)}[${value(a.index)}] = ${value(a.value)}`;
    case 'array-append':
      return `${value(a.array)}.push(${value(a.value)})`;
    case 'evaluate':
      return value(a.expression);
    case 'break-loop':
      return 'break';
    case 'continue-loop':
      return 'continue';
    case 'return':
      return 'return';
    case 'return-value':
      return `return ${value(a.value)}`;
    default:
      throw new Error(`Unsupported statement ${key}`);
  }
}

export function ecmaSource(rows, id) {
  if (!ecmaProfiles.includes(id)) {
    throw new Error(`Unknown profile ${id}`);
  }
  const helpers = new Map();
  const imports = new Set();
  const es5 = id === 'javascript@es5';
  const keyword = es5 ? 'var' : 'let';
  const value = expressions(es5, helpers, imports);
  const lines = [];
  let depth = 0;
  const emit = (s) => lines.push('  '.repeat(depth) + s);
  function close(indent) {
    while (depth > indent) {
      depth--;
      emit('}');
    }
    if (depth !== indent) {
      throw new Error('Invalid indentation');
    }
  }
  for (const [indent, key, a] of rows) {
    close(indent);
    const open = heading(key, a, value, keyword);
    if (open) {
      emit(`${open} {`);
      depth++;
    } else if (
      es5 &&
      ['declare', 'return-value'].includes(key) &&
      a.value[0] === 'new-array' &&
      value(a.value[1].length) !== '0'
    ) {
      const { length, fill } = a.value[1];
      const local = key === 'declare' ? value(a.name) : 'result';
      emit(`var ${local} = new Array(${value(length)});`);
      emit(`for (var index = 0; index < ${local}.length; index++) {`);
      emit(`  ${local}[index] = ${value(fill)};`);
      emit('}');
      if (key === 'return-value') {
        emit('return result;');
      }
    } else {
      emit(`${statement(key, a, value, keyword)};`);
    }
  }
  close(0);
  const prefix = imports.size
    ? [
        es5
          ? "var utCommon = require('./common-library.cjs');"
          : `import { ${[...imports].sort().join(', ')} } from './common-library.ts';`,
      ]
    : [];
  return [...prefix, ...helpers.values(), ...lines, ''].join('\n');
}
