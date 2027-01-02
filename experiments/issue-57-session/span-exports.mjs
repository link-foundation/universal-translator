// Port half-open byte ranges on well-formed strings. Position vectors
// contain optional one-based rows. Indexed lines use UTF-16 boundaries
// and 32-bit byte offsets, whereas named line records measure bytes directly.
import { readModules, formatModules } from './module-links.mjs';
import { isDeepStrictEqual } from 'node:util';
import { Link } from 'links-notation';
import { linkFields, reference, references } from '../../js/src/meta/links.js';
import { neutralName, spellName } from '../../js/src/formal/names.js';
import { portableRecordName } from '../../js/src/formal/record-model.js';
import { parseModule } from '../issue-32/source-obligations.mjs';
import { operations } from './span-operations.mjs';

const slot = /\$([a-z]+)/gu;
const conventions = { javascript: 'camel', rust: 'snake' };
const types = new Map([
  ['offset-pair', 'pair'],
  ['line-record', 'record'],
]);
const overlap = new Map([
  ['touch-or-overlap', '<='],
  ['overlap-only', '<'],
]);
const isType = (key) => key === 'pair' || key === 'record';
const spelling = (key, value, lang) =>
  key === 'overlap'
    ? overlap.get(value)
    : isType(key)
      ? value
      : spellName(value, conventions[lang]);
const reserved = new Set(
  'start end offsets last result at left right cuts old current space offset shift row original indent text line character code position bytes leading padding end-old end-new size value a b n c undefined then'.split(
    ' '
  )
);

function canonical(key, name, lang) {
  if (isType(key)) {
    return /^[A-Z][a-zA-Z0-9]*$/u.test(name) &&
      portableRecordName(name) &&
      !['Math', 'TextEncoder', 'Uint32Array', 'Vec', 'Option', 'Some'].includes(
        name
      )
      ? name
      : undefined;
  }
  const id = neutralName(name);
  if (reserved.has(id) || spelling(key, id, lang) !== name) {
    return undefined;
  }
  return Object.keys(conventions).every(
    (language) =>
      portableRecordName(spelling(key, id, language)) &&
      neutralName(spelling(key, id, language)) === id
  )
    ? id
    : undefined;
}

function binding(body, part, lang) {
  if (part === 'overlap') {
    for (const [key, symbol] of overlap) {
      if (body.startsWith(symbol)) {
        return [key, symbol.length];
      }
    }
    return [];
  }
  const name = /^[A-Za-z][A-Za-z0-9_]*/u.exec(body)?.[0];
  return name ? [canonical(part, name, lang), name.length] : [];
}

function captures(body, layout, lang) {
  const pattern = layout.split(slot);
  const fields = new Map();
  let at = 0;
  for (let i = 0; i < pattern.length; i++) {
    const part = pattern[i];
    if (i % 2 === 0) {
      if (!body.startsWith(part, at)) {
        return;
      }
      at += part.length;
      continue;
    }
    const [value, length] = binding(body.slice(at), part, lang);
    if (!value || (fields.has(part) && fields.get(part) !== value)) {
      return;
    }
    fields.set(part, value);
    at += length;
  }
  if (at === body.length && new Set(fields.values()).size === fields.size) {
    return fields;
  }
}

function item(block, lang, first) {
  const lines = block.split('\n');
  const docs = [];
  const prefix = lang === 'javascript' ? '// ' : first ? '//! ' : '/// ';
  while (lines[0]?.startsWith(prefix)) {
    docs.push(lines.shift().slice(prefix.length));
  }
  const body = lines.join('\n');
  for (const [id, pair] of operations) {
    const values = captures(body, pair[lang], lang);
    if (values) {
      const fields = [...values]
        .sort()
        .map(([key, v]) => new Link(key, [new Link(v)]));
      if (docs.length) {
        fields.unshift(
          new Link(
            'documentation',
            docs.map((v) => new Link(v))
          )
        );
      }
      return new Link(id, fields);
    }
  }
}

function connected(items) {
  const symbols = new Map();
  for (const { id, values } of items) {
    const fields = linkFields(values);
    const name = reference(fields.get(types.get(id) ?? 'name'));
    if (symbols.has(name)) {
      return false;
    }
    symbols.set(name, id);
  }
  for (const { id, values } of items) {
    const fields = linkFields(values);
    const resolves = (key, kind) =>
      !fields.has(key) || symbols.get(reference(fields.get(key))) === kind;
    if (
      !resolves('pair', 'offset-pair') ||
      !resolves('record', 'line-record') ||
      !resolves('offsets', 'utf16-byte-offsets') ||
      !resolves(
        'merge',
        fields.has('pair') ? 'merge-named-intervals' : 'merge-intervals'
      )
    ) {
      return false;
    }
    if (
      !types.has(id) &&
      [...fields].some(
        ([key, values]) =>
          ![
            'documentation',
            'name',
            'pair',
            'record',
            'merge',
            'offsets',
            'overlap',
          ].includes(key) && symbols.has(reference(values))
      )
    ) {
      return false;
    }
  }
  return items.some(({ id }) => !types.has(id));
}

function emit(meta, lang) {
  return `${readModules(meta)[0]
    .values.map(({ id, values }, i) => {
      const fields = linkFields(values);
      const docs = references(fields.get('documentation') ?? []);
      const prefix = lang === 'javascript' ? '// ' : i === 0 ? '//! ' : '/// ';
      const head =
        docs.map((d) => `${prefix + d}\n`).join('') +
        (lang === 'rust' && i === 0 && docs.length ? '\n' : '');
      const layout = operations.get(id)[lang];
      return (
        head +
        layout.replace(slot, (_, key) =>
          spelling(key, reference(fields.get(key)), lang)
        )
      );
    })
    .join('\n\n')}\n`;
}

function read(source, lang) {
  const body =
    lang === 'rust'
      ? source.replace(/^((?:\/\/! [^\n]+\n)+)\n/u, '$1')
      : source;
  const items = body
    .slice(0, -1)
    .split('\n\n')
    .map((block, i) => item(block, lang, i === 0));
  if (items.includes(undefined) || !connected(items)) {
    return;
  }
  const tree = [new Link('module', items)];
  const meta = formatModules(tree);
  if (
    isDeepStrictEqual(readModules(meta), tree) &&
    emit(meta, lang) === source
  ) {
    return meta;
  }
}

export function translateSpanModule(source, lang) {
  if (
    !Object.hasOwn(conventions, lang) ||
    !source.isWellFormed() ||
    /[\r\u2028\u2029]/u.test(source) ||
    !source.endsWith('\n') ||
    !/(?:sort_unstable|\.slice\(\)\.sort\(|encode_utf16|new Uint32Array|strip_suffix|new TextEncoder)/u.test(
      source
    )
  ) {
    return;
  }
  const meta = read(source, lang);
  if (!meta) {
    return;
  }
  const target = lang === 'rust' ? 'javascript' : 'rust';
  const output = emit(meta, target);
  if (read(output, target) !== meta) {
    return;
  }
  parseModule(lang === 'rust' ? output : source, 'intervals.js');
  return { meta, output, profile: 'half-open-intervals' };
}
