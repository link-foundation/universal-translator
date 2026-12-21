import { pack } from './packed.mjs';
import { sequence } from './primes.mjs';

const polygon = [
  [3, 4],
  [5, 11],
  [12, 8],
  [9, 5],
  [5, 6],
];
const xs = polygon.map(([x]) => x);
const ys = polygon.map(([, y]) => y);
export const shoelace = {
  pageid: 11714,
  revision: 417619,
  expected: [30],
  js: `let xs = ${pack(xs, 16)};
let ys = ${pack(ys, 16)};
let x = xs % 16;
let y = ys % 16;
let total = 0;
for (let i = 0; i < 5; i++) {
  xs = Math.trunc(xs / 16) + x * 65536;
  ys = Math.trunc(ys / 16) + y * 65536;
  const nextx = xs % 16;
  const nexty = ys % 16;
  total += x * nexty - y * nextx;
  x = nextx;
  y = nexty;
}
if (total < 0) {
  total = 0 - total;
}
console.log(Math.trunc(total / 2));`,
  // Pair each ordinate with the difference of adjacent abscissae.
  python: `before = ${pack([xs.at(-1), ...xs.slice(0, -1)], 16)}
after = ${pack([...xs.slice(1), xs[0]], 16)}
heights = ${pack(ys, 16)}
total = 0
while heights > 0:
    left = before % 16
    right = after % 16
    height = heights % 16
    width = left - right
    term = width * height
    total = total + term
    heights = heights // 16
    before = before // 16
    after = after // 16
if total < 0:
    total = 0 - total
area = total // 2
print(area)`,
};

// Bias each coordinate by 6 so both arrays have positive digits.
const u = [1, 3, -5].map((x) => x + 6);
const v = [4, -2, -1].map((x) => x + 6);
export const dot = {
  pageid: 3854,
  revision: 418431,
  expected: [3],
  js: `function dot(a, b) {
  let left = a;
  let right = b;
  let total = 0;
  while (left > 0) {
    total += (left % 16 - 6) * (right % 16 - 6);
    left = Math.trunc(left / 16);
    right = Math.trunc(right / 16);
  }
  return total;
}
console.log(dot(${pack(u, 16)}, ${pack(v, 16)}));`,
  // Polarization identity using the sum and difference vectors.
  python: `first = ${pack([...u].reverse(), 16)}
second = ${pack([...v].reverse(), 16)}
total = 0
while first > 0:
    a = first % 16
    b = second % 16
    sum = a + b
    sum = sum - 12
    diff = a - b
    plus = sum * sum
    minus = diff * diff
    total = total + plus
    total = total - minus
    first = first // 16
    second = second // 16
answer = total // 4
print(answer)`,
};

// Rotate the eleven players in the ring around the fixed player 12.
const ring = sequence(11);
const schedule = [];
for (let round = 0; round < 11; round++) {
  schedule.push(12, ring[0]);
  for (let i = 1; i <= 5; i++) {
    schedule.push(ring[i], ring.at(-i));
  }
  ring.push(ring.shift());
}

export const tournament = {
  pageid: 13989,
  revision: 418569,
  expected: schedule,
  js: `for (let round = 0; round < 11; round++) {
  console.log(12);
  console.log(round + 1);
  for (let offset = 1; offset <= 5; offset++) {
    console.log((round + offset) % 11 + 1);
    console.log((round + 11 - offset) % 11 + 1);
  }
}`,
  python: `fixed = 12
middle = 1
while middle < fixed:
    print(fixed)
    print(middle)
    first = middle
    second = middle
    matches = 5
    while matches > 0:
        first = first + 1
        if first == 12:
            first = 1
        second = second - 1
        if second == 0:
            second = 11
        print(first)
        print(second)
        matches = matches - 1
    middle = middle + 1`,
};
