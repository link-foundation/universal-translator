import { it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { checkEquivalence, createTranslator } from '../src/index.js';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { translationOnly } from './translation-only.js';
import soundex from '../../examples/rosetta/2758.json' with { type: 'json' };
import street from '../../examples/rosetta/10203.json' with { type: 'json' };
import between from '../../examples/rosetta/11844.json' with { type: 'json' };
import verse from '../../examples/rosetta/11893.json' with { type: 'json' };

import range from '../../examples/rosetta/5321.json' with { type: 'json' };
import comparison from '../../examples/rosetta/9295.json' with { type: 'json' };
import conjugate from '../../examples/rosetta/13886.json' with { type: 'json' };

const translator = createTranslator();
const sql = (source) => translator.translate(source, 'javascript', 'sql');

for (const [label, task] of Object.entries({
  soundex,
  range,
  comparison,
  street,
  between,
  verse,
  conjugate,
})) {
  it(`checks all literal calls and preserves scalar boundaries for ${label}`, () => {
    const { source, runs } = task;
    const result = checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const query = result.translation;
    assert.match(query, /WITH RECURSIVE ut_stream/u);
    assert.doesNotMatch(query, /ut_read_line/u);
    const back = translator.translate(query, 'sql', 'javascript');
    if (!translationOnly) {
      const observe = fixtureObserver();
      assertBehavior(observe, query, 'sql', runs);
      assertBehavior(observe, back, 'javascript', runs);
    }
  });
}

it('rechecks termination and parameter types on SQLite readback', () => {
  const source = between.source;
  const query = sql(source);
  for (const invalid of [
    query.replace("'Hello ', ' world'", "0, ' world'"),
    query.replace("'Hello ', ' world'", "NULL, ' world'"),
  ]) {
    assert.notEqual(invalid, query);
    assert.throws(() => translator.toMeta(invalid, 'sql'));
  }
  const changed = `${soundex.source}\nconsole.log(soundex("!"));\n`;
  assert.throws(() => sql(changed));
  const original = sql(soundex.source);
  const invalid = original.replace("'Ashcraft'", "'!'");
  assert.notEqual(invalid, original);
  assert.throws(() => translator.toMeta(invalid, 'sql'));
});
