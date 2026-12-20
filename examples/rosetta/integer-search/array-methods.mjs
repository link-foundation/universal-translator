import { pack, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

// Each input cell uses a positive digit. Zero marks the end of the
// vector; a packed zero represents the empty list.
function cases(inputs, js, python, helper = '') {
  function digits(index) {
    return inputs.map((pair) => {
      const row = pair[index];
      if (
        row.length > 9 ||
        row.some((n) => !Number.isInteger(n) || n < 1 || n > 9)
      ) {
        throw new RangeError('Expected up to nine positive digits');
      }
      return pack(row, 10);
    });
  }
  const first = digits(0);
  const second = digits(1);
  return {
    js: `${helper}for (let sample = 0; sample < ${inputs.length}; sample++) {
  let packed = 0;
${indent(select('sample', first))}
  let left = packed;
${indent(select('sample', second))}
  let right = packed;
${indent(js)}
}`,
    python: `sample = 0
while sample < ${inputs.length}:
${indent(lookup('sample', first))}
    left = packed
${indent(lookup('sample', second))}
    right = packed
${indent(python)}
    sample = sample + 1`,
  };
}

const pairs = [
  [
    [1, 2],
    [3, 4],
  ],
  [
    [3, 4],
    [1, 2],
  ],
  [[1, 2], []],
  [[], [1, 2]],
  [[], []],
  [
    [2, 2],
    [2, 2],
  ],
  [[2], [2, 1]],
  [[2, 1], [2]],
  [
    [1, 3],
    [1, 4],
  ],
];

export const concatenate = {
  pageid: 2641,
  revision: 420357,
  expected: pairs.flatMap(([a, b]) => [a.length + b.length, ...a, ...b]),
  ...cases(
    pairs,
    `let size = 0;
let place = 1;
let tail = left;
while (tail > 0) {
  place *= 10;
  tail = Math.trunc(tail / 10);
  size++;
}
let combined = left + place * right;
while (right > 0) {
  size++;
  right = Math.trunc(right / 10);
}
console.log(size);
while (combined > 0) {
  console.log(combined % 10);
  combined = Math.trunc(combined / 10);
}`,
    // Push both arrays onto a stack, then reverse to recover the order.
    `stack = 0
size = 0
part = 0
while part < 2:
    while left > 0:
        item = left % 10
        stack = stack * 10
        stack = stack + item
        size = size + 1
        left = left // 10
    left = right
    part = part + 1
combined = 0
while stack > 0:
    item = stack % 10
    combined = combined * 10
    combined = combined + item
    stack = stack // 10
print(size)
while combined > 0:
    item = combined % 10
    print(item)
    combined = combined // 10`
  ),
};

export const lexicographic = {
  pageid: 8161,
  revision: 417505,
  expected: pairs.map(([a, b]) => Number(a.join('') < b.join(''))),
  ...cases(
    pairs,
    `console.log(precedes(left, right));`,
    // Build equally wide sort keys with missing entries encoded by zero.
    `width = left + right
first = 0
second = 0
while width > 0:
    x = left % 10
    first = first * 10
    first = first + x
    y = right % 10
    second = second * 10
    second = second + y
    left = left // 10
    right = right // 10
    width = left + right
answer = 0
if first < second:
    answer = 1
print(answer)`,
    `function precedes(a, b) {
  let x = a;
  let y = b;
  while (x > 0 && x % 10 === y % 10) {
    x = Math.trunc(x / 10);
    y = Math.trunc(y / 10);
  }
  if (x % 10 < y % 10) {
    return 1;
  }
  return 0;
}
`
  ),
};

export const cartesian = {
  pageid: 11650,
  revision: 418141,
  expected: pairs.flatMap(([a, b]) => [
    a.length * b.length,
    ...a.flatMap((x) => b.flatMap((y) => [x, y])),
  ]),
  ...cases(
    pairs,
    `let count = 0;
let tail = left;
while (tail > 0) {
  let rest = right;
  while (rest > 0) {
    count++;
    rest = Math.trunc(rest / 10);
  }
  tail = Math.trunc(tail / 10);
}
console.log(count);
while (left > 0) {
  let scan = right;
  while (scan > 0) {
    console.log(left % 10);
    console.log(scan % 10);
    scan = Math.trunc(scan / 10);
  }
  left = Math.trunc(left / 10);
}`,
    // Map a flat index to the coordinates of the product grid.
    `width = 0
height = 0
rest = right
while rest > 0:
    width = width + 1
    rest = rest // 10
rest = left
while rest > 0:
    height = height + 1
    rest = rest // 10
size = height * width
print(size)
index = 0
while index < size:
    row = index // width
    col = index % width
    a = left
    b = right
    while row > 0:
        a = a // 10
        row = row - 1
    while col > 0:
        b = b // 10
        col = col - 1
    x = a % 10
    y = b % 10
    print(x)
    print(y)
    index = index + 1`
  ),
};
