import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { observePortableOutput } from '../../experiments/issue-57-session/observe-portable-output.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';
import postTest from '../../examples/rosetta/1175.json' with { type: 'json' };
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
  it('keeps post-tests, multiword bindings and boolean guard grouping', () => {
    const report = check(postTest.source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    assert.match(report.translation, / OR /u);
    const source = `let stepCount = 0;
while ((stepCount < 2 || stepCount > 5) && stepCount < 4) {
  stepCount++;
  console.log(stepCount);
}`;
    const grouped = check(source);
    assert.ok(grouped.equivalent, JSON.stringify(grouped.differences));
    assert.match(grouped.translation, /v_step_count/u);
    assert.equal(
      check(source, grouped.translation.replace(' OR ', ' AND ')).equivalent,
      false
    );
    assert.throws(() =>
      check(source.replace('stepCount > 5', 'stepCount % 0 > 5'))
    );
  });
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

describe('SQLite helper calls inside a search', () => {
  const helper = `function first(n) {
  let x = 2;
  while (x * x <= n) {
    if (n % x === 0) { return x; }
    x++;
  }
  return n;
}
for (let base = 2; base < 7; base++) {
  console.log(first(base));
}`;
  it('keeps early returns and resets locals for each invocation', () => {
    const report = check(helper);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const js = translator.translate(report.translation, 'sql', 'javascript');
    assert.equal(
      observePortableOutput(translator.toMeta(js, 'javascript')),
      '2\n3\n2\n5\n2\n'
    );
  });
  it('declines capture, side effects, repeated calls and recursion', () => {
    for (const source of [
      helper.replace('let x = 2;', 'let x = base;'),
      helper.replace('return x;', 'console.log(x); return x;'),
      helper.replace('first(base)', 'first(base) + first(base)'),
      helper.replace('return n;', 'return first(n);'),
    ]) {
      assert.throws(
        () => check(source),
        /non-query-program|Unknown|unknown|not declared|undefined/u
      );
    }
  });
});
