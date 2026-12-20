import { select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const cases = [
  [10, 2],
  [146, 3],
  [15, 10],
  [0, 2],
  [1, 3],
  [8, 2],
  [100, 10],
];
const inputs = cases.map(([n, b]) => n * 100 + b);

export const negativeRadix = {
  pageid: 11513,
  revision: 418287,
  expected: [11110, 10, 21102, 146, 195, 15, 0, 0, 1, 1, 11000, 8, 100, 100],
  // Pair digits into a positive radix b*b. A nonzero high digit
  // borrows from the next pair since its place value is negative.
  js: `for (let sample = 0; sample < ${inputs.length}; sample++) {
  let packed = 0;
${indent(select('sample', inputs))}
  const base = packed % 100;
  let value = Math.trunc(packed / 100);
  let encoded = 0;
  let scale = 1;
  while (value > 0) {
    const low = value % base;
    value = Math.trunc(value / base);
    let high = value % base;
    value = Math.trunc(value / base);
    if (high > 0) {
      high = base - high;
      value++;
    }
    encoded += scale * (10 * high + low);
    scale *= 100;
  }
  console.log(encoded);
  let restored = 0;
  let weight = 1;
  while (encoded > 0) {
    restored += weight * (encoded % 10);
    weight = 0 - weight * base;
    encoded = Math.trunc(encoded / 10);
  }
  console.log(restored);
}`,
  // Keep the sign separate so all remainder operands stay nonnegative.
  // Read the finished digits from the leading end for Horner evaluation.
  python: `sample = 0
while sample < ${inputs.length}:
${indent(lookup('sample', inputs))}
    base = packed % 100
    magnitude = packed // 100
    negative = 0
    place = 1
    encoded = 0
    while magnitude > 0:
        digit = magnitude % base
        magnitude = magnitude // base
        if negative == 1:
            if digit > 0:
                digit = base - digit
                magnitude = magnitude + 1
        negative = 1 - negative
        term = digit * place
        encoded = encoded + term
        place = place * 10
    print(encoded)
    value = 0
    while place > 1:
        place = place // 10
        digit = encoded // place
        encoded = encoded % place
        product = value * base
        value = digit - product
    print(value)
    sample = sample + 1`,
};
