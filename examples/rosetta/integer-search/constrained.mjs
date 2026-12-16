// Expected rows use a sieve, sets of reachable values or subsets of digits.
import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

// Strict ordering forbids duplicate digits. Zero must lead the ascending
// number or end the descending one, so no prime can contain it.
function ordered(ascending) {
  const digits = sequence(9);
  if (!ascending) {
    digits.reverse();
  }
  let sets = [''];
  for (const digit of digits) {
    sets = [...sets, ...sets.map((prefix) => prefix + digit)];
  }
  return sets
    .slice(1)
    .map(Number)
    .filter((n) => {
      if (n <= 8_000_000) {
        return prime(n);
      }
      for (let d = 2; d * d <= n; d++) {
        if (prime(d) && n % d === 0) {
          return false;
        }
      }
      return true;
    });
}

function monotone(ascending) {
  return {
    ...(ascending
      ? { pageid: 14197, revision: 420361 }
      : { pageid: 14210, revision: 417234 }),
    expected: ordered(ascending),
    js: `${trialDivision}for (let mask = 1; mask < 512; mask++) {
  let bits = mask;
  let n = 0;
  let digit = ${ascending ? 1 : 9};
  while (bits > 0) {
    if (bits % 2 === 1) {
      n = n * 10 + digit;
    }
    bits = Math.trunc(bits / 2);
    digit${ascending ? '++' : '--'};
  }
  if (isPrime(n) === 1) {
    console.log(n);
  }
}`,
    // Inspect weights in the opposite order and prepend the chosen digits.
    python: `index = 1
while index < 512:
    rest = index
    weight = 256
    digit = ${ascending ? 9 : 1}
    place = 1
    candidate = 0
    while weight > 0:
        if weight <= rest:
            rest = rest - weight
            part = digit * place
            candidate = candidate + part
            place = place * 10
        digit = digit ${ascending ? '-' : '+'} 1
        weight = weight // 2
    if candidate > 1:
${indent(composite, 2)}
        if marked == 0:
            print(candidate)
    index = index + 1`,
  };
}

// Brute-force all triples of squares, including zero, for the first 50.
// Check larger counts by summing disjoint progressions 4^k(8m + 7).
function forbidden() {
  const possible = new Set();
  const squares = sequence(19, 0).map((n) => n * n);
  for (const x of squares) {
    for (const y of squares) {
      for (const z of squares) {
        possible.add(x + y + z);
      }
    }
  }
  const first = sequence(324)
    .filter((n) => !possible.has(n))
    .slice(0, 50);
  const counts = [500, 5000, 50000, 500000].map((limit) => {
    let count = 0;
    for (let scale = 1; scale <= limit; scale *= 4) {
      count += Math.floor((limit / scale + 1) / 8);
    }
    return count;
  });
  return [...first, ...counts];
}

function impossibleAreas() {
  const areas = new Set();
  for (let a = 1; a < 250; a++) {
    for (let b = 1; b <= a && a * b + a + b < 500; b++) {
      for (let c = 1; c <= b && a * b + (a + b) * c < 500; c++) {
        areas.add(2 * (a * b + (a + b) * c));
      }
    }
  }
  return sequence(496, 4)
    .map((n) => n * 2)
    .filter((n) => !areas.has(n));
}

function commonSums() {
  const sums = new Map();
  let total = 0;
  let count = 0;
  for (const n of sequence(20000, 2)) {
    if (prime(n)) {
      total += n;
      sums.set(total, ++count);
    }
  }
  total = 0;
  count = 0;
  const rows = [];
  for (const n of sequence(20000, 2)) {
    if (!prime(n)) {
      total += n;
      count++;
      if (sums.has(total)) {
        rows.push(sums.get(total), count, total);
      }
    }
  }
  return rows.slice(0, 18);
}

// Starting at four, a composite has a factor 2, 3 or 6k +/- 1.
// On finding one, zero the working copy to stop the divisor scan.
const wheel = `residue = candidate % 2
if residue == 0:
    candidate = 0
residue = candidate % 3
if residue == 0:
    candidate = 0
factor = 5
stride = 2
square = 25
while square <= candidate:
    residue = candidate % factor
    if residue == 0:
        candidate = 0
    factor = factor + stride
    stride = 6 - stride
    square = factor * factor`;

