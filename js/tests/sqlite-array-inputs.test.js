import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import fibonacci from '../../examples/rosetta/8727.json' with { type: 'json' };
import nonoblock from '../../examples/rosetta/10078.json' with { type: 'json' };
import kolakoski from '../../examples/rosetta/11965.json' with { type: 'json' };
import heapsort from '../../examples/rosetta/2337.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

function checkRows(task) {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.match(checked.translation, /json_extract\(v_utarraydata,/u);
    const readback = translator.translate(
      checked.translation,
      'sql',
      'javascript'
    );
    assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
  }
}

it('gives each SQLite invocation an isolated writable array including the empty row', () => {
  checkRows(heapsort);
});

it('batches arrays with scalar arguments in either order and preserves empty scratch arrays', () => {
  checkRows(fibonacci);
  checkRows(nonoblock);
});

it('exits a helper loop on the first mismatch and resets its result for each call', () => {
  checkRows(kolakoski);
});

it('rejects out-of-bounds reads, mutating helper parameters and name collisions', () => {
  for (const changed of [
    fibonacci.source.replace('values[k]', 'values[k + 1]'),
    nonoblock.source.replace('shift[pivot] ===', 'shift[pivot - 1] ==='),
    kolakoski.source.replace('return items', 'i++;\n  return items'),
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
