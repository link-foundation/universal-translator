import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import {
  frequentDistance,
  pairs,
} from '../../examples/rosetta/priority/frequent-distance.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import fixture from '../../examples/rosetta/10052.json' with { type: 'json' };
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

// Stable sort the original code points, independently of the numeric
// encoding and repeated maximum selection in the four source programs.
function top(word, k) {
  const counts = new Map();
  for (const letter of word) {
    counts.set(letter, (counts.get(letter) ?? 0) + 1);
  }
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  return new Map(ranked.slice(0, k));
}

it('breaks frequency ties in each string by its own first occurrence', () => {
  const results = pairs.map(([left, right, k, n]) => {
    const second = top(right, k);
    let score = n;
    for (const [letter, count] of top(left, k)) {
      if (second.has(letter)) {
        score -= count + second.get(letter);
      }
    }
    return score;
  });
  assert.deepEqual(frequentDistance.expected, results);
  assert.deepEqual(functionFixture(frequentDistance), fixture);
});

it('reads all four independent frequent-character distance programs', () => {
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const profile of ['javascript', 'python', 'rust', 'go']) {
    verifySource(fixture, profile, engine, observe);
  }
});
