import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import heapsort from '../../examples/rosetta/2337.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('gives each SQLite invocation an isolated writable array including the empty row', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? heapsort.source
        : translator.translate(heapsort.source, 'javascript', from);
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.match(checked.translation, /json_extract\(v_utarraydata,/u);
    const readback = translator.translate(
      checked.translation,
      'sql',
      'javascript'
    );
    assertBehavior(fixtureObserver(), readback, 'javascript', heapsort.runs);
  }
});

it('rejects reads outside the current array and collisions with the call index', () => {
  for (const changed of [
    heapsort.source.replace('a[k]', 'a[k + 1]'),
    heapsort.source.replace('a[k]', 'a[k - 1]'),
    heapsort.source.replaceAll('root', 'utarrayrow'),
  ]) {
    assert.throws(
      () => translator.translate(changed, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});
