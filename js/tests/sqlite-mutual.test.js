import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import task from '../../examples/rosetta/1975.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('returns from nested calls across functions in print order', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /json_extract\(v_utframestack1,/u);
    const readback = translator.translate(
      result.translation,
      'sql',
      'javascript'
    );
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
    }
  }
});

it('restores separate parameters for either operand and bounds deferred arithmetic', () => {
  const source = `function first(x) {
  if (x === 0) {
    return 3;
  }
  return second(x - 1) - x;
}

function second(y) {
  if (y === 0) {
    return 2;
  }
  return y + first(y - 1);
}

console.log(second(3));
console.log(first(2));
console.log(second(0));
`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const readback = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), readback, 'javascript', [
      { stdout: '5\n2\n2\n' },
    ]);
  }
  for (const bad of [
    source.replace('second(3)', 'second(65)'),
    source.replaceAll('x', 'utframevalue'),
  ]) {
    assert.throws(
      () => translator.translate(bad, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});
