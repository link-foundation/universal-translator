import { expect, it } from 'test-anywhere';
import { arrowhead } from '../../examples/rosetta/integer-search/subdivision.mjs';

it('traverses the order-three arrowhead without retracing a vertex', () => {
  const values = arrowhead.expected;
  const seen = new Set();
  for (let i = 0; i < values.length; i += 2) {
    const x = values[i];
    const y = values[i + 1];
    seen.add(`${x},${y}`);
    // Every vertex stays inside the upright equilateral triangle.
    expect(y >= 0 && y * 500 <= 866 * Math.min(x, 8000 - x)).toBe(true);
  }
  expect(seen.size).toBe(28);
  expect(values.slice(-2)).toEqual([8000, 0]);
});
