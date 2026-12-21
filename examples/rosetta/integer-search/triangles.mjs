import { sequence } from './primes.mjs';

export const timesTable = {
  pageid: 2957,
  revision: 418090,
  expected: sequence(12).flatMap((a) => sequence(13 - a, a).map((b) => a * b)),
  js: `for (let row = 1; row <= 12; row++) {
  for (let column = row; column <= 12; column++) {
    console.log(row * column);
  }
}`,
  // Advance from each diagonal square by addition.
  python: `row = 1
square = 1
while row <= 12:
    value = square
    count = 13 - row
    while count > 0:
        print(value)
        value = value + row
        count = count - 1
    square = square + row
    row = row + 1
    square = square + row`,
};

// Expand each occupied pixel into three smaller copies, with a blank
// column between the lower two. Retain the spaces at both edges.
function sierpinski(level) {
  if (!level) {
    return ['*'];
  }
  const smaller = sierpinski(level - 1);
  const margin = ' '.repeat(smaller.length);
  return [
    ...smaller.map((line) => margin + line + margin),
    ...smaller.map((line) => `${line} ${line}`),
  ];
}

export const gasket = {
  pageid: 1058,
  revision: 420097,
  expected: [...sierpinski(4).join('')].map((s) => s.charCodeAt(0)),
  // A point is lit when its two distances sum to the row without a
  // binary carry. Columns between grid points are always spaces.
  js: `const height = 16;
for (let row = 0; row < height; row++) {
  for (let column = 0; column < 2 * height - 1; column++) {
    let pixel = 32;
    const offset = column + row + 1 - height;
    if (offset >= 0 && offset <= 2 * row && offset % 2 === 0) {
      let left = Math.trunc(offset / 2);
      let right = row - left;
      pixel = 42;
      while (left > 0) {
        if (left % 2 === 1 && right % 2 === 1) {
          pixel = 32;
        }
        left = Math.trunc(left / 2);
        right = Math.trunc(right / 2);
      }
    }
    console.log(pixel);
  }
}`,
  // Generate Pascal's triangle and use the parity of each coefficient.
  python: `row = 0
while row < 16:
    coefficient = 1
    gap = 15 - row
    column = 0
    index = 0
    while column < 31:
        symbol = 32
        if column == gap:
            odd = coefficient % 2
            if odd == 1:
                symbol = 42
            top = row - index
            coefficient = coefficient * top
            index = index + 1
            coefficient = coefficient // index
            gap = gap + 2
        print(symbol)
        column = column + 1
    row = row + 1`,
};

// Half-unit grid in a common fixed-point representation. The three
// inequalities describe the inward half-planes for the triangle with
// vertices (-1, 0), (3, 1) and (1, 4), including its boundary.
export const containsPoint = {
  pageid: 13240,
  revision: 418364,
  expected: sequence(11, -1).flatMap((y) =>
    sequence(11, -3).map((x) =>
      Number(4 * y >= x + 2 && 3 * x + 2 * y <= 22 && y <= 2 * x + 4)
    )
  ),
  // Translate the first vertex to the origin before computing edge signs.
  js: `function contains(bx, by, cx, cy, x, y) {
  const u = bx * y - by * x;
  const v = (cx - bx) * (y - by) - (cy - by) * (x - bx);
  const w = cy * x - cx * y;
  if (u + v + w !== 0 && (u >= 0 && v >= 0 && w >= 0 || u <= 0 && v <= 0 && w <= 0)) {
    return 1;
  }
  return 0;
}

const ax = -2;
const ay = 0;
for (let row = -1; row <= 9; row++) {
  for (let column = -3; column <= 7; column++) {
    console.log(contains(6 - ax, 2 - ay, 2 - ax, 8 - ay, column - ax, row - ay));
  }
}`,
  // Compare the sum of absolute doubled subtriangle areas to the whole.
  python: `y = 0 - 1
while y <= 9:
    x = 0 - 3
    while x <= 7:
        a = x + 2
        b = a * 2
        first = y * 8
        first = first - b
        if first < 0:
            first = 0 - first
        a = 6 - x
        b = a * 6
        second = y - 2
        second = second * 4
        second = b - second
        if second < 0:
            second = 0 - second
        a = 2 - x
        b = a * 8
        third = 8 - y
        third = third * 4
        third = third - b
        if third < 0:
            third = 0 - third
        area = first + second
        area = area + third
        found = 0
        if area == 56:
            found = 1
        print(found)
        x = x + 1
    y = y + 1`,
};
