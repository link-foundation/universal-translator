import { translationOnly } from './translation-only.js';
import { describe, it } from 'test-anywhere';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import assert from 'node:assert/strict';
import { observePortableOutput } from '../../experiments/issue-57-session/observe-portable-output.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';
import { planIntegerFlow } from '../src/meta/sqlite-flow.js';
import pairs from '../../examples/rosetta/22236.json' with { type: 'json' };
import callbacks from '../../examples/rosetta/10163.json' with { type: 'json' };
import postTest from '../../examples/rosetta/1175.json' with { type: 'json' };
import squares from '../../examples/rosetta/14023.json' with { type: 'json' };
import divisors from '../../examples/rosetta/13317.json' with { type: 'json' };
import gap from '../../examples/rosetta/14003.json' with { type: 'json' };

function assertPortableOutput(meta, expected) {
  if (!translationOnly) {
    assert.equal(observePortableOutput(meta), expected);
  }
}
const translator = createTranslator();
const check = (source, translation) =>
  checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
    translation,
  });
describe('SQLite integer control flow', () => {
  it('preserves callback argument order for static array reads', () => {
    const result = check(pairs.source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const sql = result.translation;
    assert.ok(sql.includes('(11 - 3)') && sql.includes('(3 - 11)'));
    assertPortableOutput(translator.toMeta(sql, 'sql'), pairs.runs[0].stdout);
    const swapped = sql.replace('(3 - 11)', '(11 - 3)');
    assert.equal(check(pairs.source, swapped).equivalent, false);
    assert.throws(() => check(pairs.source.replace('inputs[1]', 'inputs[2]')));
  });
  it('specializes named callbacks inside independent counted loops', () => {
    const result = check(callbacks.source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /WITH RECURSIVE/u);
    assertPortableOutput(
      translator.toMeta(result.translation, 'sql'),
      callbacks.runs[0].stdout
    );
    const changed = callbacks.source.replace('pong, 0', 'pong, 2');
    assert.equal(check(changed, result.translation).equivalent, false);
  });
  it('resumes at the innermost test or counted increment and validates exits', () => {
    const source = `for (let outer = 0; outer < 3; outer++) {
  if (outer === 1) { continue; }
  let n = 0;
  while (true) {
    n++;
    if (n === 1) { continue; }
    if (n === 3) { break; }
    console.log(outer + n);
  }
}`;
    const result = check(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const sql = result.translation;
    const js = translator.translate(sql, 'sql', 'javascript');
    assert.match(js, /continue;/u);
    assert.match(js, /break;/u);
    const jump = 'ut_tick + 1, 1, NULL, (v_outer + 1)';
    assert.ok(sql.includes(jump));
    const changed = sql.replace(jump, 'ut_tick + 1, 1, NULL, (v_outer + 2)');
    assert.throws(() => translator.translate(changed, 'sql', 'javascript'));
    assert.throws(() =>
      check('let n = 0; while (true) { continue; } console.log(n);')
    );
  });
});
describe('SQLite integer control flow bounds', () => {
  it('round trips 128 integer steps but rejects a 129th step', () => {
    const source = `let x = 1;\n${'x = x + 1;\n'.repeat(126)}console.log(x);`;
    const result = check(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /FROM ut_run WHERE ut_pc = 127/u);
    assert.throws(() => check(`${source}\nconsole.log(x);`));
  });
  it('bounds wide SQLite plans by total state cells', () => {
    for (const width of [32, 62]) {
      const source = `${Array.from(
        { length: width },
        (_, i) => `let x${i} = ${i};`
      ).join('\n')}\nwhile (x0 < x31) { x0++; }\nconsole.log(x0);`;
      const result = check(source);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      assert.match(result.translation, /WITH RECURSIVE ut_run/u);
      // 62 columns by 66 transitions fits. 63 by 67 exceeds 4096.
      if (width === 62) {
        assert.throws(() => check(`let extra = 1;\n${source}`));
      }
    }
  });
  it('can report the transition bound without enabling tracing by default', () => {
    const program = translator.toMeta(
      'let i = 0;\nwhile (i < 200001) { console.log(i); i++; }',
      'javascript'
    );
    const reasons = [];
    assert.equal(
      planIntegerFlow(program, {
        onRejection: (error) => reasons.push(error.message),
      }),
      undefined
    );
    assert.equal(reasons.length, 1);
    assert.match(reasons[0], /exceeds 600000 transitions at statement \d+/u);
  });
  it('accounts for decimal storage when cells change size', () => {
    const source = `const cells = new Array(1024).fill(0);
let i = 0;
while (i < 9000) {
  cells[i % 1024] = i % 2;
  i++;
}
console.log(cells[1]);`;
    const compile = (input) => translator.translate(input, 'javascript', 'sql');
    assert.match(compile(source), /WITH RECURSIVE ut_run/u);
    assert.throws(
      () => compile(source.replace('i % 2;', '9007199254740991;')),
      /non-query-program/u
    );
  });
  it('checks tiny vectors through the final transition of long loops', () => {
    const source = `const cells = [1, 2];
let i = 0;
while (i < 40001) {
  cells[i % 2] = i;
  i++;
}
console.log(cells[0]);`;
    const compile = (code) => translator.translate(code, 'javascript', 'sql');
    assert.match(compile(source), /WITH RECURSIVE ut_run/u);
    assert.throws(
      () => compile(source.replace('i % 2', 'Math.trunc(i / 20000)')),
      /non-query-program/u
    );
  });
  it('checks long straight-line arithmetic inside bounded loops', () => {
    const source = `let n = 0;
let sum = 0;
while (n < 160000) {
  n++;
  sum += n;
}
console.log(sum);`;
    const program = translator.toMeta(source, 'javascript');
    const reasons = [];
    const plan = planIntegerFlow(program, {
      onRejection: (error) => reasons.push(error.message),
    });
    assert.deepEqual(reasons, []);
    assert.ok(plan);
    assert.throws(() =>
      check(source.replace('sum += n;', 'sum += Math.trunc(1 / (159999 - n));'))
    );
  });
  it('caps recursive rows even for assignment-heavy loops', () => {
    const source = `let n = 0;
while (n < 2000000) {
${'  n++;\n'.repeat(10)}}
console.log(n);`;
    const program = translator.toMeta(source, 'javascript');
    const reasons = [];
    assert.equal(
      planIntegerFlow(program, {
        onRejection: (error) => reasons.push(error.message),
      }),
      undefined
    );
    assert.match(reasons[0], /exceeds 2400000 rows at statement/u);
  });
  for (const { source, revision } of [squares, divisors, gap]) {
    it(`round trips the ordered recurrence at revision ${revision}`, () => {
      const result = check(source);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      assert.match(result.translation, /WITH RECURSIVE ut_run/u);
    });
  }
});
describe('SQLite integer control flow recovery', () => {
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
  it('retests a changing bound and preserves stable ranges in nested loops', () => {
    const source = `for (let n = 1; n <= 3; n++) {
  let limit = n % 3;
  for (let k = 0; k < limit + 1; k++) {
    console.log(k);
  }
}`;
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const js = translator.translate(report.translation, 'sql', 'javascript');
    assertPortableOutput(
      translator.toMeta(js, 'javascript'),
      '0\n1\n0\n1\n2\n0\n'
    );
    const moving = source.replace(
      'console.log(k);',
      'if (k > 0) { limit--; } console.log(k);'
    );
    const dynamic = check(moving);
    assert.ok(dynamic.equivalent, JSON.stringify(dynamic.differences));
    const restored = translator.translate(
      dynamic.translation,
      'sql',
      'javascript'
    );
    assertPortableOutput(
      translator.toMeta(restored, 'javascript'),
      '0\n1\n0\n1\n0\n'
    );
    // An increasing bound prevents the loop from terminating.
    assert.throws(() => check(moving.replace('limit--', 'limit++')));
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
    assertPortableOutput(
      translator.toMeta(js, 'javascript'),
      '2\n3\n2\n5\n2\n'
    );
  });
  it('inlines nested loops with terminal and early returns', () => {
    const source = `function powers(n) {
  let total = 0;
  let divisor = 2;
  while (divisor <= n) {
    while (n % divisor === 0) {
      n = Math.trunc(n / divisor);
      total++;
    }
    divisor++;
  }
  return total;
}
for (let base = 2; base < 10; base++) {
  console.log(powers(base));
}`;
    const result = check(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const js = translator.translate(result.translation, 'sql', 'javascript');
    assertPortableOutput(
      translator.toMeta(js, 'javascript'),
      '1\n1\n2\n1\n2\n1\n3\n2\n'
    );
    const early = check(source.replace('total++;', 'return total;'));
    assert.ok(early.equivalent, JSON.stringify(early.differences));
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), early.translation, 'sql', [
        { stdout: '0\n'.repeat(8) },
      ]);
    }
    assert.throws(() => check(source.replace('total++;', 'return base;')));
  });
  it('keeps calls inside their enclosing loop and guard', () => {
    const source = `function divide(n) { return Math.trunc(12 / n); }
for (let outer = 1; outer <= 2; outer++) {
  for (let inner = 0; inner < 3; inner++) {
    if (inner > 0) { console.log(divide(outer * inner)); }
  }
}`;
    const result = check(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const js = translator.translate(result.translation, 'sql', 'javascript');
    assertPortableOutput(translator.toMeta(js, 'javascript'), '12\n6\n6\n3\n');
    assert.throws(() => check(source.replace('inner > 0', 'inner >= 0')));
    const guarded = source.replace('divide(outer * inner)', 'inner');
    assert.throws(() =>
      check(guarded.replace('inner > 0', 'inner > 0 && divide(outer) === 6'))
    );
    assert.ok(
      check(guarded.replace('inner > 0', 'divide(outer) === 6 && inner > 0'))
        .equivalent
    );
  });
  it('keeps the results of two calls to the same helper separate', () => {
    const source = helper.replace('first(base)', 'first(base) + first(base)');
    for (const [input, stdout] of [
      [source, '4\n6\n4\n10\n4\n'],
      [source.replace('+ first(base)', '+ first(base + 1)'), '5\n5\n7\n7\n9\n'],
    ]) {
      const result = check(input);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), result.translation, 'sql', [
          { stdout },
        ]);
      }
    }
  });
  it('declines capture, side effects and recursion', () => {
    for (const source of [
      helper.replace('let x = 2;', 'let x = base;'),
      helper.replace('return x;', 'console.log(x); return x;'),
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
    assertPortableOutput(translator.toMeta(js, 'javascript'), '29\n0\n10\n');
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

describe('SQLite factor searches', () => {
  const cases = [
    [
      `for (let n = 1; n < 4; n++) {
  for (let d = 1; d <= n; d++) {
    if (n % d === 0) { console.log(d); }
  }
}`,
      '1\n1\n2\n1\n3\n',
    ],
    [
      `let n = 1;
let sum = 0;
while (n < 5) { sum += n; n++; }
while (sum > 8) { console.log(sum); sum--; }`,
      '10\n9\n',
    ],
    [
      `function count(n) {
  let total = 0;
  let divisor = 2;
  while (n > 1) {
    if (n % divisor === 0) {
      n = Math.trunc(n / divisor);
      divisor--;
      total++;
    }
    divisor++;
  }
  return total;
}
for (let i = 2; i < 6; i++) { console.log(count(i)); }`,
      '1\n1\n2\n1\n',
    ],
    [
      `function multiples(n) {
  let sum = 0;
  while (n > 0) {
    if (n % 3 === 0 || n % 5 === 0) { sum += n; }
    n--;
  }
  return sum;
}
console.log(multiples(15));`,
      '60\n',
    ],
    [
      `function test(n) {
      if (n === 0 || (n > 0 && 5 % n === 0)) { return 1; }
      return 0;
    }
    console.log(test(0));
    console.log(test(2));`,
      '1\n0\n',
    ],
  ];
  for (const [source, expected] of cases) {
    it(`preserves values in ${source.split('\n')[0]}`, () => {
      const result = check(source);
      assert.ok(result.equivalent, JSON.stringify(result.differences));
      const js = translator.translate(result.translation, 'sql', 'javascript');
      assertPortableOutput(translator.toMeta(js, 'javascript'), expected);
    });
  }
  it('rejects counter writes, unsafe arithmetic in later loops and effects in a helper', () => {
    for (const source of [
      cases[0][0].replace('console.log(d);', 'n++; console.log(d);'),
      cases[1][0].replace('sum--;', 'sum = Math.trunc(sum / 0);'),
      cases[2][0].replace('total++;', 'console.log(total); total++;'),
      cases[3][0].replace('n % 5', 'n % 0'),
      cases[4][0].replace('n === 0 || (n > 0', 'n !== 0 || (n === 0'),
    ]) {
      assert.throws(() => check(source));
    }
  });
});

describe('ordered SQLite text repetition', () => {
  const source = `function copy(token, amount) {
    let output = '';
    for (let i = 0; i < amount; i++) {
      output += token;
    }
    return output;
  }
  console.log(copy("🍎's", 2));
  console.log(copy("ok", 0));
  console.log(copy("🍎's", 1));`;
  it('reconstructs the append loop, including duplicate inputs and empty results', () => {
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const sql = report.translation;
    assert.match(sql, /ut_line \|\| ut_text/u);
    assert.match(sql, /🍎''s/u);
    assert.equal(check(source, sql.replace('ok', 'xy')).equivalent, false);
    for (const changed of [
      sql.replace('ut_line || ut_text', 'ut_line || ut_line'),
      sql.replace('ut_left - 1', 'ut_left + 1'),
      sql.replace("1, 'ok'", "0, 'ok'"),
      sql.replace('ut_left = 0', 'ut_left = 1'),
      sql.replace('ORDER BY ut_key', 'ORDER BY ut_line'),
      sql.replace("2, ''", "50000, ''"),
      `${sql}SELECT 1;`,
    ]) {
      assert.notEqual(changed, sql);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
  });
  it('refuses side effects, unsafe counts and non-repetition', () => {
    for (const changed of [
      source.replace('output += token;', 'output += output;'),
      source.replace(
        'output += token;',
        'console.log(token); output += token;'
      ),
      source.replace('i < amount', 'i <= amount'),
      source.replace('ok", 0', 'ok", 1000000000'),
      source.replace('ok", 0', 'ok", 4096'),
      source.replace('ok", 0', 'ok", 1.5'),
    ]) {
      assert.throws(() => check(changed));
    }
  });
});

describe('SQLite line-consuming scalar queries', () => {
  for (const page of [469, 1541]) {
    it(`recovers the reference and the independent SQLite input algorithm for ${page}`, async () => {
      const { source, sources } = await import(
        `../../examples/rosetta/${page}.json`,
        { with: { type: 'json' } }
      ).then((m) => m.default);
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      assert.match(report.translation, /ut_read_line\(\)/u);
      const back = checkEquivalence(translator, {
        source: sources.sql,
        from: 'sql',
        to: 'javascript',
      });
      assert.ok(back.equivalent, JSON.stringify(back.differences));
      assert.notEqual(sources.sql, report.translation);
    });
  }
  it('refuses different helpers at two call sites and changes to the loop or stream protocol', async () => {
    const { sources } = (
      await import('../../examples/rosetta/469.json', {
        with: { type: 'json' },
      })
    ).default;
    const sql = sources.sql;
    for (const changed of [
      sql.replace('10 * i_value', '11 * i_value'),
      sql.replace('ut_read_line()', "'1'"),
      sql.replace('ut_emit(', 'length('),
      sql.replace('i_digit + 1', 'i_digit + 2'),
      sql.replace('ut_pc = 0', 'ut_pc = 1'),
      sql.replace('WHERE ut_row IS NOT NULL', 'WHERE ut_row IS NULL'),
      sql.replace('ut_compare(', 'ut_emit('),
      sql.replace('CASE WHEN', 'CASE WHEN ut_read_line() OR'),
      sql.replace('i_digit < 10', 'i_digit < 9007199254740992'),
      `SELECT 1;\n${sql}`,
    ]) {
      assert.notEqual(changed, sql);
      assert.throws(() => translator.toMeta(changed, 'sql'));
    }
  });
  for (const page of [4486, 6116, 6175, 9809, 12055, 12312, 13411]) {
    it(`round trips guarded input scans for ${page}`, async () => {
      const { source, runs } = (
        await import(`../../examples/rosetta/${page}.json`, {
          with: { type: 'json' },
        })
      ).default;
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      assert.match(report.translation, /ut_read_line\(\)/u);
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), report.translation, 'sql', runs);
      }
    });
  }
  for (const page of [13289, 13291, 13296, 13394, 13399, 13412]) {
    it(`tests the current input line without consuming a second one for ${page}`, async () => {
      const { source, runs } = (
        await import(`../../examples/rosetta/${page}.json`, {
          with: { type: 'json' },
        })
      ).default;
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      const seed = 'ut_stream.t_entry';
      assert.ok(report.translation.includes(seed));
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), report.translation, 'sql', runs);
      }
      for (const changed of [
        'ut_stream.i_entry',
        'ut_stream.t_unknown',
        'ut_read_line()',
      ]) {
        assert.throws(() =>
          translator.toMeta(report.translation.replace(seed, changed), 'sql')
        );
      }
      assert.throws(() =>
        translator.toMeta(
          report.translation
            .replace('ut_read_line()', "''")
            .replace('ut_read_line()', "''"),
          'sql'
        )
      );
    });
  }
});

