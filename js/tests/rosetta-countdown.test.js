import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { it } from 'test-anywhere';
import { itNative } from './translation-only.js';
import { countdown } from '../../examples/rosetta/integer-search/countdown.mjs';
import { createTranslator } from '../src/index.js';

function replay([sum, left, right, subtract, divisor, goal]) {
  const remaining = new Set([3, 6, 25, 50, 75, 100]);
  for (const card of [left, right, subtract, divisor]) {
    assert.ok(remaining.delete(card), `unavailable card ${card}`);
  }
  const [a, b] = remaining;
  assert.equal(a + b, sum);
  const numerator = sum * left * right - subtract;
  assert.ok(numerator > 0);
  assert.equal(numerator % divisor, 0);
  assert.equal(numerator / divisor, goal);
}

it('uses each card exactly once in the published Countdown draw', () => {
  replay(countdown.expected);
  assert.equal(countdown.expected.at(-1), 952);
});

itNative(
  'finds different exact answers for the same draw through both readers',
  () => {
    const translator = createTranslator();
    for (const language of ['javascript', 'python']) {
      const source =
        language === 'javascript' ? countdown.js : countdown.python;
      for (const goal of [952, 124, 232]) {
        const program = translator.translate(
          source.replace('952', String(goal)),
          language,
          'javascript',
          { allOrNothing: true }
        );
        const values = [];
        runInNewContext(program, { console: { log: (n) => values.push(n) } });
        assert.equal(values.length, 6);
        assert.equal(values.at(-1), goal);
        replay(values);
      }
    }
  }
);
