// Independent shell inputs from the Python recipe tree. Keep Bash words
// distinct from arithmetic expressions and pack only dense numeric vectors.
import runtime from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import { typedCallbacks } from './typed-callbacks.mjs';
import { BindingConflict } from './typed-inference.mjs';
import { proofRadix } from './recipe-proof-radix.mjs';
import { localArguments, localTextArrays } from './bash-arrays.mjs';
import {
  callbackTypes,
  scopedLocals,
  scopedRows,
} from './recipe-signatures.mjs';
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

const printed = new Set(['scalar-length']);
const runtimeCalls = new Set([
  ...printed,
  'scalar-compare',
  'scalar-at',
  'scalar-slice',
  'random-below',
]);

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

const pathNumbers = new Set([
  'file-size',
  'is-file',
  'is-directory',
  'is-symlink',
  'try-truncate-file',
]);

function pathArguments(key, fields) {
  return key === 'try-truncate-file'
    ? [fields.path, fields.size]
    : [fields.path];
}

function libraryOperations(helpers, emit, argument, type, word) {
  function libraryCommand(id, args) {
    helpers.set('library', 'source "$(dirname "$0")/common_library.sh"');
    return [id.replaceAll('-', '_'), ...args.map(argument)].join(' ');
  }

  function read(term) {
    const [key, a] = term;
    if (key === 'process-arguments') {
      emit(libraryCommand(key, [a.includeProgram]));
      return '("${REPLY_BYTES[@]}")';
    }
    if (key === 'read-character' || key === 'read-line') {
      emit(libraryCommand(key, []));
      return '"$REPLY"';
    }
    if (
      [
        'read-file',
        'read-file-lines',
        'read-file-bytes',
        'real-path',
        'list-directory',
      ].includes(key) ||
      pathNumbers.has(key)
    ) {
      emit(libraryCommand(key, pathArguments(key, a)));
      return type(term).endsWith('[]') ? '("${REPLY_BYTES[@]}")' : '"$REPLY"';
    }
  }
  function write([id, fields]) {
    const { path, contents, destination } = fields;
    switch (id) {
      case 'write-file':
      case 'write-file-bytes':
      case 'append-file':
        emit(libraryCommand(id, [path, contents]));
        break;
      case 'make-directory':
      case 'remove-directory':
      case 'remove-file':
        emit(libraryCommand(id, [path]));
        break;
      case 'rename-path':
        emit(libraryCommand(id, [path, destination]));
        break;
      default:
        throw new Error(`Unsupported Bash effect ${id}`);
    }
  }
  function print(key, value) {
    // Print decimal literals verbatim, outside Bash integer arithmetic.
    const arg =
      value[0] === 'number' && /^-?\d+\.\d+$/u.test(value[1])
        ? `"${value[1]}"`
        : word(value);
    // The common library restores embedded NUL bytes from its text sentinel.
    if (helpers.has('library') && type(value) === 'String') {
      emit(`${key === 'print' ? 'write_text' : 'print_line'} ${arg}`);
    } else {
      emit((key === 'print' ? "printf '%s' " : "printf '%s\\n' ") + arg);
    }
  }
  return { read, write, print, libraryCommand };
}

