import { translationOnly } from './translation-only.js';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import task from '../../examples/rosetta/1390.json' with { type: 'json' };
import countedReturn from '../../examples/rosetta/2006.json' with { type: 'json' };
import paraffins from '../../examples/rosetta/8178.json' with { type: 'json' };
import { countByCycles } from '../../examples/rosetta/integer-search/paraffins.mjs';
import markov from '../../examples/rosetta/11308.json' with { type: 'json' };
import { generateByOffsets } from '../../examples/rosetta/integer-search/markov.mjs';
import conditionalCall from '../../examples/rosetta/9910.json' with { type: 'json' };
import stern from '../../examples/rosetta/10451.json' with { type: 'json' };
import ranks from '../../examples/rosetta/13068.json' with { type: 'json' };
import records from '../../examples/rosetta/12109.json' with { type: 'json' };
import tropical from '../../examples/rosetta/13784.json' with { type: 'json' };
import factorial from '../../examples/rosetta/14387.json' with { type: 'json' };
import { factorialByTrial } from '../../examples/rosetta/integer-search/factorial-primes.mjs';
import poulet from '../../examples/rosetta/14391.json' with { type: 'json' };
import { searchByCandidate } from '../../examples/rosetta/integer-search/pseudoprimes.mjs';
import reversedPrimes from '../../examples/rosetta/18580.json' with { type: 'json' };
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();

it('batches repeated integer calls with early exits and fresh locals', () => {
  const inputs = Array.from({ length: 21 }, (_, i) => i - 10);
  const source = `function distance(n) {
  let steps = 0;
  while (n > 0) {
    if (n === 2) return steps;
    let delta = 1;
    while (delta > 0) {
      steps++;
      delta--;
    }
    n--;
  }
  return 0;
}
${inputs.map((i) => `console.log(distance(${i}));`).join('\n')}`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const back = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    const stdout = inputs.map((n) => `${Math.max(0, n - 2)}\n`).join('');
    assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout }]);
    assertBehavior(fixtureObserver(), back, 'javascript', [{ stdout }]);
  }
  const invalid = source.replace('n--;', 'n = Math.trunc(n / 0);');
  assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
});

it('checks consecutive Stern terms against the direct table recurrence', () => {
  const terms = [1, 1];
  for (let i = 1; i < 1024; i++) {
    terms.push(terms[i - 1] + terms[i], terms[i]);
  }
  const targets = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 100];
  const positions = targets.map((n) => terms.indexOf(n) + 1);
  const expected = [...terms.slice(0, 15), ...positions, 999];
  assert.equal(stern.runs[0].stdout, `${expected.join('\n')}\n`);
});

it('checks the first 200 equal-rise-and-fall ranks by enumeration', () => {
  const expected = [];
  for (let n = 1; n <= 404; n++) {
    const digits = Array.from(String(n), Number);
    let balance = 0;
    for (let i = 1; i < digits.length; i++) {
      balance += Math.sign(digits[i] - digits[i - 1]);
    }
    if (!balance) {
      expected.push(n);
    }
  }
  assert.equal(expected.length, 200);
  assert.equal(ranks.runs[0].stdout, `${expected.join(' ')}\n41909002\n`);
});

for (const [description, fixture] of [
  [
    'indexes dense helper tables without rescanning all 48 fixed-record slots',
    records,
  ],
  [
    'computes Stern terms and checks coprimality within the SQLite vector limit',
    stern,
  ],
  ['selects equal-rise-and-fall ranks within the SQLite vector limit', ranks],
]) {
  it(description, () => {
    const result = checkEquivalence(translator, {
      source: fixture.source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent);
    const back = translator.translate(result.translation, 'sql', 'javascript');
    if (!translationOnly) {
      assertBehavior(
        fixtureObserver(),
        result.translation,
        'sql',
        fixture.runs
      );
      assertBehavior(fixtureObserver(), back, 'javascript', fixture.runs);
    }
  });
}

it('keeps the default for missing keys and the last write for duplicates', () => {
  for (const [keys, stdout] of [
    [[0, 1, 2, 3, 4], '9\n1\n2\n3\n4\n5\n9\n'],
    [[0, 1, 4, 1, 3], '9\n1\n4\n9\n5\n3\n9\n'],
  ]) {
    const rows = keys.map((key, i) => `  if (k === ${key}) { x = ${i + 1}; }`);
    const source = `function get(k) {
  let x = 9;
${rows.join('\n')}
  return x;
}
for (let i = 0; i < 7; i++) {
  console.log(get(i - 1));
}`;
    const sql = translator.translate(source, 'javascript', 'sql');
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout }]);
    }
  }
});

