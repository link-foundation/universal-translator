import runtimes from '../../../data/runtime/text-operations.json' with { type: 'json' };
import {
  textOperation,
  textOperations,
  usesNativeByteText,
} from '../meta/text-operations.js';
import { number, rewrite, walk } from '../meta/tree.js';
import { machineTargetIds } from './machine-targets.js';
import { splitVersion } from './versions.js';

const marker = 'Universal Translator Unicode scalar operation:';
const utf16Marker = 'Universal Translator UTF-16 operation:';
const markerFor = (kind) => (kind === 'TextUtf16Length' ? utf16Marker : marker);

const nulEscapes = {
  javascript: '\\u0000',
  typescript: '\\u0000',
  python: '\\u0000',
  ruby: '\\u0000',
  go: '\\u0000',
  java: '\\u0000',
  csharp: '\\u0000',
  kotlin: '\\u0000',
  dart: '\\u0000',
  php: '\\x00',
  perl: '\\x00',
  lua: '\\000',
  rust: '\\u{0}',
  swift: '\\u{0}',
};
export const escapeTextNul = (value, target) =>
  nulEscapes[target] ? value.replaceAll('\0', nulEscapes[target]) : value;

function runtime(target) {
  const { id, version } = splitVersion(target);
  if (id === 'python' && version === '2') {
    return undefined;
  }
  return runtimes[id === 'objc' ? 'c' : id];
}

export const supportsTextOperation = (kind, target) =>
  Boolean(runtime(target)?.[kind]) &&
  !(
    target === 'javascript@es5' &&
    (kind === 'TextCharacters' || kind === 'TextDecodeUtf8')
  );

function definition(target, kind, binding, textBuilder = '') {
  const body = runtime(target)?.[kind];
  if (!body || (body.includes('@TEXT@') && !textBuilder)) {
    return undefined;
  }
  return body
    .replaceAll('@NAME@', binding)
    .replaceAll('@TEXT@', textBuilder)
    .split('\n');
}

// Readers verify the entire helper body before giving a call its portable
// meaning. An ordinary function using the same name is still an ordinary call.
export function textOperationSource(source, syntax, textBuilders = ['']) {
  const definitions = [];
  const bindings = [];
  if (
    (!source.includes(marker) && !source.includes(utf16Marker)) ||
    !runtime(syntax.id)
  ) {
    return { source, definitions, bindings };
  }
  const lines = [...source.matchAll(/[^\n]*\n|[^\n]+$/gu)];
  for (const [index, [line]] of lines.entries()) {
    const heading = line.trim();
    const prefix = [marker, utf16Marker]
      .map((label) => `${syntax.lineComment} ${label} `)
      .find((candidate) => heading.startsWith(candidate));
    if (!prefix) {
      continue;
    }
    const binding = heading.slice(prefix.length);
    const kind = Object.keys(textOperations).find(
      (kind) =>
        bindingIs(kind, binding) &&
        prefix.includes(markerFor(kind)) &&
        supportsTextOperation(kind, syntax.id)
    );
    if (!kind) {
      continue;
    }
    const indent = line.slice(0, line.indexOf(prefix));
    const body = textBuilders
      .map((builder) => definition(syntax.id, kind, binding, builder))
      .find((body) =>
        body?.every(
          (expected, offset) =>
            lines[index + offset + 1]?.[0].trimEnd() ===
            (expected ? indent + expected : '')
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

function bindingIs(kind, binding) {
  const base = textOperations[kind].native;
  return binding.startsWith(base) && /^\d*$/u.test(binding.slice(base.length));
}

export function recognizeTextHelpers(program) {
  const { textOperationBindings = [], ...rest } = program;
  if (!textOperationBindings.length) {
    return program;
  }
  const bindings = new Map(
    textOperationBindings.map((binding) => [
      binding,
      Object.keys(textOperations).find((kind) => bindingIs(kind, binding)),
    ])
  );
  return rewrite(rest, (current) =>
    current.kind === 'Call' && bindings.has(current.callee)
      ? (textOperation(bindings.get(current.callee), current.arguments) ??
        current)
      : current
  );
}

export function prepareTextOperations(emitter, program) {
  const used = new Set();
  const taken = new Set();
  walk(program, (current) => {
    if (textOperations[current.kind]) {
      used.add(current.kind);
    }
    for (const value of [current.name, current.callee, current.variable]) {
      if (typeof value === 'string') {
        taken.add(value.toLowerCase());
      }
    }
  });
  emitter.textOperations = new Map();
  for (const [kind, { native: base }] of Object.entries(textOperations)) {
    if (!used.has(kind)) {
      continue;
    }
    let binding = base;
    for (let suffix = 2; taken.has(binding); suffix += 1) {
      binding = base + suffix;
    }
    emitter.textOperations.set(kind, binding);
  }
  if (emitter.id === 'cpp' && used.size) {
    emitter.uses.add('string');
  }
  if (
    ['c', 'objc'].includes(emitter.id) &&
    (used.has('TextItem') || used.has('TextSlice'))
  ) {
    emitter.uses.add('text-building');
  }
}

export function textOperationDefinitions(emitter) {
  const lines = [];
  const { id, lineComment } = emitter.syntax;
  for (const [kind, binding] of emitter.textOperations) {
    if (supportsTextOperation(kind, id)) {
      lines.push(
        `${lineComment} ${markerFor(kind)} ${binding}`,
        ...definition(id, kind, binding, emitter.textBuilder),
        ''
      );
    }
  }
  return lines;
}

export function writeTextOperation(emitter, expression) {
  const binding = emitter.textOperations?.get(expression.kind);
  if (!binding || !supportsTextOperation(expression.kind, emitter.syntax.id)) {
    throw new Error(`Cannot write ${expression.kind} in ${emitter.syntax.id}`);
  }
  const arguments_ = expression.arguments.map((value, index) =>
    emitter.expression(
      emitter.id === 'rust' &&
        (index === 0 || expression.kind === 'TextCompare')
        ? emitter.borrowed(value)
        : value
    )
  );
  return `${binding}(${arguments_.join(', ')})`;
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

export function recognizeTextReceivers(program, { from } = {}) {
  if (from && usesNativeByteText(splitVersion(from).id)) {
    return program;
  }
  return rewrite(program, (current) => {
    if (
      current.kind === 'Binary' &&
      comparisons.has(current.operator) &&
      current.left.type === 'text' &&
      current.right.type === 'text'
    ) {
      return {
        ...current,
        left: textOperation('TextCompare', [current.left, current.right]),
        right: { ...number(0), type: 'integer' },
      };
    }
    if (current.array?.type !== 'text') {
      return current;
    }
    if (current.kind === 'Length') {
      return textOperation('TextLength', [current.array]);
    }
    if (current.kind === 'Index') {
      return textOperation('TextItem', [current.array, current.index]);
    }
    return current;
  });
}

// Lean and Rocq use native string equality. Machine runtimes intern text, so
// their handle equality also compares the exact contents.
export function lowerTextEquality(program, { to }) {
  if (to !== 'lean' && to !== 'rocq' && !machineTargetIds.includes(to)) {
    return program;
  }
  return rewrite(program, (current) => {
    if (
      current.kind === 'Binary' &&
      ['equal', 'notEqual'].includes(current.operator) &&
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
