// Resolve the least solution with exact convergents. The reference
// stops by checking the equation itself in unbounded arithmetic.
import { lookup, select } from './packed.mjs';
const radicands = [61, 109, 181, 277];
function split(n) {
  return [
    Number(n / 100000000000000n),
    Number((n / 10000000n) % 10000000n),
    Number(n % 10000000n),
  ];
}
function solve(n) {
  const start = Math.floor(Math.sqrt(n));
  let a = start;
  let d = 1;
  let m = 0;
  let [p, x, q, y] = [0n, 1n, 1n, 0n];
  for (let i = 0; i < 100; i++) {
    [p, x] = [x, BigInt(a) * x + p];
    [q, y] = [y, BigInt(a) * y + q];
    if (x * x - BigInt(n) * y * y === 1n) {
      return [n, ...split(x), ...split(y)];
    }
    m = a * d - m;
    d = (n - m * m) / d;
    a = Math.floor((start + m) / d);
  }
  throw new Error('No solution within 100 terms');
}
export const pellSolutions = {
  pageid: 12226,
  revision: 413841,
  expected: radicands.flatMap(solve),
  js: `for (let index = 0; index < 4; index++) {
  let packed = 0;
  ${select('index', radicands).replaceAll('\n', '\n  ')}
  console.log(packed);
  let start = 1;
  while ((start + 1) * (start + 1) < packed) { start++; }
  for (let side = 0; side < 2; side++) {
    let a = start;
    let m = 0;
    let d = 1;
    let prior = side;
    let previous = 0;
    let past = 0;
    let low = 1 - side;
    let mid = 0;
    let high = 0;
    let count = 0;
    let done = 0;
    while (done === 0) {
      let bottom = a * low + prior;
      let center = a * mid + previous + Math.trunc(bottom / 10000000);
      let top = a * high + past + Math.trunc(center / 10000000);
      prior = low;
      previous = mid;
      past = high;
      low = bottom % 10000000;
      mid = center % 10000000;
      high = top;
      m = d * a - m;
      d = Math.trunc((packed - m * m) / d);
      a = Math.trunc((start + m) / d);
      count++;
      if (d === 1) {
        if (count % 2 === 0) { done = 1; }
      }
    }
    console.log(high);
    console.log(mid);
    console.log(low);
  }
}`,
  python: `index = 0
while index < 4:
    packed = 0
    ${lookup('index', radicands).replaceAll('\n', '\n    ')}
    print(packed)
    root = 1
    square = 1
    while square < packed:
        root = root + 1
        square = root * root
    root = root - 1
    side = 0
    while side < 2:
        low = 1
        mid = 0
        high = 0
        oldlow = 0
        oldmid = 0
        oldhigh = 0
        length = 0
        done = 0
        while done == 0:
            offset = 0
            divisor = 1
            step = 0
            term = 0
            scanning = 1
            while scanning == 1:
                sum = root + offset
                term = sum // divisor
                multiple = divisor * term
                offset = multiple - offset
                difference = offset * offset
                difference = packed - difference
                divisor = difference // divisor
                step = step + 1
                if length == 0:
                    if divisor == 1:
                        parity = step % 2
                        if parity == 0:
                            length = step
                if step == length:
                    scanning = 0
            product = term * low
            bottom = product + oldlow
            carry = bottom // 10000000
            product = term * mid
            center = product + oldmid
            center = center + carry
            carry = center // 10000000
            product = term * high
            top = product + oldhigh
            top = top + carry
            oldlow = low
            oldmid = mid
            oldhigh = high
            low = bottom % 10000000
            mid = center % 10000000
            high = top
            length = length - 1
            if length == side:
                done = 1
        print(high)
        print(mid)
        print(low)
        side = side + 1
    index = index + 1`,
};
