import { Link } from 'links-notation';
import { linkFields, reference } from '../../js/src/meta/links.js';
import { spellName } from '../../js/src/formal/names.js';

export const frequencyOperations = new Set([
  'frequency-tables',
  'count-or-zero',
  'positive-form-counts',
]);

const field = (item, key) => reference(linkFields(item.values).get(key));

// The JS reader infers the key of the count table from the projection.
// Rust declares it separately. Require both functions to refer to the
// imported binding and keep each lexical scope free of shadowed names.
export function bindFrequencies(collect, language) {
  try {
    const items = collect();
    const [header, ...functions] = items;
    if (
      header.id !== 'frequency-tables' ||
      items.length !== frequencyOperations.size ||
      !Array.from(frequencyOperations).every((kind) =>
        items.some((item) => item.id === kind)
      )
    ) {
      return undefined;
    }
    const alias = field(header, 'alias');
    const tasks = field(
      items.find((item) => item.id === 'count-or-zero'),
      'tasks'
    );
    if (language === 'javascript') {
      header.values.push(new Link('tasks', [new Link(tasks)]));
    } else if (field(header, 'tasks') !== tasks) {
      return undefined;
    }
    for (const fn of functions) {
      if (field(fn, 'alias') !== alias) {
        return undefined;
      }
      const simple = fn.id === 'count-or-zero';
      const names = [
        alias,
        field(fn, 'key'),
        ...(simple
          ? ['table']
          : [
              field(fn, 'phrase'),
              field(fn, 'meanings'),
              field(fn, 'entry'),
              'groups',
              'forms',
              'counts',
              'meaning',
              'count',
              'reading',
              'form',
            ]),
      ];
      if (new Set(names).size !== names.length) {
        return undefined;
      }
    }
    return items;
  } catch {
    return undefined;
  }
}

const text = (value) => typeof value === 'string' && value.isWellFormed();
const record = (value) =>
  value !== null &&
  typeof value === 'object' &&
  !Array.isArray(value) &&
  Object.keys(value).every(text);
const counts = (value) =>
  record(value) &&
  Object.values(value).every(
    (n) => Number.isInteger(n) && n >= 0 && n <= 0xffffffff
  );
const reading = (value) =>
  record(value) &&
  Array.isArray(value.forms) &&
  value.forms.every(text) &&
  counts(value.counts);

// Resolve only a sibling of the checked-in translation assets. Both
// relative import spellings depend on the directory of the source file.
export function validFrequencyAsset(header, path, language, load) {
  const pattern =
    language === 'javascript'
      ? /^js\/src\/translation\/[a-z][a-z0-9-]*\.js$/u
      : /^rust\/src\/[a-z][a-z0-9_]*\.rs$/u;
  const asset = field(header, 'asset');
  if (!pattern.test(path) || !/^[a-z][a-z0-9-]*$/u.test(asset)) {
    return false;
  }
  const key = spellName(field(header, 'tasks'), 'camel');
  try {
    const raw = load(`data/translation/${asset}.json`);
    const data = JSON.parse(raw);
    // Duplicate fields and floating point spellings like 1.0 can be
    // collapsed by JSON.parse but rejected by serde's struct and u32.
    const compact = raw.replace(/"(?:[^"\\]|\\.)*"|\s+/gu, (token) =>
      token.startsWith('"') ? token : ''
    );
    if (
      JSON.stringify(data) !== compact ||
      !record(data?.code) ||
      !Object.hasOwn(data.code, key) ||
      !counts(data.code[key])
    ) {
      return false;
    }
    const groups = data.prose?.readings;
    return (
      record(groups) &&
      Object.values(groups).every(
        (rows) => Array.isArray(rows) && rows.every(reading)
      )
    );
  } catch {
    return false;
  }
}