// Give a callback a numeric tag and dispatch only to functions supplied
// at its call sites. Never evaluate a variable as a shell command.
function callbacks({ inputs, type }, helpers) {
  const tags = new Map();
  for (const [id, targets] of inputs) {
    const functions = [...targets];
    // Procedures without a return value have no inferred result type.
    const result = type(functions[0].name);
    const argumentsOf = (fn) => fn.parameters?.[1] ?? [];
    const types = argumentsOf(functions[0]).map((p) => type(p));
    const params = types.map((_, i) => `arg${i + 1}`);
    if (
      params.length > 8 ||
      (result !== undefined && !['int', 'double'].includes(result)) ||
      types.some((t) => !['int', 'double'].includes(t)) ||
      functions.some(
        (fn) =>
          argumentsOf(fn).length !== params.length ||
          argumentsOf(fn).some((p, i) => type(p) !== types[i]) ||
          type(fn.name) !== result
      )
    ) {
      throw new Error('Expected matching numeric Bash callback signatures');
    }
    const fn = `dispatch_${id}`;
    const args = params.map((p) => ` "$${p}"`).join('');
    const bindings = ['tag', ...params].map((p, i) => `${p}=$${i + 1}`);
    const lines = [`${fn}() {`, `  local ${bindings.join(' ')}`];
    for (const target of functions) {
      const callee = name(target.name);
      if (!tags.has(callee)) {
        tags.set(callee, String(tags.size + 1));
      }
      lines.push(
        `  if (( tag == ${tags.get(callee)} )); then`,
        `    ${callee}${args}; return`,
        '  fi'
      );
    }
    lines.push('}');
    helpers.set(fn, lines.join('\n'));
  }
  return { type, tags };
}

function commands(helpers, argument, numeric) {
  return function command(a) {
    if (a.target) {
      return [
        `dispatch_${name(a.target)}`,
        argument(a.target),
        ...(a.arguments?.[1] ?? []).map(argument),
      ].join(' ');
    }
    const id = a.callee[1];
    const fn = runtimeCalls.has(id)
      ? operation(id, 'bash', helpers, '#')
      : name(a.callee);
    const args = a.arguments?.[1] ?? [];
    return [fn, ...args.map((term) => binding(term, argument, numeric))].join(
      ' '
    );
  };
}

// Calling a predicate directly avoids forking a shell for each iteration.
// Restrict this to standalone tests so the next call cannot clobber REPLY.
function repeatedCondition(term, { test, command, type }, emit) {
  const negate = term[0] === 'not';
  const predicate = negate ? term[1].operand : term;
  const [key, a] = predicate;
  if (
    ['call', 'call-without-arguments'].includes(key) &&
    type(predicate) === 'boolean' &&
    !runtimeCalls.has(a.callee[1])
  ) {
    emit(command(a));
    return negate ? '(!REPLY)' : 'REPLY';
  }
  return test(term);
}

// Comparing characters in a nested search can mean millions of helper
// calls. Test quoted words in the shell and keep subscript guards lazy.
function indexedTest(condition, { type, test, word }) {
  function simple([key, a]) {
    if (key === 'element') {
      return simple(a.index);
    }
    if (key === 'add' || key === 'subtract') {
      return simple(a.left) && simple(a.right);
    }
    return ['name', 'number', 'text'].includes(key);
  }
  let indexed = false;
  function group([key, a]) {
    if (key === 'and' || key === 'or') {
      const left = group(a.left);
      const right = group(a.right);
      if (left && right) {
        return `{\n${left}\n} ${operators[key]} {\n${right}\n}`;
      }
    } else if (a.left && a.right && simple(a.left) && simple(a.right)) {
      if (
        ['equal', 'not-equal'].includes(key) &&
        comparesText(key, a, type) &&
        [a.left, a.right].some(([kind]) => kind === 'element')
      ) {
        indexed = true;
        return `builtin test ${word(a.left)} ${key === 'equal' ? '=' : '!='} ${word(a.right)}`;
      }
      if (type(a.left) === 'int' && type(a.right) === 'int') {
        return `(( ${test([key, a])} ))`;
      }
    }
    return undefined;
  }
  const body = group(condition);
  return body && indexed ? `{\n${body}\n}` : undefined;
}

function branchCondition(condition, values, { blocks, emit }) {
  const group = indexedTest(condition, values);
  if (group) {
    return group;
  }
  const test = blocks.includes('done')
    ? repeatedCondition(condition, values, emit)
    : values.test(condition);
  return `(( ${test} ))`;
}

