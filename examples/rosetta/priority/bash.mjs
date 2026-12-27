// Independent shell inputs from the Python recipe tree. Keep Bash words
// distinct from arithmetic expressions and pack only dense integer vectors.
import { infer } from './typed-braces.mjs';
import { symbols, operation } from './recipe-operations.mjs';

const operators = {
  ...symbols,
  equal: '==',
  'not-equal': '!=',
  'integer-divide': '/',
};
function name([key, id]) {
  if (key !== 'name' || !/^(?:var|pos)\d+$/u.test(id)) {
    throw new Error('Expected private Bash binding');
  }
  return id;
}

const printed = new Set(['scalar-length', 'scalar-compare']);
const scalar = new Set([...printed, 'scalar-at', 'scalar-slice']);

function comparesText(key, a, type) {
  return (
    [
      'equal',
      'not-equal',
      'less',
      'greater',
      'less-or-equal',
      'greater-or-equal',
    ].includes(key) &&
    type(a.left) === 'String' &&
    type(a.right) === 'String'
  );
}

function libraryOperations(helpers, emit, argument, type, word) {
  function library(id, args) {
    helpers.set('library', 'source "$(dirname "$0")/common_library.sh"');
    emit([id.replaceAll('-', '_'), ...args.map(argument)].join(' '));
  }

  function read(term) {
    const [key, a] = term;
    if (key === 'process-arguments') {
      library(key, [a.includeProgram]);
      return '("${REPLY_BYTES[@]}")';
    }
    if (
      ['read-file', 'read-file-lines', 'read-file-bytes', 'read-line'].includes(
        key
      )
    ) {
      library(key, key === 'read-line' ? [] : [a.path]);
      return type(term) === 'String' ? '"$REPLY"' : '("${REPLY_BYTES[@]}")';
    }
  }
  function write([id, fields]) {
    if (!['write-file', 'write-file-bytes'].includes(id)) {
      throw new Error(`Unsupported Bash effect ${id}`);
    }
    library(id, [fields.path, fields.contents]);
  }
  function print(key, value) {
    const arg = word(value);
    // The common library restores embedded NUL bytes from its text sentinel.
    if (helpers.has('library') && type(value) === 'String') {
      emit(`${key === 'print' ? 'write_text' : 'print_line'} ${arg}`);
    } else {
      emit((key === 'print' ? "printf '%s' " : "printf '%s\\n' ") + arg);
    }
  }
  return { read, write, print };
}

