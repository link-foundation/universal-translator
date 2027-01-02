import { expect, it } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';

it('finds a proper prime divisor of M929', () => {
  const [factor] = exampleRows(1579);
  const mersenne = 2n ** 929n - 1n;
  expect(factor).toBeGreaterThan(1);
  expect(BigInt(factor) < mersenne).toBe(true);
  expect(mersenne % BigInt(factor)).toBe(0n);
  for (let i = 2; i * i <= factor; i++) {
    expect(factor % i).not.toBe(0);
  }
});

it('reduces each second-order harmonic sum and marks both primes', () => {
  const rows = exampleRows(18599);
  expect(rows.length).toBe(24);
  let top = 0n;
  let bottom = 1n;
  const primes = [];
  for (let i = 0; i < rows.length; i += 2) {
    const square = BigInt(i / 2 + 1) ** 2n;
    top = top * square + bottom;
    bottom *= square;
    let a = top;
    let b = bottom;
    while (b) {
      [a, b] = [b, a % b];
    }
    expect(BigInt(rows[i])).toBe(top / a);
    if (rows[i + 1]) {
      primes.push(rows[i]);
    }
  }
  expect(primes).toEqual([5, 266681]);
});

it('expands powers of x minus one and identifies primes below 35', () => {
  const rows = exampleRows(9910);
  let start = 0;
  for (let degree = 0; degree <= 7; degree++) {
    const coefficients = rows.slice(start, start + degree + 1);
    for (let x = 0; x <= degree; x++) {
      const value = coefficients.reduce((sum, term) => sum * x + term, 0);
      expect(value).toBe((x - 1) ** degree);
    }
    start += coefficients.length;
  }
  const primes = [];
  for (let n = 2; n < 35; n++) {
    if (primes.every((p) => n % p !== 0)) {
      primes.push(n);
    }
  }
  expect(rows.slice(start)).toEqual(primes);
});
