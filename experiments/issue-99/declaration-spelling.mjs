// Compare declarations which differ only by a separator before style changes.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { translatePair } from '../../js/src/live/translate-pair.js';

for (const [from, ext] of [
  ['pascal', 'pas'],
  ['ada', 'adb'],
  ['fortran', 'f90'],
  ['vb', 'vb'],
]) {
  const input = readFileSync(
    `examples/programs/translated/linear-search/linear-search.${ext}`,
    'utf8'
  )
    .replaceAll(/\bwanted\b/giu, 'My_Value')
    .replaceAll(/\bposition\b/giu, 'MyValue')
    .replaceAll('at MyValue ', 'at position ');
  const { text, errors, lineMap } = translatePair({ input, from, to: 'perl' });
  assert.deepEqual(errors, []);
  const actual = execFileSync('perl', ['-'], { input: text, encoding: 'utf8' });
  const rows = input.split('\n');
  const pairs = lineMap.filter(([i]) => /My_?Value/u.test(rows[i]));
  console.log(from, actual.trimEnd(), pairs);
  assert.equal(actual, 'Found 53 at position 4\n');
  for (const [name, line] of [
    ['My_Value', 6],
    ['MyValue', 7],
  ]) {
    const row = rows.findIndex(
      (s) => s.includes(name) && !s.includes('Linear search')
    );
    assert.ok(
      pairs.some(([a, b]) => a === row && b === line),
      from
    );
  }
}
