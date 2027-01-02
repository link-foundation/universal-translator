import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { translationOnly } from './translation-only.js';
import {
  assertBehavior,
  fixtureObserver,
} from '../../scripts/check-rosetta.mjs';
import { checkEquivalence, createTranslator } from '../src/index.js';

const translator = createTranslator();
function roundTrip(source) {
  const checked = checkEquivalence(translator, {
    source,
    from: 'javascript',
    to: 'sql',
  });
  assert.ok(checked.equivalent);
  assert.ok(
    checkEquivalence(translator, {
      source: checked.translation,
      from: 'sql',
      to: 'javascript',
    }).equivalent
  );
}
const cursor =
  'let cursor = 0; while (cursor < 3) { const scratch = [0]; scratch[0] = cursor + 1; cursor = scratch[0]; } console.log(cursor);';
const lookup =
  'let labels = [""]; for (let i = 0; i < 2; i++) { labels = ["a","b"]; console.log(labels[i]); labels = [""]; }';
it('distinguishes fresh scratch storage from feedback through a persistent vector', () => {
  roundTrip(cursor);
  const declaration = 'const scratch = [0]; ';
  assert.throws(() =>
    translator.translate(
      declaration + cursor.replace(declaration, ''),
      'javascript',
      'sql'
    )
  );
});
it('checks the current text vector width and element type after replacement', () => {
  roundTrip(lookup);
  for (const source of [
    lookup.replace('[i]', '[i + 1]'),
    lookup.replace('["a","b"]', '[1,2]'),
  ]) {
    assert.throws(() => translator.translate(source, 'javascript', 'sql'));
  }
});

it('keeps arithmetic helper evaluation inside the selected branch', () => {
  const source = `function wrap(x, n) { return (x % n + n) % n; }
function show(k) {
  let out = "";
  for (let i = 0; i < k; i++) {
    if (i > 0) {
      const digit = wrap(i - k, i);
      out = \`\${out}\${digit}\`;
    }
  }
  return out;
}
console.log(show(5));`;
  roundTrip(source);
  assert.throws(() =>
    translator.translate(source.replace('i > 0', 'i >= 0'), 'javascript', 'sql')
  );
});

it('copies each scalar argument before expanding nested vector results', () => {
  const source = `function next(seed) { return [seed + 1, seed]; }
function twice(seed) {
  const a = next(seed);
  const b = next(a[0]);
  return [b[0], a[1]];
}
function show(data) {
  const pair = twice(data[0]);
  return \`\${pair[1]} \${pair[0]}\`;
}
console.log(show([5]));
console.log(show([8]));`;
  roundTrip(source);
  assert.throws(() =>
    translator.translate(
      source.replace('next(a[0])', 'next(a[2])'),
      'javascript',
      'sql'
    )
  );
});

it('checks the original length of a large shared table on every call', () => {
  const table = JSON.stringify(
    Array.from({ length: 81 }, (_, i) => `item${i}`)
  );
  const source = `function lookup(words, k) {
  let out = "";
  for (let i = 0; i < k; i++) out += words[i];
  return out;
}
console.log(lookup(${table}, 2));
console.log(lookup(${table}, 81));`;
  roundTrip(source);
  assert.throws(() =>
    translator.translate(source.replace(', 81)', ', 82)'), 'javascript', 'sql')
  );
});

it('packs graph adjacency lists across calls and bounds the final empty graph', () => {
  const { source } = JSON.parse(
    readFileSync(
      new URL('../../examples/rosetta/21051.json', import.meta.url),
      'utf8'
    )
  );
  roundTrip(source);
  assert.throws(() =>
    translator.translate(
      source.replace('0, 3));', '0, 13));'),
      'javascript',
      'sql'
    )
  );
});

function fixtureSource(id) {
  return JSON.parse(
    readFileSync(
      new URL(`../../examples/rosetta/${id}.json`, import.meta.url),
      'utf8'
    )
  ).source;
}

it('preserves integer row indices alongside ranked text keys', () => {
  const source = fixtureSource(2208);
  roundTrip(source);
  if (!translationOnly) {
    const sql = translator.translate(source, 'javascript', 'sql');
    assertBehavior(fixtureObserver(), sql, 'sql', [
      { stdout: '1\n1\n1\n1\n0\n0\n0\n' },
    ]);
  }
  assert.throws(() =>
    translator.translate(
      source.replace('[2, 3, 0, 1]', '[2, 4, 0, 1]'),
      'javascript',
      'sql'
    )
  );
});

