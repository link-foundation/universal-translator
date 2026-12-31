import { bashRealHelper, bashOperators } from '../meta/real-reductions.js';
import runtimes from '../../../data/runtime/runtime-operations.json' with { type: 'json' };
import {
  isRandomBound,
  runtimeOperation,
  runtimeOperations,
  usesNativeByteText,
} from '../meta/runtime-operations.js';
import { readCollectionName } from './collection-writer.js';
import { collectionOperations } from '../meta/collections.js';
import { ioOperations } from '../meta/io.js';
import { node, number, rewrite, walk } from '../meta/tree.js';
import { machineIoName } from './machine-io.js';
import { machineTargetIds } from './machine-targets.js';
import { splitVersion } from './versions.js';

const marker = 'Universal Translator Unicode scalar operation:';
const utf16Marker = 'Universal Translator UTF-16 operation:';
const utf8Marker = 'Universal Translator UTF-8 operation:';
const binary64Marker = 'Universal Translator binary64 operation:';
const radixMarker = 'Universal Translator integer radix operation:';
const randomMarker = 'Universal Translator bounded random operation:';
const roundingMarker = 'Universal Translator rounding operation:';
const ioMarker = 'Universal Translator I/O operation:';
// OpenGML scripts have no module loader. Bind I/O only after verifying the
// complete inlined definition, using the same signatures as linked libraries.
const absHelper = (item) => (item.type === 'real' ? 'RealAbs' : 'IntegerAbs');
const helpers = {
  ...runtimeOperations,
  ThreadStart: { native: 'ut_thread_start' },
  ThreadJoin: { native: 'ut_thread_join' },
  TcpListen: { native: 'ut_tcp_listen' },
  TcpLocalPort: { native: 'ut_tcp_local_port' },
  TcpConnect: { native: 'ut_tcp_connect' },
  TcpAccept: { native: 'ut_tcp_accept' },
  TcpSend: { native: 'ut_tcp_send' },
  TcpReceive: { native: 'ut_tcp_receive' },
  TcpClose: { native: 'ut_tcp_close' },
  IntegerAbs: { native: 'ut_integer_abs' },
  RealAbs: { native: 'ut_real_abs' },
  IntegerPower: { native: 'ut_integer_power' },
  RealRemainder: { native: 'ut_real_remainder' },
  RealArithmetic: { native: 'ut_real_arithmetic' },
  RealScalar: { native: 'ut_real_scalar' },
  Truncate: { native: 'ut_trunc' },
  PrintInteger: { native: 'ut_print_integer' },
  IntegerText: { native: 'ut_integer_text' },
  ProcessArguments: { native: 'ut_process_arguments' },
  ReadCharacter: { native: 'ut_read_character' },
  ReadLine: { native: 'ut_read_line' },
  ReadFile: { native: 'ut_read_file' },
  ReadFileLines: { native: 'ut_read_file_lines' },
  WriteFile: { native: 'ut_write_file' },
  AppendFile: { native: 'ut_append_file' },
  IsFile: { native: 'ut_is_file' },
  IsDirectory: { native: 'ut_is_directory' },
  IsSymlink: { native: 'ut_is_symlink' },
  ListDirectory: { native: 'ut_list_directory' },
  RealPath: { native: 'ut_real_path' },
  FileSize: { native: 'ut_file_size' },
  MakeDirectory: { native: 'ut_make_directory' },
  RemoveFile: { native: 'ut_remove_file' },
  RemoveDirectory: { native: 'ut_remove_directory' },
  RenamePath: { native: 'ut_rename_path' },
  TryTruncateFile: { native: 'ut_try_truncate_file' },
  ReadFileBytes: { native: 'ut_read_file_bytes' },
  CollectionCall: { native: 'ut_collection' },
  WriteFileBytes: { native: 'ut_write_file_bytes' },
};
const markers = [
  roundingMarker,
  ioMarker,
  marker,
  utf16Marker,
  utf8Marker,
  binary64Marker,
  radixMarker,
  randomMarker,
];
const markerSuffix = (syntax) => (syntax.id === 'rocq' ? ' *)' : '');
const markerFor = (kind) =>
  ({
    CollectionCall: ioMarker,
    IntegerAbs: roundingMarker,
    RealAbs: roundingMarker,
    IntegerPower: binary64Marker,
    RealRemainder: binary64Marker,
    RealArithmetic: binary64Marker,
    RealScalar: binary64Marker,
    Truncate: roundingMarker,
    ProcessArguments: ioMarker,
    IntegerText: ioMarker,
    ParseIntegerRadix: radixMarker,
    FormatIntegerRadix: radixMarker,
    ReadByte: ioMarker,
    WriteByte: ioMarker,
    RandomBelow: randomMarker,
    TextUtf16Length: utf16Marker,
    TextUtf8Length: utf8Marker,
    TextUtf8Byte: utf8Marker,
    DecodeFloat64LE: binary64Marker,
    EncodeFloat64LE: binary64Marker,
  })[kind] ??
  (kind === 'PrintInteger' || ioOperations.has(kind) ? ioMarker : marker);

