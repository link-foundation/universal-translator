import { pack } from './packed.mjs';

const field = [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0];
// Midpoints in clockwise edge order. No alternating diagonal cells.
const segments = [
  [2, 1, 1, 2],
  [4, 1, 2, 1],
  [5, 2, 4, 1],
  [1, 2, 1, 4],
  [4, 3, 3, 4],
  [5, 2, 4, 3],
  [1, 4, 2, 5],
  [3, 4, 2, 5],
];
// Each cell code uses top-left, top-right, bottom-right and bottom-left.
const pairs = [
  [1, 0, 3],
  [2, 0, 1],
  [3, 1, 3],
  [4, 1, 2],
  [6, 0, 2],
  [7, 2, 3],
  [8, 2, 3],
  [9, 0, 2],
  [11, 1, 2],
  [12, 1, 3],
  [13, 0, 1],
  [14, 0, 3],
];

export const marchingSquares = {
  pageid: 14314,
  revision: 415927,
  expected: segments.flat(),
  js: `let field = ${pack(field, 2)};
for (let y = 0; y < 3; y++) {
  for (let x = 0; x < 3; x++) {
    const a = field % 2;
    const b = Math.trunc(field / 2) % 2;
    const c = Math.trunc(field / 32) % 2;
    const d = Math.trunc(field / 16) % 2;
    if (a !== b) {
      console.log(2 * x + 1);
      console.log(2 * y);
    }
    if (b !== c) {
      console.log(2 * x + 2);
      console.log(2 * y + 1);
    }
    if (c !== d) {
      console.log(2 * x + 1);
      console.log(2 * y + 2);
    }
    if (d !== a) {
      console.log(2 * x);
      console.log(2 * y + 1);
    }
    field = Math.trunc(field / 2);
  }
  field = Math.trunc(field / 2);
}`,
  python: `data = ${pack(field, 2)}
index = 0
while index < 12:
    x = index % 4
    y = index // 4
    if x < 3:
        top = data % 4
        bottom = data // 16
        bottom = bottom % 4
        right = bottom // 2
        left = bottom % 2
        lower = right * 4
        higher = left * 8
        mask = top + lower
        mask = mask + higher
        edges = 0
${pairs
  .map(
    ([code, a, b]) => `        if mask == ${code}:
            edges = ${a + 4 * b}`
  )
  .join('\n')}
        while edges > 0:
            edge = edges % 4
            edges = edges // 4
            horizontal = 121
            vertical = 1210
            while edge > 0:
                horizontal = horizontal // 10
                vertical = vertical // 10
                edge = edge - 1
            u = horizontal % 10
            v = vertical % 10
            a = x * 2
            a = a + u
            b = y * 2
            b = b + v
            print(a)
            print(b)
    data = data // 2
    index = index + 1`,
};
