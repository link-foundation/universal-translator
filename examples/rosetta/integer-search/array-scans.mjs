import { pack } from './packed.mjs';

const values = [5, 2, 5, 1, 2, 4, 1, 6];
const ordered = [1, 2, 4, 5, 7, 8, 9];
const signed = [-2, 3, -1, 2, -4, 1];
const biased = signed.map((value) => value + 4);

// Address the same array in two different radices. All encodings fit in
// signed 32-bit locals, including intermediate address computations.
export const arrayScans = [
  {
    pageid: 148,
    revision: 418539,
    expected: [...new Set(values)],
    // Compare each element to its predecessors. The second program keeps
    // only the distinct elements and searches that shorter list.
    js: `let remaining = ${pack(values, 8)};
let prefix = 0;
while (remaining > 0) {
  const item = remaining % 8;
  let earlier = prefix;
  let found = 0;
  while (earlier > 0) {
    if (earlier % 8 === item) {
      found = 1;
    }
    earlier = Math.trunc(earlier / 8);
  }
  if (found === 0) {
    console.log(item);
  }
  prefix = prefix * 8 + item;
  remaining = Math.trunc(remaining / 8);
}`,
    python: `packed = ${pack(values, 10)}
uniqueitems = 0
while packed > 0:
    candidate = packed % 10
    packed = packed // 10
    scan = uniqueitems
    fresh = 1
    while scan > 0:
        digit = scan % 10
        if digit == candidate:
            fresh = 0
        scan = scan // 10
    if fresh == 1:
        uniqueitems = uniqueitems * 10
        uniqueitems = uniqueitems + candidate
        print(candidate)`,
  },
  {
    pageid: 748,
    revision: 418120,
    expected: [values.reduce((a, b) => a + b), values.reduce((a, b) => a * b)],
    js: `let sum = 0;
let product = 1;
let packed = ${pack(values, 8)};
while (packed > 0) {
  const item = packed % 8;
  sum += item;
  product *= item;
  packed = Math.trunc(packed / 8);
}
console.log(sum);
console.log(product);`,
    python: `total = 0
factor = 1
place = 10000000
while place > 0:
    digit = ${pack(values, 10)} // place
    digit = digit % 10
    total = total + digit
    factor = factor * digit
    place = place // 10
print(total)
print(factor)`,
  },
  {
    pageid: 612,
    revision: 420247,
    expected: Array.from({ length: 11 }, (_, n) =>
      ordered.includes(n) ? [1, ordered.indexOf(n)] : [0]
    ).flat(),
    // Compare inclusive and half-open bounds, probing hits and gaps.
    js: `for (let key = 0; key <= 10; key++) {
  let low = 0;
  let high = 6;
  let found = 0;
  let index = 0;
  while (low <= high) {
    const middle = low + Math.trunc((high - low) / 2);
    let packed = ${pack(ordered, 10)};
    for (let i = 0; i < middle; i++) {
      packed = Math.trunc(packed / 10);
    }
    const value = packed % 10;
    if (value === key) {
      found = 1;
      index = middle;
      low = 7;
    }
    if (value < key) {
      low = middle + 1;
    }
    if (value > key) {
      high = middle - 1;
    }
  }
  console.log(found);
  if (found === 1) {
    console.log(index);
  }
}`,
    python: `wanted = 0
while wanted <= 10:
    lower = 0
    upper = 7
    matchflag = 0
    position = 0
    while lower < upper:
        center = lower + upper
        center = center // 2
        place = 1
        cursor = 0
        while cursor < center:
            place = place * 12
            cursor = cursor + 1
        digit = ${pack(ordered, 12)} // place
        digit = digit % 12
        if digit < wanted:
            lower = center + 1
        if wanted <= digit:
            upper = center
        if digit == wanted:
            matchflag = 1
            position = center
    print(matchflag)
    if matchflag == 1:
        print(position)
    wanted = wanted + 1`,
  },
  {
    pageid: 515,
    revision: 417347,
    // Empty subsequences win over all negative sums. Emit the length
    // followed by the winning elements for the mixed and negative cases.
    expected: [3, 3, -1, 2, 0],
    js: `for (let sample = 0; sample < 2; sample++) {
  let packed = ${pack(biased, 8)};
  if (sample === 1) {
    packed = ${pack([1, 2, 3, 1, 3, 2], 8)};
  }
  let best = 0;
  let sum = 0;
  let current = packed;
  let count = 0;
  let winner = 0;
  let size = 0;
  while (packed > 0) {
    sum += packed % 8 - 4;
    packed = Math.trunc(packed / 8);
    count++;
    if (sum > best) {
      best = sum;
      winner = current;
      size = count;
    }
    if (sum < 0) {
      sum = 0;
      count = 0;
      current = packed;
    }
  }
  console.log(size);
  while (size > 0) {
    console.log(winner % 8 - 4);
    winner = Math.trunc(winner / 8);
    size--;
  }
}`,
    python: `group = 0
while group < 2:
    packed = ${pack(biased, 10)}
    if group == 1:
        packed = ${pack([1, 2, 3, 1, 3, 2], 10)}
    maximum = 0
    width = 0
    chosen = 0
    while packed > 0:
        scan = packed
        total = 0
        length = 0
        while scan > 0:
            digit = scan % 10
            total = total + digit
            total = total - 4
            length = length + 1
            if total > maximum:
                maximum = total
                width = length
                chosen = packed
            scan = scan // 10
        packed = packed // 10
    print(width)
    while width > 0:
        digit = chosen % 10
        digit = digit - 4
        print(digit)
        chosen = chosen // 10
        width = width - 1
    group = group + 1`,
  },
];
