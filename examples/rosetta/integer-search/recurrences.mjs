import { sequence } from './primes.mjs';

// Catalan convolution supplies independent expectations for both tasks.
const catalan = [1];
while (catalan.length < 15) {
  catalan.push(
    catalan.reduce((n, left, k) => n + left * catalan.at(-1 - k), 0)
  );
}

function commonMultiple(left, right) {
  if (!left || !right) {
    return 0;
  }
  for (let n = 1; ; n++) {
    if (n % left === 0 && n % right === 0) {
      return n;
    }
  }
}

const signed = sequence(13, -6).map((n) => 3 * n);
const nonsquares = sequence(22).map((n) => n + Math.floor(0.5 + Math.sqrt(n)));

// At step n extract the middle and its left neighbor from row 2n.
// The independent program uses Pascal's addition rule on a sliding row.
const columns = Array.from('abcdefghijklmno');
const initialize = columns.slice(1).map((col) => `${col} = 0`);
const update = columns
  .slice(1)
  .map((col, i) => `    ${col} = ${col} + ${i ? columns[i] : 1}`)
  .reverse();
const extract = columns.slice(1).map(
  (col, i) => `    if row == ${2 * i + 2}:
        answer = ${col} - ${i ? columns[i] : 1}
        print(answer)`
);

// Appending the complement doubles the length at each step.
let morse = [0];
while (morse.length < 64) {
  morse = [...morse, ...morse.map((bit) => 1 - bit)];
}

