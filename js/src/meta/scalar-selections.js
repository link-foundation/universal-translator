import { wasmProjection, readWasmProjection } from './wasm-selection.js';
import {
  assemblyProjection,
  readAssemblyProjection,
} from './assembly-selection.js';
import {
  managedProjection,
  readManagedProjection,
} from './managed-selection.js';
import { adaZigSelection, readAdaZigSelection } from './ada-zig-selections.js';
import {
  indexedProjection,
  readIndexedProjection,
} from './indexed-selection.js';
import {
  nullableProjection,
  readNullableProjection,
} from './nullable-selection.js';
import {
  vbPascalSelection,
  readVbPascalSelection,
} from './vb-pascal-selections.js';
import { cProjection, readCProjection } from './c-selection.js';
import {
  rangeTargets,
  rangeProjection,
  readRangeProjection,
} from './range-selection.js';
import {
  javaTargets,
  javaProjection,
  readJavaProjection,
} from './java-selection.js';
import { rocqProjection, readRocqProjection } from './rocq-selection.js';
import patterns from '../../../data/runtime/scalar-selections.json' with { type: 'json' };
import { scalarKeywords } from './scalar-keywords.js';
import { name, node, text } from './tree.js';
import { sourceTree } from '../translation/source-syntax.js';

const profiles = new Map([
  ['wat', [wasmProjection, readWasmProjection]],
  ...['nasm', 'gas', 'arm64', 'llvm'].map((id) => [
    id,
    [assemblyProjection, readAssemblyProjection],
  ]),
  ...['jvm', 'cil'].map((id) => [
    id,
    [managedProjection, readManagedProjection],
  ]),
  ...['ada', 'zig'].map((id) => [id, [adaZigSelection, readAdaZigSelection]]),
  ...['bash', 'matlab'].map((id) => [
    id,
    [indexedProjection, readIndexedProjection],
  ]),
  ...['lean', 'fortran'].map((id) => [
    id,
    [nullableProjection, readNullableProjection],
  ]),
  ...['vb', 'pascal'].map((id) => [
    id,
    [vbPascalSelection, readVbPascalSelection],
  ]),
  ...['c', 'cpp', 'objc'].map((id) => [id, [cProjection, readCProjection]]),
  ['rocq', [rocqProjection, readRocqProjection]],
  ...[...javaTargets].map((id) => [
    id,
    [
      (slots, eager) => javaProjection(slots, eager, id === 'java@1.4'),
      (source, _, version) => readJavaProjection(source, version),
    ],
  ]),
  ...[...rangeTargets].map((id) => [
    id,
    [rangeProjection, readRangeProjection],
  ]),
]);

function valid(id, { input, row, key }) {
  const reserved = scalarKeywords[id].split(' ');
  return (
    /^[A-Za-z_][A-Za-z_0-9 ]*$/u.test(key) &&
    [input, row].every(
      (x) =>
        /^[a-z][A-Za-z_0-9]*$/u.test(x) &&
        !x.startsWith('ut_') &&
        !reserved.includes(x.toLowerCase())
    )
  );
}

export function scalarSelectionCapabilities(meta, target, present) {
  return present.has('query') && scalarSelection(meta, target)
    ? [
        'query',
        'deferred-query',
        'non-scalar-program',
        'non-scalar-or-array-program',
      ]
    : [];
}

export function scalarSelection(program, id) {
  if (
    (!profiles.has(id) && !Object.hasOwn(patterns, id)) ||
    program.functions?.length ||
    program.definitions?.length ||
    program.imports?.length ||
    !program.main
  ) {
    return;
  }
  const items = program.main.statements.filter(
    (x) => !['Blank', 'Comment'].includes(x.kind)
  );
  if (
    items.length !== 1 ||
    items[0].kind !== 'Evaluate' ||
    items[0].expression?.kind !== 'Query'
  ) {
    return;
  }
  return project(items[0].expression, id);
}

function project(query, id) {
  const { source, projection, variable, condition, eager } = query;
  if (
    source.kind !== 'Name' ||
    source.type ||
    condition.kind !== 'Boolean' ||
    condition.value !== true ||
    projection.kind !== 'Index' ||
    projection.array.kind !== 'Name' ||
    projection.array.name !== variable ||
    projection.index.kind !== 'Text'
  ) {
    return;
  }
  const slots = {
    input: source.name.replaceAll('-', '_'),
    row: variable.replaceAll('-', '_'),
    key: projection.index.value,
  };
  if (profiles.has(id)) {
    const [render] = profiles.get(id);
    return render(slots, eager !== false, id);
  }
  if (!valid(id, slots)) {
    return;
  }
  const lines = patterns[id][eager === false ? 'deferred' : 'eager'];
  return `${lines
    .join('\n')
    .replace(/\$(input|row|key)/gu, (_, slot) => slots[slot])}\n`;
}

// Parse literal spans in order. Repeated slots are references to a binding.
function matchSelection(code, lines, id) {
  const [prefix, ...parts] = lines.join('\n').split(/\$(input|row|key)/u);
  if (!code.startsWith(prefix)) {
    return;
  }
  let rest = code.slice(prefix.length);
  const slots = {};
  for (let i = 0; i < parts.length; i += 2) {
    const slot = parts[i],
      delimiter = parts[i + 1];
    const end = rest.indexOf(delimiter);
    if (end < 0) {
      return;
    }
    const value = rest.slice(0, end);
    if (Object.hasOwn(slots, slot) && slots[slot] !== value) {
      return;
    }
    slots[slot] = value;
    rest = rest.slice(end + delimiter.length);
  }
  if (!rest && valid(id, slots)) {
    return slots;
  }
}

function readProjection(source, id, version) {
  if (profiles.has(id)) {
    const [, read] = profiles.get(id);
    return read(source, id, version);
  }
  if (!Object.hasOwn(patterns, id)) {
    return;
  }
  for (const [mode, lines] of Object.entries(patterns[id])) {
    const slots = matchSelection(source.trim(), lines, id);
    if (!slots) {
      continue;
    }
    return { ...slots, eager: mode === 'eager' };
  }
}

export function selectionStatement(slots) {
  const { input, row, key, eager } = slots;
  const expression = node('Query', {
    source: name(input),
    variable: row,
    projection: node('Index', { array: name(row), index: text(key) }),
    condition: node('Boolean', { value: true }),
    eager,
  });
  return node('Evaluate', { expression });
}

export function readScalarSelection(source, id, version) {
  const slots = readProjection(source, id, version);
  if (slots) {
    const items = [selectionStatement(slots)];
    return { ...sourceTree(source, id, { items }), items };
  }
}