describe('SQLite interactive queries', () => {
  it('keeps midpoint and exit updates in the safe integer range', async () => {
    const { source } = (
      await import('../../examples/rosetta/6116.json', {
        with: { type: 'json' },
      })
    ).default;
    const changed = source.replace('last = 100;', 'last = 9007199254740991;');
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  });
  it('checks the exit on EOF and rejects later writes that undo it', async () => {
    const { source } = (
      await import('../../examples/rosetta/12055.json', {
        with: { type: 'json' },
      })
    ).default;
    const sql = check(source).translation;
    assert.match(sql, /ut_join\(/u);
    assert.throws(() =>
      translator.toMeta(
        sql.replace("ut_compare(t_choice, '')", "ut_compare(t_choice, 'x')"),
        'sql'
      )
    );
    for (const changed of [
      source.replace('active = 0;', 'active = 1;'),
      source.replace('active = 0;', 'active = 0; active = 1;'),
      source.replace('choice === ""', 'choice === "stop"'),
    ]) {
      assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
    }
  });
  it('keeps signed division modes and embedded zeros in stream outputs', () => {
    const source = [
      "import { readLine } from './common-library.mjs';",
      'const line = readLine();',
      'const n = 0 - 7;',
      'const a = Math.floor(n / 2);',
      'const b = Math.trunc(n / 2);',
      'console.log(`${line}.${a}:${b}`);',
    ].join('\n');
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const sql = report.translation;
    assert.match(sql, /ut_floor_divide\(i_n, 2\)/u);
    assert.match(sql, /ut_integer_divide\(i_n, 2\)/u);
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), sql, 'sql', [
        { input: 'a\0b\n', stdout: 'a\0b.-4:-3\n' },
      ]);
    }
    assert.throws(() =>
      translator.toMeta(sql.replace('i_n, 2', 'i_n, 0'), 'sql')
    );
  });
  it('stops on an empty input line and slices by Unicode scalar value', async () => {
    const { source } = (
      await import('../../examples/rosetta/13399.json', {
        with: { type: 'json' },
      })
    ).default;
    const sql = check(source).translation;
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), sql, 'sql', [
        {
          input: 'abcabc\nabcabz\n😊ab😊ab\n\nxyzxyz\n',
          stdout: 'abcabc\n😊ab😊ab\n',
        },
      ]);
    }
  });
  it('correlates a nested query so SQLite reads a fresh line per iteration', () => {
    const source = `import { readLine } from "./common-library.mjs";
function echo(line) { return line; }
for (let i=0;i<2;i++) { console.log(echo(readLine())); }`;
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const seed = 'CASE WHEN ut_stream.ut_pc >= 0 THEN ut_read_line() END';
    assert.ok(report.translation.includes(seed));
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), report.translation, 'sql', [
        { input: 'first\nsecond\n', stdout: 'first\nsecond\n' },
      ]);
    }
    for (const changed of ['ut_read_line()', seed.replace('>= 0', '>= 1')]) {
      assert.throws(() =>
        translator.toMeta(report.translation.replace(seed, changed), 'sql')
      );
    }
  });
});

