import { indent } from './primes.mjs';
import { lookup, select } from './packed.mjs';

// Each pair specifies x² − Bx + C. Roots are represented as
// (real numerator, imaginary numerator, common denominator).
const coefficients = [
  [1000000000, 1],
  [5, 6],
  [2, 1],
  [0, 9],
  [4, 13],
];
const bs = coefficients.map(([b]) => b);
const cs = coefficients.map(([, c]) => c);
export const quadratic = {
  pageid: 1484,
  revision: 420482,
  expected: [
    1000000000, 0, 1, 1, 0, 1000000000, 3, 0, 1, 6, 0, 3, 1, 0, 1, 1, 0, 1, 0,
    3, 1, 0, -3, 1, 2, 3, 1, 2, -3, 1,
  ],
  // Compute the large root by addition, then use the product C
  // for the small root. Scale the large test by 100000 before
  // squaring. Its scaled 4C term rounds to zero.
  js: `for (let sample = 0; sample < ${coefficients.length}; sample++) {
  let packed = 0;
${indent(select('sample', bs))}
  const magnitude = packed;
${indent(select('sample', cs))}
  const constant = packed;
  let scale = 1;
  if (magnitude > 40000) {
    scale = 100000;
  }
  const normalized = Math.trunc(magnitude / scale);
  const correction = Math.trunc(Math.trunc(4 * constant / scale) / scale);
  let discriminant = normalized * normalized - correction;
  let imaginary = 0;
  if (discriminant < 0) {
    imaginary = 1;
    discriminant = 0 - discriminant;
  }
  let lower = 0;
  let upper = 40000;
  while (upper - lower > 1) {
    const middle = Math.trunc((upper + lower) / 2);
    if (middle * middle <= discriminant) {
      lower = middle;
    } else {
      upper = middle;
    }
  }
  if (imaginary === 1) {
    const real = Math.trunc(magnitude / 2);
    const part = Math.trunc(lower / 2);
    console.log(real);
    console.log(part);
    console.log(1);
    console.log(real);
    console.log(0 - part);
    console.log(1);
  } else {
    const large = Math.trunc((magnitude + lower * scale) / 2);
    console.log(large);
    console.log(0);
    console.log(1);
    console.log(constant);
    console.log(0);
    console.log(large);
  }
}`,
  // Use Vieta's sum and product to locate the larger root from
  // above. Once C ≤ (B−1)/2 the larger root rounds to B, and this
  // branch avoids forming any large squares. Complete the square
  // around the real midpoint for conjugate pairs.
  python: `sample = 0
while sample < ${coefficients.length}:
${indent(lookup('sample', bs))}
    b = packed
${indent(lookup('sample', cs))}
    c = packed
    zero = 0
    one = 1
    twice = c * 2
    limit = b - 1
    large = b
    part = 0
    middle = b // 2
    if twice > limit:
        upper = b - middle
        maximum = middle * upper
        if maximum < c:
            gap = c - maximum
            square = 0
            while square < gap:
                part = part + 1
                square = part * part
        if c <= maximum:
            product = 0
            while product < c:
                large = large - 1
                small = b - large
                product = large * small
    if part == 0:
        print(large)
        print(zero)
        print(one)
        print(c)
        print(zero)
        print(large)
    if part > 0:
        print(middle)
        print(part)
        print(one)
        print(middle)
        negative = zero - part
        print(negative)
        print(one)
    sample = sample + 1`,
};
