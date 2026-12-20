import { lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

export const cubicRoots = {
  pageid: 975,
  revision: 413884,
  expected: [0, 1, 1, 1, 2, 1],
  // Check a grid of quarter steps. The numerator over 64 is an
  // integer and the three zero crossings all land exactly on the grid.
  js: `let quarter = 0 - 12;
while (quarter <= 16) {
  const value = quarter * (quarter * (quarter - 12) + 32);
  if (value === 0) {
    console.log(Math.trunc(quarter / 4));
    console.log(1);
  }
  quarter++;
}`,
  // Check integer steps via finite differences. For x(x-1)(x-2)
  // the first two differences are 3x(x-1) and 6x, the third is 6.
  python: `x = 0 - 3
first = x - 1
second = x - 2
pair = x * first
value = pair * second
delta = pair * 3
change = x * 6
exact = 1
while x <= 4:
    if value == 0:
        print(x)
        print(exact)
    value = value + delta
    delta = delta + change
    change = change + 6
    x = x + 1`,
};

const radicands = [2, 3, 7, 9, 0];
export const rootDigits = {
  pageid: 13071,
  revision: 420457,
  expected: radicands.flatMap((n) =>
    [...Math.sqrt(n).toFixed(9).replace('.', '').slice(0, 8)].map(Number)
  ),
  // Bring down a pair of zeros each time. Search from 9 down for
  // the largest digit d with d(20p+d) no greater than the remainder.
  js: `for (let sample = 0; sample < ${radicands.length}; sample++) {
  let packed = 0;
${indent(select('sample', radicands))}
  let partial = 0;
  let remainder = packed;
  for (let index = 0; index < 8; index++) {
    let digit = 9;
    const trial = partial * 20;
    while ((trial + digit) * digit > remainder) {
      digit--;
    }
    console.log(digit);
    remainder -= (trial + digit) * digit;
    partial = partial * 10 + digit;
    if (index < 7) {
      remainder *= 100;
    }
  }
}`,
  // Generate the same digits by subtracting consecutive odd
  // increments between squares. Keep twice the partial root.
  python: `sample = 0
while sample < ${radicands.length}:
${indent(lookup('sample', radicands))}
    twice = 0
    remaining = 8
    while remaining > 0:
        twice = twice * 10
        difference = twice + 1
        digit = 0
        while difference <= packed:
            packed = packed - difference
            difference = difference + 2
            digit = digit + 1
        print(digit)
        twice = difference - 1
        remaining = remaining - 1
        if remaining > 0:
            packed = packed * 100
    sample = sample + 1`,
};
