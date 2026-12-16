import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { checkEquivalence, createTranslator } from '../src/index.js';
import squares from '../../examples/rosetta/14023.json' with { type: 'json' };
import divisors from '../../examples/rosetta/13317.json' with { type: 'json' };
import gap from '../../examples/rosetta/14003.json' with { type: 'json' };

const translator = createTranslator();
const check = (source, translation) =>
  checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
    translation,
  });
describe('SQLite integer control flow', () => {
  for (const { source, revision } of [squares, divisors, gap]) {
    it(`round trips the ordered recurrence at revision ${revision}`, () => {
      const result = check(source);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      assert.match(result.translation, /WITH RECURSIVE ut_run/u);
    });
  }
  it('checks successor labels, updates, output order and termination', () => {
    const sql = check(gap.source).translation;
    for (const [before, after] of [
      ['ut_tick + 1', 'ut_tick + 2'],
      ['ut_pc = 0', 'ut_pc = 1'],
      ['THEN 2', 'THEN 1'],
      ['ORDER BY ut_tick', 'ORDER BY ut_row'],
      ['(v_n + 1)', '(v_n + 0)'],
      ['(v_n + 1)', '(v_n / 0)'],
      ['(v_n + 1)', '(v_n + 9007199254740991)'],
      [';', '; SELECT 1;'],
    ]) {
      assert.ok(sql.includes(before), before);
      assert.throws(
        () => translator.toMeta(sql.replace(before, after), 'sql'),
        undefined,
        after
      );
    }
    assert.equal(
      check(gap.source, sql.replace('1000', '995')).equivalent,
      false
    );
  });
});
