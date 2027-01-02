import { expect, it } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';
import { endrow } from '../../examples/rosetta/integer-search/text-rows.mjs';

it('recovers the optics estimates directly from the simulator output', () => {
  const rows = String.fromCodePoint(
    ...exampleRows(18692).map((v) => (v === endrow ? 10 : v))
  )
    .trimEnd()
    .split('\n');
  const count = Number(rows.shift());
  expect(count).toBe(1000);
  expect(rows.length).toBe(count);
  const groups = Array.from({ length: 4 }, () => []);
  for (const row of rows) {
    expect(/^[01]( [01]){6}$/u.test(row)).toBe(true);
    const [source, left, right, a, b, c, d] = row.split(' ').map(Number);
    const signals = source === 1 ? [b, a, d, c] : [a, b, c, d];
    if (left === 0) {
      expect(signals.slice(0, 2)).toEqual([1, 0]);
    }
    groups[2 * left + right].push(signals);
  }
  const coefficients = groups.map((group) => {
    const [sl, cl, sr, cr] = [0, 1, 2, 3].map((channel) =>
      Math.sqrt(
        group.reduce((n, values) => n + values[channel], 0) / group.length
      )
    );
    return (cr * cl + sr * sl) ** 2 - (sr * cl - cr * sl) ** 2;
  });
  const [a, b, c, d] = coefficients;
  const estimate = -a + b + c + d;
  const theory = 2 * Math.SQRT2;
  const milli = (n) => Math.round(1000 * n);
  expect(exampleRows(18691)).toEqual([
    ...coefficients.map(milli),
    count,
    ...[estimate, theory, estimate - theory, estimate - 2].map(milli),
  ]);
});
