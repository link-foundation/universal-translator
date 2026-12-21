import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

const regions = [
  1, 2, 4, 8, 16, 31, 57, 99, 163, 256, 386, 562, 794, 1093, 1471, 1941, 2517,
  3214, 4048, 5036,
];
export const moser = {
  pageid: 21574,
  revision: 418611,
  expected: regions.flatMap((n) => [n, n]),
  // Evaluate the quartic and count chords plus crossings independently.
  js: `for (let n = 1; n <= 20; n++) {
  const numerator = (((n - 6) * n + 23) * n - 18) * n + 24;
  console.log(Math.trunc(numerator / 24));
  let count = 1;
  for (let a = 1; a < n; a++) {
    for (let b = a + 1; b <= n; b++) {
      count++;
      for (let c = b + 1; c < n; c++) {
        count += n - c;
      }
    }
  }
  console.log(count);
}`,
  // Pascal recurrence for C(n,2), C(n,4), followed by an independent
  // finite-difference recurrence for the number of regions.
  python: `n = 0
pairs = 0
triples = 0
quads = 0
value = 1
first = 0
second = 1
third = 0
while n < 20:
    quads = quads + triples
    triples = triples + pairs
    pairs = pairs + n
    n = n + 1
    total = pairs + quads
    total = total + 1
    print(total)
    value = value + first
    first = first + second
    second = second + third
    third = third + 1
    print(value)`,
};

const columns = [
  [1, 2, 3],
  [1],
  [2, 2],
  [4, 1, 1],
  [2, 2, 2],
  [1, 1, 1, 1],
  [3, 1, 2, 2],
];
const words = columns.map((heights) => pack([heights.length, ...heights], 10));
export const lanterns = {
  pageid: 14271,
  revision: 420895,
  expected: [60, 1, 6, 30, 90, 24, 1680],
  // Add each column by choosing positions for its bottom-to-top order.
  js: `for (let sample = 0; sample < ${words.length}; sample++) {
  let packed = 0;
${indent(select('sample', words))}
  const count = packed % 10;
  let length = 0;
  let ways = 1;
  for (let col = 0; col < count; col++) {
    packed = Math.trunc(packed / 10);
    const height = packed % 10;
    for (let k = 1; k <= height; k++) {
      length++;
      ways = Math.trunc(ways * length / k);
    }
  }
  console.log(ways);
}`,
  // Divide all permutations by the orders of the lanterns per column.
  python: `sample = 0
while sample < ${words.length}:
${indent(lookup('sample', words))}
    count = packed % 10
    total = 0
    divisor = 1
    while count > 0:
        packed = packed // 10
        height = packed % 10
        total = total + height
        while height > 1:
            divisor = divisor * height
            height = height - 1
        count = count - 1
    product = 1
    while total > 1:
        product = product * total
        total = total - 1
    answer = product // divisor
    print(answer)
    sample = sample + 1`,
};
