import { select, lookup, pack } from './packed.mjs';
import { indent } from './primes.mjs';

const examples = [
  [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
  ],
  [
    [1, 0, 0, 1],
    [9, 0, 3, 4],
  ],
  [
    [0, 0, 0, 0],
    [1, 3, 5, 7],
  ],
  [
    [2, 5, 2, 5],
    [6, 1, 4, 8],
  ],
];
const words = examples.map((pair) => pair.flat());
export const strassen = {
  pageid: 13049,
  revision: 417653,
  // Classical multiplication supplies the oracle for each order-two
  // product. The programs use seven scalar products per example.
  expected: examples.flatMap(([[a, b, c, d], [e, f, g, h]]) => [
    a * e + b * g,
    a * f + b * h,
    c * e + d * g,
    c * f + d * h,
  ]),
  js: `for (let sample = 0; sample < ${words.length}; sample++) {
  let packed = 0;
${indent(
  select(
    'sample',
    words.map((row) => pack(row, 10))
  )
)}
${[...'abcdefgh']
  .map(
    (letter) => `  const ${letter} = packed % 10;
  packed = Math.trunc(packed / 10);`
  )
  .join('\n')}
  const p = (a + d) * (e + h);
  const q = (c + d) * e;
  const r = a * (f - h);
  const s = d * (g - e);
  const t = (a + b) * h;
  const u = (c - a) * (e + f);
  const v = (b - d) * (g + h);
  console.log(p + s - t + v);
  console.log(r + t);
  console.log(q + s);
  console.log(p - q + r + u);
}`,
  // Strassen-Winograd schedule with reused sums.
  python: `sample = 0
while sample < ${words.length}:
${indent(
  lookup(
    'sample',
    words.map((row) => Number(row.join('')))
  )
)}
${[...'hgfedcba']
  .map(
    (letter) => `    ${letter} = packed % 10
    packed = packed // 10`
  )
  .join('\n')}
    lower = c + d
    delta = lower - a
    gap = a - c
    extra = b - delta
    upper = f - e
    diff = h - upper
    slope = h - f
    tail = diff - g
    p = a * e
    q = b * g
    r = extra * h
    s = d * tail
    t = lower * upper
    u = delta * diff
    v = gap * slope
    corner = p + q
    print(corner)
    common = p + u
    row = common + t
    right = row + r
    print(right)
    column = common + v
    bottom = column - s
    print(bottom)
    finalcell = column + t
    print(finalcell)
    sample = sample + 1`,
};