function openLoop(condition, depth, values, { lines, open, emit, close }) {
  const group = indexedTest(condition, values);
  if (group) {
    open(`while ${group}; do`, 'done');
    return;
  }
  // Re-evaluate any commands in the test on every iteration.
  const start = lines.length;
  const test = repeatedCondition(condition, values, emit);
  if (lines.length === start) {
    open(`while (( ${test} )); do`, 'done');
  } else {
    const commands = lines.splice(start);
    open('while (( 1 )); do', 'done');
    lines.push(...commands.map((line) => `  ${line}`));
    open(`if (( !(${test}) )); then`, 'fi');
    emit('break');
    close(depth + 1);
  }
}

function literalInteger(a) {
  if (!/^-?(?:0|[1-9]\d*)$/u.test(a)) {
    throw new Error('Expected decimal integer');
  }
  return a;
}

// The Bash binary64 helpers take a numeric operator code followed by
// decimal words. Keep those words out of shell integer arithmetic.
const arithmeticCodes = ['add', 'subtract', 'multiply', 'divide'];
const scalarCodes = [
  'remainder',
  'power',
  'negate',
  'equal',
  'not-equal',
  'less',
  'less-or-equal',
  'greater',
  'greater-or-equal',
];

function realCommand([key, a], helpers, argument) {
  const arithmetic = arithmeticCodes.includes(key);
  const fn = arithmetic ? 'ut_real_arithmetic' : 'ut_real_scalar';
  const kind = arithmetic ? 'RealArithmetic' : 'RealScalar';
  const code = (arithmetic ? arithmeticCodes : scalarCodes).indexOf(key) + 1;
  if (!code) {
    throw new Error('Unknown Bash real operator');
  }
  const body = runtime.bash[kind].replaceAll('@NAME@', fn);
  helpers.set(fn, `# Universal Translator binary64 operation: ${fn}\n${body}`);
  const args = key === 'negate' ? [a.operand] : [a.left, a.right];
  return [fn, code, ...args.map(argument)].join(' ');
}

function packedVector(term, argument) {
  const [key, a] = term;
  if (key === 'new-array' && a.length[0] === 'number' && a.length[1] === '0') {
    return "''";
  }
  if (key === 'array') {
    return `'${a.elements[1].map(argument).join(' ')}'`;
  }
  return `"\${${name(term)}[*]}"`;
}

function integerExpressions({
  type,
  helpers,
  command,
  argument,
  fragment,
  lift,
  libraryCommand,
}) {
  function substitutes([key, a]) {
    if (key === 'not' || key === 'negate') {
      return substitutes(a.operand);
    }
    if (Object.hasOwn(operators, key)) {
      return (
        comparesText(key, a, type) ||
        substitutes(a.left) ||
        substitutes(a.right)
      );
    }
    return (
      ['call', 'call-without-arguments', 'invoke'].includes(key) ||
      pathNumbers.has(key)
    );
  }

  function numericCall(a) {
    if (a.callee[1] === 'scalar-compare') {
      return lift(command(a));
    }
    return `$(${command(a)}${printed.has(a.callee[1]) ? '' : '; echo $REPLY'})`;
  }

  function numeric(term, expandIndex) {
    const [key, a] = term;
    if (!['int', 'boolean'].includes(type(term))) {
      throw new Error(`Expected Bash integer: ${key}`);
    }
    switch (key) {
      case 'name':
        return name(term);
      case 'number':
        return literalInteger(a);
      case 'bool':
        return String(Number(a));
      case 'length':
        return `\${#${name(a.array)}[@]}`;
      case 'element':
        // Bash can escape nested brackets when an arithmetic test
        // also contains a command substitution.
        return expandIndex && a.index[0] === 'element'
          ? fragment(term)
          : `${name(a.array)}[${numeric(a.index)}]`;
      case 'invoke':
        return `$(${command(a)}; echo $REPLY)`;
      case 'negate':
        return `(-(${numeric(a.operand, expandIndex)}))`;
      case 'not':
        return `(!${numeric(a.operand, expandIndex)})`;
      case 'call':
      case 'call-without-arguments':
        return numericCall(a);
      default:
        return arithmetic(key, a, expandIndex);
    }
  }

  function arithmetic(key, a, expandIndex) {
    if (pathNumbers.has(key)) {
      return `$(${libraryCommand(key, pathArguments(key, a))}; echo $REPLY)`;
    }
    if (!Object.hasOwn(operators, key)) {
      throw new Error(`Unknown Bash arithmetic ${key}`);
    }
    if (type(a.left) === 'double' || type(a.right) === 'double') {
      return lift(realCommand([key, a], helpers, argument));
    }
    if (comparesText(key, a, type)) {
      const compare = operation('scalar-compare', 'bash', helpers, '#');
      const call = `${compare} ${argument(a.left)} ${argument(a.right)}`;
      return `(${lift(call)} ${operators[key]} 0)`;
    }
    return `(${numeric(a.left, expandIndex)} ${operators[key]} ${numeric(a.right, expandIndex)})`;
  }

  const test = (term) => numeric(term, substitutes(term));
  return { numeric, test };
}