it('round trips straight line arithmetic through SQLite', () => {
  const source = `let x = Math.trunc((0 - 19 - 3) / (2 + 3 * 3));
let y = 0 - 1 - 3 * x;
console.log(x);
console.log(y);`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const recovered = translator.translate(
    report.translation,
    'sql',
    'javascript'
  );
  assertPortableOutput(translator.toMeta(recovered, 'javascript'), '-2\n5\n');
  assert.throws(() => check(source.replace('2 + 3 * 3', '0')));
});

it('round trips composed integer calls through SQLite', () => {
  const source = `function half(x) { return Math.trunc(x / 2); }
function twice(x) { return x + x; }
function odd(n) {
  let left = half(n);
  return n - twice(left);
}
for (let i = 0; i < 4; i++) {
  console.log(odd(i));
}`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const recovered = translator.translate(
    report.translation,
    'sql',
    'javascript'
  );
  assertPortableOutput(
    translator.toMeta(recovered, 'javascript'),
    '0\n1\n0\n1\n'
  );
  for (const expression of ['x + n', 'twice(x)', 'half(x)']) {
    assert.throws(() => check(source.replace('x + x', expression)));
  }
  assert.throws(() => check(source.replace('twice(left)', 'twice(left + 1)')));
});

it('scopes a counted loop inside a SQLite integer helper', () => {
  const source = `function series(n) {
  let total = 0;
  for (let k = 1; k <= n; k++) {
    total += k;
  }
  return total;
}
for (let i = 0; i < 5; i++) {
  console.log(series(i));
}`;
  const result = check(source);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const recovered = translator.translate(
    result.translation,
    'sql',
    'javascript'
  );
  assertPortableOutput(
    translator.toMeta(recovered, 'javascript'),
    '0\n1\n3\n6\n10\n'
  );
  const early = check(source.replace('total += k;', 'return k;'));
  assert.ok(early.equivalent, JSON.stringify(early.differences));
  const back = translator.translate(early.translation, 'sql', 'javascript');
  assertPortableOutput(
    translator.toMeta(back, 'javascript'),
    '0\n1\n1\n1\n1\n'
  );
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), early.translation, 'sql', [
      { stdout: '0\n1\n1\n1\n1\n' },
    ]);
  }
  assert.throws(() =>
    check(source.replace('total += k;', 'while (k < n) { return k; }'))
  );
  assert.throws(() => check(source.replace('return total;', 'return k;')));
});

