import { pack } from './packed.mjs';

const a = [
  [1, 2, 3],
  [4, 5, 6],
];
const b = [
  [7, 8],
  [9, 1],
  [2, 3],
];

export const multiply = {
  pageid: 777,
  revision: 420420,
  size: 2,
  expected: a.flatMap((row) =>
    b[0].map((_, x) => row.reduce((sum, v, k) => sum + v * b[k][x], 0))
  ),
  // Peel one row and one strided column from the two input matrices.
  js: `let rows = ${pack(a.flat(), 10)};
for (let y = 0; y < 2; y++) {
  let cols = ${pack(b.flat(), 10)};
  for (let x = 0; x < 2; x++) {
    let left = rows;
    let right = cols;
    let cell = 0;
    for (let k = 0; k < 3; k++) {
      cell += (left % 10) * (right % 10);
      left = Math.trunc(left / 10);
      right = Math.trunc(right / 100);
    }
    console.log(cell);
    cols = Math.trunc(cols / 10);
  }
  rows = Math.trunc(rows / 1000);
}`,
  // Accumulate both entries of each output row simultaneously.
  python: `entries = ${pack(a.flat(), 10)}
row = 0
while row < 2:
    matrix = ${pack(b.flat(), 10)}
    first = 0
    second = 0
    index = 0
    while index < 3:
        scale = entries % 10
        entries = entries // 10
        x = matrix % 10
        matrix = matrix // 10
        y = matrix % 10
        matrix = matrix // 10
        term = scale * x
        first = first + term
        term = scale * y
        second = second + term
        index = index + 1
    print(first)
    print(second)
    row = row + 1`,
};

const left = [2, 4, 6, 8];
const right = [1, 2, 3, 4];
const operands = [right, left.map(() => 2)];
const operations = [
  (x, y) => x + y,
  (x, y) => x - y,
  (x, y) => x * y,
  (x, y) => x / y,
  (x, y) => x ** y,
];
export const elementwise = {
  pageid: 7260,
  revision: 415782,
  shapes: Array.from({ length: 10 }, () => [2, 2]),
  expected: operands.flatMap((values) =>
    operations.flatMap((f) => left.map((x, i) => f(x, values[i])))
  ),
  js: `for (let mode = 0; mode < 2; mode++) {
  for (let op = 0; op < 5; op++) {
    let a = ${pack(left, 10)};
    let b = ${pack(right, 10)};
    for (let i = 0; i < 4; i++) {
      const x = a % 10;
      let y = b % 10;
      if (mode === 1) {
        y = 2;
      }
      let value = x + y;
      if (op === 1) {
        value = x - y;
      }
      if (op === 2) {
        value = x * y;
      }
      if (op === 3) {
        value = Math.trunc(x / y);
      }
      if (op === 4) {
        value = 1;
        for (let k = 0; k < y; k++) {
          value *= x;
        }
      }
      console.log(value);
      a = Math.trunc(a / 10);
      b = Math.trunc(b / 10);
    }
  }
}`,
  // Broadcast the scalar as a packed matrix. Exponentiate by squaring.
  python: `block = 0
while block < 10:
    op = block % 5
    place = 1
    vector = ${pack(right, 10)}
    if block > 4:
        vector = ${pack(operands[1], 10)}
    while place < 10000:
        row = ${pack(left, 10)} // place
        x = row % 10
        row = vector // place
        y = row % 10
        if op == 0:
            value = x + y
        if op == 1:
            value = x - y
        if op == 2:
            value = x * y
        if op == 3:
            value = x // y
        if op == 4:
            value = 1
            while y > 0:
                bit = y % 2
                if bit == 1:
                    value = value * x
                x = x * x
                y = y // 2
        print(value)
        place = place * 10
    block = block + 1`,
};
