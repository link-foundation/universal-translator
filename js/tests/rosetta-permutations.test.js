import { it, expect } from 'test-anywhere';
import { exampleRows } from './integer-rows.js';
import { itNative as test } from './translation-only.js';
import {
  week,
  moves,
  inverse,
  decompose,
  fromCycles,
  inverseCycles,
  applyLine,
  applyCycles,
  compose,
  order,
  signature,
} from '../../examples/rosetta/permutation-cycles.mjs';
import {
  digits,
  unrank,
  enumerate,
  deck,
  shuffles,
} from '../../examples/rosetta/factoradic.mjs';

it('reproduces the shelf instructions in both directions and composes in time order', () => {
  expect(moves[2]).toEqual([1, 4, 7, 14, 15, 6, 8, 2, 13, 11, 3, 9, 12, 5, 10]);
  const cycles = decompose(moves[2]);
  expect(cycles).toEqual([
    [2, 8, 7, 3, 11, 10, 15, 5, 14, 4],
    [9, 12, 13],
  ]);
  expect(order(cycles)).toBe(30);
  expect(signature(cycles)).toBe(-1);
  expect(inverse(moves[2])).toEqual([
    1, 8, 11, 2, 14, 6, 3, 7, 12, 15, 10, 13, 9, 4, 5,
  ]);
  const combined = compose(cycles, decompose(moves[3]), 15);
  expect(combined).toEqual([
    [1, 10, 15, 7, 6],
    [2, 9, 14, 13, 11, 4, 8, 5, 12],
  ]);
  expect(applyCycles(week[2], combined)).toBe(week[4]);
  const full = moves.map(decompose).reduce((a, b) => compose(a, b, 15), []);
  expect(full).toEqual([]);
  expect(order(full)).toBe(1);
  expect(signature(full)).toBe(1);
});

it('checks every cycle length by repeated application and parity by inversion count', () => {
  const rows = moves.flatMap((line, day) => {
    const before = week[day];
    const after = week[(day + 1) % week.length];
    const cycles = decompose(line);
    expect(fromCycles(cycles, before.length)).toEqual(line);
    expect(applyLine(before, line)).toBe(after);
    expect(applyLine(after, inverse(line))).toBe(before);
    expect(applyCycles(before, cycles)).toBe(after);
    expect(applyCycles(after, inverseCycles(cycles))).toBe(before);
    const spans = Array(line.length).fill(0);
    let text = before;
    let period = 0;
    do {
      text = applyLine(text, line);
      period++;
      for (let i = 0; i < line.length; i++) {
        if (!spans[i] && text[i] === before[i]) {
          spans[i] = period;
        }
      }
    } while (text !== before && period < 100);
    expect(text).toBe(before);
    const inversions = line.flatMap((n, i) =>
      line.slice(i + 1).filter((m) => m < n)
    ).length;
    return [...spans, period, inversions % 2];
  });
  expect(exampleRows(14235)).toEqual(rows);
});

it('maps all 24 factorial codes in lexicographic order', () => {
  const table = [
    '0123',
    '0132',
    '0213',
    '0231',
    '0312',
    '0321',
    '1023',
    '1032',
    '1203',
    '1230',
    '1302',
    '1320',
    '2013',
    '2031',
    '2103',
    '2130',
    '2301',
    '2310',
    '3012',
    '3021',
    '3102',
    '3120',
    '3201',
    '3210',
  ];
  const visited = [];
  enumerate('0123', (row) => visited.push(row.join('')));
  expect(visited).toEqual(table);
  const rows = table.map((value, rank) => {
    const code = [Math.floor(rank / 6), Math.floor(rank / 2) % 3, rank % 2];
    expect(digits(rank, 4)).toEqual(code);
    expect(unrank('0123', code).join('')).toBe(value);
    return Number(code.join('') + value);
  });
  expect(exampleRows(12168)).toEqual([...rows, 39916800]);
});

it('recovers each 51-digit code by removing cards from an ordered deck', () => {
  expect(shuffles.length).toBe(3);
  expect(new Set(deck).size).toBe(52);
  for (const code of shuffles) {
    const result = unrank(deck, code);
    const remaining = [...deck];
    const recovered = result.map((card) => {
      const index = remaining.indexOf(card);
      expect(index >= 0).toBe(true);
      remaining.splice(index, 1);
      return index;
    });
    expect(recovered).toEqual([...code, 0]);
  }
});

test('visits all 11! leaves using one reusable permutation buffer', () => {
  let count = 0;
  const first = Array.from({ length: 11 }, (_, i) => i);
  let last;
  enumerate(first, (row) => {
    count++;
    if (count === 39916800) {
      last = row.slice();
    }
  });
  expect(count).toBe(39916800);
  expect(last).toEqual(first.reverse());
});
