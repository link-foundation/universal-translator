import { librarySpellings } from '../meta/ontology.js';
import { node, rewrite, text, walk } from '../meta/tree.js';
import { rustPrintParts } from './rust-print.js';
import { splitVersion } from './versions.js';

const lineTerm = 'library-print-error-line';
const fragmentTerm = 'library-print-error';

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

function literalOutput(call, { line, fragment, declared }) {
  const root = call.callee.split('.')[0];
  const endsLine = line.includes(call.callee);
  if (declared.has(root) || (!endsLine && !fragment.includes(call.callee))) {
    return undefined;
  }
  const output = outputText(call);
  if (output === undefined) {
    return undefined;
  }
  const trailingLine = !endsLine && output.endsWith('\n');
  return node('PrintError', {
    value: text(trailingLine ? output.slice(0, -1) : output),
    newline: endsLine || trailingLine,
  });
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
  return rewrite(program, (current) =>
    current.kind === 'Evaluate' && current.expression.kind === 'Call'
      ? (literalOutput(current.expression, { line, fragment, declared }) ??
        current)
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
