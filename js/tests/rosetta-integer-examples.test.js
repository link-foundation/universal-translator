import { itNative as test } from './translation-only.js';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'test-anywhere';
import { tasks } from '../../examples/rosetta/integer-search/tasks.mjs';
import { exampleRows } from './integer-rows.js';

it('checks integer examples for dictionary updates, empty values and iteration', () => {
  expect(exampleRows(128)).toEqual([6, 7, 0, 9, 5, 0, 7]);
  expect(exampleRows(144)).toEqual([0, 0, 2, 8, 6, 4]);
  const pairs = exampleRows(2457);
  const keys = pairs.slice(8, 12);
  const values = pairs.slice(12);
  expect(keys.flatMap((key, i) => [key, values[i]])).toEqual(pairs.slice(0, 8));
});

it('checks integer examples for shuffles and paired random games', () => {
  const [total, ...rolls] = exampleRows(12014);
  expect(total).toBe(rolls.reduce((sum, n) => sum + n, 0));
  expect(total >= 75 && rolls.filter((n) => n >= 15).length >= 2).toBe(true);
  const [games, stay, change] = exampleRows(1316);
  expect(games).toBe(1000);
  expect(stay + change).toBe(games);
  expect(change > stay).toBe(true);
  const all = Array.from({ length: 12 }, (_, i) => i + 11);
  for (const id of [2101, 11397]) {
    const shuffled = exampleRows(id).slice(-12);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(all);
  }
  const cycle = exampleRows(11397).slice(-12);
  const seen = new Set();
  let next = 11;
  for (let i = 0; i < cycle.length; i++) {
    seen.add(next);
    next = cycle[next - 11];
  }
  expect(next).toBe(11);
  expect(seen.size).toBe(cycle.length);
});

it('checks integer examples for exact matrix solutions and chord centers', () => {
  const systems = [
    [2, -1, 5, 1],
    [3, 2, 2, -6],
    [1, 3, 3, -1],
    [5, -2, -3, 3],
  ];
  const solution = exampleRows(10908);
  expect(
    systems.map((row) => row.reduce((sum, n, i) => sum + n * solution[i], 0))
  ).toEqual([-3, -32, -47, 49]);
  const [kind, x, y, a, b, p, q] = exampleRows(9455);
  expect(kind).toBe(2);
  for (const sign of [-1, 1]) {
    const factor = sign * Math.sqrt(p / q);
    const cx = (x + factor * a) / 20000;
    const cy = (y + factor * b) / 20000;
    for (const [u, v] of [
      [0.1234, 0.9876],
      [0.8765, 0.2345],
    ]) {
      expect(Math.abs(Math.hypot(cx - u, cy - v) - 2) < 1e-12).toBe(true);
    }
  }
});

it('checks integer examples for wraparound and sandpile conservation', () => {
  expect(exampleRows(9970).slice(0, 2)).toEqual([110000000, 111000001]);
  const rows = exampleRows(12507);
  for (const [i, total] of [4, 6, 16].entries()) {
    const grains = rows
      .slice(5 * i, 5 * i + 5)
      .flatMap((n) => [...String(n).slice(1)].map(Number));
    expect(grains.length).toBe(25);
    expect(grains.every((n) => n < 4)).toBe(true);
    expect(grains.reduce((sum, n) => sum + n, 0)).toBe(total);
  }
});

it('checks integer examples for RGB channels and connected fill', () => {
  const yellow = Array(25).fill(6);
  yellow[12] = 3;
  expect(exampleRows(1544)).toEqual(yellow);
  const circle = exampleRows(1550);
  expect(circle.filter((pixel) => pixel === 4).length).toBe(12);
  const filled = exampleRows(1752);
  expect(filled.map((pixel) => pixel & 4)).toEqual(circle);
  expect(filled.filter((pixel) => pixel === 2).length).toBe(9);
  for (const id of [1545, 1551]) {
    const curve = exampleRows(id);
    expect(curve[id === 1545 ? 12 : 7]).toBe(4);
    expect(curve.slice(20)).toEqual([4, 0, 0, 0, 4]);
  }
});

