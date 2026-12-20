import { pack } from './packed.mjs';

export function divideList(list, count) {
  if (count > list.length || (count === 0 && list.length > 0)) {
    throw new RangeError('Impossible number of parts');
  }
  const parts = [];
  let start = 0;
  for (let i = 0; i < count; i++) {
    const end = start + Math.ceil((list.length - start) / (count - i));
    parts.push(list.slice(start, end));
    start = end;
  }
  return parts;
}
const items = [3, 1, 4, 1, 5, 9, 2, 6];
const counts = [3, 4, 8, 1, 9, 0];
export const splitList = {
  pageid: 21902,
  revision: 420717,
  expected: counts.flatMap((n) => {
    if (n === 0 || n > items.length) {
      return [-1];
    }
    return divideList(items, n).flatMap((part) => [part.length, ...part]);
  }),
  js: `function partSizes(size, count) {
  let result = 0;
  if (count === 0) { result = 0 - 1; }
  if (count > size) { result = 0 - 1; }
  if (result === 0) {
    let extra = size % count;
    let basic = Math.trunc(size / count);
    for (let i = count; i > 0; i--) {
      let amount = basic;
      if (i <= extra) { amount++; }
      result = result * 10 + amount;
    }
  }
  return result;
}
let tests = ${pack(counts, 10)};
for (let run = 0; run < ${counts.length}; run++) {
  let list = ${pack(items, 10)};
  let count = tests % 10;
  tests = Math.trunc(tests / 10);
  let sizes = partSizes(${items.length}, count);
  if (sizes < 0) { console.log(sizes); }
  while (sizes > 0) {
    let length = sizes % 10;
    sizes = Math.trunc(sizes / 10);
    console.log(length);
    for (let j = 0; j < length; j++) {
      console.log(list % 10);
      list = Math.trunc(list / 10);
    }
  }
}`,
  python: `cases = ${Number(counts.join(''))}
factor = 100000
while factor > 0:
    number = cases // factor
    cases = cases % factor
    factor = factor // 10
    value = ${Number(items.join(''))}
    place = 10000000
    left = ${items.length}
    if number > left:
        number = 0
    if number == 0:
        error = 0 - 1
        print(error)
    while number > 0:
        less = left - 1
        quotient = less // number
        length = quotient + 1
        print(length)
        left = left - length
        number = number - 1
        while length > 0:
            digit = value // place
            print(digit)
            value = value % place
            place = place // 10
            length = length - 1`,
};
