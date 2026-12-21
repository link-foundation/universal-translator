import { pack } from './packed.mjs';

const polygon = [
  [1, 1],
  [7, 1],
  [7, 7],
  [5, 7],
  [5, 3],
  [3, 3],
  [3, 7],
  [1, 7],
];
const xs = pack(
  polygon.map(([x]) => x),
  8
);
const ys = pack(
  polygon.map(([, y]) => y),
  8
);
// A horizontal strip cuts both arms of the U, above its connecting bar.
const expected = [3, 7].flatMap((x) => [x, 4, x, 6, x - 2, 6, x - 2, 4]);

export const clipBand = {
  pageid: 21208,
  revision: 419715,
  expected,
  js: `let xs = ${xs};
let ys = ${ys};
let previous = 7;
let crossings = 0;
for (let edge = 0; edge < 8; edge++) {
  const x = xs % 8;
  const y = ys % 8;
  let key = 1;
  for (let k = 0; k < x; k++) {
    key *= 10;
  }
  if (previous < 4) {
    if (y > 6) {
      crossings += key;
    }
  }
  if (previous > 6) {
    if (y < 4) {
      crossings += 2 * key;
    }
  }
  previous = y;
  xs = Math.trunc(xs / 8);
  ys = Math.trunc(ys / 8);
}
let upper = 0;
let lower = 0;
let cursor = 1;
let last = 0;
let tail = 0;
for (let x = 0; x < 8; x++) {
  if (Math.trunc(crossings / cursor) % 10 > 0) {
    upper += last * cursor;
    lower += x * tail;
    last = x;
    tail = cursor;
  }
  cursor *= 10;
}
let place = 1;
for (let start = 0; start < 8; start++) {
  if (Math.trunc(crossings / place) % 10 === 1) {
    let point = start;
    let active = 1;
    while (active > 0) {
      let at = 1;
      for (let j = 0; j < point; j++) {
        at *= 10;
      }
      const direction = Math.trunc(crossings / at) % 10;
      crossings -= at * direction;
      console.log(point);
      console.log(2 + 2 * direction);
      console.log(point);
      console.log(8 - 2 * direction);
      if (direction === 1) {
        point = Math.trunc(upper / at) % 10;
      }
      if (direction === 2) {
        point = Math.trunc(lower / at) % 10;
      }
      if (point === start) {
        active = 0;
      }
    }
  }
  place *= 10;
}`,
  python: `xs = ${xs}
ys = ${ys}
previous = 7
mask = 0
while xs > 0:
    x = xs % 8
    y = ys % 8
    a = previous - 5
    b = y - 5
    product = a * b
    if product < 0:
        bit = 1
        while x > 0:
            bit = bit * 2
            x = x - 1
        mask = mask + bit
    previous = y
    xs = xs // 8
    ys = ys // 8
column = 0
inside = 0
left = 0
top = 6
bottom = 4
while mask > 0:
    hit = mask % 2
    if hit == 1:
        if inside == 0:
            left = column
        if inside == 1:
            print(column)
            print(bottom)
            print(column)
            print(top)
            print(left)
            print(top)
            print(left)
            print(bottom)
        inside = 1 - inside
    column = column + 1
    mask = mask // 2`,
};