it('reuses SQLite columns for separate lexical lifetimes', () => {
  for (const [source, expected] of [
    [
      `let n = 0;
while (n < 2) {
  let slot = n + 4;
  console.log(slot);
  n++;
}
if (n === 2) {
  let slot = n + 6;
  console.log(slot);
}`,
      '4\n5\n8\n',
    ],
    [
      `let total = 0;
for (let i = 0; i < 2; i++) {
  let value = i + 1;
  total += value;
}
for (let i = 0; i < 3; i++) {
  let value = i + 2;
  total += value;
}
console.log(total);`,
      '12\n',
    ],
  ]) {
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const recovered = translator.toMeta(report.translation, 'sql');
    assertPortableOutput(recovered, expected);
  }
  const outside =
    'let n = 0;\nif (n === 0) { let slot = 4; }\nconsole.log(slot);';
  assert.throws(() => check(outside));
});

it('copies a mutated integer argument for a single top-level SQLite call', () => {
  const source = `function previousTriangle(n) {
  n -= 1;
  let next = n + 1;
  n = Math.trunc(n * next / 2);
  return n;
}
let bound = 10;
console.log(previousTriangle(bound));
console.log(bound);`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const recovered = translator.translate(
    report.translation,
    'sql',
    'javascript'
  );
  assertPortableOutput(translator.toMeta(recovered, 'javascript'), '45\n10\n');
  assert.throws(() =>
    check(source.replace('let next = n + 1;', 'const next = n; next += 1;'))
  );
});

