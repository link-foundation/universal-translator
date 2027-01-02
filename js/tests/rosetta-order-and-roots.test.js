import { expect, it } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';

it('finds the first power of 37 congruent to one modulo 1000', () => {
  const [order] = exampleRows(770);
  expect(order).toBe(100);
  for (let k = 1; k < order; k++) {
    expect(37n ** BigInt(k) % 1000n).not.toBe(1n);
  }
  expect(37n ** BigInt(order) % 1000n).toBe(1n);
});

it('preserves earlier digits while lifting a 7-adic square root', () => {
  const rows = exampleRows(13398);
  let previous = 0;
  let modulus = 1;
  for (const x of rows.slice(0, 4)) {
    expect(x % modulus).toBe(previous);
    modulus *= 7;
    expect(x).toBeLessThan(modulus);
    expect((9 * x * x) % modulus).toBe(2);
    previous = x;
  }
  expect(rows.slice(4)).toEqual([(previous * previous) % modulus, 2, 9]);
});
