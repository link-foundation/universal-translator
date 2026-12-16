// Use a sieve and decimal strings as an oracle independent of both programs.
import { prime, indent } from './primes.mjs';

const contains = [];
const bookends = [];
const oneOdd = [];
for (let n = 2; n < 1000000; n++) {
  if (prime(n)) {
    const decimal = String(n);
    if (decimal.includes('123')) {
      contains.push(n);
    }
    if (decimal.startsWith('3') && decimal.endsWith('3')) {
      bookends.push(n);
    }
    if (decimal.match(/[13579]/gu)?.length === 1) {
      oneOdd.push(n);
    }
  }
}

const rows = (values, limit) => [
  ...values.filter((value) => value < limit),
  values.length,
];

// Candidates are odd and greater than five. In each block starting at
// 7 + 30k only these eight offsets can be prime. The largest divisor
// checked in the first block is below 7 squared, so a candidate never
// divides itself, even in the final partially needed block.
const wheel = [
  [0, 4],
  [6, 10],
  [12, 16],
  [22, 24],
];
const screenPairs = wheel
  .map(
    ([a, b]) => `(value % (factor + ${a})) * (value % (factor + ${b})) === 0`
  )
  .join(' || ');
const test = `function isPrime(value) {
  if (value % 3 === 0 || value % 5 === 0) {
    return 0;
  }
  for (let factor = 7; factor * factor <= value; factor += 30) {
    if (${screenPairs}) {
      return 0;
    }
  }
  return 1;
}

`;

function count(limit) {
  return `if (isPrime(n) === 1) {
      if (n < ${limit}) {
        console.log(n);
      }
      total++;
    }`;
}

// Multiply at most three remainders at a time to keep every intermediate
// within signed 32 bits for the one-million bound.
const groups = [
  [7, 11, 13],
  [17, 19, 23],
  [29, 31],
];
const screen = groups
  .map((group) => {
    const tests = group.flatMap((offset, index) => [
      `other = factor + ${offset}`,
      ...(index === 0
        ? ['product = number % other']
        : ['residue = number % other', 'product = product * residue']),
    ]);
    return [...tests, 'if product == 0:', '    candidate = 0'].join('\n');
  })
  .join('\n');

function check(limit) {
  return `candidate = number
residue = number % 3
if residue == 0:
    candidate = 0
residue = number % 5
if residue == 0:
    candidate = 0
factor = 0
square = 49
while square <= candidate:
${indent(screen)}
    factor = factor + 30
    other = factor + 7
    square = other * other
if candidate > 0:
    if candidate < ${limit}:
        print(candidate)
    total = total + 1`;
}

// Strides from 7 through one period of the residues coprime to 30.
// Each divisor temporary is consumed by exactly the next remainder.
// The first eight trial divisors are fixed. Their first five remainders
// have product at most 6*10*12*16*18, safely below 2^31.
const initialScreen = [
  [7, 11, 13, 17, 19],
  [23, 29, 31],
]
  .map((group) =>
    [
      ...group.flatMap((divisor, i) =>
        i === 0
          ? [`product = number % ${divisor}`]
          : [`residue = number % ${divisor}`, 'product = product * residue']
      ),
      'if product == 0:',
      '    candidate = 0',
    ].join('\n')
  )
  .join('\n');
