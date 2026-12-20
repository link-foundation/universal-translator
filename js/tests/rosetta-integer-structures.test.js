import { phraseCodes } from '../../examples/rosetta/integer-search/phraseCodes.mjs';
import { copyCycle } from '../../examples/rosetta/integer-search/copyCycle.mjs';
import { nearestPair } from '../../examples/rosetta/integer-search/nearest.mjs';
import { vending } from '../../examples/rosetta/integer-search/vending.mjs';
import { shipping } from '../../examples/rosetta/integer-search/shipping.mjs';
import { execFileSync } from 'node:child_process';
import { expect, it } from 'test-anywhere';
import { linkedTree } from '../../examples/rosetta/integer-search/relink.mjs';
import { faceWalk } from '../../examples/rosetta/integer-search/faceWalk.mjs';

function run(source) {
  return execFileSync('node', ['-'], {
    input: source,
    encoding: 'utf8',
    timeout: 3000,
  })
    .trim()
    .split('\n')
    .map(Number);
}

it('restores both links after balanced and degenerate binary tree traversals', () => {
  const sorted = [1, 2, 3, 4, 5, 6, 7];
  const reversed = [...sorted].reverse();
  for (const input of [sorted, reversed, [4, 2, 6, 1, 3, 5, 7]]) {
    const { js } = linkedTree(input);
    expect(run(js)).toEqual([...sorted, ...reversed]);
  }
});
it('covers every unordered edge once and rejects the non-perimeter', () => {
  const result = run(faceWalk.js);
  expect(result.slice(0, 2)).toEqual([1, 1]);
  let start = 2;
  for (const edges of [
    ['1-11', '7-11', '1-7'],
    ['11-23', '1-17', '17-23', '1-11'],
    ['8-14', '17-19', '10-12', '10-14', '12-17', '8-18', '18-19'],
  ]) {
    const vertices = result.slice(start, start + edges.length);
    const actual = vertices.map((a, i) => {
      const b = vertices[(i + 1) % vertices.length];
      return [Math.min(a, b), Math.max(a, b)].join('-');
    });
    expect(actual.sort()).toEqual(edges.sort());
    start += edges.length;
  }
  expect(result.slice(start)).toEqual([0]);
});

it('returns coincident points, handles distance ties and keeps leading zeroes', () => {
  const pair = nearestPair([
    [0, 1],
    [9, 9],
    [9, 8],
    [1, 1],
  ]);
  expect(run(pair.js)).toEqual([0, 1, 1, 1, 1]);
  expect(
    run(
      nearestPair([
        [0, 0],
        [4, 2],
        [0, 0],
      ]).js
    )
  ).toEqual([0, 0, 0, 0, 0]);
  expect(() => nearestPair([[1, 1]])).toThrow();
});
it('balances the shipments and takes the implicit refund edge', () => {
  const [a, b, c, d, e, f, cost] = run(shipping.js);
  expect([a + d, b + e, c + f, a + b + c, d + e + f]).toEqual([
    20, 30, 10, 25, 35,
  ]);
  expect(cost).toBe(180);
  expect(run(vending.js)).toEqual([1, 2, 4, 1, 1, 2, 3, 1, 5]);
});

it('expands a not-yet-defined LZW code and preserves disjoint cyclic links', () => {
  const rows = run(phraseCodes.js);
  expect(rows.slice(0, 5)).toEqual([1, 2, 3, 5, 4]);
  expect(
    rows
      .slice(5)
      .map((code) => ' AB'[code])
      .join('')
  ).toBe('ABABABABA');
  const arena = run(copyCycle.js);
  expect(arena.filter((_, i) => i % 3 === 0)).toEqual([1, 3, 2, 1, 4, 6, 5, 4]);
  expect(arena.filter((_, i) => i % 3 === 2)).toEqual([4, 0, 7, 4, 9, 1, 7, 9]);
});