it('keeps literal text separate from the SQLite output format in loops', () => {
  const source = `let n = 0;
console.log("start");
while (n < 3) {
  n += 1;
  console.log(\`it's 100%: \${n} / \${n * n}\`);
}`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  assert.match(sql, /printf\('%s%s%s%s', 'it''s 100%: '/u);
  assert.throws(() => check(source, sql.replace('%s%s', '%d%s')));
  assert.throws(() => check(source, sql.replace('%s%s', '%s')));
  assert.throws(() =>
    check(source.replace('n * n', 'Math.trunc(n / (n - 2))'))
  );
  assert.throws(() => check(source.replace('start', 'bad\\u0000text')));
});

it('recovers jumps over alternate branches inside a SQLite loop', () => {
  const source = `let n = 0;
let total = 0;
while (n < 4) {
  if (n < 2) {
    total += n;
  } else if (n > 2) {
    total += 5;
  } else {
    total += 6;
  }
  n += 1;
}
console.log(total);`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  assertPortableOutput(translator.toMeta(sql, 'sql'), '12\n');
  assert.match(sql, /ut_tick \+ 1, 10, NULL/u);
  // The actual loop exit is valid SQL for a different program.
  const exit = sql.replace('1, 10, NULL', '1, 12, NULL');
  assert.match(translator.translate(exit, 'sql', 'javascript'), /break;/u);
  assert.equal(check(source, exit).equivalent, false);
  for (const jump of [5, 6, 13, 96]) {
    assert.throws(() =>
      check(source, sql.replace('1, 10, NULL', `1, ${jump}, NULL`))
    );
  }
  assert.throws(() =>
    check(source.replace('total += 6;', 'total = Math.trunc(1 / (n - 2));'))
  );
});

it('isolates SQLite helper parameters, locals and counters from their caller', () => {
  const source = `function series(n, base) {
  let total = base;
  for (let i = 0; i < n; i++) {
    total += i;
  }
  return total;
}
let total = 100;
let n = 3;
let utbinding0 = 5;
for (let i = 1; i < 4; i++) {
  console.log(series(i, n) + total + utbinding0);
}`;
  const result = check(source);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const recovered = translator.translate(
    result.translation,
    'sql',
    'javascript'
  );
  assertPortableOutput(
    translator.toMeta(recovered, 'javascript'),
    '108\n109\n111\n'
  );
  assert.throws(() =>
    check(source.replace('total = base;', 'total = utbinding0;'))
  );
});

it('preserves ordered output from a direct SQLite helper initializer or assignment', () => {
  const source = `function emit(value) {
  console.log(value);
  let i = value;
  while (i > 0) {
    console.log(i * 2);
    i--;
  }
  return value + 10;
}
for (let value = 0; value < 3; value++) {
  const size = emit(value);
  console.log(size);
}`;
  for (const input of [
    source,
    source.replace(
      'const size = emit(value)',
      'let size = value; size = emit(size)'
    ),
  ]) {
    const result = check(input);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const decoded = translator.translate(
      result.translation,
      'sql',
      'javascript'
    );
    const stdout = '0\n10\n1\n2\n11\n2\n4\n2\n12\n';
    assertPortableOutput(translator.toMeta(decoded, 'javascript'), stdout);
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), result.translation, 'sql', [
        { stdout },
      ]);
    }
    for (const expression of ['1 + $1', 'value > 0 && $1 > 0']) {
      const nested = input.replace(/= (emit\(\w+\))/u, `= ${expression}`);
      assert.throws(() => check(nested));
    }
  }
});

