import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';
const observations = [1, 6, 17, 34, 57, 86, 121, 162, 209, 262, 321];

// On x=0..10 the centered basis 1,t,t²−10 with t=x−5 is orthogonal.
export const regression = {
  pageid: 803,
  revision: 414410,
  expected: [3, 2, 1],
  js: `let total = 0;
let odd = 0;
let even = 0;
let norm = 0;
let square = 0;
for (let x = 0; x < 11; x++) {
  let packed = 0;
${indent(select('x', observations))}
  const t = x - 5;
  const factor = t * t - 10;
  total += packed;
  odd += packed * t;
  even += packed * factor;
  norm += t * t;
  square += factor * factor;
}
const a = Math.trunc(even / square);
const slope = Math.trunc(odd / norm);
console.log(a);
console.log(slope - 10 * a);
console.log(Math.trunc(total / 11) - 5 * slope + 15 * a);`,
  // Eliminate the intercept in the uncentered normal equations.
  python: `index = 0
total = 0
linear = 0
quadratic = 0
cross = 0
variance = 0
spread = 0
while index < 11:
${indent(lookup('index', observations))}
    square = index * index
    x = index - 5
    y = square - 35
    term = x * packed
    linear = linear + term
    term = y * packed
    quadratic = quadratic + term
    term = x * y
    cross = cross + term
    term = x * x
    variance = variance + term
    term = y * y
    spread = spread + term
    total = total + packed
    index = index + 1
left = variance * spread
right = cross * cross
det = left - right
left = variance * quadratic
right = cross * linear
num = left - right
a = num // det
left = spread * linear
right = cross * quadratic
num = left - right
b = num // det
c = total // 11
term = a * 35
c = c - term
term = b * 5
c = c - term
print(a)
print(b)
print(c)`,
};
