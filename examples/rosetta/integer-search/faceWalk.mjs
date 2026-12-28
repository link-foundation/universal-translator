import { pack } from './packed.mjs';

const pairs = [
  [
    [8, 1, 3],
    [1, 3, 8],
  ],
  [
    [18, 8, 14, 10, 12, 17, 19],
    [8, 14, 10, 12, 17, 19, 18],
  ],
];
const edges = [
  [
    [1, 11],
    [7, 11],
    [1, 7],
  ],
  [
    [11, 23],
    [1, 17],
    [17, 23],
    [1, 11],
  ],
  [
    [8, 14],
    [17, 19],
    [10, 12],
    [10, 14],
    [12, 17],
    [8, 18],
    [18, 19],
  ],
  [
    [1, 3],
    [9, 11],
    [3, 11],
    [1, 11],
  ],
];
const data = [
  ...pairs,
  ...edges.map((row) => [row.map(([a]) => a), row.map(([, b]) => b)]),
];
function input(python) {
  return data
    .slice(1)
    .map(([a, b], offset) => {
      const i = offset + 1;
      // The four-sided F contains 23. The seven-sided examples use
      // base 20, keeping all rotations below 20^7.
      const base = i === 3 ? 24 : 20;
      const x = pack(a, base),
        y = pack(b, base);
      return python
        ? `if row == ${i}:
        first = ${x}
        second = ${y}`
        : `if (row === ${i}) {
    first = ${x};
    second = ${y};
  }`;
    })
    .join(python ? '\n    ' : '\n  ');
}

export const faceWalk = {
  pageid: 12657,
  narrowRocqState: true,
  revision: 417292,
  expected: [1, 1, 1, 11, 7, 11, 23, 17, 1, 8, 14, 10, 12, 17, 19, 18, 0],
  js: `for (let row = 0; row < 6; row++) {
  let first = ${pack(pairs[0][0], 20)};
  let second = ${pack(pairs[0][1], 20)};
  let base = 20;
  if (row === 3) { base = 24; }
  ${input(false)}
  let power = 1;
  let count = 1;
  while (Math.trunc(first / power) >= base) {
    power *= base;
    count++;
  }
  if (row < 2) {
    let target = second;
    let reverse = 0;
    while (target > 0) {
      reverse = reverse * base + target % base;
      target = Math.trunc(target / base);
    }
    let same = 0;
    for (let turn = 0; turn < count; turn++) {
      if (first === second) { same = 1; }
      if (first === reverse) { same = 1; }
      first = Math.trunc(first / base) + first % base * power;
    }
    console.log(same);
  }
  if (row > 1) {
    let origin = first % base;
    let previous = origin;
    let current = second % base;
    let result = origin;
    let valid = 1;
    for (let step = 1; step < count; step++) {
      result = result * base + current;
      let a = first;
      let b = second;
      let choice = 0;
      let degree = 0;
      while (a > 0) {
        let start = a % base;
        let end = b % base;
        if (start === current) {
          degree++;
          if (end !== previous) { choice = end; }
        }
        if (end === current) {
          degree++;
          if (start !== previous) { choice = start; }
        }
        a = Math.trunc(a / base);
        b = Math.trunc(b / base);
      }
      if (degree !== 2) { valid = 0; }
      if (current === origin) { valid = 0; }
      previous = current;
      current = choice;
    }
    if (current !== origin) { valid = 0; }
    if (valid === 0) { console.log(valid); }
    if (valid === 1) {
      while (power > 0) {
        console.log(Math.trunc(result / power));
        result = result % power;
        power = Math.trunc(power / base);
      }
    }
  }
}`,
  python: `row = 0
while row < 6:
    base = 20
    if row == 3:
        base = 24
    first = ${pack(pairs[0][0], 20)}
    second = ${pack(pairs[0][1], 20)}
    ${input(true)}
    power = 1
    copy = first
    reverse = 0
    while copy > 0:
        digit = copy % base
        shifted = reverse * base
        reverse = shifted + digit
        power = power * base
        copy = copy // base
    power = power // base
    if row < 2:
        same = 0
        step = power
        while step > 0:
            if second == first:
                same = 1
            if second == reverse:
                same = 1
            front = second // power
            rest = second % power
            shift = rest * base
            second = shift + front
            step = step // base
        print(same)
    if row > 1:
        start = first % base
        node = second % base
        previous = start
        path = start
        factor = 1
        valid = 1
        while factor < power:
            factor = factor * base
            value = factor * node
            path = path + value
            a = first
            b = second
            total = 0
            degree = 0
            while a > 0:
                x = a % base
                y = b % base
                if x == node:
                    total = total + y
                    degree = degree + 1
                if y == node:
                    total = total + x
                    degree = degree + 1
                a = a // base
                b = b // base
            candidate = total - previous
            if degree != 2:
                valid = 0
                candidate = 0
            if node == start:
                valid = 0
            previous = node
            node = candidate
        if node != start:
            valid = 0
        if valid == 0:
            print(valid)
        if valid == 1:
            while path > 0:
                item = path % base
                print(item)
                path = path // base
    row = row + 1`,
};