it('checks integer examples for circumcircle and annulus distances', () => {
  const [x, y, radius] = exampleRows(20308);
  for (const [a, b] of [
    [2283, 207],
    [1439, 3024],
    [3365, 1731],
  ]) {
    expect(Math.abs(Math.hypot(x - a, y - b) - radius) < 1).toBe(true);
  }
  const points = exampleRows(5737);
  expect(points.length).toBe(200);
  for (let i = 0; i < points.length; i += 2) {
    const squared = points[i] ** 2 + points[i + 1] ** 2;
    expect(squared >= 100 && squared <= 225).toBe(true);
  }
  expect([...exampleRows(13821)].sort((a, b) => a - b)).toEqual(
    Array.from({ length: 20 }, (_, i) => i + 1)
  );
});

it('checks integer examples for Chess960 back ranks and decimal precision', () => {
  const boards = exampleRows(13869).map((id) => {
    const rank = Array(8).fill('');
    rank[2 * (id % 4) + 1] = 'B';
    rank[2 * (Math.floor(id / 4) % 4)] = 'B';
    const free = () => rank.flatMap((piece, file) => (piece ? [] : [file]));
    rank[free()[Math.floor(id / 16) % 6]] = 'Q';
    const slots = free();
    const pair = ['01', '02', '03', '04', '12', '13', '14', '23', '24', '34'][
      Math.floor(id / 96)
    ];
    for (const knight of pair) {
      rank[slots[Number(knight)]] = 'N';
    }
    free().forEach((file, i) => {
      rank[file] = 'RKR'[i];
    });
    return rank.join('');
  });
  expect(boards).toEqual(['QNRBBNKR', 'RNBQKBNR', 'RQNBBKRN', 'RNQBBKRN']);
  expect(exampleRows(13001)).toEqual([3, 4, 4, 0, 1]);
  expect(exampleRows(6773).slice(0, 8)).toEqual([0, 2, 1, 2, 1, 4, 3, 4]);
});

test('checks integer examples for ordered partitions with different block sizes', () => {
  const { js } = tasks.find(({ pageid }) => pageid === 6670);
  for (const [sizes, expected] of [
    [1202, exampleRows(6670)],
    [1111, [123, 132, 213, 231, 312, 321]],
    [112, [112, 121, 211]],
    [12, [11]],
  ]) {
    const source = js.replace(
      'partitions(1202, last)',
      `partitions(${sizes}, last)`
    );
    const { status, stdout } = spawnSync(process.execPath, ['-e', source], {
      encoding: 'utf8',
      timeout: 3000,
    });
    expect(status).toBe(0);
    expect(stdout.trim().split(/\r?\n/u).map(Number)).toEqual(expected);
  }
});

it('checks integer examples for line and segment intersections', () => {
  const points = exampleRows(12770).map((value) =>
    value === 0
      ? null
      : [Math.floor(value / 10000) / 100 - 20, (value % 10000) / 100 - 20]
  );
  expect(points).toEqual([
    [5, 10],
    null,
    [5, 10],
    null,
    [5, 10],
    [15, 10],
    null,
    null,
    [6, 7],
    null,
  ]);
});

it('checks integer examples for channel differences and CIE rounding', () => {
  expect(exampleRows(1448)).toEqual([700, 18]);
  const values = exampleRows(1556);
  expect(values.slice(0, 6)).toEqual([54, 182, 18, 255, 0, 237]);
  expect(values.slice(6)).toEqual(
    values.slice(0, 6).map((gray) => gray * 65793)
  );
});

