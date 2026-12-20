import { select, lookup } from './packed.mjs';
const pairs = [
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 1],
  [6, 1],
  [7, 1],
  [3, 2],
  [5, 3],
  [7, 3],
  [7, 5],
];
const inputs = pairs.map(([a, b]) => 10 * a + b);
function coprime(a, b) {
  while (b !== 0) {
    [a, b] = [b, a % b];
  }
  return a === 1;
}
function sequence([a, b]) {
  const earlier = [];
  return Array.from({ length: 10 }, (_, i) => {
    const value = a ** (i + 1) - b ** (i + 1);
    let best = 1;
    for (let d = 1; d * d <= value; d++) {
      if (value % d === 0) {
        for (const candidate of [d, value / d]) {
          if (
            candidate > best &&
            earlier.every((term) => coprime(term, candidate))
          ) {
            best = candidate;
          }
        }
      }
    }
    earlier.push(value);
    return best;
  });
}
export const zsigmondy = {
  pageid: 18178,
  revision: 417748,
  expected: pairs.flatMap(sequence),
  js: `function greatest(a, b, n) {
  let left = 1;
  let right = 1;
  for (let k = 1; k <= n; k++) {
    left = left * a;
    right = right * b;
  }
  let answer = left - right;
  let first = 1;
  let second = 1;
  for (let m = 1; m < n; m++) {
    first = first * a;
    second = second * b;
    let common = first - second;
    while (common > 1) {
      let x = answer;
      let y = common;
      while (y > 0) {
        const rem = x % y;
        x = y;
        y = rem;
      }
      common = x;
      answer = Math.trunc(answer / common);
    }
  }
  return answer;
}
for (let index = 0; index < 10; index++) {
  let packed = 0;
  ${select('index', inputs).replaceAll('\n', '\n  ')}
  const base = Math.trunc(packed / 10);
  const sub = packed % 10;
  for (let power = 1; power <= 10; power++) {
    const value = greatest(base, sub, power);
    console.log(value);
  }
}`,
  python: `index = 0
while index < 10:
    packed = 0
    ${lookup('index', inputs).replaceAll('\n', '\n    ')}
    base = packed // 10
    sub = packed % 10
    high = 1
    low = 1
    n = 1
    while n <= 10:
        high = high * base
        low = low * sub
        result = high - low
        first = high
        second = low
        k = n
        while k > 1:
            first = first // base
            second = second // sub
            difference = first - second
            x = difference
            y = result
            while y > 0:
                remain = x % y
                x = y
                y = remain
            if x == 1:
                k = k - 1
            if x > 1:
                result = result // x
                first = first * base
                second = second * sub
        print(result)
        n = n + 1
    index = index + 1`,
};
