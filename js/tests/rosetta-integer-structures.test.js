import { itNative as test } from './translation-only.js';
import { normalVariates } from '../../examples/rosetta/integer-search/normal-variates.mjs';
import {
  quadSeeds,
  pentaSeeds,
} from '../../examples/rosetta/integer-search/quadSeeds.mjs';
import { primePartitions } from '../../examples/rosetta/integer-search/primePartitions.mjs';
import { cubefree } from '../../examples/rosetta/integer-search/cubefree.mjs';
import { zsigmondy } from '../../examples/rosetta/integer-search/zsigmondy.mjs';
import { powerFormulas } from '../../examples/rosetta/integer-search/powerFormulas.mjs';
import {
  mobius,
  mertens,
} from '../../examples/rosetta/integer-search/mobius.mjs';
import { idoneal } from '../../examples/rosetta/integer-search/idoneal.mjs';
import { sisyphus } from '../../examples/rosetta/integer-search/sisyphus.mjs';
import { medianTree } from '../../examples/rosetta/integer-search/medianTree.mjs';
import {
  classifySource,
  seededClusters,
} from '../../examples/rosetta/integer-search/seededClusters.mjs';
import { recalledValues } from '../../examples/rosetta/integer-search/recalledValues.mjs';
import { parallelRows } from '../../examples/rosetta/integer-search/parallelRows.mjs';
import { motzkinTerms } from '../../examples/rosetta/integer-search/motzkinTerms.mjs';
import { pellSolutions } from '../../examples/rosetta/integer-search/pellSolutions.mjs';
import { stairs } from '../../examples/rosetta/integer-search/stairs.mjs';
import { octalCounter } from '../../examples/rosetta/integer-search/octalCounter.mjs';
import { decimalCounting } from '../../examples/rosetta/integer-search/decimalCounting.mjs';
import { rotationBlocks } from '../../examples/rosetta/integer-search/rotationBlocks.mjs';
import { iterators } from '../../examples/rosetta/integer-search/iterators.mjs';
import { compensated } from '../../examples/rosetta/integer-search/compensated.mjs';
import { harmonicTerms } from '../../examples/rosetta/integer-search/harmonicTerms.mjs';
import { nimbers } from '../../examples/rosetta/integer-search/nimbers.mjs';
import { practical } from '../../examples/rosetta/integer-search/practical.mjs';
import { repeatedTuples } from '../../examples/rosetta/integer-search/repeatedTuples.mjs';
import { solveTwentyFour } from '../../examples/rosetta/integer-search/solveTwentyFour.mjs';
import { tinyHeap } from '../../examples/rosetta/integer-search/tinyHeap.mjs';
import { dealNumber } from '../../examples/rosetta/integer-search/numberedDeal.mjs';
import { groupStage } from '../../examples/rosetta/integer-search/groupStage.mjs';
import { runningStats } from '../../examples/rosetta/integer-search/runningStats.mjs';
import { cliques } from '../../examples/rosetta/integer-search/cliques.mjs';
import { flower } from '../../examples/rosetta/integer-search/blossom.mjs';
import { blocks } from '../../examples/rosetta/integer-search/blocks.mjs';
import { fairTurns } from '../../examples/rosetta/integer-search/fairTurns.mjs';
import {
  splitList,
  divideList,
} from '../../examples/rosetta/integer-search/splitList.mjs';
import {
  playingCards,
  pairedCards,
} from '../../examples/rosetta/integer-search/cards.mjs';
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

