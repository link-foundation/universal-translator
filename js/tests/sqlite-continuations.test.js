import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import task from '../../examples/rosetta/14340.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('saves the caller arguments across a nested call and a tail call', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /json_extract\(v_utframestack0,/u);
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

it('uses the supplied continuation and rejects stack overflow or name capture', () => {
  const changed = task.source
    .replaceAll('sudan', 'recur')
    .replace('previous + y', 'previous');
  const sql = translator.translate(changed, 'javascript', 'sql');
  const readback = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), readback, 'javascript', [
      { stdout: '8\n7\n32\n2\n0\n' },
    ]);
  }
  for (const source of [
    task.source.replaceAll('previous', 'utframedepth'),
    task.source.replace('1, 2, 4', '1, 2, 65'),
  ]) {
    assert.throws(
      () => translator.translate(source, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});
