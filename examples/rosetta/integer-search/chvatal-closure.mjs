import { select, lookup } from './packed.mjs';
const cycle = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 0],
];
const examples = [
  [...cycle, [0, 2]],
  cycle,
  [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
  ],
];
const graphs = examples.map((edges) =>
  edges.reduce((g, [a, b]) => g + 2 ** (5 * a + b) + 2 ** (5 * b + a), 0)
);
const full =
  2 ** 25 - 1 - [0, 1, 2, 3, 4].reduce((s, i) => s + 2 ** (6 * i), 0);
export const chvatalClosure = {
  pageid: 21135,
  revision: 417352,
  expected: [10, 1, 5, 0, 4, 0],
  js: `for (let sample = 0; sample < 3; sample++) {
 let packed = 0;
 ${select('sample', graphs)}
 let changed = 1;
 let edges = 0;
 while (changed === 1) {
  changed = 0;
  edges = 0;
  let row = 1;
  let bit = 1;
  for (let u = 0; u < 4; u++) {
   let other = row * 32;
   let column = bit * 2;
   for (let v = u + 1; v < 5; v++) {
    const place = row * column;
    const present = Math.trunc(packed / place) % 2;
    edges += present;
    if (present === 0) {
     let left = Math.trunc(packed / row);
     let right = Math.trunc(packed / other);
     let sum = 0;
     for (let k = 0; k < 5; k++) {
      sum += left % 2 + right % 2;
      left = Math.trunc(left / 2);
      right = Math.trunc(right / 2);
     }
     if (sum > 4) {
      packed += place + other * bit;
      changed = 1;
     }
    }
    column *= 2;
    other *= 32;
   }
   bit *= 2;
   row *= 32;
  }
 }
 console.log(edges);
 let confirmed = 0;
 if (edges === 10) { confirmed = 1; }
 console.log(confirmed);
}`,
  python: `sample = 0
while sample < 3:
    packed = 0
    ${lookup(
      'sample',
      graphs.map((g) => full - g)
    ).replaceAll('\n', '\n    ')}
    removed = 1
    while removed > 0:
        removed = 0
        row = 1
        bit = 1
        i = 0
        while i < 5:
            other = 1
            column = 1
            j = 0
            while j < i:
                forward = row * column
                shifted = packed // forward
                missing = shifted % 2
                if missing == 1:
                    a = packed // row
                    b = packed // other
                    degree = 0
                    k = 0
                    while k < 5:
                        left = a % 2
                        right = b % 2
                        degree = degree + left
                        degree = degree + right
                        a = a // 2
                        b = b // 2
                        k = k + 1
                    if degree <= 3:
                        reverse = other * bit
                        removed = removed + forward
                        removed = removed + reverse
                column = column * 2
                other = other * 32
                j = j + 1
            bit = bit * 2
            row = row * 32
            i = i + 1
        packed = packed - removed
    confirmed = 0
    if packed == 0:
        confirmed = 1
    count = 0
    while packed > 0:
        present = packed % 2
        count = count + present
        packed = packed // 2
    missing = count // 2
    edges = 10 - missing
    print(edges)
    print(confirmed)
    sample = sample + 1`,
};
