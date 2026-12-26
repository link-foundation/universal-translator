import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';

const path = 'js/src/formal/machine-wasm-abi.js';
const source = readSource(path);
const forward = (text) => translateTextModule(text, 'javascript', path);
const reverse = (text) => translateTextModule(text, 'rust', 'lines.rs');

describe('selection, length-prefixed lines and conditional prefix removal', () => {
  it('recovers the public functions and their private dependency in both directions', () => {
    const { meta, output } = forward(source);
    const [tree] = readModules(meta);
    assert.deepEqual(
      tree.values.map(({ id }) => id),
      [
        'signed-minimum-export',
        'selected-positions',
        'length-prefixed-lines',
        'strip-matched-prefix',
      ]
    );
    assert.match(meta, /select text-signature/u);
    assert.match(meta, /build wasm-text-signature-lines/u);
    assert.match(output, /\nfn text_signature\(/u);
    const returned = reverse(output);
    assert.equal(returned.meta, meta);
    assert.equal(returned.output, source);
    assert.equal(forward(returned.output).output, output);
    const translator = createGrammarTranslator();
    for (const [file, input] of [
      [path, source],
      ['lines.rs', output],
    ]) {
      const row = auditSource(file, input, translator);
      assert.equal(row.status, 'roundtrip', row.reason);
      assert.equal(row.profile, 'length-prefixed-lines');
    }
  });
  it('resolves dependencies regardless of declaration order with different discriminants and line literals', () => {
    const [marker, selector, format, strip] = source.split('\n\n');
    const changed = [selector, marker, strip.trimEnd(), `${format}\n`]
      .join('\n\n')
      .replaceAll('textSignature', 'findNames')
      .replaceAll('wasmTextSignatureMarker', 'sentinel')
      .replaceAll("'text'", "'name'")
      .replaceAll("'drop'", "'end'")
      .replace('i32.const', 'slot')
      .replace('i64.const', 'begin');
    const { output } = forward(changed);
    assert.match(output, /Some\("name"\)/u);
    assert.match(output, /find_names\(parameter_count/u);
    assert.ok(output.includes('format!("begin {}", SENTINEL)'));
    assert.equal(reverse(output).output, changed);
  });
  it('rejects broken calls, aliases and local capture', () => {
    for (const changed of [
      source.replace('= textSignature(', '= other('),
      source.replace('= wasmTextSignatureLines(type)', '= textSignature(type)'),
      source.replace('const wasmTextSignatureMarker', 'const other'),
      source.replaceAll('entries', 'textSignature'),
      source.replaceAll('value', 'output'),
      source.replaceAll('expected', 'selectedType'),
      source.replaceAll('wasmTextSignatureLines', 'selectedType'),
    ]) {
      assert.throws(() => forward(changed), /line dependency|line binding/u);
    }
    assert.throws(
      () =>
        reverse(
          forward(source).output.replace('= text_signature(', '= other(')
        ),
      /line dependency/u
    );
  });
  it('rejects lossy changes in position, matching, ownership and formatting', () => {
    for (const changed of [
      source.replace('slot + 1', 'slot'),
      source.replace('=== lines', '!== lines'),
      source.replace('** 63n', '** 62n'),
      source.replace('i32.const', '{value}'),
      source.replace('slotTypes = []', 'slotTypes'),
    ]) {
      assert.equal(forward(changed), undefined);
    }
    assert.throws(
      () => forward(source.replace("'text'", "'name'")),
      /Inconsistent/u
    );
    const { output } = forward(source);
    for (const changed of [
      output.replace('Cow::Borrowed', 'Cow::Owned'),
      output.replace('== lines', '!= lines'),
      output.replace('i64::MIN', 'i64::MAX'),
      output.replace('0..parameter_count', '0..=parameter_count'),
    ]) {
      assert.equal(reverse(changed), undefined);
    }
  });
});
