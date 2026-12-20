import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { parseLinks } from '../src/meta/links.js';
import { createGrammarTranslator } from '../src/translator.js';
import { rocqReals } from '../src/formal/rocq-runtime.js';

const js = 'js/src/formal/rocq-runtime.js';
const rs = 'rust/src/formal/runtime.rs';
const source = readSource(js);
const translator = createGrammarTranslator();
const forward = (text, load) =>
  translateTextModule(text, 'javascript', js, load);
const reverse = (text, load) => translateTextModule(text, 'rust', rs, load);

describe('joined text and immutable JSON asset through Links', () => {
  it('roundtrips every byte and both alias origins of the complete runtime', () => {
    const { meta, output } = forward(source);
    const [tree] = parseLinks(meta);
    assert.equal(tree.id, 'text-asset-module');
    assert.deepEqual(
      tree.values.map((item) => item.id),
      ['documentation', 'static-text-export', 'module-reexport']
    );
    assert.equal(tree.values[2].values[2].values[0].id, rocqReals);
    const returned = reverse(output);
    assert.equal(returned.meta, meta);
    assert.equal(returned.output, source);
    assert.equal(forward(returned.output).output, output);
    for (const [path, input] of [
      [js, source],
      [rs, output],
    ]) {
      const row = auditSource(path, input, translator);
      assert.equal(row.status, 'roundtrip', row.reason);
      assert.equal(row.profile, tree.id);
    }
  });

  it('resolves a different dependency with distinct names and escaped strings', () => {
    const sample = `// A pair of strings
export const lines = [
  'one',
  '🦊',
].join('\\n');

export { default as message } from '../../../data/runtime/messages.json' with { type: 'json' };
`;
    const load = (path) => {
      assert.equal(path, 'data/runtime/messages.json');
      return `${JSON.stringify('a "quote" and \\')}\n`;
    };
    const result = forward(sample, load);
    assert.ok(
      result.output.includes('pub use self::asset::DEFAULT as message;')
    );
    assert.equal(reverse(result.output, load).output, sample);
  });

  it('rejects changed layout, aliases, side effects, stale bytes, and mutable imports', () => {
    for (const changed of [
      source.trim(),
      source.replace('default as', 'other as'),
      source.replace('rocqReals', 'rocqRuntime'),
      source.replace("type: 'json'", "type: 'text'"),
      source.replace(".join('\\n')", ".join(' ')"),
      `${source}console.log(1);\n`,
    ]) {
      assert.equal(forward(changed), undefined);
    }
    for (const raw of [
      'null\n',
      '["a"]\n',
      '{}\n',
      '123\n',
      'invalid',
      '"a"',
    ]) {
      assert.equal(
        forward(source, () => raw),
        undefined
      );
    }
    const { output } = forward(source);
    assert.equal(
      reverse(output, (path) => readSource(path).replace('From', 'from')),
      undefined
    );
    assert.equal(
      reverse(output.replace('assert!', 'debug_assert!')),
      undefined
    );
    assert.equal(
      reverse(output.replace('pub use self::asset', 'use self::asset')),
      undefined
    );
    assert.equal(
      reverse(
        output.replace(
          'pub const DEFAULT: &str = "From',
          'pub const DEFAULT: &str = "from'
        )
      ),
      undefined
    );
  });
});