export const constrained = [
  monotone(true),
  monotone(false),
  {
    pageid: 18579,
    revision: 417324,
    expected: forbidden(),
    js: `let n = 1;
let found = 0;
while (found < 50) {
  let rest = n;
  while (rest % 4 === 0) {
    rest = Math.trunc(rest / 4);
  }
  if (rest % 8 === 7) {
    console.log(n);
    found++;
  }
  n++;
}
for (let limit = 500; limit <= 500000; limit *= 10) {
  let count = 0;
  let bound = limit;
  while (bound > 0) {
    count += Math.trunc((bound + 1) / 8);
    bound = Math.trunc(bound / 4);
  }
  console.log(count);
}`,
    python: `left = 50
value = 7
while left > 0:
    part = value
    residue = part % 4
    while residue == 0:
        part = part // 4
        residue = part % 4
    last = part % 8
    if last == 7:
        print(value)
        left = left - 1
    value = value + 1
ceiling = 500
while ceiling <= 500000:
    count = 0
    start = 7
    stride = 8
    while start <= ceiling:
        gap = ceiling - start
        more = gap // stride
        count = count + more
        count = count + 1
        start = start * 4
        stride = stride * 4
    print(count)
    ceiling = ceiling * 10`,
  },
  {
    pageid: 18188,
    revision: 418709,
    expected: impossibleAreas(),
    js: `for (let n = 4; n < 500; n++) {
  let possible = 0;
  for (let x = 1; 3 * x * x <= n; x++) {
    let y = x;
    while (y * y + 2 * x * y <= n && possible === 0) {
      if ((n - x * y) % (x + y) === 0) {
        possible = 1;
      }
      y++;
    }
  }
  if (possible === 0) {
    console.log(2 * n);
  }
}`,
    // Factoring n + x*x = (x+y)(x+z) bounds the smaller factor.
    python: `half = 4
while half < 500:
    edge = 1
    least = 3
    found = 0
    while least <= half:
        square = edge * edge
        target = half + square
        factor = edge * 2
        test = factor * factor
        while test <= target:
            residue = target % factor
            if residue == 0:
                found = 1
            factor = factor + 1
            test = factor * factor
            if found == 1:
                test = target + 1
        edge = edge + 1
        least = edge * edge
        least = least * 3
        if found == 1:
            least = half + 1
    if found == 0:
        area = half * 2
        print(area)
    half = half + 1`,
  },
  {
    pageid: 14189,
    revision: 419200,
    expected: commonSums(),
    js: `let p = 3;
let c = 3;
let n = 2;
let m = 0;
let left = 5;
let right = 0;
let found = 0;
while (found < 6) {
  let value = c + 1;
  let kind = 0;
  if (left <= right) {
    value = p + 2;
    kind = 1;
  }
  let flag = 0;
  if (value % 2 !== 0) {
    let factor = 3;
    while (factor * factor <= value && value % factor !== 0) {
      factor += 2;
    }
    if (factor * factor > value) {
      flag = 1;
    }
  }
  if (kind === 1) {
    p = value;
  }
  if (kind === 0) {
    c = value;
  }
  if (flag === kind) {
    if (kind === 1) {
      left += p;
      n++;
    }
    if (kind === 0) {
      right += c;
      m++;
    }
    if (left === right) {
      console.log(n);
      console.log(m);
      console.log(left);
      found++;
    }
  }
}`,
    python: `pvalue = 3
cvalue = 3
pcount = 2
ccount = 0
psum = 5
csum = 0
left = 6
while left > 0:
    candidate = 0
    while candidate == 0:
        pvalue = pvalue + 2
        candidate = pvalue
${indent(wheel, 2)}
    psum = psum + pvalue
    pcount = pcount + 1
    while csum < psum:
        cvalue = cvalue + 1
        candidate = cvalue
${indent(wheel, 2)}
        if candidate == 0:
            csum = csum + cvalue
            ccount = ccount + 1
    if psum == csum:
        print(pcount)
        print(ccount)
        print(psum)
        left = left - 1`,
  },
  {
    pageid: 13559,
    revision: 420774,
    // Print every tested number paired with a prime flag. The only possible
    // adjacent pairs are 23, 37, 53 and 73. The only surviving triple is 373,
    // which cannot overlap itself by two digits.
    expected: [2, 3, 5, 7, 23, 27, 37, 53, 57, 73, 237, 373, 537, 737].flatMap(
      (n) => [n, Number(prime(n))]
    ),
    js: `${trialDivision}for (let n = 2; n <= 777; n++) {
  let valid = 1;
  let rest = n;
  let previous = 0;
  while (rest > 9) {
    const digit = rest % 10;
    if (digit !== 3 && digit !== 7) {
      valid = 0;
    }
    if (digit === previous) {
      valid = 0;
    }
    previous = digit;
    rest = Math.trunc(rest / 10);
  }
  if (rest !== 2 && rest !== 3 && rest !== 5 && rest !== 7) {
    valid = 0;
  }
  if (rest === previous) {
    valid = 0;
  }
  if (n > 99 && (rest * 10 + previous) % 3 === 0) {
    valid = 0;
  }
  if (valid === 1) {
    console.log(n);
    console.log(isPrime(n));
  }
}`,
    // Start from the four possible leading digits, then append 3 or 7.
    python: `length = 1
while length <= 3:
    lead = 2
    while lead <= 7:
        lower = 3
        upper = 7
        if length == 1:
            upper = 3
        while lower <= upper:
            valid = 1
            candidate = lead
            if length > 1:
                if lead == lower:
                    valid = 0
                candidate = lead * 10
                candidate = candidate + lower
            if length == 3:
                remainder = candidate % 3
                if remainder == 0:
                    valid = 0
                other = 10 - lower
                candidate = candidate * 10
                candidate = candidate + other
            if valid == 1:
${indent(composite, 4)}
                flag = 1 - marked
                print(candidate)
                print(flag)
            lower = lower + 4
        step = 2
        if lead == 2:
            step = 1
        lead = lead + step
    length = length + 1`,
  },
];
