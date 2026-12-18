// Compare a bijective base-four enumeration with a decimal successor.
// Build expected rows independently by extending prefixes and using a sieve.
import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

const digits = [2, 3, 5, 7];
const digitSum = (n) => [...String(n)].reduce((s, d) => s + Number(d), 0);
const values = [];
let prefixes = [0];
for (let size = 1; size <= 6; size++) {
  prefixes = prefixes.flatMap((p) => digits.map((d) => p * 10 + d));
  values.push(...prefixes);
}
const primeDigits = values.filter(prime);

// Decode consecutive positive indices in length order, mapping the
// remainders 0..3 to the four digits. Each step consumes one place.
function decode(sum) {
  return `let rest = index;
  let n = 0;
  let place = 1;${sum ? '\n  let total = 0;' : ''}
  while (rest > 0) {
    rest--;
    const rank = rest % 4;
    let digit = 2;
    if (rank > 0) {
      digit = 2 * rank + 1;
    }
    n += place * digit;${sum ? '\n    total += digit;' : ''}
    place *= 10;
    rest = Math.trunc(rest / 4);
  }`;
}

// Replace a suffix of sevens with twos, carrying into the first
// smaller digit. A carry past the leading digit starts a longer number.
const successor = `scale = 1
suffix = 0
last = value % 10
while last == 7:
    scale = scale * 10
    suffix = suffix * 10
    suffix = suffix + 2
    value = value // 10
    last = value % 10
if last == 2:
    value = value + 1
if last != 2:
    value = value + 2
value = value * scale
value = value + suffix`;

const sumDigits = `rest = value
total = 0
while rest > 0:
    digit = rest % 10
    total = total + digit
    rest = rest // 10`;

export const digitPrimes = [
  {
    pageid: 12380,
    revision: 419369,
    expected: [...primeDigits.slice(0, 25), primeDigits[99]],
    js: `${trialDivision}let count = 0;
let index = 1;
while (count < 100) {
  ${decode(false)}
  if (isPrime(n) === 1) {
    count++;
    if (count <= 25 || count === 100) {
      console.log(n);
    }
  }
  index++;
}`,
    python: `value = 2
count = 0
while count < 100:
    candidate = value
${indent(composite)}
    if marked == 0:
        count = count + 1
        if count <= 25:
            print(value)
        if count == 100:
            print(value)
${indent(successor)}`,
  },
  {
    pageid: 13057,
    revision: 420736,
    // At least 2 per digit, hence at most six digits. There are
    // 4 + 16 + ... + 4096 = 5460 nonempty strings of these lengths.
    expected: values.filter((n) => digitSum(n) === 13),
    js: `for (let index = 1; index <= 5460; index++) {
  ${decode(true)}
  if (total === 13) {
    console.log(n);
  }
}`,
    python: `value = 2
while value < 1000000:
${indent(sumDigits)}
    if total == 13:
        print(value)
${indent(successor)}`,
  },
  {
    pageid: 13280,
    revision: 420696,
    expected: primeDigits.filter((n) => n < 10000 && prime(digitSum(n))),
    js: `${trialDivision}for (let index = 1; index <= 340; index++) {
  ${decode(true)}
  if (isPrime(n) === 1) {
    let valid = 1;
    for (let d = 2; d * d <= total; d++) {
      if (total % d === 0) {
        valid = 0;
      }
    }
    if (valid === 1) {
      console.log(n);
    }
  }
}`,
    python: `value = 2
while value < 10000:
${indent(sumDigits)}
    candidate = total
${indent(composite)}
    if marked == 0:
        candidate = value
${indent(composite, 2)}
        if marked == 0:
            print(value)
${indent(successor)}`,
  },
];

const primes = sequence(999).filter(prime);
const sums = [];
let sum = 0;
for (const [i, p] of primes.entries()) {
  sum += p;
  if (prime(sum)) {
    sums.push(i + 1, p, sum);
  }
}
const quadruples = primes.filter(
  (p) => p + 8 < 1000 && prime(p + 2) && prime(p + 6) && prime(p + 8)
);

const extreme = [];
let running = 0;
for (const p of sequence(5000).filter(prime)) {
  running += p;
  if (prime(running)) {
    extreme.push(running);
    if (extreme.length === 30) {
      break;
    }
  }
}