it('orders Unicode words across alternating predicates and bounds every row', () => {
  const source = fixtureSource(10225);
  roundTrip(source);
  assert.throws(() =>
    translator.translate(
      source.replace('strings[i - 1]', 'strings[i + 1]'),
      'javascript',
      'sql'
    )
  );
});

it('keeps selected words printable and validates compound floor divisors', () => {
  const source = fixtureSource(13300);
  roundTrip(source);
  for (const bad of [
    source.replace('latest = dates[j]', 'latest = dates[owners.length]'),
    source.replace('(count * 2)', '(count - count)'),
  ]) {
    assert.throws(() => translator.translate(bad, 'javascript', 'sql'));
  }
});

it('tracks loop cursors from checked frequency table increments', () => {
  const source = fixtureSource(18628);
  roundTrip(source);
  for (const changed of [
    source.replace('counts[value] += 1', 'counts[value] += 2'),
    source.replace('counts[value] += 1', 'counts[value] = counts[0] + 1'),
    source.replace('index = 0;', 'index = limit + 1;'),
    source.replace('limit + 1', 'limit + 30'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('checks path halving before following a mutable parent link', () => {
  const source = `const parent = [1, 2, 3, 3];
let cursor = 0;
while (parent[cursor] !== cursor) {
  parent[cursor] = parent[parent[cursor]];
  cursor = parent[cursor];
}
console.log(cursor);
console.log(parent[0]);`;
  roundTrip(source);
  for (const changed of [
    source.replace('parent[cursor] =', 'parent[0] ='),
    source.replace('parent[parent[cursor]]', 'parent[parent[0]]'),
    source.replace('1, 2', '1, 4'),
    source.replace('parent[cursor] !== cursor', 'cursor !== 1'),
  ]) {
    assert.throws(() => translator.translate(changed, 'javascript', 'sql'));
  }
});

it('caps cumulative copies even for a compact table', () => {
  const source = `const table = new Array(1024).fill(123);
let i = 0;
let total = 0;
while (i < 40000) {
  total += table[0];
  i++;
}
console.log(total);`;
  assert.throws(() => translator.translate(source, 'javascript', 'sql'));
});

const guardedScan = `let i = 2;
const values = [3, 5];
while (i > 0 && values[i - 1] > 0) {
  i--;
  console.log(values[i]);
}
if (i === 0 || values[i - 1] === 3) {
  console.log(i);
}`;
it('protects indexed reads behind both kinds of short-circuit guard', () => {
  roundTrip(guardedScan);
  const sql = translator.translate(guardedScan, 'javascript', 'sql');
  if (!translationOnly) {
    assertBehavior(fixtureObserver(), sql, 'sql', [{ stdout: '5\n3\n0\n' }]);
  }
  assert.match(sql, /iif\(.+json_extract.+, 0\)/u);
  assert.match(sql, /iif\(.+, 1, .+json_extract/u);
  for (const source of [
    guardedScan.replace('i > 0', 'i >= 0'),
    guardedScan.replace('i === 0', 'i === 1'),
    guardedScan.replace('i - 1', 'i + 1'),
  ]) {
    assert.throws(() => translator.translate(source, 'javascript', 'sql'));
  }
  // A plain SQL conjunction need not short-circuit.
  const eager = sql.replace(
    /iif\((\(v_i > 0\)), (.+?), 0\) THEN/u,
    '($1 AND $2) THEN'
  );
  assert.notEqual(eager, sql);
  assert.throws(() => translator.toMeta(eager, 'sql'));
});

it('reads older safe conjunctions and validates nested indexed alternatives', () => {
  const source = `const cells = [2];
let i = 0;
if (i === 0 && cells[i] === 2) {
  console.log(1);
}`;
  const sql = translator.translate(source, 'javascript', 'sql');
  const older = sql.replace(
    /iif\((\(v_i = 0\)), (.+?), 0\) THEN/u,
    '($1 AND $2) THEN'
  );
  assert.notEqual(older, sql);
  assert.ok(
    checkEquivalence(translator, {
      source,
      translation: older,
      from: 'javascript',
      to: 'sql',
    }).equivalent
  );
  const nested = source.replace(
    'cells[i] === 2',
    '(i === 0 || cells[i - 1] === 2)'
  );
  roundTrip(nested);
  assert.throws(() =>
    translator.toMeta(sql.replace(', 0) THEN', ', 1) THEN'), 'sql')
  );
});