function expressions(rows, emit, helpers) {
  const type = infer(rows);
  const vector = (term) => type(term) === 'int[]';
  const join = (term) =>
    term[0] === 'join' || (term[0] === 'add' && type(term) === 'String');

  function numeric(term) {
    const [key, a] = term;
    if (!['int', 'boolean'].includes(type(term))) {
      throw new Error(`Expected Bash integer: ${key}`);
    }
    switch (key) {
      case 'name':
        return name(term);
      case 'number':
        if (!/^-?(?:0|[1-9]\d*)$/u.test(a)) {
          throw new Error('Expected decimal integer');
        }
        return a;
      case 'bool':
        return String(Number(a));
      case 'length':
        return `\${#${name(a.array)}[@]}`;
      case 'element':
        return `${name(a.array)}[${numeric(a.index)}]`;
      case 'negate':
        return `(-(${numeric(a.operand)}))`;
      case 'not':
        return `(!${numeric(a.operand)})`;
      case 'call':
      case 'call-without-arguments':
        return `$(${command(a)}${
          printed.has(a.callee[1]) ? '' : '; echo $REPLY'
        })`;
      default:
        if (!Object.hasOwn(operators, key)) {
          throw new Error(`Unknown Bash arithmetic ${key}`);
        }
        if (comparesText(key, a, type)) {
          const compare = operation('scalar-compare', 'bash', helpers, '#');
          const call = `${compare} ${argument(a.left)} ${argument(a.right)}`;
          return `($(${call}) ${operators[key]} 0)`;
        }
        return `(${numeric(a.left)} ${operators[key]} ${numeric(a.right)})`;
    }
  }

  // A single nested string call can return via REPLY without losing final
  // newlines to command substitution. Reject competing uses of that slot.
  let lifted = false;
  let repeat = false;
  function lift(a) {
    const call = command(a);
    if (repeat) {
      throw new Error('Cannot hoist a text call from a repeated condition');
    }
    if (lifted) {
      throw new Error('Overlapping Bash return values');
    }
    emit(call);
    lifted = true;
    return '${REPLY}';
  }

  function fragment(term) {
    const [key, a] = term;
    if (join(term)) {
      return fragment(a.left) + fragment(a.right);
    }
    switch (key) {
      case 'call':
      case 'call-without-arguments':
        return type(term) === 'String' ? lift(a) : `$(( ${numeric(term)} ))`;
      case 'format-text':
        return fragment(a.value);
      case 'name':
        return `\${${name(term)}}`;
      case 'element':
        return `\${${name(a.array)}[${numeric(a.index)}]}`;
      case 'text':
        if (a.includes('\0')) {
          throw new Error('NUL in Bash text');
        }
        return a.replace(/[$"\\`]/gu, '\\$&');
      default:
        return `$(( ${numeric(term)} ))`;
    }
  }

  function argument(term) {
    const [key, a] = term;
    if (
      key === 'new-array' &&
      a.length[0] === 'number' &&
      a.length[1] === '0' &&
      vector(term)
    ) {
      return "''";
    }
    if (vector(term)) {
      if (key === 'array') {
        if (a.elements[1].some(([item]) => item !== 'number')) {
          throw new Error('Packed Bash array needs integer literals');
        }
        return `'${a.elements[1].map(numeric).join(' ')}'`;
      }
      return `"\${${name(term)}[*]}"`;
    }
    if (key === 'number' || key === 'bool') {
      return numeric(term);
    }
    if (key === 'name' || type(term) === 'String') {
      return `"${fragment(term)}"`;
    }
    return fragment(term);
  }

  function command(a) {
    const id = a.callee[1];
    const fn = scalar.has(id)
      ? operation(id, 'bash', helpers, '#')
      : name(a.callee);
    return [fn, ...(a.arguments?.[1] ?? []).map(argument)].join(' ');
  }

  const io = libraryOperations(helpers, emit, argument, type, word);
  function word(term) {
    const [key, a] = term;
    const input = io.read(term);
    if (input) {
      return input;
    }
    if (key === 'call' || key === 'call-without-arguments') {
      if (printed.has(a.callee[1])) {
        return `"$(${command(a)})"`;
      }
      if (vector(term)) {
        throw new Error('Unsupported Bash array result');
      }
      emit(command(a));
      return '"$REPLY"';
    }
    if (key === 'array') {
      return `(${a.elements[1].map(argument).join(' ')})`;
    }
    if (vector(term)) {
      return `("\${${name(term)}[@]}")`;
    }
    return argument(term);
  }

  function beginStatement(key) {
    repeat = key === 'while' || key === 'for';
    lifted = false;
  }
  return { vector, word, numeric, command, io, beginStatement };
}

// Preserve the Boolean sort when a binding is passed to a function.
function binding(value, word, numeric) {
  return value[0] === 'bool' ? `$(( !!${numeric(value)} ))` : word(value);
}

export function bashSource(rows) {
  const lines = ['#!/usr/bin/env bash'];
  const blocks = [];
  const emit = (s) => lines.push('  '.repeat(blocks.length) + s);
  const local = () => (blocks[0] === '}' ? 'local ' : '');
  const helpers = new Map();
  const { vector, word, numeric, command, io, beginStatement } = expressions(
    rows,
    emit,
    helpers
  );
  function open(header, end) {
    emit(header);
    blocks.push(end);
  }
  function close(depth) {
    if (depth > blocks.length) {
      throw new Error('Invalid Bash block depth');
    }
    while (blocks.length > depth) {
      const end = blocks.pop();
      emit(end);
    }
  }

  function allocate(a) {
    const id = name(a.name);
    const { length, fill } = a.value[1];
    const counter = `index${lines.length}`;
    emit(`${local()}${id}=()`);
    if (local()) {
      emit(`local ${counter}`);
    }
    open(
      `for (( ${counter} = 0; ${counter} < ${numeric(length)}; ${
        counter
      }++ )); do`,
      'done'
    );
    emit(`${id}[${counter}]=${word(fill)}`);
    close(blocks.length - 1);
  }
  for (const [depth, key, a] of rows) {
    beginStatement(key);
    close(depth + Number(key === 'else'));
    switch (key) {
      case 'function':
      case 'function-without-parameters': {
        open(`${name(a.name)}() {`, '}');
        const params = (a.parameters?.[1] ?? []).map((term, i) => {
          if (i >= 9) {
            throw new Error('Unsupported Bash parameter count');
          }
          const value = `$${i + 1}`;
          return `${name(term)}=${vector(term) ? `(${value})` : value}`;
        });
        if (params.length) {
          emit(`local ${params.join(' ')}`);
        }
        break;
      }
      case 'if':
        open(`if (( ${numeric(a.condition)} )); then`, 'fi');
        break;
      case 'else':
        if (blocks.pop() !== 'fi') {
          throw new Error('Misplaced Bash else');
        }
        open('else', 'fi');
        break;
      case 'while':
        open(`while (( ${numeric(a.condition)} )); do`, 'done');
        break;
      case 'for': {
        const variable = name(a.variable);
        if (local()) {
          emit(`local ${variable}`);
        }
        open(
          `for (( ${variable} = ${numeric(a.start)}; ${variable} < (${numeric(
            a.last
          )} + 1); ${variable}++ )); do`,
          'done'
        );
        break;
      }
      case 'continue-loop':
        emit('continue');
        break;
      case 'break-loop':
        emit('break');
        break;
      default:
        statement(key, a);
    }
  }
  function statement(key, a) {
    switch (key) {
      case 'evaluate':
        io.write(a.expression);
        break;
      case 'declare':
      case 'assign':
        if (key === 'declare' && a.value[0] === 'new-array') {
          allocate(a);
        } else {
          emit(
            `${key === 'declare' ? local() : ''}${name(a.name)}=${binding(a.value, word, numeric)}`
          );
        }
        break;
      case 'set-element':
        emit(
          `${name(a.name)}[${numeric(a.index).replaceAll(' ', '')}]=${word(
            a.value
          )}`
        );
        break;
      case 'return':
        emit('return');
        break;
      case 'return-value':
        if (
          ['call', 'call-without-arguments'].includes(a.value[0]) &&
          !printed.has(a.value[1].callee[1])
        ) {
          emit(`${command(a.value[1])}; return`);
        } else {
          emit(`REPLY=${word(a.value)}; return`);
        }
        break;
      case 'print':
      case 'print-line':
        io.print(key, a.value);
        break;
      default:
        throw new Error(`Unsupported Bash statement ${key}`);
    }
  }
  close(0);
  lines.splice(1, 0, ...helpers.values());
  return `${lines.join('\n')}\n`;
}
