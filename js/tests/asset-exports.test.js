import { translationOnly } from './translation-only.js';
import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';
import { rocqRuntime, rocqReals } from '../src/formal/rocq-runtime.js';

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
    const [tree] = readModules(meta);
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

describe('raw text and a lazily parsed immutable JSON snapshot', () => {
  const path = 'rust/src/formal/rocq_runtime.rs';
  const rust = readSource(path);
  const evaluate = (text) =>
    import(
      `data:text/javascript;base64,${Buffer.from(text).toString('base64')}`
    );
  it('roundtrips the Rust module and matches both runtime values', async () => {
    const result = translateTextModule(rust, 'rust', path);
    const [tree] = readModules(result.meta);
    assert.deepEqual(
      tree.values.map(({ id }) => id),
      ['documentation', 'static-text-export', 'module-export']
    );
    assert.equal(tree.values[2].values[1].id, 'module-state');
    const recovered = forward(result.output);
    assert.equal(recovered.meta, result.meta);
    assert.equal(recovered.output, rust);
    if (!translationOnly) {
      const actual = await evaluate(result.output);
      assert.deepEqual(Object.keys(actual).sort(), [
        'ROCQ_RUNTIME',
        'rocq_reals',
      ]);
      assert.equal(actual.ROCQ_RUNTIME, rocqRuntime);
      assert.equal(actual.rocq_reals(), rocqReals);
    }
    for (const [file, input] of [
      [path, rust],
      [js, result.output],
    ]) {
      const row = auditSource(file, input, translator);
      assert.equal(row.status, 'roundtrip');
      assert.equal(row.profile, 'lazy-text-asset');
    }
  });
  it('preserves first-call initialization for a different path, empty result and escaped literal', async () => {
    const input = rust
      .slice(rust.indexOf('pub(crate) const'))
      .replace(/r##"[\s\S]*?"##;/u, 'r##"\\newline "quoted" 🐚"##;')
      .replaceAll('ROCQ_RUNTIME', 'PROMPT')
      .replaceAll('rocq_reals', 'read_hint')
      .replaceAll('PRELUDE', 'HINT')
      .replace('rocq-reals.json', 'hint.json')
      .replace('valid Rocq real prelude', 'valid hint');
    const load = (file) => {
      assert.equal(file, 'data/runtime/hint.json');
      return '""\n';
    };
    const result = reverse(input, load);
    assert.equal(forward(result.output, load).output, input);
    if (translationOnly) {
      return;
    }
    const actual = await evaluate(
      `${result.output}
export let reads = 0;
const JSON = { parse(raw) { reads++; return globalThis.JSON.parse(raw); } };
`
    );
    assert.equal(actual.PROMPT, '\\newline "quoted" 🐚');
    assert.equal(actual.reads, 0);
    assert.equal(actual.read_hint(), '');
    assert.equal(actual.read_hint(), '');
    assert.equal(actual.reads, 1);
  });
  it('rejects stale bytes, mutable values, shadowing, changed parse timing and broken cache references', () => {
    for (const input of [
      rust.replace('&PRELUDE', '&OTHER'),
      rust.replace('include_str!', 'include_bytes!'),
      rust.replace('LazyLock::new', 'LazyLock::default'),
      rust.replace('rocq_reals()', 'undefined()'),
      rust.replace('rocq_reals()', 'snapshot()'),
      rust.replace('ROCQ_RUNTIME', 'JSON'),
      rust.replace('ROCQ_RUNTIME', 'PRELUDE'),
      rust.replace('pub(crate) fn', 'fn'),
      rust.replace('data/runtime/', 'data/runtime/../'),
    ]) {
      assert.equal(reverse(input), undefined);
    }
    for (const raw of ['null\n', '["text"]\n', '{}\n', '"broken"']) {
      assert.equal(
        reverse(rust, () => raw),
        undefined
      );
    }
    const { output } = reverse(rust);
    assert.equal(
      forward(output, () => '"other"\n'),
      undefined
    );
    for (const input of [
      output.replace('return PRELUDE', 'return ROCQ_RUNTIME'),
      output.replace('=== undefined', '!== undefined'),
      output.replace('JSON.parse', 'String'),
      output.replace('let PRELUDE;', 'let PRELUDE = "eager";'),
      `${output}rocq_reals();\n`,
    ]) {
      assert.equal(forward(input), undefined);
    }
  });
});
