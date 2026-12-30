// Reference uses the minimum excluded value definition for every pair.
// Build the small basis of the Python program from that same definition.
import { pack, lookup } from './packed.mjs';
function mex(options) {
  let n = 0;
  while (options.has(n)) {
    n++;
  }
  return n;
}
const table = [];
const rows = [];
for (let i = 0; i < 16; i++) {
  const row = [];
  for (let j = 0; j < 16; j++) {
    const options = new Set();
    for (let m = 0; m < i; m++) {
      for (let n = 0; n < j; n++) {
        options.add(table[m][j] ^ row[n] ^ table[m][n]);
      }
    }
    const value = mex(options);
    row.push(value);
    rows.push(i ^ j, value);
  }
  table.push(row);
}
const powers = [1, 2, 4, 8];
const basis = powers.map((i) =>
  pack(
    powers.map((j) => table[i][j]),
    16
  )
);
export const nimbers = {
  pageid: 12904,
  narrowRocqState: true,
  revision: 420450,
  expected: [...rows, 1, 32768],
  js: `for (let index = 0; index <= 256; index++) {
  let a = Math.trunc(index / 16);
  let b = index % 16;
  if (index === 256) {
    a = 65536;
    b = a + 1;
  }
  let u = a;
  let v = b;
  let sum = 0;
  let scale = 1;
  while (u + v > 0) {
    sum += (u + v) % 2 * scale;
    u = Math.trunc(u / 2);
    v = Math.trunc(v / 2);
    scale *= 2;
  }
  console.log(sum);
  let x = 1;
  let product = 0;
  while (x <= a) {
    if (Math.trunc(a / x) % 2 === 1) {
      let y = 1;
      while (y <= b) {
        if (Math.trunc(b / y) % 2 === 1) {
          let small = x;
          let big = y;
          if (y < x) { small = y; big = x; }
          let term = big;
          if (small > 1) {
            if (small === big) { term = big + Math.trunc(big / 2); }
            if (small < big) { term = 8; }
            if (big === 8) {
              if (small === 2) { term = 12; }
              if (small === 4) { term = 11; }
              if (small === 8) { term = 13; }
            }
          }
          let old = product;
          product = 0;
          let place = 1;
          while (old + term > 0) {
            product += (old + term) % 2 * place;
            old = Math.trunc(old / 2);
            term = Math.trunc(term / 2);
            place *= 2;
          }
        }
        y *= 2;
      }
    }
    x *= 2;
  }
  console.log(product);
}`,
  python: `a = 0
while a < 16:
    b = 0
    while b < 16:
        left = a
        row = 0
        acc = 0
        while left > 0:
            packed = 0
            ${lookup('row', basis).replaceAll('\n', '\n            ')}
            flag = left % 2
            if flag == 1:
                right = b
                while right > 0:
                    test = right % 2
                    if test == 1:
                        word = packed % 16
                        weight = 1
                        while word > 0:
                            bit = word % 2
                            digit = weight * bit
                            acc = acc + digit
                            weight = weight * 20
                            word = word // 2
                    packed = packed // 16
                    right = right // 2
            row = row + 1
            left = left // 2
        u = a
        v = b
        place = 1
        sum = 0
        product = 0
        while place < 16:
            temp = u + v
            parity = temp % 2
            delta = parity * place
            sum = sum + delta
            u = u // 2
            v = v // 2
            odd = acc % 2
            inc = odd * place
            product = product + inc
            acc = acc // 20
            place = place * 2
        print(sum)
        print(product)
        b = b + 1
    a = a + 1
fermat = 65536
next = fermat + 1
difference = next - fermat
print(difference)
triple = fermat * 3
square = triple // 2
extra = difference * fermat
answer = square - extra
print(answer)`,
};
