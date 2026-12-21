import { expect, it } from 'test-anywhere';
import { diagonalCurve } from '../../examples/rosetta/integer-search/diagonal-curve.mjs';
import { squareCurve } from '../../examples/rosetta/integer-search/square-curve.mjs';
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

it('draws the order-three square with 340 orthogonal unit strokes', () => {
  const values = squareCurve.expected;
  const vertices = new Set();
  expect(values.length).toBe(682);
  expect(values.slice(-2)).toEqual(values.slice(0, 2));
  for (let i = 0; i < values.length - 2; i += 2) {
    const [x, y, nextX, nextY] = values.slice(i, i + 4);
    vertices.add(`${x},${y}`);
    expect(Math.abs(nextX - x) + Math.abs(nextY - y)).toBe(1);
    // Each stroke turns by a quarter turn, switching the active axis.
    expect(x === nextX).toBe(i % 4 === 2);
  }
  expect(vertices.size).toBe(340);
});

it('closes the order-three Sierpiński curve after four rotated sides', () => {
  const values = diagonalCurve.expected;
  const seen = new Set();
  const strokes = [];
  for (let i = 0; i < values.length - 2; i += 2) {
    const x = values[i];
    const y = values[i + 1];
    seen.add(`${x},${y}`);
    const dx = values[i + 2] - x;
    const dy = values[i + 3] - y;
    expect(Math.abs(dx) + Math.abs(dy)).toBe(2);
    if (strokes.length >= 64) {
      const [u, v] = strokes[strokes.length - 64];
      expect(dx + v).toBe(0);
      expect(dy - u).toBe(0);
    }
    strokes.push([dx, dy]);
  }
  expect(strokes.length).toBe(256);
  expect(seen.size).toBe(256);
  expect(values.slice(-2)).toEqual(values.slice(0, 2));
});