// The packed literal reader requires canonical decimals. For computed
// elements and other spellings, build an array before expanding its words.
function needsTemporary([key, a]) {
  if (key === 'array') {
    return a.elements[1].some(([item, value]) => {
      if (item !== 'number') {
        return true;
      }
      if (!value.includes('.')) {
        return false;
      }
      const number = Number(value);
      return (
        value !==
        (Number.isSafeInteger(number) ? `${number}.0` : String(number))
      );
    });
  }
  return key === 'call' || key === 'call-without-arguments';
}

function realArgument(term, { fragment, command, helpers, argument, lift }) {
  const [key, a] = term;
  if (key === 'number') {
    if (!/^-?(?:0|[1-9]\d*)\.\d+$/u.test(a) || !Number.isFinite(Number(a))) {
      throw new Error('Expected decimal Bash real');
    }
    return a;
  }
  if (key === 'name' || key === 'element') {
    return `"${fragment(term)}"`;
  }
  const call =
    key === 'call' || key === 'call-without-arguments' || key === 'invoke'
      ? command(a)
      : realCommand(term, helpers, argument);
  return `"${lift(call)}"`;
}

function expressions(signature, emit, helpers, local) {
  // Bash arithmetic accepts signed 64-bit literals. Use the same range
  // check and type inference whether or not this recipe uses callbacks.
  const { type, tags } = callbacks(signature, helpers);
  const vector = (term) => ['int[]', 'double[]'].includes(type(term));
  const join = (term) =>
    term[0] === 'join' || (term[0] === 'add' && type(term) === 'String');

  // Each nested result gets its own slot so a sibling call cannot
  // overwrite it. Shell command substitution would strip trailing newlines.
  let serial = 0;
  function lift(call) {
    const id = `REPLY_${++serial}`;
    emit(call);
    emit(`${local()}${id}="$REPLY"`);
    return `\${${id}}`;
  }

  function fragment(term) {
    const [key, a] = term;
    if (join(term)) {
      return fragment(a.left) + fragment(a.right);
    }
    switch (key) {
      case 'call':
      case 'call-without-arguments':
        return type(term) === 'String'
          ? lift(command(a))
          : `$(( ${numeric(term)} ))`;
      case 'read-character':
      case 'read-line':
        return lift(io.libraryCommand(key, []));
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
    if (type(term) === 'String[]') {
      throw new Error('Expected a constant Bash text vector');
    }
    if (key === 'function-reference') {
      const tag = tags?.get(name(a.name));
      if (!tag) {
        throw new Error('Unknown Bash callback');
      }
      return tag;
    }
    if (vector(term)) {
      if (needsTemporary(term)) {
        const temp = `vector${++serial}`;
        emit(`${local()}${temp}=${word(term)}`);
        return `"\${${temp}[*]}"`;
      }
      return packedVector(term, argument);
    }
    if (type(term) === 'double') {
      return realArgument(term, { fragment, command, helpers, argument, lift });
    }
    if (key === 'number' || key === 'bool') {
      return numeric(term);
    }
    if (key === 'name' || type(term) === 'String') {
      return `"${fragment(term)}"`;
    }
    return fragment(term);
  }

  const command = commands(helpers, argument, (term) => numeric(term));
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
      if (a.callee[1] === 'scalar-characters') {
        const split = operation(a.callee[1], 'bash', helpers, '#');
        emit(`${split} ${argument(a.arguments[1][0])}`);
        return '("${REPLY_BYTES[@]}")';
      }
      emit(command(a));
      return vector(term) ? '("${REPLY[@]}")' : '"$REPLY"';
    }
    if (key === 'array') {
      return `(${a.elements[1].map(argument).join(' ')})`;
    }
    if (vector(term)) {
      return `("\${${name(term)}[@]}")`;
    }
    return argument(term);
  }

  function appendElement(term) {
    // An unquoted subscript expansion could split one value into many.
    return term[0] === 'element' ? `"${fragment(term)}"` : word(term);
  }

  const { numeric, test } = integerExpressions({
    type,
    helpers,
    command,
    argument,
    fragment,
    lift,
    libraryCommand: io.libraryCommand,
  });
  return { vector, word, numeric, command, io, type, appendElement, test };
}

