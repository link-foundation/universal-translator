import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { jacobsthalNumbers } from '../../examples/rosetta/jacobsthal-numbers.mjs';
import { exampleRows } from './integer-rows.js';

const { numbers, lucas, oblong, primes } = jacobsthalNumbers();

it('matches the closed forms of both Jacobsthal sequences from index zero', () => {
  const indices = Array.from({ length: 30 }, (_, i) => BigInt(i));
  assert.deepEqual(
    numbers,
    indices.map((n) => (2n ** n - (-1n) ** n) / 3n)
  );
  assert.deepEqual(
    lucas,
    indices.map((n) => 2n ** n + (-1n) ** n)
  );
});

it('pairs each of the first twenty terms with its successor', () => {
  assert.deepEqual(
    oblong,
    numbers.slice(1, 21).map((next, i) => numbers[i] * next)
  );
});

it('reconstructs every oblong from two signed 32-bit output rows', () => {
  const rows = exampleRows(14186);
  assert.equal(rows.length, 110);
  assert.ok(
    rows.every((x) => Number.isInteger(x) && x >= 0 && x <= 2147483647)
  );
  for (const [i, product] of oblong.entries()) {
    const high = rows[60 + 2 * i];
    const low = rows[61 + 2 * i];
    assert.ok(low < 1000);
    assert.equal(1000n * BigInt(high) + BigInt(low), product);
  }
});

it('finds the first ten Jacobsthal primes including the even-indexed 5', () => {
  assert.deepEqual(primes, [
    3n,
    5n,
    11n,
    43n,
    683n,
    2731n,
    43691n,
    174763n,
    2796203n,
    715827883n,
  ]);
});
