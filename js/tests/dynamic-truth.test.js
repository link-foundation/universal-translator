import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { it } from 'test-anywhere';
import { createTranslator, checkEquivalence } from '../src/index.js';

const source = `function fallback(a, i) {
    const x = a[i];
    const y = x;
    return y ? y : 7;
}
function first(a) { return a[0] ? a[0] : 5; }
function present(a, i) { return a[i] !== 0; }
function scalar() {
    const x = 3;
    if (x) { return 1; }
    return 0;
}
function lengthOrZero(s) {
    const hits = s.match(new RegExp("x", "g"));
    return hits ? hits.length : 0;
}`;

it('preserves JavaScript nullish tests, aliases and explicit comparisons', () => {
  const result = checkEquivalence(createTranslator(), {
    source,
    from: 'javascript',
    to: 'javascript',
  });
  assert.deepEqual(result.differences, []);
  assert.ok(result.equivalent);
  assert.ok(result.translation.includes('if (x !== 0)'));
  if (translationOnly) {
    return;
  }
  for (const [call, expected] of [
    ['fallback([], 1)', 7],
    ['fallback([0], 0)', 7],
    ['fallback([4], 0)', 4],
    ['first([])', 5],
    ['present([], 0)', true],
    ['lengthOrZero("aaa")', 0],
    ['lengthOrZero("axax")', 2],
  ]) {
    assert.equal(runInNewContext(`${result.translation}\n${call}`), expected);
  }
});
