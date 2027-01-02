import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { it } from 'test-anywhere';
import { compareWords, byColumn } from '../../examples/rosetta/sorting.mjs';
import { itNative } from './translation-only.js';
import { sortStability } from '../../examples/rosetta/priority/sort-stability.mjs';
import { functionFixture } from '../../examples/rosetta/priority/functions.mjs';
import {
  fixtureObserver,
  javascriptEngine,
  verifySource,
} from '../../scripts/check-rosetta.mjs';

it('sorts by decreasing length and breaks ties without regard to case', () => {
  assert.equal(compareWords('ant', 'ANT'), 0);
  // Unicode scalar order differs from UTF-16 code unit order at this boundary.
  assert.deepEqual(['😀', '\uE000'].sort(compareWords), ['\uE000', '😀']);
  assert.deepEqual(['Z', 'go', 'Go', 'AB', '😀', ''].sort(compareWords), [
    'AB',
    'go',
    'Go',
    'Z',
    '😀',
    '',
  ]);
});

it('retains input order within each group of equal keys', () => {
  const rows = [
    ['C', 'X'],
    ['B', 'A'],
    ['A', 'X'],
    ['B', 'X'],
  ];
  assert.deepEqual(byColumn(rows, 1), [rows[1], rows[0], rows[2], rows[3]]);
  assert.deepEqual(byColumn(rows, 0), [rows[2], rows[1], rows[3], rows[0]]);
});

itNative('checks the comparator and both stable table sorts in Python', () => {
  const path = fileURLToPath(
    new URL('../../examples/rosetta/sorting.py', import.meta.url)
  );
  const output = execFileSync('python3', [path], {
    encoding: 'utf8',
    timeout: 5000,
  });
  assert.deepEqual(output.trim().split(/\r?\n/u), [
    'Apple pear Plum ant ANT Zoo a',
    'By city',
    'US Birmingham',
    'UK Birmingham',
    'UK London',
    'US New York',
    'By country',
    'UK London',
    'UK Birmingham',
    'US New York',
    'US Birmingham',
  ]);
});

it('checks observed row indices and rejects reversed ties and unsorted keys', () => {
  assert.deepEqual(sortStability.inputs[0][1], [2, 3, 0, 1]);
  assert.deepEqual(sortStability.inputs[1][1], [0, 3, 1, 2]);
  const results = sortStability.inputs.map(([keys, order]) => {
    const sorted = keys.map((key, index) => [key, index]);
    const indices = byColumn(sorted, 0).map((row) => row[1]);
    return Number(indices.every((index, i) => index === order[i]));
  });
  assert.deepEqual(results, sortStability.expected);
});

it('reads four independent checks of the stable order', () => {
  const fixture = functionFixture(sortStability);
  const engine = javascriptEngine();
  const observe = fixtureObserver();
  for (const profile of ['javascript', 'python', 'rust', 'go']) {
    verifySource(fixture, profile, engine, observe);
  }
});
