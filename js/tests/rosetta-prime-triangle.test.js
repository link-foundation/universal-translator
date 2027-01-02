import { expect, it } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';
import { itNative as test } from './translation-only.js';
import {
  arrangements,
  countArrangements,
} from '../../examples/rosetta/prime-triangle.mjs';

// Exhaust plain permutations before checking the edges, independently of
// the prefix pruning, bit masks and prime test in the example.
function bruteForce(n) {
  const rows = [];
  function permute(path, rest) {
    if (rest.length) {
      for (const x of rest) {
        permute(
          [...path, x],
          rest.filter((value) => value !== x)
        );
      }
      return;
    }
    const row = [...path, n];
    if (path.every((x, i) => [3, 5, 7, 11, 13, 17].includes(x + row[i + 1]))) {
      rows.push(row);
    }
  }
  permute(
    [1],
    Array.from({ length: n - 2 }, (_, i) => i + 2)
  );
  return rows;
}

it('enumerates every prime triangle row in the portable range exactly once', () => {
  const output = [];
  for (let size = 2; size <= 9; ++size) {
    const rows = bruteForce(size);
    expect([...arrangements(size)]).toEqual(rows);
    output.push(...rows.map((row) => Number(row.join(''))), rows.length);
  }
  expect(exampleRows(14224)).toEqual(output);
});

it('rejects undefined or out of range prime triangles', () => {
  for (const size of [1, 2.5, 21, NaN]) {
    expect(() => arrangements(size).next()).toThrow();
    expect(() => countArrangements(size)).toThrow();
  }
});

test('checks a triangle through size 20 and the counts in OEIS A036440', () => {
  const counts = [];
  for (let n = 2; n <= 20; n++) {
    const row = arrangements(n).next().value;
    expect(row[0]).toBe(1);
    expect(row[n - 1]).toBe(n);
    expect([...row].sort((a, b) => a - b)).toEqual(
      Array.from({ length: n }, (_, i) => i + 1)
    );
    for (let i = 1; i < n; ++i) {
      const sum = row[i - 1] + row[i];
      for (let divisor = 2; divisor < sum; divisor++) {
        expect(sum % divisor === 0).toBe(false);
      }
    }
    counts.push(countArrangements(n));
  }
  expect(counts).toEqual([
    1, 1, 1, 1, 1, 2, 4, 7, 24, 80, 216, 648, 1304, 3392, 13808, 59448, 155464,
    480728, 1588162,
  ]);
});