const nulEscapes = {
  javascript: '\\u0000',
  typescript: '\\u0000',
  python: '\\u0000',
  ruby: '\\u0000',
  go: '\\u0000',
  java: '\\u0000',
  csharp: '\\u0000',
  cpp: '\\000',
  kotlin: '\\u0000',
  dart: '\\u0000',
  php: '\\x00',
  perl: '\\x00',
  lua: '\\000',
  lean: '\\x00',
  d: '\\x00',
  nim: '\\x00',
  rust: '\\u{0}',
};
export function escapeQuoted(value, target, format) {
  // In Lean interpolations a literal opening brace, quote and backslash
  // each need one prefix. Escape them together before inserting controls.
  const quoted = format === 'escaped-braces' ? /[\\{"]/g : /[\\"]/g;
  const result = value
    .replace(quoted, '\\$&')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t')
    .replace(/\r/g, '\\r');
  return escapeTextControls(result, target);
}

export function escapeTextControls(value, target) {
  if (target === 'zig') {
    return value.replace(/\p{Cc}/gu, (c) => {
      const byte = c.codePointAt(0);
      return byte < 128 ? `\\x${byte.toString(16).padStart(2, '0')}` : c;
    });
  }
  if (target === 'swift') {
    return value.replace(
      /\p{Cc}/gu,
      (c) => `\\u{${c.codePointAt(0).toString(16)}}`
    );
  }
  return nulEscapes[target]
    ? value.replaceAll('\0', nulEscapes[target])
    : value;
}

function runtime(target) {
  const { id } = splitVersion(target);
  return runtimes[target] ?? runtimes[{ objc: 'c', rattle: 'rust' }[id] ?? id];
}

function runtimeBody(target, kind) {
  return (
    runtime(target)?.[kind] ??
    (target === 'rattle' ? runtimes.rust[kind] : undefined) ??
    (target === 'cpp' && ['RandomBelow', 'ReadByte', 'WriteByte'].includes(kind)
      ? runtimes.c[kind]
      : undefined)
  );
}

const inputRuntime = {
  r: 'r-input',
  c: 'c-input',
  objc: 'c-input',
  gml: 'gml-input',
};

const wideRuntime = { csharp: 'csharp-wide', kotlin: 'kotlin-wide' };

const runtimeTarget = ({ id, version }) => {
  const edition = `${id}@${version}`;
  return Object.hasOwn(runtimes, edition) ? edition : id;
};

const rocqHostOperation = (kind) =>
  ['RandomBelow', 'ReadByte', 'ReadCharacter', 'WriteByte'].includes(kind);
export function supportsRuntimeOperation(kind, target) {
  if (machineTargetIds.includes(target)) {
    return Boolean(machineIoName(kind, target));
  }
  if (target === 'sql') {
    return kind === 'TextLength' || kind === 'TextUtf8Length';
  }
  if (target === 'agda' && ['ReadByte', 'WriteByte'].includes(kind)) {
    return true;
  }
  if (target === 'rocq' && rocqHostOperation(kind)) {
    return true; // A HostIO action, supplied by the common library.
  }
  return (
    Boolean(runtimeBody(target, kind)) &&
    !(
      target === 'javascript@es5' &&
      [
        'TextDecodeUtf8',
        'TextUtf8Byte',
        'DecodeFloat64LE',
        'EncodeFloat64LE',
      ].includes(kind)
    )
  );
}

function definition(target, kind, binding, textBuilder = '') {
  const body = runtimeBody(target, kind);
  if (!body || (body.includes('@TEXT@') && !textBuilder)) {
    return undefined;
  }
  return body
    .replaceAll('@NAME@', binding)
    .replaceAll('@TEXT@', textBuilder)
    .split('\n');
}

function helperLineMatches(target, line, expected, indent) {
  const columnOne = target === 'fortran' && expected.startsWith('#');
  return (
    line?.trimEnd() === (expected && !columnOne ? indent + expected : expected)
  );
}

// Readers verify the entire helper body before giving a call its portable
// meaning. An ordinary function using the same name is still an ordinary call.
export function runtimeOperationSource(source, syntax, textBuilders = ['']) {
  const definitions = [];
  const bindings = [];
  const target = runtimeTarget(syntax);
  const suffix = markerSuffix(syntax);
  if (!markers.some((label) => source.includes(label)) || !runtime(target)) {
    return { source, definitions, bindings };
  }
  const lines = [...source.matchAll(/[^\n]*\n|[^\n]+$/gu)];
  for (const [index, [line]] of lines.entries()) {
    const heading = line.trim();
    const prefix = markers
      .map((label) => `${syntax.lineComment} ${label} `)
      .find((candidate) => heading.startsWith(candidate));
    if (!prefix || !heading.endsWith(suffix)) {
      continue;
    }
    const binding = heading.slice(
      prefix.length,
      heading.length - suffix.length
    );
    const kind = Object.keys(helpers).find(
      (kind) =>
        bindingIs(kind, binding) &&
        prefix.includes(markerFor(kind)) &&
        supportsRuntimeOperation(kind, target)
    );
    if (!kind) {
      continue;
    }
    const indent = line.slice(0, line.indexOf(prefix));
    const body = textBuilders
      .map((builder) => definition(target, kind, binding, builder))
      .concat(
        inputRuntime[target]
          ? [definition(inputRuntime[target], kind, binding)]
          : []
      )
      .concat(
        wideRuntime[target]
          ? [definition(wideRuntime[target], kind, binding)]
          : []
      )
      // Accept exact earlier definitions, including the Bash comparison
      // that printed its result for command substitution.
      .concat(
        ['kova', 'bash', 'crystal'].includes(target)
          ? [definition(`${target}-legacy`, kind, binding)]
          : []
      )
      .find((body) =>
        body?.every((expected, offset) =>
          helperLineMatches(
            target,
            lines[index + offset + 1]?.[0],
            expected,
            indent
          )
        )
      );
    if (body) {
      bindings.push(binding);
      definitions.push([
        lines[index].index,
        lines[index + body.length].index +
          lines[index + body.length][0].trimEnd().length,
      ]);
    }
  }
  let masked = source;
  for (const [start, end] of definitions) {
    masked =
      masked.slice(0, start) +
      source.slice(start, end).replace(/[^\r\n]/g, ' ') +
      masked.slice(end);
  }
  return { source: masked, definitions, bindings };
}

// Layout must not give an emitted helper heading a nearby comment's origin.
// Readers still check the entire definition before binding an operation.
export function isRuntimeHeading(text) {
  if (!text.startsWith('Universal Translator ')) {
    return false;
  }
  const split = text.lastIndexOf(' ');
  const marker = text.slice(0, split);
  const name = text.slice(split + 1);
  return Object.keys(helpers).some(
    (kind) => markerFor(kind) === marker && bindingIs(kind, name)
  );
}

export function isPathOperation(kind) {
  return ioOperations.get(kind)?.parameters[0] === 'path';
}

export function isPathBinding(binding) {
  return (
    binding?.startsWith('ut_') &&
    Object.keys(helpers).some(
      (kind) => isPathOperation(kind) && bindingIs(kind, binding)
    )
  );
}

export function bindingIs(kind, binding) {
  const base = helpers[kind].native;
  return binding.startsWith(base) && /^\d*$/u.test(binding.slice(base.length));
}

export const isRandomRuntimeBinding = (binding) =>
  bindingIs('RandomBelow', binding);

const completeDrawOutputs = new Map([
  ['ada', []],
  ['fortran', ['print', 'write']],
  ['pascal', ['write', 'writeln']],
]);
export const completeDrawLanguages = new Set(completeDrawOutputs.keys());

// In Ada and Pascal, arithmetic and comparisons need both operands. Accept
// one draw only when the other operand cannot perform a second effect.
// In particular, a bare name can be a parameterless function call.
function simpleOperand(value, functions) {
  if (value.kind === 'Name') {
    return !functions.has(value.name.toLowerCase());
  }
  return (
    value.kind === 'Number' ||
    (value.kind === 'Binary' &&
      ['add', 'subtract', 'multiply'].includes(value.operator) &&
      simpleOperand(value.left, functions) &&
      simpleOperand(value.right, functions))
  );
}

// A Fortran comparison must depend on the draw. Checking equality against
// a possible result of a nonconstant draw leaves both outcomes reachable.
function drawEquality(value, isDraw) {
  if (
    value.kind !== 'Binary' ||
    !['equal', 'notEqual'].includes(value.operator)
  ) {
    return false;
  }
  const [draw, item] = isDraw(value.left)
    ? [value.left, value.right]
    : [value.right, value.left];
  const limit = draw.arguments?.[0];
  return (
    isDraw(draw) &&
    isRandomBound(limit) &&
    limit.value > 1 &&
    item.kind === 'Number' &&
    item.type !== 'real' &&
    Number.isInteger(item.value) &&
    item.value >= 0 &&
    item.value < limit.value
  );
}

function isolatedDraw(value, isDraw, functions, target) {
  // Fortran permits skipping operands that cannot affect the result.
  // An additive offset needs the draw even when the other side is zero.
  if (target === 'fortran' && !['add', 'subtract'].includes(value.operator)) {
    return false;
  }
  return (
    value.kind === 'Binary' &&
    [
      'add',
      'subtract',
      'multiply',
      'equal',
      'notEqual',
      'less',
      'greater',
      'lessOrEqual',
      'greaterOrEqual',
    ].includes(value.operator) &&
    ((isDraw(value.left) && simpleOperand(value.right, functions)) ||
      (isDraw(value.right) && simpleOperand(value.left, functions)))
  );
}

// Fortran may omit operands. Ada and Pascal also have multiple boolean
// evaluation modes, so never descend through a boolean connective.
function drawPosition(current, target, functions) {
  if (['Assignment', 'Declaration', 'Print', 'Return'].includes(current.kind)) {
    return current.value;
  }
  if (
    current.kind === 'IndexAssignment' &&
    simpleOperand(current.index, functions)
  ) {
    return current.value;
  }
  if (current.kind === 'If') {
    return current.condition;
  }
  if (
    current.kind === 'Evaluate' &&
    current.expression.kind === 'Call' &&
    completeDrawOutputs
      .get(target)
      .includes(
        current.expression.callee?.toLowerCase().replace(/^system\./u, '')
      ) &&
    current.expression.arguments.length === 1
  ) {
    return current.expression.arguments[0];
  }
  return undefined;
}

export function assertCompleteRandomDraws(
  program,
  target,
  isDraw = (current) => current.kind === 'RandomBelow',
  sourceDraws
) {
  if (!completeDrawLanguages.has(target)) {
    return;
  }
  const functions = new Set(
    (
      program.functions ??
      program.items.filter((item) => item.kind === 'Function')
    ).map((fn) => fn.name.toLowerCase())
  );
  let draws = 0;
  let complete = 0;
  walk(program, (current) => {
    if (isDraw(current)) {
      draws += 1;
    }
    const value = drawPosition(current, target, functions);
    const needsComparison = target === 'fortran' && current.kind === 'If';
    if (
      value &&
      (needsComparison
        ? drawEquality(value, isDraw)
        : isDraw(value) || isolatedDraw(value, isDraw, functions, target))
    ) {
      complete += 1;
    }
  });
  if (draws !== complete || (sourceDraws ?? complete) !== complete) {
    const language = target[0].toUpperCase() + target.slice(1);
    throw new Error(
      `${language} requires a bounded draw to be a complete value`
    );
  }
}

// A final procedure call in Elixir is an implicit result expression. After
// matching its helper we know the action has no portable result.
function isImplicitAction(language, item) {
  return (
    language === 'elixir' &&
    item.kind === 'Return' &&
    ioOperations.get(item.value?.kind)?.result === 'nothing'
  );
}
export function recognizeRuntimeHelpers(program) {
  const { textOperationBindings = [], ...rest } = program;
  if (!textOperationBindings.length) {
    return program;
  }
  const bindingName = (name) =>
    completeDrawLanguages.has(program.language) ? name?.toLowerCase() : name;
  const bindings = new Map(
    textOperationBindings.map((binding) => [
      binding,
      Object.keys(helpers).find((kind) => bindingIs(kind, binding)),
    ])
  );
  const prefix = [...bindings].find(
    ([, kind]) => kind === 'CollectionCall'
  )?.[0];
  // Parameterless Ada functions use a bare name at the call site.
  const adaRead = (current) =>
    program.language === 'ada' &&
    current.kind === 'Name' &&
    bindings.get(bindingName(current.name)) === 'ReadByte';
  return rewrite(rest, (current) => {
    if (adaRead(current)) {
      return runtimeOperation('ReadByte', []);
    }
    if (isImplicitAction(program.language, current)) {
      return node('Evaluate', { expression: current.value });
    }

    if (
      prefix &&
      current.kind === 'Call' &&
      current.callee.startsWith(`${prefix}_`)
    ) {
      const operation = readCollectionName(
        program.language,
        current.callee,
        current.callee.slice(prefix.length + 1).replaceAll('_', '-'),
        true
      );
      if (
        collectionOperations.get(operation)?.arity === current.arguments.length
      ) {
        return node('CollectionCall', {
          operation,
          arguments: current.arguments,
          sourceMember: current.callee,
        });
      }
    }
    const call = current.expression;
    if (
      current.kind === 'Evaluate' &&
      call?.kind === 'Call' &&
      bindings.get(call.callee) === 'PrintInteger' &&
      call.arguments.length === 1
    ) {
      return node('Print', { value: call.arguments[0], newline: false });
    }
    const kind =
      current.kind === 'Call' && bindings.get(bindingName(current.callee));
    return kind
      ? recognizeHelperCall(current, kind, program.language)
      : current;
  });
}

function readBinaryHelper(current, _language, kind) {
  const operator = kind === 'IntegerPower' ? 'power' : 'remainder';
  const [left, right] = current.arguments;
  return current.arguments.length === 2
    ? node('Binary', { operator, left, right, type: 'real' })
    : current;
}

function readArithmetic(current, _language, kind) {
  const [code, left, right] = current.arguments;
  const operator =
    code?.kind === 'Number' && bashOperators[kind][code.value - 1];
  if (operator === 'negate') {
    return current.arguments.length === 2
      ? node('Unary', { operator, operand: left, type: 'real' })
      : current;
  }
  if (operator && current.arguments.length === 3) {
    const type =
      kind === 'RealArithmetic' || ['power', 'remainder'].includes(operator)
        ? 'real'
        : 'boolean';
    return node('Binary', { operator, left, right, type });
  }
  return current;
}
function readThreadStart(current, language) {
  const named = ['kova', 'blood', 'gml'].includes(language);
  const [worker] = current.arguments;
  if (
    current.arguments.length === 1 &&
    named &&
    ['Name', 'FunctionReference'].includes(worker.kind)
  ) {
    return node('ThreadStart', {
      arguments: [node('FunctionReference', { name: worker.name })],
      sourceMember: current.callee,
    });
  }
  if (named || current.arguments.length !== 1 || worker.kind !== 'Text') {
    return current;
  }
  return node('ThreadStart', {
    arguments: [node('FunctionReference', { name: worker.value })],
    sourceMember: current.callee,
  });
}
function recognizeHelperCall(current, kind, language) {
  if (
    kind === 'ProcessArguments' &&
    current.arguments.length === 1 &&
    current.arguments[0].kind === 'Boolean'
  ) {
    return node(kind, {
      includeProgram: current.arguments[0].value,
      sourceMember: current.callee,
    });
  }
  if (
    ['IntegerAbs', 'RealAbs'].includes(kind) &&
    current.arguments.length === 1
  ) {
    return node('AbsoluteValue', { arguments: current.arguments });
  }
  if (kind === 'Truncate' && current.arguments.length === 1) {
    return { ...current, callee: 'Math.trunc' };
  }
  if (kind === 'IntegerText' && current.arguments.length === 1) {
    return {
      ...current,
      callee: language === 'r' ? 'base::as.character' : 'tostring',
    };
  }
  const reader = {
    ThreadStart: readThreadStart,
    IntegerPower: readBinaryHelper,
    RealRemainder: readBinaryHelper,
    RealArithmetic: readArithmetic,
    RealScalar: readArithmetic,
  }[kind];
  if (reader) {
    return reader(current, language, kind);
  }
  if (ioOperations.get(kind)?.parameters.length === current.arguments.length) {
    return node(kind, {
      arguments: current.arguments,
      sourceMember: current.callee,
    });
  }
  return runtimeOperation(kind, current.arguments) ?? current;
}

function nativeCppLengthReceiver(target, expression) {
  if (
    target !== 'cpp' ||
    !['TextLength', 'TextUtf8Length'].includes(expression.kind)
  ) {
    return undefined;
  }
  const [receiver] = expression.arguments;
  if (receiver?.kind !== 'Name') {
    return undefined;
  }
  const spellings =
    expression.kind === 'TextLength'
      ? ['.from_bytes().size()']
      : [`${receiver.name}.size`, `${receiver.name}.length`];
  return spellings.includes(expression.sourceMember) ? receiver : undefined;
}

const operationImports = [
  ['ada', 'TextLength', 'ada-utf8-encoding'],
  ['ada', 'TextItem', 'ada-utf8-encoding'],
  ['ada', 'TextSlice', 'ada-utf8-encoding'],
  ['ada', 'TextCharacters', 'ada-utf8-encoding'],
  ['ada', 'TextCharacters', 'text_array'],
  ['ada', 'ProcessArguments', 'ada-command-line'],
  ['ada', 'ProcessArguments', 'text_array'],
  ['ada', 'RandomBelow', 'ada-discrete-random'],
  ['c', 'TextCharacters', 'common_library.h'],
  ['go', 'ParseIntegerRadix', 'strconv'],
  ['go', 'FormatIntegerRadix', 'strconv'],
  ['swift', 'ReadByte', 'Foundation'],
  ['swift', 'WriteByte', 'Foundation'],
  ['dart', 'ReadByte', 'dart:io'],
  ['dart', 'WriteByte', 'dart:io'],
  ['c', 'ReadByte', 'stdio'],
  ['c', 'WriteByte', 'stdio'],
  ['cpp', 'ReadByte', 'stdio'],
  ['cpp', 'WriteByte', 'stdio'],
  ['objc', 'ReadByte', 'stdio'],
  ['objc', 'WriteByte', 'stdio'],
  ['go', 'ReadByte', 'os'],
  ['go', 'WriteByte', 'os'],
  ['go', 'RandomBelow', 'math/rand'],
  ['go', 'RealRemainder', 'math'],
  ['c', 'RealRemainder', 'math.h'],
  ['objc', 'RealRemainder', 'math.h'],
  ['cpp', 'RealRemainder', 'cmath'],
];

function operationBindings(language, used, taken) {
  const bindings = new Map();
  for (const [kind, { native: base }] of Object.entries(helpers)) {
    if (!used.has(kind)) {
      continue;
    }
    let binding = base;
    const symbols =
      language === 'ada' && kind === 'RandomBelow'
        ? ['', '_rng', '_state', '_seeded']
        : [''];
    for (
      let suffix = 2;
      symbols.some((symbol) => taken.has(binding + symbol)) ||
      (kind === 'CollectionCall' &&
        [...taken].some((name) => name.startsWith(`${binding}_`)));
      suffix += 1
    ) {
      binding = base + suffix;
    }
    bindings.set(kind, binding);
  }
  return bindings;
}

export function gmlFragment(value) {
  return (
    value.type === 'integer' ||
    (value.kind === 'Name' && value.type === 'text') ||
    (value.kind === 'Number' && Number.isSafeInteger(value.value))
  );
}

const textReads = new Set([
  'ReadCharacter',
  'ReadLine',
  'ReadFile',
  'ReadFileLines',
]);

const needsDivisionWrapper = (wrapper, current) =>
  wrapper &&
  current.kind === 'Binary' &&
  ['divide', 'floorDivide'].includes(current.operator);

function prepareEncoding(emitter, current) {
  // Free Pascal otherwise re-encodes UTF-8 bytes when assigning array elements.
  if (
    emitter.id === 'pascal' &&
    current.kind === 'Text' &&
    /[^\p{ASCII}]/u.test(current.value)
  ) {
    emitter.uses.add('utf8-strings');
  }
  // Perl concatenates decoded arguments and directory entries with literals.
  if (
    emitter.id === 'perl' &&
    ioOperations.get(current.kind)?.parameters[0] === 'path'
  ) {
    emitter.uses.add('perl-utf8');
  }
}

function printsInteger(current) {
  return (
    (current.kind === 'Print' && current.value.type === 'integer') ||
    (current.kind === 'Interpolation' &&
      current.parts.some((part) => part.type === 'integer'))
  );
}

function integerOutput(syntax, current) {
  if ((syntax.printLineWithIo || syntax.id === 'r') && printsInteger(current)) {
    return 'IntegerText';
  }
  if (
    syntax.id === 'gml' &&
    current.kind === 'Print' &&
    !current.newline &&
    gmlFragment(current.value)
  ) {
    return 'PrintInteger';
  }
  return undefined;
}

export const needsRealRemainder = (syntax, current) =>
  current.kind === 'Binary' &&
  current.operator === 'remainder' &&
  current.type === 'real' &&
  Boolean(runtimeBody(runtimeTarget(syntax), 'RealRemainder'));

// Ada's ** takes a Standard.Integer exponent. Keep static powers native,
// but allow a computed exponent the full signed range, including negatives.
export function needsIntegerPower(current) {
  if (
    current.kind !== 'Binary' ||
    current.operator !== 'power' ||
    current.left.type !== 'integer' ||
    current.right.type !== 'integer'
  ) {
    return false;
  }
  let dynamic = false;
  walk(current.right, ({ kind }) => {
    dynamic ||= !['Binary', 'Unary', 'Number'].includes(kind);
  });
  return dynamic;
}

function requiresArithmetic(syntax, current) {
  if (syntax.id === 'ada' && needsIntegerPower(current)) {
    return 'IntegerPower';
  }
  return needsRealRemainder(syntax, current)
    ? 'RealRemainder'
    : syntax.id === 'bash' && bashRealHelper(current);
}
function prepareExitImport(emitter, current) {
  if (current.kind === 'Call') {
    if (emitter.id === 'go' && current.callee === 'os.Exit') {
      emitter.uses.add('os');
    }
    if (
      emitter.id === 'ada' &&
      current.callee === 'Ada.Command_Line.Set_Exit_Status'
    ) {
      emitter.uses.add('ada-command-line');
    }
  }
}

export function prepareRuntimeOperations(emitter, program) {
  const wrapper = emitter.syntax.integerDivision?.runtimeWrapper;
  const used = new Set();
  const taken = new Set();
  let readsText = false;
  walk(program, (current) => {
    readsText ||= textReads.has(current.kind);
    prepareEncoding(emitter, current);
    prepareExitImport(emitter, current);
    const arithmetic = requiresArithmetic(emitter.syntax, current);
    if (arithmetic) {
      used.add(arithmetic);
    }
    const output = integerOutput(emitter.syntax, current);
    if (output) {
      used.add(output);
    }
    // math.Abs takes float64, which would round wide integers.
    if (
      current.kind === 'AbsoluteValue' &&
      runtimeBody(runtimeTarget(emitter.syntax), absHelper(current))
    ) {
      used.add(absHelper(current));
    }
    if (needsDivisionWrapper(wrapper, current)) {
      used.add(wrapper);
    }
    if (
      (runtimeOperations[current.kind] ||
        (helpers[current.kind] &&
          runtimeBody(runtimeTarget(emitter.syntax), current.kind))) &&
      !nativeCppLengthReceiver(emitter.id, current) &&
      !(emitter.id === 'rocq' && rocqHostOperation(current.kind))
    ) {
      used.add(current.kind);
    }
    for (const value of [current.name, current.callee, current.variable]) {
      if (typeof value === 'string') {
        taken.add(value.toLowerCase());
      }
    }
  });
  if (used.has('RandomBelow')) {
    assertCompleteRandomDraws(program, emitter.id);
  }
  if (
    runtimeTarget(emitter.syntax) === 'swift@1' &&
    (used.has('RandomBelow') || used.has('RealRemainder'))
  ) {
    emitter.uses.add('Darwin');
  }
  emitter.runtimeOperations = operationBindings(emitter.id, used, taken);
  if (used.has(wrapper)) {
    emitter.syntax = {
      ...emitter.syntax,
      integerDivision: { wrapper: emitter.runtimeOperations.get(wrapper) },
    };
  }
  prepareRuntimeImports(emitter, used, readsText);
}

function prepareRuntimeImports(emitter, used, readsText) {
  for (const [language, operation, requiredImport] of operationImports) {
    if (emitter.id === language && used.has(operation)) {
      emitter.uses.add(requiredImport);
    }
  }
  if (emitter.id === 'cpp' && used.size) {
    emitter.uses.add('string');
  }
  // Mixed reads must share the adapter's stdin buffer. Standalone GML line
  // reads keep using file_text_readln without a shared library.
  if (
    emitter.syntax.id === 'gml'
      ? ['ReadCharacter', 'ReadByte'].some((kind) => used.has(kind))
      : readsText && (emitter.id === 'bash' || inputRuntime[emitter.id])
  ) {
    emitter.uses.add('input-lines');
  }
  if (
    emitter.id === 'pascal' &&
    (readsText ||
      [
        'TextLength',
        'TextUtf8Length',
        'TextItem',
        'TextSlice',
        'TextCharacters',
        'TextCompare',
      ].some((kind) => used.has(kind)))
  ) {
    emitter.uses.add('utf8-strings');
  }
  if (
    ['c', 'objc'].includes(emitter.id) &&
    ['TextItem', 'TextSlice', 'FormatIntegerRadix'].some((kind) =>
      used.has(kind)
    )
  ) {
    emitter.uses.add('text-building');
  }
}

export function runtimeOperationDefinitions(emitter) {
  const lines = [];
  const { lineComment } = emitter.syntax;
  const target = runtimeTarget(emitter.syntax);
  const wide = emitter.syntax.numberSuffix === 'L' && wideRuntime[target];
  for (const [kind, binding] of emitter.runtimeOperations) {
    if (supportsRuntimeOperation(kind, target)) {
      lines.push(
        `${lineComment} ${markerFor(kind)} ${binding}${markerSuffix(emitter.syntax)}`,
        ...((emitter.uses.has('input-lines') &&
          inputRuntime[target] &&
          definition(inputRuntime[target], kind, binding)) ||
          (wide && definition(wide, kind, binding)) ||
          definition(target, kind, binding, emitter.textBuilder)),
        ''
      );
    }
  }
  return lines;
}

function runtimeBinding(emitter, expression) {
  // IntegerAbs is a runtime binding for an AbsoluteValue, not a Meta node.
  const operation =
    expression.kind === 'AbsoluteValue'
      ? absHelper(expression)
      : expression.kind;
  const binding = emitter.runtimeOperations?.get(operation);
  if (
    !binding ||
    !supportsRuntimeOperation(operation, runtimeTarget(emitter.syntax))
  ) {
    throw new Error(`Cannot write ${expression.kind} in ${emitter.syntax.id}`);
  }
  return binding;
}

function processArgumentsCall(emitter, expression, binding) {
  if (emitter.id !== 'ada') {
    const args = emitter.id === 'kova' ? 'ut_args, ' : '';
    return `${binding}(${args}${Boolean(expression.includeProgram)})${emitter.id === 'blood' ? '?' : ''}`;
  }
  return `${binding} (${expression.includeProgram ? 'True' : 'False'})`;
}

function threadLaunch(id, binding, worker) {
  if (
    worker?.kind !== 'FunctionReference' ||
    worker.type !== 'function<;integer>' ||
    typeof worker.name !== 'string' ||
    !/^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(worker.name)
  ) {
    throw new Error('thread-start requires a named worker');
  }
  const { name } = worker;
  if (id === 'blood') {
    return `${binding}(${name})?`;
  }
  if (id === 'kova' || id === 'gml') {
    return `${binding}(${name})`;
  }
  // Crystal and Elixir dispatch by the same identifier in a string.
  return `${binding}("${name}")`;
}
export function writeRuntimeOperation(emitter, expression) {
  const sizeReceiver = nativeCppLengthReceiver(emitter.id, expression);
  if (sizeReceiver) {
    const text = emitter.expression(sizeReceiver);
    return expression.kind === 'TextLength'
      ? `std::wstring_convert<std::codecvt_utf8<char32_t>, char32_t>().from_bytes(${text}.data(), ${text}.data() + ${text}.size()).size()`
      : `${text}.${expression.sourceMember.endsWith('.length') ? 'length' : 'size'}()`;
  }
  const binding = runtimeBinding(emitter, expression);
  if (emitter.id === 'ada' && expression.kind === 'ReadByte') {
    return binding;
  }
  if (expression.kind === 'ThreadStart') {
    return threadLaunch(emitter.syntax.id, binding, expression.arguments[0]);
  }
  if (expression.kind === 'ProcessArguments') {
    return processArgumentsCall(emitter, expression, binding);
  }
  // The ontology requires a positive int literal. Random.nextInt cannot
  // accept the long suffix of other literals in a widened Java program.
  if (
    ['java', 'kotlin', 'csharp'].includes(emitter.id) &&
    expression.kind === 'RandomBelow'
  ) {
    return `${binding}(${expression.arguments[0].value})`;
  }
  if (emitter.id === 'fortran') {
    return emitter.expression(
      node('Call', { callee: binding, arguments: expression.arguments })
    );
  }
  if (emitter.id === 'lean') {
    return ['RandomBelow', 'ReadByte'].includes(expression.kind)
      ? `(← ${emitter.application(binding, expression.arguments, 0)})`
      : emitter.application(binding, expression.arguments, 9);
  }
  if (emitter.id === 'rocq') {
    return emitter.application(binding, expression.arguments, 8);
  }
  const arguments_ = expression.arguments.map((value, index) => {
    if (
      emitter.id === 'rust' &&
      expression.kind === 'WriteFileBytes' &&
      index === 1
    ) {
      return emitter.expression(node('RustBorrow', { operand: value }));
    }
    const written = emitter.expression(
      emitter.id === 'rust' &&
        ![
          'AbsoluteValue',
          'WriteByte',
          'RandomBelow',
          'FormatIntegerRadix',
        ].includes(expression.kind) &&
        (index === 0 || ['TextCompare', 'WriteFile'].includes(expression.kind))
        ? emitter.borrowed(value)
        : value
    );
    return emitter.id === 'ada' &&
      emitter.builtText &&
      (index === 0 || expression.kind === 'TextCompare') &&
      !['RandomBelow', 'FormatIntegerRadix', 'IntegerPower'].includes(
        expression.kind
      )
      ? emitter.asString(written)
      : written;
  });
  return writeNativeCall(emitter, expression, binding, arguments_);
}
function writeNativeCall(emitter, expression, binding, arguments_) {
  if (
    expression.kind === 'ThreadJoin' ||
    (emitter.id === 'kova' &&
      ['TcpClose', 'TcpLocalPort'].includes(expression.kind))
  ) {
    return `${binding}(${arguments_.join(', ')})`;
  }
  const usesIO =
    ioOperations.has(expression.kind) ||
    ['RandomBelow', 'ReadByte', 'WriteByte'].includes(expression.kind);
  if (emitter.id === 'kova' && usesIO) {
    const args =
      isPathOperation(expression.kind) || expression.kind === 'RandomBelow'
        ? [...arguments_, 'io']
        : ['io', ...arguments_];
    return `try ${binding}(${args.join(', ')})`;
  }
  const call = `${binding}(${arguments_.join(', ')})`;
  if (emitter.id === 'blood' && usesIO) {
    return `${call}?`;
  }
  return emitter.id === 'ada' &&
    emitter.builtText &&
    ['TextItem', 'TextSlice', 'FormatIntegerRadix'].includes(expression.kind)
    ? emitter.asText(call)
    : call;
}

// Legacy Length and Index nodes can carry a text receiver. Keep the array
// forms for arrays and give typed text receivers their distinct meaning.
const comparisons = new Set([
  'equal',
  'notEqual',
  'less',
  'lessOrEqual',
  'greater',
  'greaterOrEqual',
]);

// Python counts negative literal bounds from the end. The shared scalar
// slice then clips both normalized positions to the length of the string.
function pythonBound(array, bound) {
  if (bound.kind !== 'Number' || bound.type !== 'integer' || bound.value >= 0) {
    return bound;
  }
  return node('Binary', {
    operator: 'subtract',
    left: runtimeOperation('TextLength', [array]),
    right: { ...number(-bound.value), type: 'integer' },
    type: 'integer',
  });
}

export function checkPythonSlices(program, from) {
  const { version } = splitVersion(from);
  return rewrite(program, (item) => {
    if (item.kind !== 'Index') {
      return item;
    }
    const { array, index, pythonSliceEnd } = item;
    if (array.type !== 'text' || version === '2') {
      if (pythonSliceEnd || array.kind === 'Text') {
        throw new TypeError('Expected Python 3 text for scalar slicing');
      }
      return item;
    }
    const start = pythonBound(array, index);
    if (pythonSliceEnd) {
      if (index.type !== 'integer' || pythonSliceEnd.type !== 'integer') {
        throw new TypeError('Expected integer bounds in Python text slice');
      }
      return runtimeOperation('TextSlice', [
        array,
        start,
        pythonBound(array, pythonSliceEnd),
      ]);
    }
    return start === index ? item : { ...item, index: start };
  });
}

function recognizeTextComparison(current) {
  if (
    current.kind === 'Binary' &&
    comparisons.has(current.operator) &&
    current.left.type === 'text' &&
    current.right.type === 'text'
  ) {
    return {
      ...current,
      left: runtimeOperation('TextCompare', [current.left, current.right]),
      right: { ...number(0), type: 'integer' },
    };
  }
  return current;
}

export function recognizeAbstractTextComparisons(program) {
  return rewrite(program, recognizeTextComparison);
}

export function recognizeTextReceivers(program, { from } = {}) {
  if (from && usesNativeByteText(splitVersion(from).id)) {
    return program;
  }
  return rewrite(program, (current) => {
    if (current.array?.type !== 'text') {
      return recognizeTextComparison(current);
    }
    if (current.kind === 'Length') {
      return runtimeOperation('TextLength', [current.array]);
    }
    if (
      current.kind === 'Index' &&
      !(from === 'sql' && current.type === 'integer')
    ) {
      return runtimeOperation('TextItem', [current.array, current.index]);
    }
    return current;
  });
}

// Lean and Rocq use native string equality. Machine runtimes intern text, so
// their handle equality also compares the exact contents.
export function lowerTextEquality(program, { to }) {
  // Native Rattle orders UTF-8 strings by Unicode scalar value.
  const native = to === 'rattle' && program.rattle;
  if (
    !native &&
    to !== 'lean' &&
    to !== 'rocq' &&
    !machineTargetIds.includes(to)
  ) {
    return program;
  }
  return rewrite(program, (current) => {
    if (
      current.kind === 'Binary' &&
      (native
        ? comparisons.has(current.operator)
        : ['equal', 'notEqual'].includes(current.operator)) &&
      current.left.kind === 'TextCompare' &&
      current.left.arguments?.length === 2 &&
      current.right.kind === 'Number' &&
      current.right.value === 0
    ) {
      const [left, right] = current.left.arguments;
      return { ...current, left, right };
    }
    return current;
  });
}
