import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('keeps closed integer batches ordered and helper arguments guarded', () => {
  const source = `function count(n) {
  let r = 0;
  while (n > 0) { r += n; n--; }
  return r;
}
function add(n) {
  let r = 0;
  if (n > 0) {
    const k = count(Math.trunc(6 / n));
    r = k + n;
  }
  return r;
}
console.log(count(2));
console.log(count(3));
console.log(add(0));
console.log(add(2));`;
  const compile = (input) => translator.translate(input, 'javascript', 'sql');
  const sql = compile(source);
  assert.match(sql, /v_utbatch0xutarg0/u);
  assert.match(sql, /v_utbatch1xutarg0/u);
  const js = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), js, 'javascript', [
      { stdout: '3\n6\n0\n8\n' },
    ]);
  }
  for (const invalid of [
    source.replace('if (n > 0)', 'if (n >= 0)'),
    source.replace('r += n', 'r += k'),
    source.replace('6 / n', '6 / utresult'),
    source.replace('count(3)', 'count(3, 2)'),
  ]) {
    assert.throws(() => compile(invalid), /non-query-program/u);
  }
});

for (const id of [
  1018, 1090, 1141, 6441, 6636, 10666, 12040, 13299, 13556, 18063,
]) {
  it(`preserves ordered text results in SQLite for Rosetta ${id}`, () => {
    const { source } = JSON.parse(
      readFileSync(
        new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
        'utf8'
      )
    );
    const rust = translator.translate(source, 'javascript', 'rust');
    for (const [from, input] of [
      ['javascript', source],
      ['rust', rust],
    ]) {
      const checked = checkEquivalence(translator, {
        source: input,
        from,
        to: 'sql',
      });
      assert.ok(checked.equivalent);
      assert.match(checked.translation, /json_extract\(v_utarg0,/u);
      assert.match(checked.translation, /ORDER BY ut_tick/u);
    }
  });
}

it('preserves signed floor division and rejects a zero divisor or a changed argument', () => {
  const source =
    'function show(a,b) { const n = Math.floor(a / b); return `value=${n}`; } console.log(show(-7,3)); console.log(show(7,-3));';
  const check = (input, translation) =>
    checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'sql',
      translation,
    });
  const result = check(source);
  assert.ok(result.equivalent);
  assert.match(result.translation, /v_a % v_b/u);
  const changed = result.translation.replace(
    'json_array(-7, 7)',
    'json_array(-10, 7)'
  );
  assert.equal(check(source, changed).equivalent, false);
  assert.throws(() => check(source.replace('7,-3', '7,0')));
  const computed = source.replace('a / b', 'a / (b + 1)');
  const quotient = check(computed);
  assert.ok(quotient.equivalent);
  if (!translationOnly) {
    const js = translator.translate(quotient.translation, 'sql', 'javascript');
    assertBehavior(fixtureObserver(), js, 'javascript', [
      { stdout: 'value=-2\nvalue=-4\n' },
    ]);
  }
  assert.throws(() => check(computed.replace('7,-3', '7,-1')));
});

it('evaluates a predicate with early loop exits for each literal call', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/657.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.match(checked.translation, /json_extract\(v_utarg0,/u);
  }
  const changed = task.source.replace('prime(value)', 'prime(value + 1)');
  assert.throws(() =>
    translator.translate(changed, 'javascript', 'sql', { allOrNothing: true })
  );
});

it('checks every argument before deriving long consecutive inputs from the loop counter', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/14299.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /v_utcall/u);
    assert.doesNotMatch(result.translation, /v_utarg0/u);
  }
  const changed = task.source.replace('position(87)', 'position(86)');
  assert.throws(
    () => translator.translate(changed, 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('executes literal text calls and local rebinding as SQLite expressions', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/9741.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const check = (translation) =>
      checkEquivalence(translator, { from, source, to: 'sql', translation });
    const result = check();
    assert.ok(result.equivalent);
    assert.match(result.translation, /printf\('%s%s', 'Hello ', v_/u);
    const changed = result.translation.replace('Hello ', 'Goodbye ');
    assert.equal(check(changed).equivalent, false);
  }
});

it('takes the first matching text return and skips later lookups', () => {
  const source =
    'function label(i) { if (i < 0) return `negative=${i}`; if (i < 1) return `zero=${i}`; const names = ["one", "two"]; return `name=${names[i - 1]}`; } console.log(label(-1)); console.log(label(0)); console.log(label(2));';
  const check = (translation) =>
    checkEquivalence(translator, {
      source,
      from: 'javascript',
      to: 'sql',
      translation,
    });
  const result = check();
  assert.ok(result.equivalent);
  const changed = result.translation.replace('negative=', 'changed=');
  assert.equal(check(changed).equivalent, false);
});

it('checks array bounds when lowering an indexed floor dividend', () => {
  const source =
    'function show(i) { const values = [7, 17]; const n = Math.floor(values[i] / 3); return `n=${n}`; } console.log(show(0)); console.log(show(1));';
  const check = (input) =>
    checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'sql',
    });
  const result = check(source);
  assert.ok(result.equivalent);
  assert.match(result.translation, /json_extract\(v_values,/u);
  assert.throws(
    () => check(source.replace('show(1)', 'show(2)')),
    /non-query-program/u
  );
});

