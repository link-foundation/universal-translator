import { lookup, pack, select } from './packed.mjs';
import { indent } from './primes.mjs';

const levels = [
  [],
  [1, 2, 4],
  [3, 1, 3, 1],
  [1, 2, 3, 1],
  [3, 2, 1, 3],
  [3, 3, 3, 1, 1, 3, 3, 3],
];
const inputs = levels.map((row) => pack(row, 10));

// Explicit nested trees, independent of both construction algorithms.
const examples = [
  [],
  [1, [2, [[4]]]],
  [[[3]], 1, [[3]], 1],
  [1, [2, [3]], 1],
  [[[3], 2], 1, [[3]]],
  [[[3, 3, 3]], 1, 1, [[3, 3, 3]]],
];
const encode = (item) =>
  Array.isArray(item) ? [0, ...item.flatMap(encode), -1] : [item];

export const nestedLists = {
  pageid: 13380,
  revision: 417990,
  expected: examples.flatMap(encode),
  // A ternary tree tape. Open=0, leaf=1, close=2. The payload at
  // each leaf equals its depth so it need not be stored twice.
  js: `for (let index = 0; index < ${inputs.length}; index++) {
  let packed = 0;
${indent(select('index', inputs))}
  let depth = 1;
  let tree = 0;
  let place = 3;
  while (packed > 0) {
    const target = packed % 10;
    packed = Math.trunc(packed / 10);
    while (depth < target) {
      place *= 3;
      depth++;
    }
    while (depth > target) {
      tree += 2 * place;
      place *= 3;
      depth--;
    }
    tree += place;
    place *= 3;
  }
  while (depth > 0) {
    tree += 2 * place;
    place *= 3;
    depth--;
  }
  while (tree > 0) {
    const token = tree % 3;
    tree = Math.trunc(tree / 3);
    if (token === 0) {
      console.log(0);
      depth++;
    }
    if (token === 1) {
      console.log(depth);
    }
    if (token === 2) {
      console.log(0 - 1);
      depth--;
    }
  }
}`,
  // Stream the changes between adjacent entries. A final zero level
  // closes all lists including the outermost one.
  python: `index = 0
opening = 0
closing = 0 - 1
while index < ${inputs.length}:
${indent(lookup('index', inputs))}
    print(opening)
    previous = 1
    while previous > 0:
        current = packed % 10
        packed = packed // 10
        change = current - previous
        while change < 0:
            print(closing)
            change = change + 1
        while change > 0:
            print(opening)
            change = change - 1
        if current > 0:
            print(current)
        previous = current
    index = index + 1`,
};