export const recurrences = [
  {
    pageid: 10798,
    revision: 420107,
    expected: morse,
    // Binary digit parity versus descending halves of the substitution.
    js: `for (let n = 0; n < 64; n++) {
  let index = n;
  let ones = 0;
  while (index > 0) {
    ones += index % 2;
    index = Math.trunc(index / 2);
  }
  console.log(ones % 2);
}`,
    python: `position = 0
while position < 64:
    offset = position
    span = 32
    digit = 0
    while span > 0:
        if span <= offset:
            digit = 1 - digit
            offset = offset - span
        span = span // 2
    print(digit)
    position = position + 1`,
  },
  {
    pageid: 12024,
    revision: 419107,
    expected: [13, 105].flatMap((n) => sequence(n).sort()),
    // Preorder traversal versus scanning all roots and their descendants.
    js: `for (let sample = 0; sample < 2; sample++) {
  let limit = 13;
  if (sample === 1) {
    limit = 105;
  }
  let current = 1;
  for (let count = 0; count < limit; count++) {
    console.log(current);
    let next = current * 10;
    if (next > limit) {
      if (current === limit) {
        current = Math.trunc(current / 10);
      }
      while (current % 10 === 9) {
        current = Math.trunc(current / 10);
      }
      next = current + 1;
    }
    current = next;
  }
}`,
    python: `sample = 0
while sample < 2:
    limit = 13
    if sample == 1:
        limit = 105
    root = 1
    while root <= 9:
        item = root
        while item > 0:
            print(item)
            child = item * 10
            if child > limit:
                trailing = item % 10
                if item == limit:
                    trailing = 9
                while trailing == 9:
                    item = item // 10
                    trailing = item % 10
                child = item + 1
                if item < 10:
                    child = 0
            item = child
        root = root + 1
    sample = sample + 1`,
  },
  {
    pageid: 1357,
    revision: 419249,
    expected: [...nonsquares, 999999],
    // The rounded root is k throughout [k²-k+1, k²+k]. Check the
    // endpoints of every interval and count all the certified indices.
    js: `let verified = 0;
let start = 1;
for (let k = 1; k <= 1000; k++) {
  let last = k * k + k;
  if (last > 999999) {
    last = 999999;
  }
  let n = start;
  while (n <= last && n <= 22) {
    console.log(n + k);
    n++;
  }
  if (start + k > k * k && last + k < (k + 1) * (k + 1)) {
    verified += last - start + 1;
  }
  start = last + 1;
}
console.log(verified);`,
    // Visit the gaps between consecutive squares. Recover the indices
    // by subtracting the root and compare both rounding thresholds.
    python: `lower = 1
root = 1
total = 0
while root <= 1000:
    first = lower + 1
    step = root * 2
    upper = lower + step
    upper = upper + 1
    left = first - root
    right = upper - root
    right = right - 1
    if right > 999999:
        right = 999999
    test = first
    index = left
    while index <= 22:
        if index <= right:
            print(test)
        index = index + 1
        test = test + 1
    low = step - 1
    low = low * low
    high = step + 1
    high = high * high
    leftcheck = left * 4
    rightcheck = right * 4
    if low < leftcheck:
        if high > rightcheck:
            length = right - left
            total = total + length
            total = total + 1
    lower = upper
    root = root + 1
print(total)`,
  },
  {
    pageid: 2034,
    revision: 419124,
    expected: [1, 7, 10, 13, 19, 23, 28, 31],
    js: `let found = 0;
for (let n = 1; found < 8; n++) {
  let value = n;
  while (value !== 1 && value !== 4) {
    let next = 0;
    while (value > 0) {
      let digit = value % 10;
      next += digit * digit;
      value = Math.trunc(value / 10);
    }
    value = next;
  }
  if (value === 1) {
    console.log(n);
    found++;
  }
}`,
    // The only happy single digits are one and seven.
    python: `candidate = 0
left = 8
while left > 0:
    candidate = candidate + 1
    current = candidate
    while current > 9:
        rest = current
        current = 0
        while rest > 0:
            restnext = rest // 10
            base = restnext * 10
            last = rest - base
            square = last * last
            current = current + square
            rest = restnext
    if current == 7:
        current = 1
    if current == 1:
        print(candidate)
        left = left - 1`,
  },
  {
    pageid: 6685,
    revision: 420410,
    expected: catalan,
    js: `let c = 1;
console.log(c);
for (let n = 1; n <= 14; n++) {
  c = Math.trunc(c * (4 * n - 2) / (n + 1));
  console.log(c);
}`,
    python: `index = 0
while index < 15:
    choose = 1
    column = 1
    while column <= index:
        numerator = index + column
        product = choose * numerator
        choose = product // column
        column = column + 1
    index = index + 1
    answer = choose // index
    print(answer)`,
  },
  {
    pageid: 6828,
    revision: 419700,
    expected: signed.flatMap((x) => signed.map((y) => commonMultiple(x, y))),
    js: `function lcm(m, n) {
  let a = m;
  let b = n;
  if (a < 0) {
    a = 0 - a;
  }
  if (b < 0) {
    b = 0 - b;
  }
  let product = a * b;
  while (b > 0) {
    let r = a % b;
    a = b;
    b = r;
  }
  if (a === 0) {
    return 0;
  }
  return Math.trunc(product / a);
}
for (let x = 0; x <= 36; x += 3) {
  for (let y = 0; y <= 36; y += 3) {
    console.log(lcm(x - 18, y - 18));
  }
}`,
    python: `x = 0
while x <= 36:
    a = 18 - x
    if x > 18:
        a = x - 18
    y = 0
    while y <= 36:
        b = 18 - y
        if y > 18:
            b = y - 18
        answer = 0
        if b > 0:
            answer = a
            residue = answer % b
            while residue > 0:
                answer = answer + a
                residue = answer % b
        print(answer)
        y = y + 3
    x = x + 3`,
  },
  {
    pageid: 9502,
    revision: 417176,
    expected: catalan,
    js: `let initial = 1;
console.log(initial);
for (let n = 1; n < 15; n++) {
  let middle = 1;
  let previous = 1;
  for (let k = 1; k <= n; k++) {
    previous = middle;
    middle = Math.trunc(previous * (2 * n - k + 1) / k);
  }
  console.log(middle - previous);
}`,
    python: `${initialize.join('\n')}
answer = 1
print(answer)
row = 0
while row < 28:
    row = row + 1
${update.join('\n')}
${extract.join('\n')}`,
  },
];