test('checks integer examples for XOR colors in a portable pixmap', () => {
  const script = fileURLToPath(
    new URL(
      '../../examples/rosetta/integer-search/display-xor.mjs',
      import.meta.url
    )
  );
  const { status, stdout } = spawnSync(process.execPath, [script], {
    input: exampleRows(8145).join('\n'),
    encoding: 'utf8',
  });
  expect(status).toBe(0);
  const tokens = stdout.trim().split(/\s+/u);
  expect(tokens.slice(0, 4)).toEqual(['P3', '8', '8', '1']);
  const rgb = tokens.slice(4).map(Number);
  expect(rgb.length).toBe(64 * 3);
  for (let i = 0; i < 64; i++) {
    const [r, g, b] = rgb.slice(3 * i, 3 * i + 3);
    expect(4 * r + 2 * g + b).toBe((i % 8) ^ Math.floor(i / 8));
  }
});

it('checks integer examples for filters and price thresholds', () => {
  const rows = exampleRows(1560);
  expect(rows[4]).toBe(24);
  expect(rows[13]).toBe(15);
  const prices = exampleRows(4140);
  expect(prices.slice(5, 7)).toEqual([10, 18]);
  expect(prices.slice(95, 97)).toEqual([98, 100]);
  expect(prices.slice(-2)).toEqual([10, 18]);
});

it('checks integer examples for record stability and replacement', () => {
  expect(exampleRows(527).slice(0, 4)).toEqual([1, 4, 1, 2]);
  expect(exampleRows(12697)).toEqual([1, 1, 2, 1525, 3, 3, 4, 1974]);
  expect(exampleRows(132)).toEqual([27, 1, 64, 0, 8, 125]);
});

it('checks integer examples for power sums against direct addition', () => {
  const values = exampleRows(11662);
  for (let p = 0; p < 10; p++) {
    const start = (p * (p + 1)) / 2;
    const row = values.slice(start, start + p + 1);
    let sum = 0;
    for (let n = 1; n <= 10; n++) {
      sum += n ** p;
      expect(row.reduce((total, x, i) => total + x * n ** (i + 1), 0)).toBe(
        2520 * sum
      );
    }
  }
});

