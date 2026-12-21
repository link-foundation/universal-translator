import { sequence } from './primes.mjs';

// The set {1,...,n} is represented by n low bits. Each subset is
// printed as its members in increasing order with 0 for the empty set.
export const powerSet = {
  pageid: 1228,
  revision: 418153,
  expected: [0, 1, 2, 12, 3, 13, 23, 123, 4, 14, 24, 124, 34, 134, 234, 1234],
  js: `function subset(set, mask) {
  let bits = set;
  let index = mask;
  let value = 0;
  let member = 1;
  while (bits > 0) {
    if (bits % 2 === 1) {
      if (index % 2 === 1) {
        value = value * 10 + member;
      }
      index = Math.trunc(index / 2);
    }
    bits = Math.trunc(bits / 2);
    member++;
  }
  return value;
}
const members = 15;
for (let mask = 0; mask <= members; mask++) {
  console.log(subset(members, mask));
}`,
  // Increment a base-ten word whose digits are restricted to 0 and
  // 1. Carry when the previous subset already contained that member.
  python: `flags = 0
while flags < 10000:
    rest = flags
    digit = 1
    value = 0
    while rest > 0:
        active = rest % 10
        if active == 1:
            value = value * 10
            value = value + digit
        digit = digit + 1
        rest = rest // 10
    print(value)
    place = 1
    rest = flags
    active = rest % 10
    while active == 1:
        flags = flags - place
        place = place * 10
        rest = rest // 10
        active = rest % 10
    flags = flags + place`,
};

export const setOps = {
  pageid: 7813,
  revision: 417757,
  // Emit the two membership vectors, their union, intersection and
  // difference, and the subset and equality flags.
  expected: [0, 7, 10, 15].flatMap((mask) => {
    const a = new Set([1, 2, 3]);
    const b = new Set(sequence(4).filter((n) => mask & (1 << (n - 1))));
    const bits = (predicate) => sequence(4).map((n) => Number(predicate(n)));
    return [
      ...bits((n) => a.has(n)),
      ...bits((n) => b.has(n)),
      ...bits((n) => a.has(n) || b.has(n)),
      ...bits((n) => a.has(n) && b.has(n)),
      ...bits((n) => a.has(n) && !b.has(n)),
      Number([...a].every((n) => b.has(n))),
      Number(a.size === b.size && [...a].every((n) => b.has(n))),
    ];
  }),
  js: `for (let sample = 0; sample < 4; sample++) {
  const a = 7;
  let b = 0;
  if (sample === 1) {
    b = 7;
  }
  if (sample === 2) {
    b = 10;
  }
  if (sample === 3) {
    b = 15;
  }
  let subset = 1;
  let equal = 1;
  for (let op = 0; op < 5; op++) {
    for (let bit = 1; bit <= 8; bit *= 2) {
      const x = Math.trunc(a / bit) % 2;
      const y = Math.trunc(b / bit) % 2;
      let result = x;
      if (op === 1) {
        result = y;
      }
      if (op === 2 && y === 1) {
        result = 1;
      }
      if (op === 3 && y === 0) {
        result = 0;
      }
      if (op === 4 && y === 1) {
        result = 0;
      }
      if (x > y) {
        subset = 0;
      }
      if (x !== y) {
        equal = 0;
      }
      console.log(result);
    }
  }
  console.log(subset);
  console.log(equal);
}`,
  // Accumulate the three new membership vectors before output.
  python: `sample = 0
while sample < 4:
    a = 111
    b = 0
    if sample == 1:
        b = 111
    if sample == 2:
        b = 1010
    if sample == 3:
        b = 1111
    union = 0
    common = 0
    place = 1
    while place <= 1000:
        x = a // place
        x = x % 10
        y = b // place
        y = y % 10
        count = x + y
        if count > 0:
            union = union + place
        if count == 2:
            common = common + place
        place = place * 10
    difference = a - common
    op = 0
    while op < 5:
        value = a
        if op == 1:
            value = b
        if op == 2:
            value = union
        if op == 3:
            value = common
        if op == 4:
            value = difference
        left = 4
        while left > 0:
            digit = value % 10
            print(digit)
            value = value // 10
            left = left - 1
        op = op + 1
    subset = 0
    if difference == 0:
        subset = 1
    print(subset)
    equal = 0
    if common == union:
        equal = 1
    print(equal)
    sample = sample + 1`,
};