for (const [name, fixture, original] of [
  ['paraffin', paraffins, countByCycles],
  ['Markov chain', markov, generateByOffsets],
  ['Super-Poulet', poulet, searchByCandidate],
  ['factorial prime', factorial, factorialByTrial],
]) {
  it(`preserves ${name} output within the SQLite flow budget`, () => {
    const result = checkEquivalence(translator, {
      source: fixture.source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent);
    if (!translationOnly) {
      const observe = fixtureObserver();
      assertBehavior(observe, original, 'javascript', fixture.runs);
      assertBehavior(observe, result.translation, 'sql', fixture.runs);
      const back = translator.translate(
        result.translation,
        'sql',
        'javascript'
      );
      assertBehavior(observe, back, 'javascript', fixture.runs);
    }
  });
}

it('preserves direct nested arguments and guarded tail calls', () => {
  for (const from of ['javascript', 'rust']) {
    const source =
      from === 'javascript'
        ? task.source
        : translator.translate(task.source, 'javascript', from);
    const result = checkEquivalence(translator, { source, from, to: 'sql' });
    assert.ok(result.equivalent);
    assert.match(result.translation, /json_extract\(v_utframestack1,/u);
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

it('supports a nested first argument and bounds saved frames', () => {
  const source = `function grow(x, y) {
  if (y === 0) {
    return x + 2;
  }
  if (x === 0) {
    return grow(1, y - 1);
  }
  return grow(grow(x - 1, y), y - 1);
}

console.log(grow(2, 1));
console.log(grow(0, 2));
`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const readback = translator.translate(sql, 'sql', 'javascript');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), readback, 'javascript', [
      { stdout: '7\n5\n' },
    ]);
  }
  for (const bad of [
    source.replace('grow(2, 1)', 'grow(65, 1)'),
    source.replace('y), y - 1', 'y), grow(0, 0)'),
  ]) {
    assert.throws(
      () => translator.translate(bad, 'javascript', 'sql'),
      /non-query-program/u
    );
  }
});

const procedure = `function sequence(bits) {
  let limit = 1;
  for (let bit = 0; bit < bits; bit++) {
    limit *= 2;
  }
  for (let n = 1; n < limit; n++) {
    console.log(n);
  }
}
sequence(2);
sequence(1);
`;

it('isolates the counters of consecutive integer procedures in SQLite', () => {
  const result = checkEquivalence(translator, {
    source: procedure,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const sql = result.translation;
  const back = checkEquivalence(translator, {
    source: sql,
    from: 'sql',
    to: 'javascript',
  });
  assert.ok(back.equivalent, JSON.stringify(back.differences));
  if (!translationOnly) {
    const runs = [{ stdout: '1\n2\n3\n1\n' }];
    assertBehavior(fixtureObserver(), sql, 'sql', runs);
    assertBehavior(fixtureObserver(), back.translation, 'javascript', runs);
  }
});

it('checks each procedure invocation for overflow or recursive calls', () => {
  for (const invalid of [
    procedure.replace('sequence(1);', 'sequence(54);'),
    procedure.replace('console.log(n);', 'sequence(n);'),
    procedure.replace('limit *= 2;', 'limit = Math.trunc(limit / bit);'),
  ]) {
    assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
  }
});

it('resets conditional helper locals at every SQLite call site', () => {
  const source = `function either(a, b) {
  let greatest = a;
  if (b > a) {
    greatest = b;
  }
  return greatest;
}
for (let a = 0; a < 3; a++) {
  for (let b = 0; b < 3; b++) {
    let forward = either(2 - a, b);
    let backward = either(2 - b, a);
    console.log(2 - either(2 - forward, 2 - backward));
    if (a > 0) {
      console.log(either(a, Math.trunc(b / a)));
    }
  }
}`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const readback = translator.translate(
    result.translation,
    'sql',
    'javascript'
  );
  if (!translationOnly) {
    const runs = [{ stdout: '2\n1\n0\n1\n1\n1\n1\n1\n2\n0\n2\n1\n2\n2\n2\n' }];
    for (const [language, code] of [
      ['javascript', source],
      ['sql', result.translation],
      ['javascript', readback],
    ]) {
      assertBehavior(fixtureObserver(), code, language, runs);
    }
  }
  for (const invalid of [
    source.replace('a > 0', 'a >= 0'),
    source.replace('a > 0', 'a > 0 && either(a, b) > 1'),
    source.replace('greatest = b;', 'greatest = forward;'),
  ]) {
    assert.throws(() => translator.translate(invalid, 'javascript', 'sql'));
  }
});

const guardedLookup = `function lookup(i) {
  let v = 11;
  if (i === 2) { v = 3; }
  if (i === 3) { v = 0; }
  if (i === 7) { v = 1; }
  if (i === 1) { v = 8; }
  if (i === 1) { v = 2; }
  return v;
}
function pair(i) {
  let v = lookup(lookup(i)) + lookup(i);
  return v;
}
for (let i = 0; i < 4; i++) {
  if (i > 0) {
    console.log(pair(Math.trunc(3 / i)));
  }
}
console.log(pair(0));`;

it('evaluates nested SQLite calls in place and preserves ordered lookup defaults', () => {
  const result = checkEquivalence(translator, {
    source: guardedLookup,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const back = translator.translate(result.translation, 'sql', 'javascript');
  if (!translationOnly) {
    const runs = [{ stdout: '11\n5\n5\n22\n' }];
    for (const [language, code] of [
      ['javascript', guardedLookup],
      ['sql', result.translation],
      ['javascript', back],
    ]) {
      assertBehavior(fixtureObserver(), code, language, runs);
    }
  }
});

it('rejects unsafe nested calls, unbound reads and reordered effects', () => {
  for (const unsafe of [
    guardedLookup.replace('i > 0', 'i >= 0'),
    guardedLookup.replace('return v;', 'return pair(v);'),
    guardedLookup.replace('v = 8;', 'v = outside;'),
    guardedLookup.replace('return v;', 'console.log(v); return v;'),
    guardedLookup.replace('i > 0', 'i > 0 && pair(i) > 1'),
  ]) {
    assert.throws(
      () => translator.translate(unsafe, 'javascript', 'sql'),
      undefined,
      unsafe
    );
  }
});

for (const [page, fixture] of [
  [2006, countedReturn],
  [9910, conditionalCall],
  [13784, tropical],
  [18580, reversedPrimes],
]) {
  it(`preserves guarded helper control flow on page ${page}`, () => {
    const result = checkEquivalence(translator, {
      source: fixture.source,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const back = translator.translate(result.translation, 'sql', 'javascript');
    if (!translationOnly) {
      assertBehavior(
        fixtureObserver(),
        result.translation,
        'sql',
        fixture.runs
      );
      assertBehavior(fixtureObserver(), back, 'javascript', fixture.runs);
    }
  });
}

it('keeps a helper inside the branch that protects its divisor', () => {
  const guarded = guardedLookup.replace(
    'console.log(pair(Math.trunc(3 / i)));',
    'if (pair(Math.trunc(3 / i)) === 5) { console.log(i); }'
  );
  const sql = translator.translate(guarded, 'javascript', 'sql');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout: '2\n3\n22\n' }]);
  }
  assert.throws(() =>
    translator.translate(
      guarded.replace('i > 0', 'i >= 0'),
      'javascript',
      'sql'
    )
  );
});

it('evaluates only the selected return and its helper calls', () => {
  const source = guardedLookup.replace(
    'let v = lookup(lookup(i)) + lookup(i);',
    `if (i === 0) { return 42; }
  if (i === 1) { return lookup(2); }
  let v = lookup(Math.trunc(3 / i));`
  );
  const sql = translator.translate(source, 'javascript', 'sql');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), sql, 'sql', [
      { stdout: '2\n3\n3\n42\n' },
    ]);
  }
  const unsafe = source.replace('i === 0', 'i < 0');
  assert.throws(() => translator.translate(unsafe, 'javascript', 'sql'));
});

it('exits only the returning helper and resets its state on reentry', () => {
  const source = `function find(value) {
  let n = 3;
  while (n > 0) {
    for (let i = 0; i < 3; i++) {
      if (i + n === value) {
        return n * 10 + i;
      }
    }
    n--;
  }
  return 0;
}
function next(value) {
  return find(value) + 1;
}
for (let k = 0; k < 7; k++) {
  console.log(next(k));
}`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const back = translator.translate(result.translation, 'sql', 'javascript');
  if (!translationOnly) {
    const runs = [{ stdout: '1\n11\n21\n31\n32\n33\n1\n' }];
    assertBehavior(fixtureObserver(), source, 'javascript', runs);
    assertBehavior(fixtureObserver(), result.translation, 'sql', runs);
    assertBehavior(fixtureObserver(), back, 'javascript', runs);
  }
});

it('reevaluates a helper after continue and refuses to hoist guarded calls', () => {
  const source = `function remaining(n) {
  if (n < 0) { return 0; }
  return n;
}
let i = 4;
while (remaining(i) > 0) {
  i--;
  if (i === 2) {
    continue;
  }
  console.log(i);
}
console.log(99);`;
  const result = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(result.equivalent, JSON.stringify(result.differences));
  const back = translator.translate(result.translation, 'sql', 'javascript');
  if (!translationOnly) {
    const runs = [{ stdout: '3\n1\n0\n99\n' }];
    assertBehavior(fixtureObserver(), result.translation, 'sql', runs);
    assertBehavior(fixtureObserver(), back, 'javascript', runs);
  }
  const unsafe = source.replace(
    'remaining(i)',
    'i > 0 && remaining(Math.trunc(4 / i))'
  );
  assert.throws(() => translator.translate(unsafe, 'javascript', 'sql'));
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
    const result = checkEquivalence(translator, {
      source: input,
      from: 'javascript',
      to: 'sql',
    });
    assert.ok(result.equivalent, JSON.stringify(result.differences));
    const decoded = translator.translate(
      result.translation,
      'sql',
      'javascript'
    );
    const stdout = '0\n10\n1\n2\n11\n2\n4\n2\n12\n';
    if (!translationOnly) {
      assertBehavior(fixtureObserver(), decoded, 'javascript', [{ stdout }]);
      assertBehavior(fixtureObserver(), result.translation, 'sql', [
        { stdout },
      ]);
    }
    for (const expression of ['1 + $1', 'value > 0 && $1 > 0']) {
      const nested = input.replace(/= (emit\(\w+\))/u, `= ${expression}`);
      assert.throws(() => translator.translate(nested, 'javascript', 'sql'));
    }
  }
});