const wheelScreen = screen.replaceAll('other', 'divisor');
export const primePatterns = [
  {
    pageid: 13996,
    revision: 420635,
    expected: [104743],
    sqlTemporaries: ['divisor', 'residue'],
    js: `let total = 3;
let n = 7;
let stride = 4;
while (total < 10001) {
  let value = n;
  if (n % 5 === 0) {
    value = 0;
  }
  for (let factor = 7; factor * factor <= value; factor += 30) {
    if (${screenPairs}) {
      value = 0;
    }
  }
  if (value > 0) {
    total++;
    if (total === 10001) {
      console.log(n);
    }
  }
  n += stride;
  stride = 6 - stride;
}`,
    // Eleven primes through 31 precede the first residue of the next wheel.
    python: `left = 9990
number = 37
strides = 62642424
answer = 0
while left > 0:
    candidate = number
${indent(initialScreen)}
    factor = 30
    square = 1369
    while square <= candidate:
${indent(wheelScreen, 2)}
        factor = factor + 30
        other = factor + 7
        square = other * other
    if candidate > 0:
        left = left - 1
        answer = candidate
    stride = strides % 10
    number = number + stride
    strides = strides // 10
    stride = stride * 10000000
    strides = strides + stride
print(answer)`,
  },
  {
    pageid: 13722,
    revision: 420748,
    expected: rows(contains, 100000),
    // Select the range of odd suffixes for each four-digit prefix.
    js: `${test}let total = 0;
for (let prefix = 0; prefix < 10000; prefix++) {
  let first = 1;
  let bound = 0;
  if (prefix % 10 === 1) {
    first = 23;
    bound = 24;
  }
  if (prefix % 100 === 12) {
    first = 31;
    bound = 40;
  }
  if (prefix % 1000 === 123) {
    bound = 100;
  }
  if (Math.trunc(prefix / 10) === 123) {
    first = 1;
    bound = 100;
  }
  for (let n = prefix * 100 + first; n < prefix * 100 + bound; n += 2) {
    ${count(100000)}
  }
}
console.log(total);`,
    // Split at thousands instead. Prefix 123 covers every suffix once.
    python: `total = 0
block = 0
while block < 1000:
    base = block * 1000
    number = base + 123
    bound = base + 124
    tail = block % 10
    if tail == 1:
        bound = base + 240
    tail = block % 100
    if tail == 12:
        bound = base + 400
    if block == 123:
        number = base + 1
        bound = base + 1000
    while number < bound:
${indent(check(100000), 2)}
        number = number + 2
        tail = number - base
        if tail == 125:
            if block != 123:
                number = base + 231
                tail = block % 100
                if tail == 12:
                    number = base + 301
    block = block + 1
print(total)`,
  },
  {
    pageid: 13734,
    revision: 420751,
    expected: rows(bookends, 4000),
    js: `${test}let total = 1;
console.log(3);
for (let scale = 10; scale <= 100000; scale *= 10) {
  for (let n = 3 * scale + 3; n < 4 * scale; n += 10) {
    ${count(4000)}
  }
}
console.log(total);`,
    python: `number = 3
print(number)
total = 1
number = 33
bound = 40
while number < 1000000:
${indent(check(4000))}
    number = number + 10
    if number > bound:
        number = bound * 30
        number = number // 4
        number = number + 3
        bound = bound * 10
print(total)`,
  },
  {
    pageid: 13748,
    revision: 420750,
    expected: rows(oneOdd, 1000),
    // All primes greater than five end in 1, 3, 7 or 9. Decode a
    // five-place base-five index into an even-digit prefix.
    js: `${test}let total = 3;
console.log(3);
console.log(5);
console.log(7);
for (let index = 1; index < 3125; index++) {
  let rest = index;
  let place = 10;
  let base = 0;
  while (rest > 0) {
    base += 2 * (rest % 5) * place;
    place *= 10;
    rest = Math.trunc(rest / 5);
  }
  for (let digit = 1; digit < 10; digit += 2) {
    let n = base + digit;
    ${count(1000)}
  }
}
console.log(total);`,
    // Increment even decimal digits directly, carrying through eights.
    python: `digit = 3
total = 0
while digit <= 7:
    print(digit)
    total = total + 1
    digit = digit + 2
prefix = 2
while prefix < 100000:
    base = prefix * 10
    number = base + 1
    bound = base + 10
    while number < bound:
${indent(check(1000), 2)}
        number = number + 2
        digit = number % 10
        if digit == 5:
            number = number + 2
    scale = 1
    digit = prefix % 10
    while digit == 8:
        prefix = prefix // 10
        scale = scale * 10
        digit = prefix % 10
    prefix = prefix + 2
    prefix = prefix * scale
print(total)`,
  },
];
