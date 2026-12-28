import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { it } from 'test-anywhere';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
for (const from of ['javascript', 'typescript']) {
  it(`initializes nested ${from} declarations before forward calls`, () => {
    const source = [
      'function sum(n) {',
      '  const k = 3;',
      '  return term(n) + term(n + 1);',
      '  function term(x) { return k * x; }',
      '}',
    ].join('\n');
    const result = checkEquivalence(translator, {
      source,
      from,
      to: 'javascript',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    if (!translationOnly) {
      assert.equal(runInNewContext(`${result.translation}\nsum(4)`), 27);
    }
  });
}
it('initializes dependencies called by another local function', () => {
  const source =
    'function f(n){function first(x){return second(x);} return first(n);function second(x){return x*2;}}';
  const output = translator.translate(source, 'javascript', 'javascript');
  if (!translationOnly) {
    assert.equal(runInNewContext(`${output}\nf(6)`), 12);
  }
});
it('leaves lexical arrow initializers after an early return', () => {
  const source = 'function f(n){return twice(n); const twice = x => x*2;}';
  const output = translator.translate(source, 'javascript', 'javascript');
  assert.ok(output.indexOf('return twice(n)') < output.indexOf('const twice'));
  if (!translationOnly) {
    assert.throws(() => runInNewContext(`${output}\nf(6)`), /twice/u);
  }
});
