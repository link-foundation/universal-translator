import { librarySpellings } from '../meta/ontology.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
import { rustPrintParts } from './rust-print.js';
import { splitVersion } from './versions.js';

const lineTerm = 'library-print-error-line';
const fragmentTerm = 'library-print-error';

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

function literalOutput(call, { line, fragment, declared, pythonPrint }) {
  const python = pythonPrint ? pythonRedirectedOutput(call) : undefined;
  if (python) {
    return python;
  }
  const root = call.callee.split('.')[0];
  const endsLine = line.includes(call.callee);
  if (declared.has(root) || (!endsLine && !fragment.includes(call.callee))) {
    return undefined;
  }
  const output = outputText(call);
  if (output === undefined) {
    return undefined;
  }
  return streamOutput('PrintError', output, endsLine);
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
  const line = librarySpellings(lineTerm, 'call', base);
  const fragment = librarySpellings(fragmentTerm, 'call', base);
  if (line.length === 0 && fragment.length === 0) {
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
    current.kind === 'Evaluate' && current.expression.kind === 'Call'
      ? (literalOutput(current.expression, streams) ?? current)
      : current
  );
}

const imports = { python: 'sys', dart: 'dart:io' };

export function writeStandardError(emitter, { newline, value }) {
  const { id } = emitter;
  const [line] = newline ? librarySpellings(lineTerm, 'call', id) : [];
  const [fragment] = librarySpellings(fragmentTerm, 'call', id);
  const callee = line ?? fragment;
  if (!callee || value.kind !== 'Text') {
    throw new Error(`Cannot emit standard error text in ${id}`);
  }
  if (imports[id]) {
    emitter.uses.add(imports[id]);
  }
  const output = newline && !line ? `${value.value}\n` : value.value;
  const literal = callee.endsWith('!')
    ? output.replace(/[{}]/gu, '$&$&')
    : output;
  return `${callee}(${emitter.expression(text(literal))})${emitter.terminator()}`;
}
