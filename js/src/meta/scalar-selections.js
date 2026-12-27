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
    (id !== 'rocq' && !javaTargets.has(id) && !Object.hasOwn(patterns, id)) ||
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
  if (id === 'rocq') {
    return rocqProjection(slots, eager !== false);
  }
  if (javaTargets.has(id)) {
    return javaProjection(slots, eager !== false, id === 'java@1.4');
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
  if (id === 'java') {
    return readJavaProjection(source, version);
  }
  if (id === 'rocq') {
    return readRocqProjection(source);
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

export function readScalarSelection(source, id, version) {
  const slots = readProjection(source, id, version);
  if (slots) {
    const { input, row, key, eager } = slots;
    const expression = node('Query', {
      source: name(input),
      variable: row,
      projection: node('Index', { array: name(row), index: text(key) }),
      condition: node('Boolean', { value: true }),
      eager,
    });
    const items = [node('Evaluate', { expression })];
    return { ...sourceTree(source, id, { items }), items };
  }
}
