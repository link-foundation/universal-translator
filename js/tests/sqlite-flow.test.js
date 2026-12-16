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

describe('ordered SQLite inputs', () => {
  const values =
    'const numbers = [7, -4, 7, 0]; for (const n of numbers) { console.log(n); }';
  const labels = `function label(n) {
  if (n % 400 === 0 || (n % 4 === 0 && n % 100 !== 0)) { return "leap"; }
  return "common";
}
console.log(label(2000));
console.log(label(1900));
console.log(label(2004));`;
  it('orders by position and retains repeated and signed integers', () => {
    const result = check(values);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const sql = result.translation;
    assert.equal(
      check(values, sql.replace('(0, 7)', '(0, 8)')).equivalent,
      false
    );
    for (const change of [
      sql.replace('ORDER BY ut_index', 'ORDER BY ut_value'),
      sql.replace('(2, 7)', '(0, 7)'),
      sql.replace('(0, 7)', '(0, 7.5)'),
      `${sql}SELECT 1;`,
    ]) {
      assert.throws(() => check(values, change));
    }
  });
  it('preserves a tested predicate and both text outcomes in the query', () => {
    const result = check(labels);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /CASE WHEN .*% 400/u);
    for (const [from, to] of [
      ['400', '200'],
      ['common', 'unknown'],
      ['1900', '1904'],
    ]) {
      assert.equal(
        check(labels, result.translation.replace(from, to)).equivalent,
        false
      );
    }
    for (const invalid of [
      labels.replace('n % 4 ', 'n % 0 '),
      labels.replace('return "leap"', 'console.log(n); return "leap"'),
      labels.replace('label(1900)', 'label(other)'),
      labels.replace('n % 400', 'other % 400'),
    ]) {
      assert.throws(() => check(invalid));
    }
  });
});

describe('SQLite local integer initializers', () => {
  const local = `function digits(n, base) {
    let remaining = n;
    let total = 0;
    while (remaining > 0) {
      total += remaining % base;
      remaining = Math.trunc(remaining / base);
    }
    return total;
  }
  console.log(digits(3854, 16));
  console.log(digits(0, 7));
  console.log(digits(1234, 10));`;
  it('initializes state from the arguments of each call in order', () => {
    const report = check(local);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const js = translator.translate(report.translation, 'sql', 'javascript');
    assert.equal(
      observePortableOutput(translator.toMeta(js, 'javascript')),
      '29\n0\n10\n'
    );
    const changed = check(
      local.replace('let total = 0;', 'let total = remaining;')
    );
    assert.equal(check(local, changed.translation).equivalent, false);
  });
  it('rejects forward references, self references, immutable writes and unbounded arithmetic', () => {
    for (const [before, after] of [
      ['remaining = n', 'remaining = total'],
      ['remaining = n', 'remaining = remaining'],
      ['let total', 'const total'],
      ['total = 0', 'total = Math.trunc(n / 0)'],
      ['total = 0', 'total = n * 9007199254740991'],
    ]) {
      assert.throws(() => check(local.replace(before, after)));
    }
  });
});