// Preserve the Boolean sort when a binding is passed to a function.
function binding(value, word, numeric) {
  return value[0] === 'bool' ? `$(( !!${numeric(value)} ))` : word(value);
}

function parameters(a, vector) {
  return (a.parameters?.[1] ?? []).map((term, i) => {
    if (i >= 9) {
      throw new Error('Unsupported Bash parameter count');
    }
    const value = `$${i + 1}`;
    return `${name(term)}=${vector(term) ? `(${value})` : value}`;
  });
}

function forHeader(variable, a, numeric) {
  const start = numeric(a.start);
  const end = a.end ? numeric(a.end) : `(${numeric(a.last)} + 1)`;
  const step = a.step ? numeric(a.step) : '1';
  // Nonliteral strides in the reviewed ranges are positive sieve increments.
  const comparison = step.startsWith('-') ? '>' : '<';
  const update = step === '1' ? '++' : step === '-1' ? '--' : ` += ${step}`;
  return `for (( ${variable} = ${start}; ${variable} ${comparison} ${end}; ${variable}${update} )); do`;
}

function program() {
  const lines = ['#!/usr/bin/env bash'];
  const blocks = [];
  const emit = (s) => lines.push('  '.repeat(blocks.length) + s);
  const local = () => (blocks[0] === '}' ? 'local ' : '');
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

  return { lines, blocks, emit, local, open, close };
}

function privateBindings(recipe) {
  // Bash has only ASCII identifiers. Preserve case-sensitive and Unicode
  // binding identities using collision-free private names.
  return recipe.some(
    ([, , a]) => a.name?.[0] === 'literal-name' || a.value?.[0] === 'invoke'
  )
    ? scopedRows(recipe)
    : recipe;
}

// Preserve compact private names when the recipe can share their type
// information. Independent procedures can use the same name for unrelated
// types, so retry with distinct bindings before rejecting a type conflict.
function typedRecipe(recipe) {
  const rows = localTextArrays(privateBindings(recipe));
  try {
    return { rows, signature: callbackTypes(rows) };
  } catch (error) {
    if (!(error instanceof BindingConflict)) {
      throw error;
    }
    const scoped = localTextArrays(scopedLocals(recipe));
    return { rows: scoped, signature: callbackTypes(scoped) };
  }
}

