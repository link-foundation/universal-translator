import { sequence } from './primes.mjs';

const choose = `function choose(n, k) {
  if (k > n) {
    return 0;
  }
  let value = 1;
  for (let i = 1; i <= k; i++) {
    value = Math.trunc((value * (n + 1 - i)) / i);
  }
  return value;
}
`;

const triangle = [[1]];
for (let i = 1; i < 9; i++) {
  const row = triangle.at(-1);
  triangle.push([1, ...row.slice(1).map((value, k) => value + row[k]), 1]);
}

export const pascal = {
  pageid: 1239,
  revision: 419074,
  expected: triangle.slice(0, 6).flat(),
  js: `${choose}const rows = 6;
for (let row = 0; row < rows; row++) {
  for (let col = 0; col <= row; col++) {
    console.log(choose(row, col));
  }
}`,
  // Multiplication by 17 adds adjacent base-16 digits. No carry
  // occurs for the first six rows, whose largest coefficient is ten.
  python: `rows = 6
packed = 1
while rows > 0:
    rest = packed
    while rest > 0:
        value = rest % 16
        print(value)
        rest = rest // 16
    packed = packed * 17
    rows = rows - 1`,
};

export const pascalMatrices = {
  pageid: 10579,
  revision: 418288,
  shapes: Array.from({ length: 3 }, () => [5, 5]),
  expected: [
    (y, x) => triangle[x][y] ?? 0,
    (y, x) => triangle[y][x] ?? 0,
    (y, x) => triangle[x + y][x],
  ].flatMap((f) =>
    sequence(5, 0).flatMap((y) => sequence(5, 0).map((x) => f(y, x)))
  ),
  js: `${choose}const size = 5;
for (let kind = 0; kind < 3; kind++) {
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      let top = col;
      let bottom = row;
      if (kind === 1) {
        top = row;
        bottom = col;
      }
      if (kind === 2) {
        top = row + col;
      }
      console.log(choose(top, bottom));
    }
  }
}`,
  // Divide n! by k!(n-k)! for cells inside the triangle.
  python: `side = 5
area = side * side
limit = area * 3
index = 0
while index < limit:
    kind = index // area
    row = index // side
    row = row % side
    column = index % side
    n = column
    k = row
    if kind == 1:
        n = row
        k = column
    if kind == 2:
        n = row + column
        k = column
    other = n - k
    answer = 0
    if k <= n:
        top = 1
        bottom = 1
        while n > 1:
            top = top * n
            if n <= k:
                bottom = bottom * n
            if n <= other:
                bottom = bottom * n
            n = n - 1
        answer = top // bottom
    print(answer)
    index = index + 1`,
};

function walshMatrix(size) {
  if (size === 1) {
    return [[1]];
  }
  const smaller = walshMatrix(size / 2);
  return [
    ...smaller.map((row) => [...row, ...row]),
    ...smaller.map((row) => [...row, ...row.map((v) => -v)]),
  ];
}

const sizes = [2, 4, 8];
export const walsh = {
  pageid: 19624,
  revision: 418389,
  shapes: sizes.map((size) => [size, size]),
  expected: sizes.flatMap((size) => walshMatrix(size).flat()),
  js: `function entry(row, col) {
  let x = col;
  let y = row;
  let value = 1;
  while (x > 0) {
    if (x % 2 === 1 && y % 2 === 1) {
      value = 0 - value;
    }
    x = Math.trunc(x / 2);
    y = Math.trunc(y / 2);
  }
  return value;
}
let size = 2;
while (size <= 8) {
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      console.log(entry(row, col));
    }
  }
  size *= 2;
}`,
  // Descend from the outermost quadrant and flip only at bottom right.
  python: `side = 2
while side <= 8:
    area = side * side
    index = 0
    while index < area:
        x = index % side
        y = index // side
        half = side // 2
        value = 1
        while half > 0:
            if half <= y:
                y = y - half
                if half <= x:
                    value = 0 - value
            if half <= x:
                x = x - half
            half = half // 2
        print(value)
        index = index + 1
    side = side * 2`,
};
