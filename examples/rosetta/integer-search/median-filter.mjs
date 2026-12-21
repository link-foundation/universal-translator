import { lookup, pack, select } from './packed.mjs';

const pixels = [
  [1, 1, 2, 6, 6],
  [1, 7, 2, 5, 6],
  [2, 2, 0, 6, 5],
  [2, 3, 4, 0, 4],
  [3, 3, 4, 4, 4],
];
const expected = [];
for (let y = 0; y < 3; y++) {
  for (let x = 0; x < 3; x++) {
    const block = pixels.slice(y, y + 3).flatMap((row) => row.slice(x, x + 3));
    expected.push(block.sort((a, b) => a - b)[4]);
  }
}
const rows = pixels.map((row) => pack(row, 8));
const columns = pixels[0].map((_, x) =>
  pack(
    pixels.map((row) => row[x]),
    8
  )
);

export const medianFilter = {
  pageid: 1562,
  revision: 418227,
  expected,
  js: `for (let top = 0; top < 3; top++) {
  let offset = 1;
  for (let left = 0; left < 3; left++) {
    let count = 0;
    let candidate = 0;
    while (count < 5) {
      count = 0;
      for (let row = top; row < top + 3; row++) {
        let packed = 0;
        ${select('row', rows).replaceAll('\n', '\n        ')}
        let stripe = Math.trunc(packed / offset);
        for (let i = 0; i < 3; i++) {
          if (stripe % 8 <= candidate) {
            count++;
          }
          stripe = Math.trunc(stripe / 8);
        }
      }
      candidate++;
    }
    console.log(candidate - 1);
    offset *= 8;
  }
}`,
  python: `shift = 1
y = 0
while y < 3:
    x = 0
    while x < 3:
        histogram = 0
        column = x
        end = x + 3
        while column < end:
            packed = 0
            ${lookup('column', columns).replaceAll('\n', '\n            ')}
            stripe = packed // shift
            i = 0
            while i < 3:
                value = stripe % 8
                place = 1
                while value > 0:
                    place = place * 10
                    value = value - 1
                histogram = histogram + place
                stripe = stripe // 8
                i = i + 1
            column = column + 1
        rank = 5
        median = 0 - 1
        while rank > 0:
            frequency = histogram % 10
            rank = rank - frequency
            histogram = histogram // 10
            median = median + 1
        print(median)
        x = x + 1
    shift = shift * 8
    y = y + 1`,
};
