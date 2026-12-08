import { librarySpellings } from '../meta/ontology.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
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

function pythonFileArgument(call) {
  return call.arguments.find(
    (argument) => argument.kind === 'NamedArgument' && argument.name === 'file'
  );
}

const pythonNone = (value) => value.kind === 'Name' && value.name === 'None';

export function redirectsPythonPrint(call, syntax) {
  if (syntax.id !== 'python' || call.callee !== 'print') {
    return false;
  }
  const file = pythonFileArgument(call);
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
  const file = pythonFileArgument(call)?.value;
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
  const imports = new Set(program.imports);
  const nativeImports = requiredImports[base] ?? [];
  if (
    (line.length === 0 && fragment.length === 0) ||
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
  return rewrite(program, (current) =>
    current.kind === 'Evaluate'
      ? (literalOutput(current.expression, streams) ?? current)
      : current
  );
}

const requiredImports = {
  c: [['#include <stdio.h>']],
  cpp: [['#include <iostream>']],
  go: [['import "fmt"'], ['import "os"']],
  objc: [['#include <stdio.h>', '#import <stdio.h>']],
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
  const { id } = emitter;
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
  const formats = {
    call: `${callee}(${quoted})`,
    stream: `${callee} << ${quoted}`,
    'stream-first': `${callee}(${stream}, ${quoted})`,
    'stream-last': `${callee}(${quoted}, ${stream})`,
  };
  return `${formats[form]}${emitter.terminator()}`;
}
