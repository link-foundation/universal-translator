import { indent } from './primes.mjs';
import { lookup, select } from './packed.mjs';

// The same finite decimal cases are stored as mantissa and scale.
const decimals = [
  [9054054, 10000000],
  [518518, 1000000],
  [75, 100],
  [0, 10],
  [125, 1000],
  [72, 10],
  [100, 100],
];
export const decimalFraction = {
  pageid: 7275,
  revision: 420806,
  expected: [4527027, 5000000, 259259, 500000, 3, 4, 0, 1, 1, 8, 36, 5, 1, 1],
  js: `for (let sample = 0; sample < ${decimals.length}; sample++) {
  let packed = 0;
${indent(
  select(
    'sample',
    decimals.map(([n]) => n)
  )
)}
  const numerator = packed;
${indent(
  select(
    'sample',
    decimals.map(([, d]) => d)
  )
)}
  const denominator = packed;
  let a = numerator;
  let b = denominator;
  while (b > 0) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  console.log(Math.trunc(numerator / a));
  console.log(Math.trunc(denominator / a));
}`,
  // The only possible common prime factors are two and five.
  python: `sample = 0
while sample < ${decimals.length}:
${indent(
  lookup(
    'sample',
    decimals.map(([n]) => n)
  )
)}
    numerator = packed
${indent(
  lookup(
    'sample',
    decimals.map(([, d]) => d)
  )
)}
    denominator = packed
    factor = 2
    while factor <= 5:
        a = numerator % factor
        b = denominator % factor
        remaining = a + b
        while remaining == 0:
            numerator = numerator // factor
            denominator = denominator // factor
            a = numerator % factor
            b = denominator % factor
            remaining = a + b
        factor = factor + 3
    print(numerator)
    print(denominator)
    sample = sample + 1`,
};

const kelvin = [2100, 0, 27315, 37315, 31015];
export const temperature = {
  pageid: 9255,
  revision: 418543,
  expected: [
    2100, -25215, -42187, 3780, 0, -27315, -45967, 0, 27315, 0, 3200, 49167,
    37315, 10000, 21200, 67167, 31015, 3700, 9860, 55827,
  ],
  // All inputs and outputs are hundredths. Derive Fahrenheit via Rankine.
  js: `for (let sample = 0; sample < ${kelvin.length}; sample++) {
  let packed = 0;
${indent(select('sample', kelvin))}
  const celsius = packed - 27315;
  const rankine = Math.trunc(9 * packed / 5);
  console.log(packed);
  console.log(celsius);
  console.log(rankine - 45967);
  console.log(rankine);
}`,
  // Convert to Fahrenheit via Celsius, then shift the zero point.
  python: `sample = 0
while sample < ${kelvin.length}:
${indent(lookup('sample', kelvin))}
    celsius = packed - 27315
    fifth = celsius // 5
    delta = fifth * 9
    fahrenheit = delta + 3200
    rankine = fahrenheit + 45967
    print(packed)
    print(celsius)
    print(fahrenheit)
    print(rankine)
    sample = sample + 1`,
};

const pairs = [
  [200000, 450000],
  [-450000, 450000],
  [-850000, 900000],
  [-950000, 900000],
  [-450000, 1250000],
  [-450000, 1450000],
  [294803, -886381],
  [-783251, -1590360],
];
const column = (i) => pairs.map((pair) => pair[i] + 1800000);
export const bearings = {
  pageid: 11520,
  revision: 419274,
  expected: [
    250000, 900000, 1750000, -1750000, 1700000, -1700000, -1181184, -807109,
  ],
  // Both bearings are offset by half a turn. The common offset
  // cancels on subtraction. Keep the modulo dividend non-negative.
  js: `for (let sample = 0; sample < ${pairs.length}; sample++) {
  let packed = 0;
${indent(select('sample', column(0)))}
  const first = packed;
${indent(select('sample', column(1)))}
  const shifted = packed - first + 5400000;
  console.log(shifted % 3600000 - 1800000);
}`,
  python: `sample = 0
while sample < ${pairs.length}:
${indent(lookup('sample', column(0)))}
    start = packed
${indent(lookup('sample', column(1)))}
    delta = packed - start
    low = 0 - 1800000
    if delta < low:
        delta = delta + 3600000
    if delta > 1800000:
        delta = delta - 3600000
    print(delta)
    sample = sample + 1`,
};