it('uses the current input for each invocation of a private SQLite accumulator', async () => {
  const { source, runs } = (
    await import('../../examples/rosetta/2312.json', { with: { type: 'json' } })
  ).default;
  const result = check(source);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), result.translation, 'sql', runs);
  }
  for (const update of [
    'local += saved;',
    'local = 1;',
    'console.log(local);',
  ]) {
    assert.throws(() => check(source.replace('local += 1;', update)));
  }
});

it('specializes several pure SQLite arithmetic helpers at their original call sites', () => {
  const source = `function add(a,b){return a+b;}
function diff(a,b){return a-b;}
for(let i=0;i<2;i++){console.log(add(i,3));console.log(diff(i,0-i));}`;
  const result = check(source);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  for (const invalid of [
    source.replace('return a+b;', 'console.log(a);return a+b;'),
    source.replace('return a+b;', 'return a+x;'),
    source.replace('add(i,3)', 'add(i, Math.trunc(1 / i))'),
    source.replace('return a+b;', 'return add(a,b);'),
  ]) {
    assert.throws(() => check(invalid));
  }
});

it('executes a closed conditional without a dummy variable or trailing comma', () => {
  for (const op of ['<', '>']) {
    const source = `if (1 ${op} 2) { console.log("yes"); } else { console.log("no"); }`;
    const result = check(source);
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    assert.match(result.translation, /ut_run\(ut_tick, ut_pc, ut_row\) AS/u);
    assert.doesNotMatch(result.translation, /,\s+FROM ut_run/u);
  }
});

it('maps SQL initializers and repeated operands without selecting state copies', () => {
  const source = 'const alpha = 17;\nconsole.log(alpha - alpha);\n';
  const translate = (text, from, to) =>
    translator.translatePartial(text, from, to, { layout: 'target' });
  const sql = translate(source, 'javascript', 'sql');
  const back = translate(sql.text, 'sql', 'javascript');
  assert.equal(back.text, source);
  const range = (start, length) => ({ start, end: start + length });
  const value = sql.text.indexOf('v_alpha - v_alpha');
  assert.ok(value >= 0);
  for (const [left, right] of [
    [range(source.indexOf('17'), 2), range(sql.text.indexOf('17'), 2)],
    [range(source.indexOf('alpha -'), 5), range(value, 7)],
    [range(source.lastIndexOf('alpha'), 5), range(value + 10, 7)],
  ]) {
    const exact = (span) => span.start === left.start && span.end === left.end;
    assert.deepEqual(
      sql.regionMap.filter((p) => exact(p.source)),
      [{ source: left, target: right }]
    );
    assert.deepEqual(
      back.regionMap.filter((p) => exact(p.target)),
      [{ source: right, target: left }]
    );
  }
});

it('keeps repeated pure calls on distinct SQL transitions', () => {
  const source = `function delta(a, b) { return a - b; }
const alpha = 17;
const beta = 23;
console.log(delta(beta, alpha));
console.log(delta(alpha, beta));
console.log(delta(beta, alpha));
console.log(delta(alpha, alpha));
`;
  const sql = translator.translatePartial(source, 'javascript', 'sql', {
    layout: 'target',
  });
  assert.ok(sql.complete);
  assert.ok(check(source, sql.text).equivalent);
  const names = [...source.matchAll(/alpha|beta/gu)].slice(2);
  const columns = [...sql.text.matchAll(/\((v_\w+) - (v_\w+)\)/gu)].flatMap(
    (match) => {
      const start = match.index + 1;
      return [start, start + match[1].length + 3];
    }
  );
  assert.equal(columns.length, names.length);
  names.forEach(({ 0: name, index }, i) => {
    const start = columns[i];
    const end = start + name.length + 2;
    assert.equal(sql.text.slice(start, end), `v_${name}`);
    assert.deepEqual(
      sql.regionMap
        .filter(
          (p) =>
            p.source.start === index && p.source.end === index + name.length
        )
        .map((p) => p.target),
      [{ start, end }]
    );
  });
  for (const invalid of [
    source.replace('a - b', 'a - alpha'),
    source.replace('a - b', 'a'),
    source.replace(
      'delta(beta, alpha)',
      'delta(beta, delta(beta, readByte()))'
    ),
    source.replace('delta(beta, alpha)', 'delta(beta, Math.trunc(1 / alpha))'),
    source + 'console.log(delta(beta, alpha));\n'.repeat(61),
  ]) {
    assert.throws(() => check(invalid));
  }
});

it('bounds nested helper expansion and preserves each argument site in SQLite', () => {
  const source = `function delta(a, b) { return a - b; }
const alpha = 17;
const beta = 23;
console.log(delta(beta, delta(beta, alpha)));
`;
  const sql = translator.translatePartial(source, 'javascript', 'sql', {
    layout: 'target',
  });
  assert.ok(sql.complete);
  assert.ok(check(source, sql.text).equivalent);
  const expr = '(v_beta - (v_beta - v_alpha))';
  assert.ok(sql.text.includes(expr));
  const start = sql.text.indexOf(expr);
  const targets = [...expr.matchAll(/v_\w+/gu)].map((m) => start + m.index);
  const inputs = [...source.matchAll(/beta|alpha/gu)].slice(2);
  for (const [i, input] of inputs.entries()) {
    assert.deepEqual(
      sql.regionMap
        .filter(
          (p) =>
            p.source.start === input.index &&
            p.source.end === input.index + input[0].length
        )
        .map((p) => p.target.start),
      [targets[i]]
    );
  }
  const compound = source.replace(
    'delta(beta, alpha)',
    '2 * delta(beta + 1, alpha)'
  );
  assert.ok(check(compound).equivalent);
  const doubled = (count) =>
    `function twice(n) { return n + n; }\nconst x = 1;\nconsole.log(${'twice('.repeat(count)}x${')'.repeat(count)});\n`;
  assert.ok(check(doubled(5)).equivalent);
  assert.throws(() => check(doubled(6)));
});