// Treat a twelve-digit input as two blocks of six so all intermediates,
// including the first digit sum, fit the JVM and Wasm integer profiles.
function persistence(n, product) {
  let steps = 0;
  let value = n;
  while (value > 9) {
    value = [...String(value)]
      .map(Number)
      .reduce((a, b) => (product ? a * b : a + b));
    steps++;
  }
  return [steps, value];
}
const examples = [123321, 7739, 893, 899998];
const roots = sequence(10, 0).flatMap((digit) => {
  const values = [];
  for (let n = 0; values.length < 5; n++) {
    if (persistence(n, true)[1] === digit) {
      values.push(n);
    }
  }
  return [digit, ...values];
});

recurrences.push(
  {
    pageid: 8848,
    revision: 420413,
    expected: [627615, 39390, 588225, 393900588225].flatMap((n) =>
      persistence(n, false)
    ),
    js: `for (let index = 0; index < 4; index++) {
  let lower = 588225;
  let upper = 0;
  if (index === 0) {
    lower = 627615;
  }
  if (index === 1) {
    lower = 39390;
  }
  if (index === 3) {
    upper = 393900;
  }
  let steps = 0;
  while (lower > 9 || upper > 0) {
    let sum = 0;
    while (lower > 0) {
      sum += lower % 10;
      lower = Math.trunc(lower / 10);
    }
    while (upper > 0) {
      sum += upper % 10;
      upper = Math.trunc(upper / 10);
    }
    lower = sum;
    steps++;
  }
  console.log(steps);
  console.log(lower);
}`,
    // Process equal decimal places of both blocks in parallel.
    python: `index = 1
while index <= 4:
    left = 0
    right = 588225
    if index == 1:
        right = 627615
    if index == 2:
        right = 39390
    if index == 4:
        left = 393900
    count = 0
    active = left + right
    while active > 9:
        total = 0
        while active > 0:
            leading = left % 10
            trailing = right % 10
            pair = leading + trailing
            total = total + pair
            left = left // 10
            right = right // 10
            active = left + right
        count = count + 1
        right = total
        active = total
    print(count)
    print(right)
    index = index + 1`,
  },
  {
    pageid: 10091,
    revision: 418462,
    expected: [...examples.flatMap((n) => persistence(n, true)), ...roots],
    js: `for (let group = 0; group < 14; group++) {
  let n = 0;
  let target = group - 4;
  let wanted = 5;
  if (group < 4) {
    wanted = 1;
  }
  if (group === 0) {
    n = 123321;
  }
  if (group === 1) {
    n = 7739;
  }
  if (group === 2) {
    n = 893;
  }
  if (group === 3) {
    n = 899998;
  }
  if (group >= 4) {
    console.log(target);
  }
  while (wanted > 0) {
    let current = n;
    let steps = 0;
    while (current > 9) {
      let product = 1;
      while (current > 0) {
        product *= current % 10;
        current = Math.trunc(current / 10);
      }
      current = product;
      steps++;
    }
    if (group < 4) {
      console.log(steps);
      console.log(current);
      wanted--;
    }
    if (current === target) {
      console.log(n);
      wanted--;
    }
    n++;
  }
}`,
    python: `row = 0
while row < 14:
    candidate = 0
    remaining = 1
    if row == 0:
        candidate = 123321
    if row == 1:
        candidate = 7739
    if row == 2:
        candidate = 893
    if row == 3:
        candidate = 899998
    digit = row - 4
    if row > 3:
        print(digit)
        remaining = 5
        candidate = digit
    while remaining > 0:
        result = candidate
        depth = 0
        while result > 9:
            tmp = result
            result = 1
            while tmp > 0:
                unit = tmp % 10
                result = result * unit
                tmp = tmp // 10
                if unit == 0:
                    tmp = 0
            depth = depth + 1
        if row < 4:
            print(depth)
            print(result)
            remaining = 0
        if result == digit:
            print(candidate)
            remaining = remaining - 1
        if digit == 1:
            candidate = candidate * 10
        candidate = candidate + 1
    row = row + 1`,
  }
);
