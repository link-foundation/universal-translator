import { pack, select } from './packed.mjs';

const intervals = [
  [3, 6, 2, 9],
  [2, 9, 7, 10],
  [2, 11, 3, 5],
  [2, 11, 2, 6],
  [0, 1, 7, 14],
];
const points = [-Infinity, 0, 0.5, 1, 1.5, 2, 3, Infinity];
const expected = [
  (x) => x >= 0 && x < 2,
  (x) => x > 1 && x < 2,
  (x) => x === 0 || (x >= 1 && x < 3),
  (x) => x > 1 && x < 3,
  (x) => x < 0 || x > 1,
].flatMap((f) => points.map((x) => Number(f(x))));

export const realIntervals = {
  pageid: 7867,
  revision: 420383,
  expected,
  js: `for (let sample = 0; sample < 5; sample++) {
  let packed = 0;
  ${select(
    'sample',
    intervals.map((row) => pack(row, 16))
  ).replaceAll('\n', '\n  ')}
  for (let point = 0; point <= 14; point += 2) {
    let source = packed;
    let first = 0;
    let second = 0;
    for (let i = 0; i < 2; i++) {
      const lower = source % 16;
      const upper = Math.trunc(source / 16) % 16;
      first = second;
      second = 0;
      if (lower <= point) {
        if (point <= upper) {
          second = 1;
        }
      }
      source = Math.trunc(source / 256);
    }
    const intersection = first * second;
    let value = first + second - intersection;
    if (sample === 1) {
      value = intersection;
    }
    if (sample === 2) {
      value = first - intersection;
    }
    if (sample === 3) {
      value = first - intersection;
    }
    console.log(value);
  }
}`,
  python: `sample = 0
while sample < 5:
    point = 0
    while point < 8:
        a = 0
        b = 0
        if sample == 0:
            if point > 1:
                if point <= 3:
                    a = 1
            if point > 0:
                if point < 5:
                    b = 1
        if sample == 1:
            if point > 0:
                if point < 5:
                    a = 1
            if point > 3:
                if point <= 5:
                    b = 1
        if sample == 2:
            if point > 0:
                if point < 6:
                    a = 1
            if point > 1:
                if point < 3:
                    b = 1
        if sample == 3:
            if point > 0:
                if point < 6:
                    a = 1
            if point > 0:
                if point <= 3:
                    b = 1
        if sample == 4:
            if point < 1:
                a = 1
            if point > 3:
                b = 1
        count = a + b
        member = 0
        if count > 0:
            member = 1
        if sample == 1:
            member = count // 2
        if sample == 2:
            member = a
            if b == 1:
                member = 0
        if sample == 3:
            member = a
            if b == 1:
                member = 0
        print(member)
        point = point + 1
    sample = sample + 1`,
};