it('bounds text accumulators independently from integer columns', () => {
  const source =
    'let word = "it\'s 100%";\nfor (let n = 1; n < 4; n++) { word = `${word} ${n}`; }\nconsole.log(word);';
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  assert.match(sql, /printf\('%s%s%s', v_word, ' ', v_n\)/u);
  for (const changed of [
    sql.replace('%s%s%s', '%d%s%s'),
    sql.replace("'it''s 100%'", '0'),
    sql.replace('v_n < 4', 'v_word < 4'),
  ]) {
    assert.notEqual(changed, sql);
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
  assert.throws(() =>
    check(source.replace('n < 4', 'n < 32').replace(' ${n}', '${word}'))
  );
});

it('round trips literal text arrays, indexed output and interpolation', () => {
  const source = `const words = ["it's", "100%", "😀", ""];
for (let i = 0; i < words.length; i++) {
  console.log(words[i]);
  console.log(\`[\${words[i]}]\`);
}`;
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  assert.match(sql, /json_array\('it''s', '100%', '😀', ''\)/u);
  const back = translator.translate(sql, 'sql', 'javascript');
  const runs = [{ stdout: "it's\n[it's]\n100%\n[100%]\n😀\n[😀]\n\n[]\n" }];
  for (const [language, program] of [
    ['sql', sql],
    ['javascript', back],
  ]) {
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), program, language, runs);
    }
  }
  for (const changed of [
    sql.replace("'100%'", '100'),
    sql.replace(
      "printf('$[%d]', v_i)",
      "printf('$[%d]', json_extract(v_words, printf('$[%d]', v_i)))"
    ),
    sql.replace('v_i < json_array_length(v_words)', 'v_i < 5'),
    sql.replace(
      '(v_i + 1)',
      "(v_i + json_extract(v_words, printf('$[%d]', v_i)))"
    ),
  ]) {
    assert.notEqual(changed, sql);
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
});

it('copies text columns without coercing their values or losing snapshot semantics', () => {
  const source = `let left = "01";
let right = "0";
for (let n = 0; n < 2; n++) {
  const previous = left;
  const copy = previous;
  left += right;
  right = copy;
}
console.log(left);
console.log(right);`;
  const result = check(source);
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const sql = result.translation;
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout: '01001\n010\n' }]);
  }
  const changed = sql.replace("'0'", '0');
  assert.notEqual(changed, sql);
  assert.throws(() => translator.toMeta(changed, 'sql'));
});

describe('SQLite file scans', () => {
  for (const page of [7423, 7826]) {
    it(`reads a literal file and validates scan bounds for page ${page}`, async () => {
      const { source, runs } = (
        await import(`../../examples/rosetta/${page}.json`, {
          with: { type: 'json' },
        })
      ).default;
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      const sql = report.translation;
      assert.match(sql, /CAST\(readfile\('input\.txt'\) AS TEXT\)/u);
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), sql, 'sql', runs);
      }
      const edited = [
        sql.replace("readfile('input.txt')", 'readfile(t_input)'),
      ];
      const unsafe = [];
      if (page === 7423) {
        unsafe.push(
          source.replace('end++;', 'end--;'),
          source.replace('size = ut_scalar_length(text)', 'size = 99')
        );
        const quoted = check(source.replace('input.txt', "it's.txt"));
        assert.ok(quoted.equivalent);
        if (!translationOnly) {
          assertBehavior(fixtureObserver(), quoted.translation, 'sql', [
            {
              files: { "it's.txt": '1\n2\n3\n4\n5\n6\n😀\0x\n' },
              stdout: '😀\0x\n',
            },
          ]);
        }
      } else {
        unsafe.push(
          source.replace('k < 26', 'k < 27'),
          source.replace('counts[k]++', 'counts[26]++'),
          source.replace('fill(0)', 'fill(2)')
        );
        edited.push(
          sql.replace('i_k < 26', 'i_k < 27'),
          sql.replace('$[%d]', '$[%s]')
        );
      }
      for (const change of edited) {
        assert.notEqual(change, sql);
        assert.throws(() => translator.toMeta(change, 'sql'));
      }
      for (const change of unsafe) {
        assert.notEqual(change, source);
        assert.throws(() => translator.translate(change, 'javascript', 'sql'));
      }
    });
  }
});

describe('SQLite directory iteration', () => {
  it('round-trips directory enumeration with a private loop counter', async () => {
    const { source, runs } = (
      await import('../../examples/rosetta/10192.json', {
        with: { type: 'json' },
      })
    ).default;
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const sql = report.translation;
    assert.match(sql, /ut_list_directory\('\.'\)/u);
    assert.match(sql, /json_array_length\(v_names\)/u);
    const exposed = sql.replace('ut_emit(t_name)', 'ut_emit(i_uteach__name)');
    assert.notEqual(exposed, sql);
    assert.throws(() => translator.toMeta(exposed, 'sql'));
    const empty = check(
      source.replace('"."', '"empty"').replaceAll('names', 'entries')
    );
    assert.ok(empty.equivalent, JSON.stringify(empty.differences));
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), sql, 'sql', runs);
      assertBehavior(fixtureObserver(), empty.translation, 'sql', [
        { directories: ['empty'], stdout: '' },
      ]);
    }
  });
});

