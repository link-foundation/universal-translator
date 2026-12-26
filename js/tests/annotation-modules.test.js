import { readModules } from '../../experiments/issue-57-session/module-links.mjs';
import assert from 'node:assert/strict';
import { describe, it } from 'test-anywhere';
import { translateTextModule } from '../../experiments/issue-57-session/text-functions.mjs';
import { readSource } from '../../experiments/issue-57-session/module-bindings.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';

const js = 'js/src/meta/imprecision.js';
const rs = 'rust/src/meta/imprecision.rs';
const original = readSource(js);
const port = readSource(rs);
const forward = (input, path = js, load) =>
  translateTextModule(input, 'javascript', path, load);
const reverse = (input) => translateTextModule(input, 'rust', rs);

describe('postorder numeric annotations', () => {
  it('reconstructs both complete modules from the same Links', () => {
    const result = forward(original);
    const back = reverse(port);
    assert.ok(result && back);
    assert.equal(result.output, port);
    assert.equal(back.output, original);
    assert.equal(result.meta, back.meta);
    const [tree] = readModules(result.meta);
    assert.deepEqual(
      tree.values.map(({ id }) => id),
      ['tree-rewrite-import', 'integer-precision', 'annotate-numbers']
    );
    for (const path of [js, rs]) {
      assert.equal(
        auditSource(path, readSource(path)).profile,
        'annotate-numbers'
      );
    }
  });

  it('tracks renamed classifiers, tag fields, labels and visitors', () => {
    const changed = original
      .replaceAll('imprecision', 'loss')
      .replaceAll('numberImprecision', 'classifyNumber')
      .replaceAll('rounded', 'inexact')
      .replaceAll('truncated', 'fractional')
      .replaceAll('current', 'item')
      .replace('markImprecision', 'visitNumbers');
    const { output, meta } = forward(changed);
    assert.match(output, /pub fn visit_numbers/u);
    assert.match(output, /match classify_number\(&item\)/u);
    assert.match(output, /item\.with\("loss", loss\)/u);
    assert.match(meta, /inexact/u);
    assert.match(meta, /fractional/u);
    assert.equal(reverse(output).output, changed);
  });

  it('checks shared and separate classifiers across visitors', () => {
    const visitor = original.slice(original.indexOf('// Record numeric'));
    const classifier = original.slice(
      original.indexOf('// What a number'),
      original.indexOf('// Record numeric')
    );
    const extra = visitor
      .replace('markImprecision', 'markLoss')
      .replaceAll('imprecision', 'loss');
    const shared = `${original}\n${extra}`;
    assert.equal(reverse(forward(shared).output).output, shared);
    const second = classifier.replace('numberImprecision', 'otherLoss');
    const separate = `${original}\n${
      second
    }${extra.replace('numberImprecision', 'otherLoss')}`;
    assert.equal(reverse(forward(separate).output).output, separate);
    assert.equal(forward(`${shared}\n${extra}`), undefined);
    assert.equal(forward(`${original}\n${second.trimEnd()}\n`), undefined);
  });

  it('refuses invalid dependencies, guards, calls and local captures', () => {
    for (const input of [
      original.replace('tree.js', 'other.js'),
      original.replace('numberImprecision(current)', 'unknown(current)'),
      original.replaceAll('imprecision', 'value'),
      original.replaceAll('numberImprecision', 'rewrite'),
      original.replaceAll('current', 'numberImprecision'),
      original.replaceAll('current', 'meta'),
      original.replace('Number.isSafeInteger', 'Number.isInteger'),
      original.replace('current.imprecision', 'current.loss'),
      original.slice(0, original.indexOf('// Record numeric') - 1),
    ]) {
      assert.equal(forward(input), undefined);
    }
    assert.equal(forward(original, 'js/src/formal/other.js'), undefined);
    assert.equal(
      forward(original, js, () => 'export function rewrite() {}'),
      undefined
    );
    assert.equal(reverse(port.replace('> MAX_SAFE', '>= MAX_SAFE')), undefined);
    assert.equal(
      reverse(port.replace('with("imprecision"', 'with("other"')),
      undefined
    );
  });
});