test('restores both links after balanced and degenerate binary tree traversals', () => {
  const sorted = [1, 2, 3, 4, 5, 6, 7];
  const reversed = [...sorted].reverse();
  for (const input of [sorted, reversed, [4, 2, 6, 1, 3, 5, 7]]) {
    const { js } = linkedTree(input);
    expect(run(js)).toEqual([...sorted, ...reversed]);
  }
});
test('covers every unordered edge once and rejects the non-perimeter', () => {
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

test('returns coincident points, handles distance ties and keeps leading zeroes', () => {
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
test('balances the shipments and takes the implicit refund edge', () => {
  const [a, b, c, d, e, f, cost] = run(shipping.js);
  expect([a + d, b + e, c + f, a + b + c, d + e + f]).toEqual([
    20, 30, 10, 25, 35,
  ]);
  expect(cost).toBe(180);
  expect(run(vending.js)).toEqual([1, 2, 4, 1, 1, 2, 3, 1, 5]);
});

test('expands a not-yet-defined LZW code and preserves disjoint cyclic links', () => {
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

test('deals every card exactly once and swaps equal unseen bunches', () => {
  for (const seed of [0, 123, 65535]) {
    const deck = playingCards(seed, 7);
    const values = run(deck.js);
    expect(values).toEqual(deck.expected);
    expect(values[8]).toBe(45);
    const items = [...values.slice(1, 8), ...values.slice(9)];
    expect(new Set(items).size).toBe(52);
    const trick = pairedCards(seed);
    const [a, b, n, warm, cool] = run(trick.js);
    expect([a, b, n, warm, cool]).toEqual(trick.expected);
    expect(a + b).toBe(26);
    expect(n <= Math.min(a, b)).toBe(true);
    expect(warm).toBe(cool);
  }
});

test('crosses VList blocks while preserving the original head', () => {
  const rows = run(blocks.js);
  const list = [9, 5, 1, 4, 1, 3];
  for (const index of [0, 1, 3]) {
    expect(rows.shift()).toBe(list.length - index);
    expect(rows.splice(0, list.length - index)).toEqual(list.slice(index));
  }
  expect(rows).toEqual([6, 9]);
});

test('balances contiguous divisions and all complete groups of consecutive turns', () => {
  expect(divideList([], 0)).toEqual([]);
  expect(() => divideList([1], 2)).toThrow();
  expect(() => divideList([1], 0)).toThrow();
  expect(run(splitList.js).slice(0, 11)).toEqual([
    3, 3, 1, 4, 3, 1, 5, 9, 2, 2, 6,
  ]);
  const turns = run(fairTurns.js);
  for (const size of [2, 3, 5, 11]) {
    const group = turns.splice(0, 25);
    const people = Array.from({ length: size }, (_, i) => i);
    while (group.length >= size) {
      expect(group.splice(0, size).sort((a, b) => a - b)).toEqual(people);
    }
  }
});

test('formats both maximal cliques and expands either blossom exit', () => {
  const masks = run(cliques.js);
  expect(masks).toEqual([7, 56]);
  const labels = execFileSync(
    'node',
    [
      new URL(
        '../../examples/rosetta/integer-search/display-values.mjs',
        import.meta.url
      ).pathname,
      '20805',
    ],
    { input: masks.join('\n'), encoding: 'utf8' }
  );
  expect(labels).toBe('a, b, c\nd, e, f\n');
  expect(run(flower(2).js)).toEqual([2, 13, 24]);
  expect(run(flower(3).js)).toEqual([2, 12, 34]);
});

test('accounts for every group-stage result at every place', () => {
  const rows = run(groupStage.js);
  expect(rows).toEqual(groupStage.expected);
  expect(rows.slice(0, 3)).toEqual([0, 0, 0]);
  expect(rows.slice(10, 12)).toEqual([0, 0]);
  for (let i = 0; i < 4; i++) {
    const bins = rows.splice(0, 10);
    expect(bins[8]).toBe(0);
    expect(bins.reduce((a, b) => a + b, 0)).toBe(729);
  }
});

test('matches streaming moments to a full floating-point sample', () => {
  const rows = run(runningStats.js);
  expect(rows).toEqual(runningStats.expected);
  expect(rows.slice(-5).reduce((a, b) => a + b, 0)).toBe(100);
});

test('matches both published card orders, including the last four cards', () => {
  for (const [seed, order] of [
    [
      1,
      'JD 2D 9H JC 5D 7H 7C 5H KD KC 9S 5S AD QC KH 3H 2S KS 9D QD JS AS AH 3C 4C 5C TS QH 4H AC 4D 7S 3S TD 4S TH 8H 2C JH 7D 6D 8S 8D QS 6C 3D 8C TC 6S 9C 2H 6H',
    ],
    [
      617,
      '7D AD 5C 3S 5S 8C 2D AH TD 7S QD AC 6D 8H AS KH TH QC 3H 9D 6S 8D 3D TC KD 5H 9S 3C 8S 7H 4D JS 4C QS 9C 9H 7C 6H 2C 2S 4S TS 2H 5D JC 6C JH QH JD KS KC 4H',
    ],
  ]) {
    const deal = dealNumber(seed);
    const actual = run(deal.js);
    expect(actual).toEqual(deal.expected);
    const printed = execFileSync(
      'node',
      ['examples/rosetta/integer-search/display-values.mjs', '7827'],
      { input: actual.join('\n'), encoding: 'utf8' }
    );
    expect(
      printed
        .trim()
        .split('\n')
        .map((line) => line.split(' ').length)
    ).toEqual([8, 8, 8, 8, 8, 8, 4]);
    expect(printed.trim().replaceAll('\n', ' ')).toBe(order);
  }
});

test('searches both expression trees with exact divisions and rejects unsolvable hands', () => {
  const solve = (hand) =>
    run(
      solveTwentyFour.js
        .replace('hand < 2', 'hand < 1')
        .replace(
          'console.log(digits);',
          `digits = ${hand}; console.log(digits);`
        )
    );
  // (2 + 2) * (3 + 3), then 8 / (3 - 8 / 3).
  expect(solve(2233)).toEqual([2233, 2233, 216 + 36]);
  expect(solve(3388)).toEqual([3388, 3838, 5 + 4 * 6 + 5 * 36]);
  expect(solve(1111)).toEqual([1111, 0]);
});

test('links the larger key as child regardless of insert order before cutting it', () => {
  expect(run(tinyHeap.js.replace('247;', '274;'))).toEqual([
    4, 4, 2, 2, 2, 7, 4, 1, 1, 1, 0,
  ]);
});

test('emits every ternary tuple when the stopping sum is unreachable', () => {
  const rows = run(repeatedTuples.js.replace('sum === 7', 'sum === 10'));
  expect(rows.length).toBe(27);
  expect(new Set(rows).size).toBe(27);
  expect(rows.at(-1)).toBe(333);
});

test('matches explicit subset unions through 333 and for 666', () => {
  const result = run(practical.js);
  expect(result).toEqual(practical.expected);
  expect(result.slice(-12)).toEqual([
    288, 294, 300, 304, 306, 308, 312, 320, 324, 330, 77, 1,
  ]);
});

test('keeps normalized rational increments and strict harmonic crossings', () => {
  const rows = run(harmonicTerms.js);
  let top = 0n;
  let bottom = 1n;
  for (let i = 1; i <= 20; i++) {
    const a = BigInt(rows[2 * i - 2]);
    const b = BigInt(rows[2 * i - 1]);
    expect((a * bottom - b * top) * BigInt(i)).toBe(b * bottom);
    top = a;
    bottom = b;
  }
  expect(rows.slice(40)).toEqual([2, 4, 11, 31, 83]);
});

test('matches minimum-excluded nim products and checks distributivity on the full table', () => {
  const rows = run(nimbers.js);
  expect(rows).toEqual(nimbers.expected);
  const product = (a, b) => rows[2 * (16 * a + b) + 1];
  let errors = 0;
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      for (let k = 0; k < 16; k++) {
        if (product(i, j ^ k) !== (product(i, j) ^ product(i, k))) {
          errors++;
        }
      }
    }
  }
  expect(errors).toBe(0);
});

function displayValues(task) {
  return execFileSync(
    'node',
    ['examples/rosetta/integer-search/display-values.mjs', String(task.pageid)],
    { input: run(task.js).join('\n'), encoding: 'utf8' }
  )
    .trim()
    .split('\n');
}

test('indexes both ends of a weekday array and a linked list of colors', () => {
  expect(displayValues(iterators)).toEqual([
    'Monday Tuesday Wednesday Thursday Friday Saturday Sunday',
    'Monday Thursday Friday',
    'Sunday Thursday Wednesday',
    'Red Orange Yellow Green Blue Indigo Violet',
    'Red Green Blue',
    'Violet Green Yellow',
  ]);
});

test('carries decimal rounding error and agrees at exact tenths', () => {
  expect(displayValues(compensated)).toEqual(['10005.8', '10005.9']);
  expect(
    run(compensated.js.replace('314159', '310000').replace('271828', '270000'))
  ).toEqual([100058, 100058]);
});

test('expands rotation blocks and covers every permutation through seven symbols', () => {
  const rows = run(rotationBlocks.js);
  let index = 0;
  let count = 1;
  for (let n = 1; n <= 7; n++) {
    const [size, baseline, length] = rows.slice(index, index + 3);
    index += 3;
    expect(size).toBe(n);
    const group = rows.slice(index, index + count);
    index += count;
    const word = group.map((x) => (n === 1 ? '1' : `${x}${n}${x}`)).join('');
    expect(word.length).toBe(length);
    count *= n;
    expect(baseline).toBe(count * n);
    expect(length <= baseline).toBe(true);
    const all = new Set();
    const symbols = '1234567'.slice(0, n);
    for (let i = 0; i <= length - n; i++) {
      const part = word.slice(i, i + n);
      if ([...part].sort().join('') === symbols) {
        all.add(part);
      }
    }
    expect(all.size).toBe(count);
  }
  expect(index).toBe(rows.length);
});

test('bounds decimal error by checking exact falling factorials before rounding', () => {
  const rows = run(decimalCounting.js);
  expect(rows.length).toBe(34 * 5);
  for (let i = 0; i < rows.length; i += 5) {
    const [kind, n, k, value, exp] = rows.slice(i, i + 5);
    let exact = 1n;
    let divisor = 1n;
    for (let j = 1; j <= k; j++) {
      exact *= BigInt(n + 1 - j);
      divisor *= BigInt(j);
    }
    if (kind % 2 === 1) {
      exact /= divisor;
    }
    const approx = BigInt(value) * 10n ** BigInt(exp);
    if (kind < 2) {
      expect(approx).toBe(exact);
    }
    if (kind >= 2) {
      expect(approx <= exact).toBe(true);
      expect((exact - approx) * 250n < exact).toBe(true);
    }
  }
});

test('stops climbing on the first net rise even with extra sensor outcomes', () => {
  expect(run(stairs.js)).toEqual([1, 3, 7, 9, 11]);
  // A down step and two up steps suffice, despite four further attempts being available.
  expect(run(stairs.js.replace('packed = 1;', 'packed = 126;'))).toEqual([
    3, 3, 7, 9, 11,
  ]);
});

test('carries through all three octal places and stops at their maximum', () => {
  const rows = run(octalCounter.js);
  expect(rows.length).toBe(512);
  expect(rows.slice(62, 66)).toEqual([76, 77, 100, 101]);
  expect(rows.at(-1)).toBe(777);
  expect(rows.every((n, i) => String(n) === i.toString(8))).toBe(true);
});

test('reconstructs both Pell coordinates and verifies the unit difference exactly', () => {
  const rows = run(pellSolutions.js);
  expect(rows.length).toBe(28);
  const unpack = (start) =>
    rows
      .slice(start, start + 3)
      .reduce((a, b) => a * 10000000n + BigInt(b), 0n);
  for (let i = 0; i < 28; i += 7) {
    const x = unpack(i + 1);
    const y = unpack(i + 4);
    expect(x * x - BigInt(rows[i]) * y * y).toBe(1n);
    expect(y > 0n).toBe(true);
  }
  expect(unpack(22)).toBe(159150073798980475849n);
});

test('includes every signed 32-bit Motzkin number and identifies all prime terms', () => {
  const rows = run(motzkinTerms.js);
  expect(rows).toEqual(motzkinTerms.expected);
  expect(rows.filter((n, i) => i % 2 === 0 && rows[i + 1] === 1)).toEqual([
    2, 127, 15511,
  ]);
  expect(rows.at(-2)).toBe(1129760415);
  const next = (49 * rows.at(-2) + 69 * rows.at(-4)) / 26;
  expect(next).toBe(3192727797);
  expect(next > 2147483647).toBe(true);
});

test('preserves repeated values and zero assignments through inspection and recall', () => {
  expect(run(recalledValues.js.replace('734218', '420042'))).toEqual([
    42, 0, 42, 42, 0, 42,
  ]);
  expect(run(recalledValues.js.replace('734218', '564109'))).toEqual([
    9, 41, 56, 56, 41, 9,
  ]);
});

test('displays the three parallel rows and omits unmatched tails', () => {
  expect(displayValues(parallelRows)).toEqual(['aA1', 'bB2', 'cC3']);
  for (const word of ['999897', '676665', '515049']) {
    expect(run(parallelRows.js.replace(word, word.slice(2)))).toEqual([
      976549, 986650,
    ]);
  }
});

test('retains the red-black invariants after every insertion and deletion', () => {
  const rows = run(medianTree.js.replace('let show = 0;', 'let show = 1;'));
  let cursor = 0;
  let key = 1;
  const keys = new Set();
  for (let event = 1; event <= 45; event++) {
    key = (key * 3) % 31;
    if (event <= 30) {
      keys.add(key);
    } else {
      keys.delete(key);
    }
    const boundary = cursor + keys.size * 2;
    const ordered = [...keys].sort((a, b) => a - b);
    function check(start, end, parentRed) {
      if (start === end) {
        return 1;
      }
      const mid = Math.floor((start + end) / 2);
      const red = rows[cursor + mid * 2 + 1];
      if (red !== 0 && red !== 1) {
        throw new Error('Invalid color');
      }
      if (rows[cursor + mid * 2] !== ordered[mid] || (parentRed && red)) {
        throw new Error('Invalid key or red child');
      }
      const left = check(start, mid, red);
      const right = check(mid + 1, end, red);
      if (left !== right) {
        throw new Error('Unequal black heights');
      }
      return left + 1 - red;
    }
    check(0, keys.size, true);
    cursor = boundary;
  }
  expect(cursor).toBe(rows.length);
});

test('specializes the two-argument cluster function without changing assignments', () => {
  const cases = [
    [2, 99351311],
    [1, 99351311],
    [2, 89881211],
    [2, 11889912],
  ];
  const calls = cases.map(
    ([k, data]) => `console.log(classify(${k}, ${data}));`
  );
  expect(run([classifySource, ...calls].join('\n'))).toEqual([
    1112, 1111, 1122, 1221,
  ]);
  const trace = seededClusters.js.replace(
    'if (size > 0) {',
    'console.log(labels); if (size > 0) {'
  );
  expect(run(trace)).toEqual([1122, 1112, 1112, 1112]);
});

test('formats ten rows of Sisyphus terms and reports each prime milestone', () => {
  const lines = displayValues(sisyphus);
  expect(lines.length).toBe(12);
  expect(lines.slice(0, 10).every((row) => row.split(' ').length === 10)).toBe(
    true
  );
  expect(lines.slice(0, 10).join(' ').split(' ').map(Number)).toEqual(
    sisyphus.expected.slice(0, 100)
  );
  expect(lines.slice(10)).toEqual([
    'Term 1000 = 990, highest prime 2273',
    'Term 10000 = 24975, highest prime 30713',
  ]);
});

test('requires strict triples and reaches all 65 known idoneal numbers', () => {
  const values = run(idoneal.js);
  // 8 = 1·2 + 2·2 + 1·2 has a repeated factor. 11 admits 1,2,3.
  expect(values.slice(0, 11)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]);
  expect(values.length).toBe(65);
  expect(values[49]).toBe(253);
  expect(values.slice(-3)).toEqual([1320, 1365, 1848]);
});

test('lays out Möbius terms and their partial sums in corresponding grids', () => {
  const terms = displayValues(mobius);
  const sums = displayValues(mertens);
  expect(terms.length).toBe(9);
  let total = 0;
  for (let i = 0; i < 9; i++) {
    const row = terms[i].trim().split(/\s+/u).map(Number);
    expect(row.length).toBe(11);
    expect(sums[i].trim().split(/\s+/u).map(Number)).toEqual(
      row.map((n) => {
        total += n;
        return total;
      })
    );
  }
  expect(sums.slice(9)).toEqual([
    'Zeros = 92',
    'Crossings = 59',
    'M(1000) = 2',
  ]);
});

test('counts one crossing for the consecutive zeros at M(39) and M(40)', () => {
  const values = run(mertens.js.replace('mertens(1000)', 'mertens(40)'));
  expect(values.slice(37, 40)).toEqual([-1, 0, 0]);
  expect(values.slice(-3)).toEqual([3, 2, 0]);
});

test('evaluates every power sum at eleven distinct integers and renders signed fractions', () => {
  const values = run(powerFormulas.js);
  let offset = 0;
  for (let p = 0; p < 10; p++) {
    let sum = 0;
    for (let n = 1; n <= 11; n++) {
      sum += n ** p;
      let scaled = 0;
      for (let j = 0; j <= p; j++) {
        const pair = offset + 2 * j;
        const coefficient = values[pair] * (2520 / values[pair + 1]);
        scaled += coefficient * n ** (p + 1 - j);
      }
      expect(scaled).toBe(2520 * sum);
    }
    offset += 2 * (p + 1);
  }
  expect(offset).toBe(values.length);
  const lines = displayValues(powerFormulas);
  expect(lines.length).toBe(10);
  expect(lines[0]).toBe('S_0(n) = n');
  expect(lines[5]).toBe('S_5(n) = n^6/6 + n^5/2 + 5*n^4/12 - n^2/12');
});

test('removes all powers shared with earlier differences across the ten radix pairs', () => {
  const values = run(zsigmondy.js);
  expect(values.length).toBe(100);
  expect(values.slice(0, 6)).toEqual([1, 3, 7, 5, 31, 1]);
  expect(values.slice(-10)).toEqual([
    2, 3, 109, 37, 6841, 13, 372709, 1513, 176149, 1661,
  ]);
});

test('includes one and squares, skips cubes and reaches the cubefree milestones', () => {
  const values = run(cubefree.js);
  expect(values.length).toBe(103);
  expect(values.slice(0, 9)).toEqual([1, 2, 3, 2, 5, 3, 7, 3, 5]);
  expect(values.slice(-3)).toEqual([109, 101, 1693]);
});

test('displays the lowest prime partitions and rejects four distinct primes summing to 20', () => {
  const rows = displayValues(primePartitions);
  expect(rows.slice(0, 4)).toEqual([
    '99809 = 99809',
    '18 = 5+13',
    '19 = 3+5+11',
    '20 has no partition into 4 distinct primes',
  ]);
  expect(rows[4].split('+').length).toBe(24);
  expect(rows.slice(-5)).toEqual([
    '22699 = 22699',
    '22699 = 2+22697',
    '22699 = 3+5+22691',
    '22699 = 2+3+43+22651',
    '40355 = 3+139+40213',
  ]);
});

test('searches the signed fourth-power range and applies the additional exponent-zero test', () => {
  const limit = 2147483647;
  expect(215 ** 4 + 215 + 1 <= limit).toBe(true);
  expect(216 ** 4 + 216 + 1 > limit).toBe(true);
  expect(run(quadSeeds.js)).toEqual([1, 2, 5, 6, 69, 131]);
  // The extra expression n + 2 excludes 2, 6 and 131 (133 = 7·19).
  expect(run(pentaSeeds.js)).toEqual([1, 5, 69]);
});

it('matches a normal distribution with mean one and standard deviation one half', () => {
  const values = normalVariates.expected.map((x) => x / 512);
  expect(values.length).toBe(1000);
  const mean = values.reduce((sum, x) => sum + x, 0) / values.length;
  const variance =
    values.reduce((sum, x) => sum + (x - mean) ** 2, 0) / values.length;
  expect(Math.abs(mean - 1) < 0.05).toBe(true);
  expect(Math.abs(Math.sqrt(variance) - 0.5) < 0.04).toBe(true);
  // Compare both sides of each empirical step against the integral of
  // the standard normal density on the output grid.
  let cumulative = 0;
  let distance = 0;
  const sorted = values.map((x) => (x - 1) * 2).sort((a, b) => a - b);
  let index = 0;
  for (let z = -5; z <= 5; z += 1 / 256) {
    distance = Math.max(distance, Math.abs(index / values.length - cumulative));
    while (sorted[index] === z) {
      index++;
    }
    distance = Math.max(distance, Math.abs(index / values.length - cumulative));
    cumulative +=
      Math.exp(-((z + 1 / 512) ** 2) / 2) / (256 * Math.sqrt(2 * Math.PI));
  }
  expect(index).toBe(1000);
  expect(distance < 0.05).toBe(true);
});