describe('SQLite path operations', () => {
  it('reads UTF-8 file records without dropping blank or unterminated lines', () => {
    const sql = "SELECT ut_read_file_lines('input.txt');";
    const cases = [
      ['', []],
      ['\n', ['']],
      ['one\r\n\r\n😀\n', ['one', '', '😀']],
      ['a\r\r\nlast\r', ['a\r', 'last\r']],
      ['x\0y\n"\\\t', ['x\0y', '"\\\t']],
    ];
    if (!translationOnly) {
      assertBehavior(
        fixtureObserver(),
        sql,
        'sql',
        cases.map(([input, lines]) => ({
          files: { 'input.txt': input },
          stdout: `${JSON.stringify(lines)}\n`,
        }))
      );
    }
  });
  it('bounds per-line calls by an unchanged count of the same file', () => {
    const source = `import { readFileLines } from './common-library.mjs';
function echo(line) { return line; }
const words = readFileLines("words.txt");
const size = words.length;
for (let i = 0; i < size; i++) {
  const word = words[i];
  console.log(echo(word));
}`;
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    const sql = report.translation;
    assert.match(sql, /ut_read_file_lines/u);
    assert.match(sql, /i_i < i_size/u);
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), sql, 'sql', [
        { files: { 'words.txt': '' }, stdout: '' },
        { files: { 'words.txt': 'é\r\n\nlast' }, stdout: 'é\n\nlast\n' },
      ]);
    }
    for (const change of [
      source
        .replace('const size', 'let size')
        .replace('for (', 'size = 9; for ('),
      source.replace(
        'const size = words',
        'const other = readFileLines("other"); const size = other'
      ),
    ]) {
      assert.throws(() => translator.translate(change, 'javascript', 'sql'));
    }
    assert.throws(() =>
      translator.toMeta(sql.replace('i_i < i_size', 'i_i < 10'), 'sql')
    );
  });
  for (const page of [1404, 9630]) {
    it(`round-trips and executes line arrays on page ${page}`, async () => {
      const { source, runs } = (
        await import(`../../examples/rosetta/${page}.json`, {
          with: { type: 'json' },
        })
      ).default;
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      const sql = report.translation;
      assert.match(sql, /ut_read_file_lines/u);
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), sql, 'sql', runs);
      }
      const access = "json_extract(v_lines, printf('$[%d]', i_i))";
      const edits = ['0', page === 1404 ? 'i_peak' : 'i_total'].map((index) =>
        sql.replace(access, access.replace('i_i', index))
      );
      if (page === 9630) {
        edits.push(
          sql.replace(
            'json_array_length(v_lines) > 0',
            'json_array_length(v_lines) >= 0'
          ),
          sql.replace('char(10)', 'char(11)'),
          sql.replace('char(44, 83, 85, 77, 10)', 'char(44, 83, 85, 77, 11)'),
          sql.replace('char(44,', 'char(55296,'),
          sql.replace('char(44,', `char(${'44, '.repeat(61)}`)
        );
      }
      for (const change of edits) {
        assert.notEqual(change, sql);
        assert.throws(() => translator.toMeta(change, 'sql'));
      }
    });
  }
  for (const page of [475, 476, 477, 478, 479, 8307]) {
    it(`round-trips and executes paths on page ${page}`, async () => {
      const { source, runs } = (
        await import(`../../examples/rosetta/${page}.json`, {
          with: { type: 'json' },
        })
      ).default;
      const report = check(source);
      assert.ok(report.equivalent, JSON.stringify(report.differences));
      const sql = report.translation;
      assert.match(sql, /coalesce\(:ut_arguments, '\[\]'\)/u);
      if (!translationOnly) {
        assertBehavior(fixtureObserver(), sql, 'sql', runs);
      }
      const edited = [
        sql.replace(':ut_arguments', ':other'),
        sql.replace("printf('$[%d]', 0)", "printf('$[%d]', 64)"),
      ];
      if (sql.includes('ut_write(')) {
        edited.push(sql.replace('ut_write(', 'ut_emit('));
      }
      for (const change of edited) {
        assert.notEqual(change, sql);
        assert.throws(() => translator.toMeta(change, 'sql'));
      }
    });
  }
  it('orders and quotes directory entries by UTF-8 bytes and preserves a NUL in file contents', () => {
    const source = `import { listDirectory, writeFile, fileSize } from './common-library.mjs';
writeFile("folder/😀", "");
writeFile("folder/", "");
writeFile('folder/a"b', "");
const names = listDirectory("folder");
console.log(names[0]);
console.log(names[1]);
console.log(names[2]);
writeFile("out", "\\0");
console.log(fileSize("out"));`;
    const report = check(source);
    assert.ok(report.equivalent, JSON.stringify(report.differences));
    assert.throws(() =>
      translator.toMeta(`${report.translation}\nSELECT 1;`, 'sql')
    );
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), report.translation, 'sql', [
        {
          directories: ['folder'],
          stdout: 'a"b\n\uE000\n😀\n1\n',
          written: { out: '\0' },
        },
      ]);
    }
  });
});

it('formats computed negative zero only inside integer interpolation', () => {
  const source =
    'let n = -1;\nwhile (n < 1) { console.log(`${Math.trunc(n / 2)}`); n++; }';
  const report = check(source);
  assert.ok(report.equivalent, JSON.stringify(report.differences));
  const sql = report.translation;
  const formatted = "printf('%s', (v_n / 2))";
  assert.ok(sql.includes(formatted));
  assertPortableOutput(translator.toMeta(sql, 'sql'), '0\n0\n');
  for (const changed of [
    sql.replace(formatted, '(v_n / 2)'),
    sql.replace('v_n / 2', 'v_n / 0'),
  ]) {
    assert.throws(() => translator.toMeta(changed, 'sql'));
  }
});
