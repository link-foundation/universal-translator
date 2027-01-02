import assert from 'node:assert/strict';
import { it } from 'test-anywhere';
import { pellExamples } from '../../examples/rosetta/pell-numbers.mjs';
import { exampleRows } from './integer-rows.js';

const { pell, lucas, ratios, primes, indices, nsw, triples } = pellExamples();

it('decodes the portable convergents and prime terms without losing precision', () => {
  const rows = exampleRows(14192);
  assert.equal(rows.length, 150);
  assert.ok(rows.every((value) => value === (value | 0) && value >= 0));
  for (let i = 0; i < 10; i++) {
    const offset = 10 * i;
    const [value, companion, p, q, whole, digits, w, ...legs] = rows
      .slice(offset, offset + 10)
      .map(BigInt);
    assert.deepEqual([value, companion, w], [pell[i], lucas[i], nsw[i]]);
    assert.deepEqual([p, q], ratios[i]);
    assert.equal(whole * 1000000n + digits, (p * 1000000n) / q);
    assert.deepEqual(legs, triples[i]);
    const start = 100 + 5 * i;
    assert.equal(rows[start], indices[i]);
    const limbs = rows.slice(start + 1, start + 5);
    assert.ok(limbs.every((word) => word < 500000000));
    assert.equal(
      limbs.reduce((n, word) => n * 500000000n + BigInt(word), 0n),
      primes[i]
    );
  }
});

it('generates both Pell sequences and alternating convergents to √2', () => {
  assert.deepEqual(pell, [0n, 1n, 2n, 5n, 12n, 29n, 70n, 169n, 408n, 985n]);
  assert.deepEqual(lucas, [
    2n,
    2n,
    6n,
    14n,
    34n,
    82n,
    198n,
    478n,
    1154n,
    2786n,
  ]);
  assert.equal(ratios.length, 10);
  for (const [i, [a, b]] of ratios.entries()) {
    assert.equal(a * a - 2n * b * b, i % 2 === 0 ? -1n : 1n);
    assert.equal(b, pell[i + 1] ?? 2378n);
  }
});

it('matches the first ten Pell prime indices in OEIS A096650', () => {
  // https://oeis.org/A096650/b096650.txt
  assert.deepEqual(indices, [2, 3, 5, 11, 13, 29, 41, 53, 59, 89]);
  // The coefficient of √2 in (1 + √2)^n gives P_n independently.
  let a = 1n;
  let b = 0n;
  const values = [b];
  for (let i = 1; i <= 89; i++) {
    [a, b] = [a + 2n * b, a + b];
    values.push(b);
  }
  assert.deepEqual(
    primes,
    indices.map((i) => values[i])
  );
});

it('recovers square partial sums and consecutive Pythagorean legs', () => {
  assert.equal(nsw.length, 10);
  let a = 0n;
  let b = 1n;
  let sum = 0n;
  for (let i = 1; i <= 37; i++) {
    sum += b;
    if (i % 4 === 1) {
      assert.equal(nsw[(i - 1) / 4] ** 2n, sum);
    }
    [a, b] = [b, a + 2n * b];
  }
  assert.equal(triples.length, 10);
  assert.deepEqual(triples[0], [3n, 4n, 5n]);
  for (const [x, y, z] of triples) {
    assert.equal(y - x, 1n);
    assert.equal(x * x + y * y, z * z);
  }
});
