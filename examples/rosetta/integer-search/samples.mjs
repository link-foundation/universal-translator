import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// Each sample is a vector of small integers. Emit a counted loop in
// each language. Python traverses the reversed representation, so the
// algorithms can choose different scan directions. Keep length explicit
// to distinguish leading and trailing zeros, including a zero polynomial.
export function samples(inputs, base, bias, js, python) {
  function encode(values) {
    const digits = values.map((n) => n + bias);
    const packed = pack(digits, base);
    if (
      packed > 2147483647 ||
      digits.some((n) => !Number.isInteger(n) || n < 0 || n >= base)
    ) {
      throw new RangeError('Vector exceeds the packed integer range');
    }
    return packed;
  }
  const sizes = inputs.map((row) => row.length);
  const forward = inputs.map(encode);
  const backward = inputs.map((row) => encode([...row].reverse()));
  return {
    js: `for (let sample = 0; sample < ${inputs.length}; sample++) {
  let packed = 0;
${indent(select('sample', sizes), 1)}
  const size = packed;
${indent(select('sample', forward), 1)}
${indent(js)}
}`,
    python: `sample = 0
while sample < ${inputs.length}:
${indent(lookup('sample', sizes))}
    size = packed
${indent(lookup('sample', backward))}
${indent(python)}
    sample = sample + 1`,
  };
}

const vectors = [[], [3], [1, 2, 6], [0, 2, 2, 4, 7], [9, 0, 9, 0]];
export const mean = {
  pageid: 781,
  revision: 420372,
  // Emit twice the mean, so half units and integer means are both exact.
  expected: vectors.map((v) =>
    v.length ? (2 * v.reduce((sum, n) => sum + n, 0)) / v.length : -1
  ),
  ...samples(
    vectors,
    10,
    0,
    `let sum = 0;
for (let i = 0; i < size; i++) {
  sum += packed % 10;
  packed = Math.trunc(packed / 10);
}
let value = 0 - 1;
if (size > 0) {
  value = Math.trunc((sum * 2) / size);
}
console.log(value);`,
    // Maintain the quotient and carry the fractional remainder forward.
    `value = 0 - 1
if size > 0:
    value = 0
    rest = 0
    while packed > 0:
        left = packed % 10
        rest = rest + left
        rest = rest + left
        while size <= rest:
            rest = rest - size
            value = value + 1
        packed = packed // 10
print(value)`
  ),
};

const lists = [
  [9, 3, 3, 3, 2, 1, 7, 8, 5],
  [5, 2, 9, 3, 3, 7, 8, 4, 1],
  [1, 4, 3, 6, 7, 3, 8, 3, 2],
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
  [4, 6, 8, 7, 2, 3, 3, 3, 1],
  [3, 3, 3, 3],
  [3, 1, 3, 3, 3],
  [3, 3, 3],
];
export const adjacent = {
  pageid: 14046,
  revision: 420695,
  expected: lists.map((v) => Number(/^[^3]*333[^3]*$/u.test(v.join('')))),
  ...samples(
    lists,
    10,
    0,
    `let count = 0;
let run = 0;
let triple = 0;
for (let i = 0; i < size; i++) {
  if (packed % 10 === 3) {
    count++;
    run++;
    if (run === 3) {
      triple = 1;
    }
  } else {
    run = 0;
  }
  packed = Math.trunc(packed / 10);
}
if (count !== 3) {
  triple = 0;
}
console.log(triple);`,
    `first = 0
last = 0
count = 0
while size > 0:
    left = packed % 10
    if left == 3:
        if count == 0:
            first = size
        last = size
        count = count + 1
    packed = packed // 10
    size = size - 1
span = first - last
match = 0
if count == 3:
    if span == 2:
        match = 1
print(match)`
  ),
};

const polynomials = [
  [5],
  [4, -3],
  [-1, 6, 5],
  [-4, 3, -2, 1],
  [1, 1, 0, -1, -1],
];
export const derivative = {
  pageid: 13978,
  revision: 420746,
  expected: [0, -3, 6, 10, 3, -4, 3, 1, 0, -3, -4],
  ...samples(
    polynomials,
    16,
    8,
    `if (size === 1) {
  console.log(0);
}
for (let degree = 1; degree < size; degree++) {
  packed = Math.trunc(packed / 16);
  const coefficient = packed % 16 - 8;
  console.log(coefficient * degree);
}`,
    // Start at the leading coefficient and pack the derivative in base
    // 64, reserving 32 for zero. Reverse it again while printing.
    `degree = size - 1
result = 0
while degree > 0:
    digit = packed % 16
    term = digit - 8
    value = term * degree
    result = result * 64
    result = result + value
    result = result + 32
    packed = packed // 16
    degree = degree - 1
if size == 1:
    print(result)
while result > 0:
    digit = result % 64
    value = digit - 32
    print(value)
    result = result // 64`
  ),
};

const data = [[4], [9, 1, 5, 3, 7], [2, 4, 8, 6], [1, 2, 4, 3, 9, 8, 5, 7, 6]];
export const five = {
  pageid: 11873,
  revision: 419321,
  expected: [4, 4, 4, 4, 4, 1, 3, 5, 7, 9, 2, 3, 5, 7, 8, 1, 3, 5, 7, 9],
  ...samples(
    data,
    10,
    0,
    // Tukey hinges sit at the medians of both halves, including
    // the middle value for an odd-length sample. Ranks are doubled.
    `for (let index = 0; index < 5; index++) {
  let rank = size - 1;
  if (index === 0) {
    rank = 0;
  }
  if (index === 1) {
    rank = Math.trunc((size - 1) / 2);
  }
  if (index === 3) {
    rank = 2 * (size - 1) - Math.trunc((size - 1) / 2);
  }
  if (index === 4) {
    rank = 2 * (size - 1);
  }
  let sum = 0;
  let count = 0;
  for (let digit = 0; digit < 10; digit++) {
    let rest = packed;
    for (let i = 0; i < size; i++) {
      if (rest % 10 === digit) {
        if (count === Math.trunc(rank / 2)) {
          sum += digit;
        }
        if (count === Math.trunc((rank + 1) / 2)) {
          sum += digit;
        }
        count++;
      }
      rest = Math.trunc(rest / 10);
    }
  }
  console.log(Math.trunc(sum / 2));
}`,
    // Exchange adjacent digits until ordered. Use a sliding window of
    // length ceil(n/2) for the lower and upper medians.
    `passes = size
while passes > 1:
    place = 1
    step = 1
    while step < passes:
        rest = packed // place
        left = rest % 10
        rest = rest // 10
        right = rest % 10
        if left > right:
            change = left - right
            change = change * place
            change = change * 9
            packed = packed + change
        place = place * 10
        step = step + 1
    passes = passes - 1
width = size + 1
width = width // 2
part = 0
while part < 5:
    start = 0
    length = 1
    if part == 1:
        length = width
    if part == 2:
        length = size
    if part == 3:
        start = size - width
        length = width
    if part == 4:
        start = size - 1
    middle = length - 1
    middle = middle // 2
    step = start + middle
    rest = packed
    while step > 0:
        rest = rest // 10
        step = step - 1
    left = rest % 10
    change = length % 2
    if change == 0:
        rest = rest // 10
        right = rest % 10
        left = left + right
        left = left // 2
    print(left)
    part = part + 1`
  ),
};
