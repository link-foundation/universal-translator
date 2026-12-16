import { readFileSync } from 'node:fs';
import { it, expect } from 'test-anywhere';
import fixture from '../../examples/rosetta/22873.json' with { type: 'json' };

it('multiplies every pair of unsigned bytes using only quarter-square lookups', () => {
  const reference = readFileSync(
    new URL(
      '../../examples/rosetta/quarter-square/product.js',
      import.meta.url
    ),
    'utf8'
  );
  expect(fixture.source).toBe(reference);
  // Only the checked-in reference implementation before its random demonstration.
  const [algorithm, demonstration] = reference.split('for (let trial');
  expect(Boolean(demonstration)).toBe(true);
  expect(/[*/%]|Math\./u.test(algorithm)).toBe(false);
  const { product, quarters } = new Function(
    `${algorithm}\nreturn {product,quarters};`
  )();
  expect(quarters.length).toBe(511);
  for (let n = 0; n < 511; n++) {
    expect(quarters[n]).toBe(Math.floor((n * n) / 4));
  }
  for (let a = 0; a < 256; a++) {
    for (let b = 0; b < 256; b++) {
      const value = product(quarters, a, b);
      if (value !== a * b) {
        throw new Error(`Wrong product for ${a} times ${b}`);
      }
    }
  }
});
