import { lookup, pack, select } from './packed.mjs';

const rows = [
  [25, 22, 13],
  [28, 22, 10],
  [13, 13, 13],
  [23, 19, 9],
  [17, 11, 8],
];
const packedRows = rows.map((row) => pack(row, 32));
// For two degrees of freedom the upper tail is exp(-statistic/2).
const expected = rows.map((row) => {
  const mean = row.reduce((a, b) => a + b) / 3;
  const statistic = row.reduce((sum, n) => sum + (n - mean) ** 2 / mean, 0);
  return Number(Math.exp(-statistic / 2) >= 0.05);
});

export const pearson = {
  pageid: 2510,
  revision: 414573,
  expected,
  js: `function plausible(total, sumsq) {
  return Math.trunc((119830 * total) / (59915 * total + 1 + 10000 * (3 * sumsq - total * total)));
}
for (let i = 0; i < 5; i++) {
  let packed = 0;
  ${select('i', packedRows).replaceAll('\n', '\n  ')}
  let total = 0;
  let sumsq = 0;
  for (let j = 0; j < 3; j++) {
    const n = packed % 32;
    total += n;
    sumsq += n * n;
    packed = Math.trunc(packed / 32);
  }
  console.log(plausible(total, sumsq));
}`,
  python: `i = 0
while i < 5:
    packed = 0
    ${lookup('i', packedRows).replaceAll('\n', '\n    ')}
    counts = packed
    total = 0
    while counts > 0:
        n = counts % 32
        total = total + n
        counts = counts // 32
    sum = 0
    j = 0
    while j < 3:
        n = packed % 32
        triple = n * 3
        diff = triple - total
        term = diff * diff
        sum = sum + term
        packed = packed // 32
        j = j + 1
    statistic = sum * 10000
    limit = total * 179745
    result = 0
    if statistic < limit:
        result = 1
    print(result)
    i = i + 1`,
};