export const primeSeries = [
  {
    pageid: 13512,
    revision: 420752,
    expected: sequence(4999).filter((n) => prime(n) && digitSum(n) === 25),
    js: `${trialDivision}for (let n = 799; n < 5000; n += 2) {
  let total = 0;
  let rest = n;
  while (rest > 0) {
    total += rest % 10;
    rest = Math.trunc(rest / 10);
  }
  if (total === 25) {
    if (isPrime(n) === 1) {
      console.log(n);
    }
  }
}`,
    // Every solution is congruent to 25 modulo nine.
    python: `value = 7
while value < 5000:
${indent(sumDigits)}
    if total == 25:
        candidate = value
${indent(composite, 2)}
        if marked == 0:
            print(value)
    value = value + 9`,
  },
  {
    pageid: 18563,
    revision: 420825,
    expected: extreme,
    js: `${trialDivision}let count = 0;
let n = 2;
let total = 0;
while (count < 30) {
  if (isPrime(n) === 1) {
    total += n;
    let valid = 1;
    let d = 2;
    while (d * d <= total && valid === 1) {
      if (total % d === 0) {
        valid = 0;
      }
      d++;
    }
    if (valid === 1) {
      console.log(total);
      count++;
    }
  }
  n++;
}`,
    python: `total = 2
print(total)
count = 1
current = 3
while count < 30:
    candidate = current
${indent(composite)}
    if marked == 0:
        total = total + current
        candidate = total
${indent(composite, 2)}
        if marked == 0:
            count = count + 1
            print(total)
    current = current + 2`,
  },
  {
    pageid: 13541,
    revision: 420707,
    expected: primes
      .slice(1)
      .map((p, i) => (p - 1) * (primes[i] - 1) - 1)
      .filter((n) => n < 10000),
    js: `${trialDivision}let previous = 2;
let n = 3;
let result = 0;
while (result < 10000) {
  if (isPrime(n) === 1) {
    result = previous * n - previous - n;
    if (result < 10000) {
      console.log(result);
    }
    previous = n;
  }
  n++;
}`,
    python: `left = 2
right = 3
running = 1
while running == 1:
    candidate = right
${indent(composite)}
    if marked == 0:
        result = left - 1
        result = result * right
        result = result - left
        if result < 10000:
            print(result)
        if 10000 <= result:
            running = 0
        left = right
    right = right + 2`,
  },
  {
    pageid: 13594,
    revision: 417665,
    expected: sums,
    js: `${trialDivision}let count = 0;
let total = 0;
for (let n = 2; n < 1000; n++) {
  if (isPrime(n) === 1) {
    count++;
    total += n;
    let valid = 1;
    for (let d = 2; d * d <= total; d++) {
      if (total % d === 0) {
        valid = 0;
      }
    }
    if (valid === 1) {
      console.log(count);
      console.log(n);
      console.log(total);
    }
  }
}`,
    python: `index = 0
current = 2
total = 0
while current < 1000:
    candidate = current
${indent(composite)}
    if marked == 0:
        index = index + 1
        total = total + current
        candidate = total
${indent(composite, 2)}
        if marked == 0:
            print(index)
            print(current)
            print(total)
    current = current + 1`,
  },
  {
    pageid: 18503,
    revision: 420689,
    expected: quadruples.flatMap((p) => [p, p + 2, p + 6, p + 8]),
    js: `${trialDivision}for (let n = 5; n < 992; n++) {
  let valid = 1;
  for (let part = 0; part < 4; part++) {
    let member = n + part * 2;
    if (part > 1) {
      member += 2;
    }
    if (valid === 1) {
      valid = isPrime(member);
    }
  }
  if (valid === 1) {
    console.log(n);
    console.log(n + 2);
    console.log(n + 6);
    console.log(n + 8);
  }
}`,
    // The first two primes of a quadruplet must be 5 and 1 modulo 6.
    python: `start = 5
while start < 992:
    candidate = start
    finish = start + 8
    middle = start + 4
    valid = 1
    while candidate <= finish:
${indent(composite, 2)}
        if marked == 1:
            valid = 0
            candidate = finish
        candidate = candidate + 2
        if candidate == middle:
            candidate = candidate + 2
    if valid == 1:
        print(start)
        second = start + 2
        print(second)
        third = start + 6
        print(third)
        print(finish)
    start = start + 6`,
  },
];

// For twin primes p and p+2 with square sum, p+1 = 2*k^2. If k is
// not divisible by three, 2*k^2+1 is divisible by three (k=1 gives p=1).
// The oracle checks every possible square against all small prime factors.
function squareSums() {
  const factors = sequence(3162).filter(prime);
  const isPrime = (n) => factors.every((p) => p * p > n || n % p !== 0);
  const pairs = [];
  for (let root = 4; root * root < 20000000; root += 2) {
    const center = (root * root) / 2;
    if (center + 1 < 10000000 && isPrime(center - 1) && isPrime(center + 1)) {
      pairs.push(center - 1, center + 1);
    }
  }
  return pairs;
}

export const squareTwins = {
  pageid: 20695,
  revision: 419003,
  expected: squareSums(),
  js: `let k = 3;
while (2 * k * k + 1 < 10000000) {
  const center = 2 * k * k;
  let divisor = 3;
  let valid = 1;
  while (valid === 1 && divisor * divisor <= center + 1) {
    const residue = center % divisor;
    if (residue === 1 || residue === divisor - 1) {
      valid = 0;
    }
    divisor += 2;
  }
  if (valid === 1) {
    console.log(center - 1);
    console.log(center + 1);
  }
  k += 3;
}`,
  // Test 6m-1 and 6m+1 as potential factors of either neighbor. Both
  // numbers exceed three and are coprime to six by construction.
  python: `root = 6
while root <= 4472:
    total = root * root
    middle = total // 2
    lower = middle - 1
    upper = middle + 1
    trial = 5
    gap = 2
    square = 25
    valid = 1
    while square <= upper:
        first = lower % trial
        second = upper % trial
        if first == 0:
            valid = 0
        if second == 0:
            valid = 0
        trial = trial + gap
        gap = 6 - gap
        square = trial * trial
        if valid == 0:
            square = upper + 1
    if valid == 1:
        print(lower)
        print(upper)
    root = root + 6`,
};
