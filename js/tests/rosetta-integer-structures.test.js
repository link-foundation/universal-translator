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
