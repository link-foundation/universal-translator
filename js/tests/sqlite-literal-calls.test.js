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

import sparkline from '../../examples/rosetta/9625.json' with { type: 'json' };
import move from '../../examples/rosetta/10165.json' with { type: 'json' };
import transform from '../../examples/rosetta/12027.json' with { type: 'json' };
import address from '../../examples/rosetta/7853.json' with { type: 'json' };
import truthTable from '../../examples/rosetta/7988.json' with { type: 'json' };
import postfix from '../../examples/rosetta/8194.json' with { type: 'json' };

const translator = createTranslator();
const sql = (source) => translator.translate(source, 'javascript', 'sql');

for (const [label, task] of Object.entries({
  soundex,
  range,
  comparison,
  address,
  truthTable,
  postfix,
  sparkline,
  move,
  transform,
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

it('requires an effective bounds check before a stack lookup', () => {
  const invalid = postfix.source.replace('top > 0 &&', 'top >= 0 &&');
  assert.notEqual(invalid, postfix.source);
  assert.throws(() => sql(invalid));
});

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

it('bounds local arrays and divisors on both sides of SQLite translation', () => {
  const { source } = move;
  const long = 'a'.repeat(65);
  for (const invalid of [
    source.replace('codes[i] = pos;', 'codes[size] = pos;'),
    source.replace('let pos = codes[i]', 'let pos = codes[size]'),
    `${source}\nconsole.log(move_front("${long}"));\n`,
    transform.source.replace('% n;', '% (n - n);'),
  ]) {
    assert.notEqual(invalid, source);
    assert.notEqual(invalid, transform.source);
    assert.throws(() => sql(invalid));
  }
  const query = sql(source);
  for (const invalid of [
    query.replace("'broood'", `'${long}'`),
    query.replaceAll("'0,'", "'1,'"),
  ]) {
    assert.notEqual(invalid, query);
    assert.throws(() => translator.toMeta(invalid, 'sql'));
  }
});