function arrayOperations(output, { numeric, word, appendElement }) {
  const { lines, blocks, emit, local, open, close } = output;
  // Only a direct array initializer in the current function or at top level
  // establishes an array for += in the Bash reader. Other dense arrays can
  // grow by writing at the first unused index.
  const directArrays = new Set();
  function allocate(id, [, { length, fill }]) {
    const counter = `index${lines.length}`;
    emit(`${local()}${id}=()`);
    // Keep empty arrays as direct initializers for Bash append validation.
    if (length[0] === 'number' && length[1] === '0') {
      return;
    }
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
  function track(depth, key, a) {
    if (key === 'declare') {
      const id = name(a.name);
      if (
        depth === (local() ? 1 : 0) &&
        ['array', 'new-array'].includes(a.value[0])
      ) {
        directArrays.add(id);
      } else {
        directArrays.delete(id);
      }
    }
  }
  function append(a) {
    const id = name(a.array);
    if (directArrays.has(id)) {
      emit(`${id}+=(${appendElement(a.value)})`);
    } else {
      emit(`${id}[\${#${id}[@]}]=${word(a.value)}`);
    }
  }
  return { allocate, track, append };
}

function callbackRecipe(recipe) {
  // Specialize closed compositions before emitting Bash command substitutions.
  // Ordinary named callbacks keep their existing numeric dispatch.
  const composed = recipe.some(
    ([, key, a]) => key === 'return-value' && a.value[0] === 'lambda'
  );
  return composed ? typedCallbacks(recipe) : recipe;
}

export function bashSource(recipe) {
  const { rows, signature } = typedRecipe(
    localArguments(proofRadix(callbackRecipe(recipe)))
  );
  const output = program();
  const { lines, blocks, emit, local, open, close } = output;
  const helpers = new Map();
  const values = expressions(signature, emit, helpers, local);
  const { vector, word, numeric, command, io } = values;
  const arrays = arrayOperations(output, values);
  for (const [depth, key, a] of rows) {
    close(depth + Number(key === 'else'));
    arrays.track(depth, key, a);
    switch (key) {
      case 'function':
      case 'function-without-parameters': {
        open(`${name(a.name)}() {`, '}');
        const params = parameters(a, vector);
        if (params.length) {
          emit(`local ${params.join(' ')}`);
        }
        break;
      }
      case 'if':
        open(`if ${branchCondition(a.condition, values, output)}; then`, 'fi');
        break;
      case 'else':
        if (blocks.pop() !== 'fi') {
          throw new Error('Misplaced Bash else');
        }
        open('else', 'fi');
        break;
      case 'while':
        openLoop(a.condition, depth, values, output);
        break;
      case 'for-stepped':
      case 'for': {
        const variable = name(a.variable);
        if (local()) {
          emit(`local ${variable}`);
        }
        open(forHeader(variable, a, numeric), 'done');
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
  function assign(key, a) {
    if (key === 'declare' && a.value[0] === 'new-array') {
      arrays.allocate(name(a.name), a.value);
    } else if (
      ['and', 'or'].includes(a.value[0]) &&
      ['call', 'call-without-arguments'].includes(a.value[1].right[0])
    ) {
      // A command substitution would capture stdout and run both calls.
      const [op, { left, right }] = a.value;
      const id = name(a.name);
      assign(key, { name: a.name, value: left });
      open(`if (( ${op === 'or' ? '!' : ''}${id} )); then`, 'fi');
      assign('assign', { name: a.name, value: right });
      close(blocks.length - 1);
    } else {
      emit(
        `${key === 'declare' ? local() : ''}${name(a.name)}=${binding(a.value, word, numeric)}`
      );
    }
  }
  function statement(key, a) {
    switch (key) {
      case 'evaluate':
        if (
          [
            'call',
            'call-without-arguments',
            'invoke',
            'invoke-without-arguments',
          ].includes(a.expression[0])
        ) {
          emit(command(a.expression[1]));
        } else {
          io.write(a.expression);
        }
        break;
      case 'declare':
      case 'assign':
        assign(key, a);
        break;
      case 'array-append':
        arrays.append(a);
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
        if (a.value[0] === 'new-array') {
          const temp = `allocated${lines.length}`;
          arrays.allocate(temp, a.value);
          emit(`REPLY=("\${${temp}[@]}"); return`);
        } else if (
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
