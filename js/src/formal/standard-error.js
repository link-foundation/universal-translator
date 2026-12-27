import { librarySpellings } from '../meta/ontology.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
import { decodeEscapes, SyntaxError } from './lexer.js';
import { rustPrintParts } from './rust-print.js';
import { splitVersion } from './versions.js';

const lineTerm = 'library-print-error-line';
const fragmentTerm = 'library-print-error';
const forms = ['call', 'stream-first', 'stream-last', 'stream'];

function bindings(term, language) {
  return forms.flatMap((form) =>
    librarySpellings(term, form, language).map((spelling) => {
      const [callee, stream] = spelling.split(' ');
      return { form, callee, stream };
    })
  );
}

function fileArgument(call) {
  return call.arguments.find(
    (argument) => argument.kind === 'NamedArgument' && argument.name === 'file'
  );
}

const pythonNone = (value) => value.kind === 'Name' && value.name === 'None';

export function redirectsNativePrint(call, syntax) {
  if (syntax.id === 'r' && call.callee === 'cat') {
    return fileArgument(call) !== undefined;
  }
  if (syntax.id !== 'python' || call.callee !== 'print') {
    return false;
  }
  const file = fileArgument(call);
  return file !== undefined && !pythonNone(file.value);
}

function streamOutput(kind, output, endsLine) {
  const trailingLine = !endsLine && output.endsWith('\n');
  return node(kind, {
    value: text(trailingLine ? output.slice(0, -1) : output),
    newline: endsLine || trailingLine,
  });
}

export const standardErrorOutput = (output, endsLine) =>
  streamOutput('PrintError', output, endsLine);

const perlErrorPrefix = ['CORE', '::', 'print', 'STDERR'];

