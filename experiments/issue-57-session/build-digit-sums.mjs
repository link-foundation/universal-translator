#!/usr/bin/env node
// Each example takes the least significant digit, divides by the base,
// then adds that digit. Keep every previously hand-written implementation.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';
import { independentSources } from './integer-fixtures.mjs';

const file = new URL('../../examples/rosetta/8845.json', import.meta.url);
const task = JSON.parse(await readFile(file));
assert.equal(task.revision, 420382);
const cases = [
  [1, 10],
  [1234, 10],
  [254, 16],
  [3854, 16],
  [0, 7],
  [2147483647, 2],
  [46655, 36],
];
const expected = cases.map(([n, base]) =>
  [...n.toString(base)].reduce((acc, d) => acc + parseInt(d, base), 0)
);
assert.equal(task.runs[0].stdout, [...expected, ''].join('\n'));
const python = cases
  .map(
    ([n, base]) => `quotient = ${n}
radix = ${base}
total = 0
while quotient != 0:
    piece = quotient % radix
    quotient = quotient // radix
    total = piece + total
print(total)`
  )
  .join('\n');
const generated = independentSources(python);
// The SQL recursion calculates the next quotient and the updated
// accumulator from the same row, then selects the terminal row of each call.
generated.sql = `WITH RECURSIVE inputs(pos, n, radix, tally) AS (
  VALUES ${cases.map(([n, r], i) => `(${i}, ${n}, ${r}, 0)`).join(', ')}
), digits(pos, n, radix, tally) AS (
  SELECT pos, n, radix, tally FROM inputs
  UNION ALL
  SELECT pos, n / radix, radix, tally + (n % radix)
  FROM digits WHERE n > 0
)
SELECT tally FROM digits WHERE n <= 0 ORDER BY pos;
`;
const preserve = new Set([
  ...naturalLanguageIds(),
  'c',
  'java',
  'python',
  'ruby',
  'typescript',
  'wat',
]);
const check = process.argv.includes('--check');
for (const [target, source] of Object.entries(generated)) {
  if (preserve.has(target)) {
    continue;
  }
  if (check) {
    assert.equal(task.sources[target], source, target);
  } else {
    task.sources[target] = source;
  }
}
if (!check) {
  await writeFile(file, `${JSON.stringify(task, null, 2)}\n`);
}
console.log(
  'Sum digits of an integer',
  Object.keys(task.sources).length + 1,
  'profiles'
);
