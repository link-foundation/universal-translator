import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';

const path = 'js/src/natural/levels.js';
const source = readSource(path);
const rustPath = 'rust/src/natural/levels.rs';
const forward = (text) => translateTextModule(text, 'javascript', path);
const reverse = (text) => translateTextModule(text, 'rust', 'records.rs');
const run = (text) =>
  import(`data:text/javascript;base64,${Buffer.from(text).toString('base64')}`);

describe('mutable rows and ordered index snapshots', () => {
  it('distinguishes mutable data exports from the Rust first-match lookup functions', () => {
    const { meta, output } = forward(source);
    const [{ values }] = readModules(meta);
    assert.deepEqual(
      values.slice(1).map((item) => item.values[1].id),
      [
        'mutable-rows',
        'index-snapshot',
        'mutable-properties',
        'mutable-properties',
        'inverse-snapshot',
        'flattened-index-snapshot',
      ]
    );
    assert.match(meta, /fields name templates associativity/u);
    assert.match(
      meta,
      /inverse-snapshot operator-of-template binary-templates unary-templates operator key/u
    );
    assert.match(output, /pub static LEVELS: std::cell::RefCell/u);
    const back = reverse(output);
    assert.equal(back.meta, meta);
    assert.equal(back.output, source);
    assert.equal(forward(back.output).output, output);
    const result = auditSource(path, source);
    assert.equal(result.status, 'roundtrip');
    assert.equal(result.profile, 'mutable-table-snapshots');
    const rust = auditSource(rustPath, readSource(rustPath));
    assert.equal(rust.profile, 'ordered-table-lookups');
  });
  it('keeps duplicates, flattened keys, missing values and snapshots with unrelated fields', async () => {
    const text = `export const rows = [
  { title: 'pear', tags: ['red', 'green'], group: 'fruit' },
  { title: 'pear', tags: ['green'], group: 'food' },
  { title: 'lemon', tags: [], group: 'fruit' },
];

export const positions = Object.fromEntries(
  rows.map((row, i) => [row.title, i])
);

export const tagged = Object.fromEntries(
  rows.flatMap((row, i) =>
    row.tags.map((tag) => [tag, i])
  )
);
`;
    const { output } = forward(text);
    const changed = output.replace('"lemon".into()', '"orange".into()');
    const back = reverse(changed);
    assert.equal(back.output, text.replace('lemon', 'orange'));
    if (translationOnly) {
      return;
    }
    const api = await run(back.output);
    api.rows[1].title = 'lime';
    api.rows[1].tags.push('sour');
    assert.deepEqual(Object.entries(api.positions), [
      ['pear', 1],
      ['orange', 2],
    ]);
    assert.deepEqual(api.tagged, { red: 0, green: 1 });
    assert.equal(api.tagged.sour, undefined);
  });
  it('captures inversion order and updates duplicate keys without reordering entries', async () => {
    const text = `export const first = { key: 'name', other: 'second' };

export const second = { alias: 'name' };

export const inverse = Object.fromEntries(
  [...Object.entries(first), ...Object.entries(second)].map(
    ([label, value]) => [value, label]
  )
);
`;
    const { meta, output } = forward(text);
    const back = reverse(output);
    if (!translationOnly) {
      const api = await run(back.output);
      assert.deepEqual(Object.entries(api.inverse), [
        ['name', 'alias'],
        ['second', 'other'],
      ]);
    }
    const swapped = text.replace(
      'entries(first), ...Object.entries(second)',
      'entries(second), ...Object.entries(first)'
    );
    const changed = forward(swapped);
    assert.notEqual(changed.meta, meta);
    const swappedBack = reverse(changed.output);
    if (!translationOnly) {
      const other = await run(swappedBack.output);
      assert.equal(other.inverse.name, 'key');
    }
  });
  it('rejects invalid fields, captures, mismatched initializers, prototype changes and stale runtime code', () => {
    const { output } = forward(source);
    for (const bad of [
      source.replace('level.name', 'level.templates'),
      source.replace('level.templates.map', 'level.name.map'),
      source.replace('levels.map', 'levelIndex.map'),
      source.replace('level, index', 'level, level'),
      source.replace('[key, operator]', '[operator, key]'),
      source.replace(
        'Object.entries(unaryTemplates)',
        'Object.entries(levelIndex)'
      ),
      source.replace("or: 'or'", "__proto__: 'or'"),
      source.replace("and: 'and'", "or: 'and'"),
      source.replace("or: 'or'", "or: '1'"),
      source.replace("not: 'not'", "get not() { return 'not'; }"),
      `${source}levels.pop();\n`,
    ]) {
      assert.equal(forward(bad), undefined);
    }
    for (const bad of [
      output.replace('current = value', 'current = current.clone()'),
      output.replace(
        'level.borrow().name.clone()',
        'level.borrow().associativity.clone()'
      ),
      output.replace('index, level', 'level, index'),
      output.replace('LEVEL_INDEX:', 'LEVELS:'),
      output.replace(
        'Rc::new(RefCell::new(vec!',
        'RefCell::new(RefCell::new(vec!'
      ),
      output.replace(
        'key.clone(), operator.clone()',
        'operator.clone(), key.clone()'
      ),
    ]) {
      assert.equal(reverse(bad), undefined);
    }
  });
});
