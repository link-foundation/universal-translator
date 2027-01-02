import { arrangements } from '../prime-triangle.mjs';

// A decimal stack fits all permutations through size nine in a signed word.
// Print every solution, then the number of solutions, for each size.
export const primeTriangle = {
  pageid: 14224,
  revision: 417556,
  expected: Array.from({ length: 8 }, (_, index) => {
    const rows = [...arrangements(index + 2)];
    return [...rows.map((row) => Number(row.join(''))), rows.length];
  }).flat(),
  stdoutFormat: 'decimal-lines',
  js: `let size = 2;
while (size <= 9) {
  let prefix = 1;
  let depth = 1;
  let choice = 2;
  let count = 0;
  while (depth > 0) {
    let back = 0;
    if (depth === size - 1) {
      choice = size;
    }
    if (choice >= size) {
      back = 1;
    }
    let digits = prefix;
    let legal = 1;
    while (digits > 0) {
      if (digits % 10 === choice) {
        legal = 0;
      }
      digits = Math.trunc(digits / 10);
    }
    let sum = prefix % 10 + choice;
    let divisor = 2;
    while (divisor * divisor <= sum) {
      if (sum % divisor === 0) {
        legal = 0;
      }
      divisor = divisor + 1;
    }
    if (legal === 1) {
      if (depth === size - 1) {
        console.log(prefix * 10 + size);
        count = count + 1;
      }
      if (back === 0) {
        prefix = prefix * 10 + choice;
        depth = depth + 1;
        choice = 2;
      }
    }
    if (legal === 0) {
      choice = choice + 1;
    }
    if (back === 1) {
      choice = prefix % 10 + 1;
      prefix = Math.trunc(prefix / 10);
      depth = depth - 1;
    }
  }
  console.log(count);
  size = size + 1;
}`,
  python: `n = 2
while n <= 9:
    path = 1
    lower = 2
    level = 1
    found = 0
    end = n - 1
    while path > 0:
        tail = path % 10
        candidate = lower
        if level == end:
            candidate = n
        total = tail + candidate
        even = total % 2
        if even == 0:
            candidate = candidate + 1
            total = total + 1
        usable = 1
        if total == 9:
            usable = 0
        if total == 15:
            usable = 0
        rest = path
        while rest > 0:
            digit = rest % 10
            if digit == candidate:
                usable = 0
            rest = rest // 10
        if level == end:
            if candidate == n:
                if usable == 1:
                    row = path * 10
                    row = row + n
                    print(row)
                    found = found + 1
        if candidate > end:
            lower = tail + 2
            path = path // 10
            level = level - 1
        if candidate < n:
            lower = candidate + 2
            if usable == 1:
                path = path * 10
                path = path + candidate
                level = level + 1
                lower = 2
    print(found)
    n = n + 1`,
};
