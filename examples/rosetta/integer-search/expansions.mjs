import { sequence } from './primes.mjs';

const weight = (n) => n.toString(2).replaceAll('0', '').length;
const candidates = sequence(60, 0);

// Each consecutive even/odd pair contains one number of each parity.
// Split the powers at bit 23 so each limb still fits after tripling.
export const population = {
  pageid: 10001,
  revision: 420108,
  expected: [
    ...sequence(30, 0).map((k) => weight(3n ** BigInt(k))),
    ...candidates.filter((n) => weight(n) % 2 === 0),
    ...candidates.filter((n) => weight(n) % 2 === 1),
  ],
  js: `function population(upper, lower) {
  let bits = 0;
  let left = upper;
  let right = lower;
  while (left + right > 0) {
    bits += left % 2 + right % 2;
    left = Math.trunc(left / 2);
    right = Math.trunc(right / 2);
  }
  return bits;
}

let high = 0;
let low = 1;
for (let group = 0; group < 3; group++) {
  for (let index = 0; index < 30; index++) {
    if (group > 0) {
      high = 0;
      low = index;
    }
    const count = population(high, low);
    if (group === 0) {
      console.log(count);
      high = high * 3 + Math.trunc(low * 3 / 8388608);
      low = low * 3 % 8388608;
    }
    if (group > 0) {
      console.log(index * 2 + (count + group - 1) % 2);
    }
  }
}`,
  // Scan both lists directly. Count pairs of bits in base 2^24 limbs.
  python: `group = 0
while group < 3:
    high = 0
    low = 0
    if group == 0:
        low = 1
    needed = 30
    while needed > 0:
        bits = 0
        part = high
        phase = 0
        while phase < 2:
            while part > 0:
                digit = part % 4
                if digit > 0:
                    bits = bits + 1
                if digit == 3:
                    bits = bits + 1
                part = part // 4
            part = low
            phase = phase + 1
        if group == 0:
            print(bits)
            needed = needed - 1
            high = high * 3
            low = low * 3
            carry = low // 16777216
            high = high + carry
            low = low % 16777216
        if group > 0:
            parity = bits % 2
            parity = parity + 1
            if parity == group:
                print(low)
                needed = needed - 1
            low = low + 1
    group = group + 1`,
};

const fractions = [
  [1, 149],
  [1, 6],
  [7, 2],
  [8, 4],
  [22, 7],
];

// Record the first occurrence of each remainder independently of the
// constant-space algorithms. 10 separates decimal digits from the period.
function expansion([top, bottom]) {
  const seen = new Map();
  const digits = [];
  let rest = top % bottom;
  while (rest && !seen.has(rest)) {
    seen.set(rest, digits.length);
    rest *= 10;
    digits.push(Math.floor(rest / bottom));
    rest %= bottom;
  }
  return [
    Math.floor(top / bottom),
    ...digits,
    10,
    rest ? digits.length - seen.get(rest) : 0,
  ];
}

export const division = {
  pageid: 13882,
  revision: 420837,
  expected: fractions.flatMap(expansion),
  // The recurring suffix starts when the remainder is a multiple of
  // the largest factor of the denominator containing only twos and fives.
  js: `function divide(top, bottom) {
  console.log(Math.trunc(top / bottom));
  let factor = bottom;
  while (factor % 2 === 0) {
    factor = Math.trunc(factor / 2);
  }
  while (factor % 5 === 0) {
    factor = Math.trunc(factor / 5);
  }
  let rest = top % bottom;
  let period = 0;
  let start = 0;
  while (rest > 0) {
    if (start === 0 && rest % Math.trunc(bottom / factor) === 0) {
      start = rest;
    }
    if (start > 0) {
      period++;
    }
    console.log(Math.trunc(rest * 10 / bottom));
    rest = rest * 10 % bottom;
    if (rest === start) {
      rest = 0;
    }
  }
  console.log(10);
  return period;
}

for (let sample = 0; sample < 5; sample++) {
  let numerator = 1;
  let denominator = 149;
${fractions
  .slice(1)
  .map(
    ([a, b], i) => `  if (sample === ${i + 1}) {
    numerator = ${a};
    denominator = ${b};
  }`
  )
  .join('\n')}
  const size = divide(numerator, denominator);
  console.log(size);
}`,
  // Floyd's cycle detection finds the first recurring remainder. A
  // terminal remainder of zero has no period and produces no more digits.
  python: `sample = 0
while sample < 5:
${fractions
  .map(
    ([a, b], i) => `    if sample == ${i}:
        top = ${a}
        bottom = ${b}`
  )
  .join('\n')}
    whole = top // bottom
    print(whole)
    rest = top % bottom
    slow = rest * 10
    slow = slow % bottom
    fast = slow * 10
    fast = fast % bottom
    while slow != fast:
        slow = slow * 10
        slow = slow % bottom
        fast = fast * 100
        fast = fast % bottom
    while rest != slow:
        rest = rest * 10
        digit = rest // bottom
        print(digit)
        rest = rest % bottom
        slow = slow * 10
        slow = slow % bottom
    length = 0
    while rest > 0:
        rest = rest * 10
        digit = rest // bottom
        print(digit)
        length = length + 1
        rest = rest % bottom
        if rest == slow:
            rest = 0
    separator = 10
    print(separator)
    print(length)
    sample = sample + 1`,
};