it('uses scalar columns and rejects reads past the end of a table row', () => {
  const { source } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/6636.json', import.meta.url),
      'utf8'
    )
  );
  const input = source.replace(/"[01]+"/gu, (word) =>
    word.replaceAll('1', '🟢')
  );
  const sql = translator.translate(input, 'javascript', 'sql');
  assert.match(sql, /json_array\(128994, 48,/u);
  for (const invalid of [
    input.replace('4 * prints', '8 * prints'),
    input.replace('🟢0000000', '🟢000'),
    input.replace('Check power', ''),
    input.replaceAll('rules', 'utcells0'),
  ]) {
    assert.throws(
      () => translator.translate(invalid, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('unwinds nested loops before unsafe reads and resets the next call', () => {
  const source = `function choose(n) {
  const values = [4, 5];
  let out = "";
  for (let i = 0; i < 2; i++) {
    let j = 0;
    while (j < 2) {
      if (n === 2) {
        return "early";
      }
      j += 1;
    }
    out = \`\${out}\${values[n]}\`;
  }
  return out;
}
console.log(choose(2));
console.log(choose(1));
console.log(choose(0));`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const js = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), js, 'javascript', [
      { stdout: 'early\n55\n44\n' },
    ]);
  }
  assert.throws(
    () =>
      translator.translate(
        source.replace('n === 2', 'n === 3'),
        'javascript',
        'sql'
      ),
    /non-query-program/u
  );
});

it('checks scalar token boundaries before replacing adjacent slices', () => {
  const { source, runs } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/1141.json', import.meta.url),
      'utf8'
    )
  );
  const unicode = source.replace(
    'MCMDCDCXCLXLXIXVIVI',
    '🔵C🔵DCDCXCLXLXIXVIVI'
  );
  const sql = translator.translate(unicode, 'javascript', 'sql');
  if (!translationOnly) {
    assertBehavior(
      fixtureObserver(),
      translator.translate(sql, 'sql', 'javascript'),
      'javascript',
      runs.map((run) => ({ ...run, stdout: run.stdout.replaceAll('M', '🔵') }))
    );
  }
  for (const invalid of [
    source.replace('16, 18, 19', '16, 18, 20'),
    source.replace('16, 18, 19', '16, 18, 17'),
    source.replace('starts[i + 1]', 'starts[i + 2]'),
    source.replace('let remaining', 'starts[0] = 1;\n  let remaining'),
    source.replace('16, 18, 19', '16, 18'),
  ]) {
    assert.throws(
      () => translator.translate(invalid, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

it('uses scalar dispatch for small batches with long counted loops', () => {
  const task = JSON.parse(
    readFileSync(new URL('../../examples/rosetta/7255.json', import.meta.url))
  );
  const checked = checkEquivalence(translator, {
    source: task.source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.doesNotMatch(checked.translation, /v_utarg/u);
  const readback = translator.translate(
    checked.translation,
    'sql',
    'javascript'
  );
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), readback, 'javascript', task.runs);
  }
});

it('preserves interleaved text predicates and scalar lengths in SQLite', () => {
  const task = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/7375.json', import.meta.url),
      'utf8'
    )
  );
  for (const [from, source] of [
    ['javascript', task.source],
    ['rust', task.sources.rust],
  ]) {
    const checked = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(checked.equivalent);
    assert.match(
      checked.translation,
      /json_array\(0, 0, 5, 5, 7, 7, 2, 2, 1, 1, 2, 2\)/u
    );
  }
  const changed = task.source.replace(
    'const blank = "";',
    'const blank = "x";'
  );
  assert.throws(
    () => translator.translate(changed, 'javascript', 'sql'),
    /non-query-program/u
  );
});

it('keeps separate word buffers and one packed dictionary across traversals', () => {
  const { source } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/10508.json', import.meta.url),
      'utf8'
    )
  );
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.match(checked.translation, /v_utinput0slot/u);
  assert.match(checked.translation, /v_utinput3slot/u);
  assert.match(checked.translation, /v_utinput0powers/u);
  assert.doesNotMatch(checked.translation, /v_utinput3powers/u);
  assert.ok(
    checkEquivalence(translator, {
      source: checked.translation,
      from: 'sql',
      to: 'javascript',
    }).equivalent
  );
});