function readPerlStandardError(parser) {
  if (!perlErrorPrefix.every((token, offset) => parser.is(token, offset))) {
    return undefined;
  }
  parser.position += perlErrorPrefix.length;
  const token = parser.peek();
  let output;
  if (token.type === 'text' && token.quote === '"') {
    // Exclude interpolation and Perl-specific escape sequences.
    const plain = token.value.replace(/\\[nrt"\\]/gu, '');
    if (
      [...plain].every((ch) => ch >= ' ' && ch <= '~' && !'"\\$@'.includes(ch))
    ) {
      output = decodeEscapes(parser.next().value, 'perl');
    }
  } else {
    const call = parser.expression();
    const [format, bytes] = call.arguments ?? [];
    if (
      literalCall(call, 'CORE::pack', 2) &&
      literalText(format, 'H*') &&
      bytes?.kind === 'Text' &&
      bytes.value.length % 2 === 0 &&
      !/[^\da-f]/iu.test(bytes.value)
    ) {
      const octets = Uint8Array.from(bytes.value.match(/../gu) ?? [], (hex) =>
        Number.parseInt(hex, 16)
      );
      try {
        output = new globalThis.TextDecoder('utf-8', {
          fatal: true,
          ignoreBOM: true,
        }).decode(octets);
      } catch {
        // A byte string outside UTF-8 cannot become portable literal text.
      }
    }
  }
  if (output === undefined) {
    throw new SyntaxError(
      'Perl standard error requires literal UTF-8',
      token.line
    );
  }
  parser.endStatement();
  return standardErrorOutput(output, false);
}

export const withPerlStandardError = (Base) =>
  class PerlParser extends Base {
    statement() {
      return readPerlStandardError(this) ?? super.statement();
    }
  };

const literalCall = (value, callee, arity) =>
  value?.kind === 'Call' &&
  value.callee === callee &&
  value.arguments.length === arity;

const literalText = (value, expected) =>
  value?.kind === 'Text' && value.value === expected;

function rStandardErrorStream(stream, declared) {
  return (
    literalCall(stream, 'base::stderr', 0) ||
    (!declared.has('stderr') && literalCall(stream, 'stderr', 0))
  );
}

function readRStandardError(call, declared) {
  if (
    call.kind !== 'Call' ||
    (call.callee !== 'base::cat' &&
      (call.callee !== 'cat' || declared.has('cat')))
  ) {
    return undefined;
  }
  const [value, ...options] = call.arguments;
  const stream = fileArgument(call)?.value;
  if (
    value?.kind === 'Text' &&
    !value.value.includes('\0') &&
    rStandardErrorStream(stream, declared) &&
    (options.length === 1 ||
      (options.length === 2 &&
        literalText(options.find((arg) => arg.name === 'sep')?.value, '')))
  ) {
    return value.value;
  }
  return undefined;
}

function readSwiftOneStandardError(call, declared) {
  if (declared.has('Darwin') || !literalCall(call, 'Darwin.fputs', 2)) {
    return undefined;
  }
  const [value, stream] = call.arguments;
  return value.kind === 'Text' &&
    !value.value.includes('\0') &&
    stream.kind === 'Name' &&
    stream.name === 'Darwin.stderr'
    ? value.value
    : undefined;
}

function readSwiftStandardError(call, declared) {
  if (
    declared.has('Foundation') ||
    !literalCall(call, 'Foundation.FileHandle.standardError.write', 1)
  ) {
    return undefined;
  }
  const [data] = call.arguments;
  if (literalCall(data, 'Foundation.Data', 1)) {
    const [value] = data.arguments;
    if (
      value.kind === 'Method' &&
      value.name === 'utf8' &&
      value.arguments === undefined &&
      value.receiver.kind === 'Text'
    ) {
      return value.receiver.value;
    }
  }
  return undefined;
}

const nativeReaders = new Map([
  ['r', readRStandardError],
  ['swift', readSwiftStandardError],
  ['swift@1', readSwiftOneStandardError],
]);

function literalPythonPrintArguments(args) {
  const values = [];
  const options = new Map();
  for (const arg of args) {
    if (arg.kind === 'Text') {
      values.push(arg.value);
    } else if (arg.kind === 'NamedArgument' && !options.has(arg.name)) {
      options.set(arg.name, arg.value);
    } else {
      return undefined;
    }
  }
  return { values, options };
}

function pythonTextOption(value, fallback) {
  if (value === undefined || pythonNone(value)) {
    return fallback;
  }
  return value.kind === 'Text' ? value.value : undefined;
}

function pythonRedirectedOutput(call) {
  if (call.callee !== 'print') {
    return undefined;
  }
  const file = fileArgument(call)?.value;
  const kind = file?.kind === 'Name' && pythonStreams.get(file.name);
  const parsed = kind && literalPythonPrintArguments(call.arguments);
  if (!parsed) {
    return undefined;
  }
  const { values, options } = parsed;
  const separator = pythonTextOption(options.get('sep'), ' ');
  const end = pythonTextOption(options.get('end'), '\n');
  if (
    separator === undefined ||
    end === undefined ||
    [...options.keys()].some((key) => !pythonPrintOptions.has(key))
  ) {
    return undefined;
  }
  return streamOutput(kind, `${values.join(separator)}${end}`, false);
}

const pythonStreams = new Map([
  ['sys.stdout', 'Print'],
  ['sys.stderr', 'PrintError'],
]);
const pythonPrintOptions = new Set(['file', 'sep', 'end']);

function outputText(call) {
  const [value, ...rest] = call.arguments;
  if (value?.kind !== 'Text') {
    return undefined;
  }
  if (!call.callee.endsWith('!')) {
    return rest.length === 0 ? value.value : undefined;
  }
  const parts = rustPrintParts(value.value, rest, []);
  return parts?.every((part) => part.kind === 'Text')
    ? parts.map((part) => part.value).join('')
    : undefined;
}

function streamInsertionOutput(expression, callee) {
  return expression.kind === 'Binary' &&
    expression.operator === 'stream' &&
    expression.left.kind === 'Name' &&
    expression.left.name === callee &&
    expression.right.kind === 'Text'
    ? expression.right.value.split('\0', 1)[0]
    : undefined;
}

function bindingOutput(expression, { form, callee, stream }, declared) {
  if (
    [callee, stream].some((name) => name && declared.has(name.split('.')[0]))
  ) {
    return undefined;
  }
  if (form === 'stream') {
    return streamInsertionOutput(expression, callee);
  }
  if (expression.kind !== 'Call' || expression.callee !== callee) {
    return undefined;
  }
  if (form === 'call') {
    return outputText(expression);
  }
  const { arguments: args } = expression;
  const [destination, value] =
    form === 'stream-first' ? args : [args[1], args[0]];
  if (
    args.length !== 2 ||
    destination.kind !== 'Name' ||
    destination.name !== stream ||
    value.kind !== 'Text'
  ) {
    return undefined;
  }
  return form === 'stream-last' ? value.value.split('\0', 1)[0] : value.value;
}

function literalOutput(expression, { line, fragment, declared, pythonPrint }) {
  if (pythonPrint && expression.kind === 'Call') {
    const python = pythonRedirectedOutput(expression);
    if (python) {
      return python;
    }
  }
  for (const [choices, endsLine] of [
    [line, true],
    [fragment, false],
  ]) {
    for (const choice of choices) {
      const output = bindingOutput(expression, choice, declared);
      if (output !== undefined) {
        return streamOutput('PrintError', output, endsLine);
      }
    }
  }
  return undefined;
}

function pythonPrintUsesSystemStreams(program, from, declared) {
  const { id, version } = splitVersion(from);
  if (id !== 'python' || declared.has('print') || declared.has('sys')) {
    return false;
  }
  const imports = new Set(program.imports);
  return (
    imports.has('import sys') &&
    (version !== '2' || imports.has('from __future__ import print_function'))
  );
}

export function recognizeStandardError(program, { from }) {
  if (!from) {
    return program;
  }
  const { id: base } = splitVersion(from);
  const line = bindings(lineTerm, base);
  const fragment = bindings(fragmentTerm, base);
  const readNative = nativeReaders.get(from) ?? nativeReaders.get(base);
  const imports = new Set(program.imports);
  const nativeImports = requiredImports[from] ?? requiredImports[base] ?? [];
  if (
    (!readNative && line.length === 0 && fragment.length === 0) ||
    !nativeImports.every((alternatives) =>
      alternatives.some((item) => imports.has(item))
    )
  ) {
    return program;
  }
  const declared = new Set();
  walk(program, ({ kind, name, parameters }) => {
    if (['Function', 'Declaration', 'Assignment'].includes(kind)) {
      declared.add(name);
    }
    if (kind === 'Function') {
      for (const parameter of parameters) {
        declared.add(parameter.name);
      }
    }
  });
  const streams = {
    line,
    fragment,
    declared,
    pythonPrint: pythonPrintUsesSystemStreams(program, from, declared),
  };
  return rewrite(program, (current) => {
    if (current.kind !== 'Evaluate') {
      return current;
    }
    const output = readNative?.(current.expression, declared);
    return output === undefined
      ? (literalOutput(current.expression, streams) ?? current)
      : standardErrorOutput(output, false);
  });
}

const requiredImports = {
  c: [['#include <stdio.h>']],
  cpp: [['#include <iostream>']],
  go: [['import "fmt"'], ['import "os"']],
  objc: [['#include <stdio.h>', '#import <stdio.h>']],
  swift: [['import Foundation']],
  'swift@1': [['import Darwin']],
};
const emitterImports = {
  c: ['stdio'],
  cpp: ['iostream'],
  dart: ['dart:io'],
  go: ['fmt', 'os'],
  objc: ['stdio'],
  python: ['sys'],
};

export function writeStandardError(emitter, { newline, value }) {
  const id = emitter.syntax.id === 'crystal' ? 'crystal' : emitter.id;
  if (value.kind === 'Text' && nativeWriters.has(id)) {
    return nativeWriters.get(id)(emitter, value.value + (newline ? '\n' : ''));
  }
  const [line] = newline ? bindings(lineTerm, id) : [];
  const [fragment] = bindings(fragmentTerm, id);
  const binding = line ?? fragment;
  if (!binding || value.kind !== 'Text') {
    throw new Error(`Cannot emit standard error text in ${id}`);
  }
  for (const key of emitterImports[id] ?? []) {
    emitter.uses.add(key);
  }
  const { callee, form, stream } = binding;
  const output = newline && !line ? `${value.value}\n` : value.value;
  const literal = callee.endsWith('!')
    ? output.replace(/[{}]/gu, '$&$&')
    : output;
  const quoted = emitter.expression(text(literal));
  return formatOutput(emitter, callee, form, stream, quoted);
}
function formatOutput(emitter, callee, form, stream, quoted) {
  if (emitter.id === 'blood') {
    return `${callee}(${quoted})?`;
  }
  if (emitter.id === 'kova') {
    return `${callee}(${quoted}, io)`;
  }
  const formats = {
    call: `${callee}(${quoted})`,
    stream: `${callee} << ${quoted}`,
    'stream-first': `${callee}(${stream}, ${quoted})`,
    'stream-last': `${callee}(${quoted}, ${stream})`,
  };
  return `${formats[form]}${emitter.terminator()}`;
}

const nativeWriters = new Map([
  [
    'perl',
    (_emitter, output) => {
      const hex = Array.from(
        new globalThis.TextEncoder().encode(output),
        (byte) => byte.toString(16).padStart(2, '0')
      ).join('');
      return `CORE::print STDERR CORE::pack("H*", "${hex}");`;
    },
  ],
  [
    'r',
    (emitter, output) => {
      if (output.includes('\0')) {
        throw new Error('R standard error cannot represent NUL in a string');
      }
      return `base::cat(${emitter.expression(text(output))}, file = base::stderr(), sep = "")`;
    },
  ],
  [
    'swift',
    (emitter, output) => {
      if (emitter.syntax.version === '1') {
        if (output.includes('\0')) {
          throw new Error('Swift 1 fputs cannot represent embedded NUL');
        }
        emitter.uses.add('Darwin');
        return `Darwin.fputs(${emitter.expression(text(output))}, Darwin.stderr)`;
      }
      emitter.uses.add('Foundation');
      return `Foundation.FileHandle.standardError.write(Foundation.Data(${emitter.expression(text(output))}.utf8))`;
    },
  ],
]);
