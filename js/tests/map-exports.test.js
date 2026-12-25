import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { references } from '../src/meta/links.js';

const path = 'js/src/meta/io.js';
const source = readSource(path);
const forward = (input, load) =>
  translateTextModule(input, 'javascript', path, load);
const reverse = (input, load) =>
  translateTextModule(input, 'rust', 'rust/src/meta/io.rs', load);

describe('ordered map exports from a shared JSON dependency', () => {
  it('roundtrips the complete I/O module via nested Links in both directions', () => {
    const { output, meta, profile } = forward(source);
    const [tree] = readModules(meta);
    assert.equal(tree.id, profile);
    assert.deepEqual(
      tree.values.map(({ id }) => id),
      [
        'module-asset-import',
        'ordered-map-entries',
        'filtered-field-snapshot',
        'inverse-snapshot',
      ]
    );
    assert.deepEqual(references(tree.values[2].values), [
      'system-rust-types',
      'io-operations',
      'result',
      'rustType',
    ]);
    const back = reverse(output);
    assert.equal(back.output, source);
    assert.equal(back.meta, meta);
    assert.equal(forward(back.output).output, output);
    assert.equal(auditSource(path, source).profile, profile);
    assert.equal(auditSource('rust/src/meta/io.rs', output).profile, profile);
  });

  it('resolves renamed bindings and preserves ordered projections and inversions', () => {
    const sample = `${source
      .replaceAll('io-operations.json', 'fruit.json')
      .replaceAll('operations', 'fruits')
      .replaceAll('ioOperations', 'table')
      .replaceAll('systemRustTypes', 'byName')
      .replaceAll('systemMetaTypes', 'byColor')
      .replaceAll('rustType', 'color')
      .replaceAll(
        'result',
        'name'
      )}export const original = new Map(\n  [...byColor].map(([key, value]) => [value, key])\n);\n`;
    const load = (name) => {
      assert.equal(name, 'data/fruit.json');
      return '{"a":{"name":"pear","color":"green"},"b":{"name":"pear","color":"yellow"},"c":{}}';
    };
    const { output } = forward(sample, load);
    assert.match(output, /pub by_name: Entries<String>/u);
    assert.equal(reverse(output, load).output, sample);
  });

  it('rejects altered filters, unknown bindings, capture, side effects and invalid data', () => {
    for (const invalid of [
      source.replace('=> rustType', '=> !rustType'),
      source.replace('systemRustTypes]', 'unknown]'),
      source.replace('result, rustType])', 'rustType, result])'),
      source.replaceAll('ioOperations', 'operations'),
      source.replaceAll('systemMetaTypes', 'then'),
      source.replaceAll('result', 'constructor'),
      source.replaceAll('systemRustTypes', 'key'),
      source.replaceAll('systemRustTypes', 'value'),
      source.replace('data/', 'data/../'),
      `${source}throw 1;\n`,
    ]) {
      assert.equal(forward(invalid), undefined);
    }
    const { output } = forward(source);
    assert.equal(
      reverse(output.replace('!value.is_empty()', 'value.is_empty()')),
      undefined
    );
    for (const raw of [
      'null',
      '[]',
      '{"a":1}',
      '{"\\ud800":{}}',
      '{"a":{"rustType":true}}',
      '{"a":{"rustType":"X"}}',
      '{"a":{"rustType":"X","result":false}}',
    ]) {
      assert.equal(
        forward(source, () => raw),
        undefined
      );
      assert.equal(
        reverse(output, () => raw),
        undefined
      );
    }
  });
});
