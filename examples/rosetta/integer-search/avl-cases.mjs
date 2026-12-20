import { lookup, select } from './packed.mjs';

const orders = [123, 132, 213, 231, 312, 321];
const expected = orders.flatMap((order, index) => [
  2,
  1,
  3,
  [1, 2, 0, 0, 2, 1][index],
  2,
  1,
  2,
  0,
]);

export const avlCases = {
  pageid: 9525,
  revision: 417135,
  expected,
  js: `for (let sample = 0; sample < 6; sample++) {
  let packed = 0;
  ${select('sample', orders).replaceAll('\n', '\n  ')}
  let root = Math.trunc(packed / 100);
  let left = 0;
  let right = 0;
  let rotations = 0;
  let suffix = packed % 100;
  for (let count = 0; count < 2; count++) {
    const key = Math.trunc(suffix / 10);
    suffix = (suffix % 10) * 10;
    let balance = 0;
    if (key < root) {
      balance = 1;
    }
    if (key > root) {
      balance = 0 - 1;
    }
    if (balance > 0) {
      let outer = key;
      if (left > 0) {
        if (key > left) {
          outer = left;
          left = key;
          rotations++;
        }
        right = root;
        root = left;
        rotations++;
      }
      left = outer;
    }
    if (balance < 0) {
      let outer = key;
      if (right > 0) {
        if (key < right) {
          outer = right;
          right = key;
          rotations++;
        }
        left = root;
        root = right;
        rotations++;
      }
      right = outer;
    }
  }
  console.log(root);
  console.log(left);
  console.log(right);
  console.log(rotations);
  for (let key = 1; key <= 4; key++) {
    let visited = 0;
    let node = root;
    let depth = 1;
    while (depth <= 2) {
      if (node === key) {
        visited = depth;
      }
      let next = 0;
      if (key < node) {
        next = left;
      }
      if (key > node) {
        next = right;
      }
      node = next;
      depth++;
    }
    console.log(visited);
  }
}`,
  python: `sample = 0
while sample < 6:
    packed = 0
    ${lookup('sample', orders).replaceAll('\n', '\n    ')}
    first = packed // 100
    tail = packed % 100
    second = tail // 10
    last = tail % 10
    x = second - first
    y = last - first
    test = x * y
    root = first
    lower = second
    upper = last
    turns = 0
    if test > 0:
        turns = 1
        lower = first
        root = second
        delta = last - second
        bend = delta * x
        if bend < 0:
            turns = 2
            root = last
            upper = second
    if lower > upper:
        saved = upper
        upper = lower
        lower = saved
    print(root)
    print(lower)
    print(upper)
    print(turns)
    target = 1
    while target <= 4:
        found = 0
        if target == root:
            found = 1
        if target == upper:
            found = 2
        if target == lower:
            found = 2
        print(found)
        target = target + 1
    sample = sample + 1`,
};