it('checks integer examples for closed contour segments', () => {
  const rows = exampleRows(14314);
  const counts = new Map();
  for (let i = 0; i < rows.length; i += 2) {
    const key = 10 * rows[i] + rows[i + 1];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  expect(counts.size).toBe(8);
  expect([...counts.values()]).toEqual(Array(8).fill(2));
});

it('checks integer examples for regression, fractal size and minimum radius', () => {
  const [a, b, c] = exampleRows(803);
  expect(Array.from({ length: 11 }, (_, x) => a * x * x + b * x + c)).toEqual([
    1, 6, 17, 34, 57, 86, 121, 162, 209, 262, 321,
  ]);
  expect(exampleRows(6957).filter((pixel) => pixel === 7).length).toBe(27);
  const [x, y, z, r] = exampleRows(13107);
  expect(r).toBe(Math.hypot(4, 4, 2));
  for (const [u, v, w] of [
    [2, 3, 2],
    [0, 0, 0],
    [4, 2, 2],
    [4, 4, 2],
  ]) {
    expect(Math.hypot(2 * u - x, 2 * v - y, 2 * w - z) <= r).toBe(true);
  }
});

it('checks integer examples for ignition, diagonal spread, ash and regrowth', () => {
  const trace = exampleRows(5285);
  const frame = (t) => trace.slice(t * 9, 9 * (t + 1)).join('');
  expect(frame(2)).toBe('111111111');
  expect(frame(3)).toBe('211111111');
  expect(frame(4)).toBe('021222111');
  expect(frame(5)).toBe('002000222');
  expect(frame(6)).toBe('010000000');
});

it('checks integer examples for unit-circle and imaginary-axis boundaries', () => {
  const grid = exampleRows(21200);
  expect(grid.slice(54, 63)).toEqual([0, 1, 1, 1, 1, 1, 1, 1, 0]);
  expect(exampleRows(21201).slice(0, 6)).toEqual([0, 0, 0, 1, 1, 1]);
  expect(exampleRows(11521)[0]).toBe(
    Math.round(-0.917843918645 * 0.16666667 * 1e5)
  );
});

it('checks integer examples for all 2380 four-vertex subgraphs', () => {
  const edges = exampleRows(8329);
  const edge = (a, b) => edges[b - a - 1];
  let checked = 0;
  for (let a = 0; a < 14; a++) {
    for (let b = a + 1; b < 15; b++) {
      for (let c = b + 1; c < 16; c++) {
        for (let d = c + 1; d < 17; d++) {
          const n =
            edge(a, b) +
            edge(a, c) +
            edge(a, d) +
            edge(b, c) +
            edge(b, d) +
            edge(c, d);
          expect(n > 0 && n < 6).toBe(true);
          checked++;
        }
      }
    }
  }
  expect(checked).toBe(2380);
});

it('checks integer examples for all suffix paths and distinct palindrome links', () => {
  const edges = exampleRows(9548);
  const known = new Set([0]);
  const leaves = [];
  for (let i = 0; i < edges.length; i += 3) {
    const [parent, label, leaf] = edges.slice(i, i + 3);
    expect(known.has(parent)).toBe(true);
    const word = String(parent || '') + String(label);
    if (leaf > 0) {
      leaves[leaf - 1] = [...word]
        .map((digit) => ' abn$'[Number(digit)])
        .join('');
    } else {
      known.add(Number(word));
    }
  }
  expect(leaves).toEqual(
    Array.from({ length: 7 }, (_, i) => 'banana$'.slice(i))
  );

  const nodes = exampleRows(11509);
  const labels = new Set();
  for (let i = 0; i < nodes.length; i += 3) {
    const [label, parent, link] = nodes.slice(i, i + 3);
    const word = String(label);
    expect(word).toBe([...word].reverse().join(''));
    expect(parent).toBe(word.length === 1 ? -1 : Number(word.slice(1, -1)));
    const suffix = [...labels]
      .filter((s) => word.endsWith(s))
      .sort((a, b) => b.length - a.length)[0];
    expect(link).toBe(Number(suffix || 0));
    labels.add(word);
  }
  const input = '1123211';
  const palindromes = new Set();
  for (let start = 0; start < input.length; start++) {
    for (let end = start + 1; end <= input.length; end++) {
      const part = input.slice(start, end);
      if (part === [...part].reverse().join('')) {
        palindromes.add(part);
      }
    }
  }
  expect([...labels].sort()).toEqual([...palindromes].sort());
});

it('checks integer examples for Gaussian moments reconstructed from the histogram', () => {
  const [mean, deviation, ...bins] = exampleRows(7494);
  expect(bins.reduce((a, b) => a + b)).toBe(1000);
  const sum = bins.reduce((total, n, i) => total + (i - 5) * n, 0);
  const squares = bins.reduce((total, n, i) => total + (i - 5) ** 2 * n, 0);
  expect(mean).toBe(sum);
  expect(deviation).toBe(Math.floor(Math.sqrt(1000 * squares - sum * sum)));
});

it('checks integer examples for complete overlapping matches in the dictionary', () => {
  const words = ['a', 'aa', 'abaa', 'abaaa', 'bb'];
  const text = 'abaaabaa';
  const matches = [];
  for (const [index, pattern] of words.entries()) {
    for (let pos = 0; pos < text.length; pos++) {
      if (text.startsWith(pattern, pos)) {
        matches.push([index + 1, pos]);
      }
    }
  }
  const output = exampleRows(21117);
  const pairs = [];
  for (let i = 0; i < output.length; i += 2) {
    pairs.push(output.slice(i, i + 2));
  }
  expect(pairs.sort()).toEqual(matches.sort());
});
