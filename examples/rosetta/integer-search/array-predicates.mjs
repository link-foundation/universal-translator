import { samples } from './samples.mjs';

const lists = [
  [],
  [1, 2, 3, 4, 5, 6],
  [1, 1, 1],
  [4, 2, 3, 4],
  [2, 2, 4, 6],
  [7, 1, 9],
  [8, 6, 4, 2],
];
export const even = {
  pageid: 149,
  revision: 418249,
  expected: lists.flatMap((values) => {
    const result = values.filter((x) => x % 2 === 0);
    return [result.length, ...result];
  }),
  ...samples(
    lists,
    10,
    0,
    `let output = 0;
let place = 1;
let count = 0;
for (let index = 0; index < size; index++) {
  const item = packed % 10;
  if (item % 2 === 0) {
    output += item * place;
    place *= 10;
    count++;
  }
  packed = Math.trunc(packed / 10);
}
console.log(count);
for (let i = 0; i < count; i++) {
  console.log(output % 10);
  output = Math.trunc(output / 10);
}`,
    `result = 0
count = 0
while size > 0:
    digit = packed % 10
    parity = digit % 2
    if parity == 0:
        result = result * 10
        result = result + digit
        count = count + 1
    packed = packed // 10
    size = size - 1
print(count)
while count > 0:
    digit = result % 10
    print(digit)
    result = result // 10
    count = count - 1`
  ),
};

const ordered = samples(
  lists,
  10,
  0,
  `console.log(jort(packed, size));`,
  // Counting sort the original digits and compare the entire sorted
  // vector to the starting vector in the same orientation.
  `sorted = 0
wanted = 1
while wanted <= 9:
    rest = packed
    remaining = size
    while remaining > 0:
        digit = rest % 10
        if digit == wanted:
            sorted = sorted * 10
            sorted = sorted + wanted
        rest = rest // 10
        remaining = remaining - 1
    wanted = wanted + 1
equal = 0
if sorted == packed:
    equal = 1
print(equal)`
);
export const jortSort = {
  pageid: 10539,
  revision: 415889,
  expected: lists.map((values) =>
    Number(values.every((x, i) => i === 0 || x >= values[i - 1]))
  ),
  python: ordered.python,
  js: `function jort(original, length) {
  let copy = original;
  let changed = length;
  while (changed > 0) {
    changed = 0;
    let place = 1;
    while (place * 10 <= copy) {
      const pair = Math.trunc(copy / place);
      const left = pair % 10;
      const right = Math.trunc(pair / 10) % 10;
      if (left > right) {
        copy += (left - right) * 9 * place;
        changed = 1;
      }
      place *= 10;
    }
  }
  if (copy === original) {
    return 1;
  }
  return 0;
}
${ordered.js}`,
};
