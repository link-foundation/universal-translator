// The oracle uses a sieve. The reference and independent implementations
// test divisors directly, including the square root of each candidate.
import {
  sequence,
  prime,
  trialDivision,
  composite,
  indent,
} from './primes.mjs';

const underThousand = sequence(999).filter(prime);

function expectedSuccessors(limit, power) {
  const values = [2];
  const jumps = new Set(
    sequence(Math.ceil(Math.sqrt(limit))).map((n) => n ** power)
  );
  for (let n = 3; n < limit; n++) {
    if (prime(n) && jumps.has(n - values.at(-1))) {
      values.push(n);
    }
  }
  return values;
}

function powerSuccessors(pageid, revision, limit, power) {
  const step = power === 2 ? 'root * root' : 'root * root * root';
  return {
    pageid,
    revision,
    expected: expectedSuccessors(limit, power),
    js: `${trialDivision}let last = 2;
console.log(last);
let root = 1;
while (last + ${step} < ${limit}) {
  const next = last + ${step};
  const accepted = isPrime(next);
  root++;
  if (accepted === 1) {
    last = next;
    console.log(last);
    root = 1;
  }
}`,
    python: `prior = 2
print(prior)
candidate = 3
stepper = 1
while candidate < ${limit}:
${indent(composite)}
    if marked == 0:
        prior = candidate
        print(prior)
        stepper = 0
    stepper = stepper + 1
    jump = stepper * stepper${power === 3 ? '\n    jump = jump * stepper' : ''}
    candidate = prior + jump`,
  };
}

// A second primality test for a computed value inside a search. Exhaust
// all trial divisors in the reference, exit early in the Python solution.
function filterPrime(number, emit) {
  return `let divisor = 2;
let valid = 1;
while (divisor * divisor <= ${number}) {
  if (${number} % divisor === 0) {
    valid = 0;
  }
  divisor++;
}
if (valid === 1) {
${indent(emit)}
}`;
}

function pairedPrimes(pageid, revision, sophie) {
  const condition = sophie ? 'found < 50' : 'n < 996';
  const limit = sophie ? 'found < 50' : 'seed < 996';
  return {
    pageid,
    revision,
    expected: sophie
      ? sequence(2000)
          .filter((n) => prime(n) && prime(2 * n + 1))
          .slice(0, 50)
      : underThousand
          .filter((n) => n < 996 && prime(n + 4))
          .flatMap((n) => [n, n + 4]),
    js: `${trialDivision}let n = 2;${sophie ? '\nlet found = 0;' : ''}
while (${condition}) {
  if (isPrime(n) === 1) {
    const other = ${sophie ? '2 * n + 1' : 'n + 4'};
${indent(filterPrime('other', sophie ? 'console.log(n);\nfound++;' : 'console.log(n);\nconsole.log(other);'))}
  }
  n++;
}`,
    python: `seed = 2${sophie ? '\nfound = 0' : ''}
while ${limit}:
    candidate = seed
${indent(composite)}
    if marked == 0:
        candidate = ${sophie ? 'seed * 2\n        candidate = candidate + 1' : 'seed + 4'}
${indent(indent(composite))}
        if marked == 0:
            print(seed)
            ${sophie ? 'found = found + 1' : 'print(candidate)'}
    seed = seed + 1`,
  };
}

function primePrefixes(pageid, revision, odd) {
  const expected = [];
  let sum = 0;
  for (const [i, p] of underThousand.entries()) {
    if (!odd || i % 2 === 0) {
      sum += p;
      if (prime(sum)) {
        expected.push(...(odd ? [i + 1, p, sum] : [p]));
      }
    }
  }
  const output = odd
    ? 'console.log(position);\nconsole.log(n);\nconsole.log(total);'
    : 'console.log(n);';
  const check = `total += n;
${filterPrime('total', output)}`;
  const process = `total = total + seed
candidate = total
${composite}
if marked == 0:
    ${odd ? 'print(rank)\n    print(seed)\n    print(total)' : 'print(seed)'}`;
  return {
    pageid,
    revision,
    expected,
    js: `${trialDivision}let total = 0;${odd ? '\nlet position = 0;' : ''}
for (let n = 2; n < 1000; n++) {
  if (isPrime(n) === 1) {
${indent(
  odd
    ? `position++;
if (position % 2 === 1) {
${indent(check)}
}`
    : check
)}
  }
}`,
    python: `seed = 2
total = 0${odd ? '\nrank = 0' : ''}
while seed < 1000:
    candidate = seed
${indent(composite)}
    if marked == 0:
${indent(
  indent(
    odd
      ? `rank = rank + 1
parity = rank % 2
if parity == 1:
${indent(process)}`
      : process
  )
)}
    seed = seed + 1`,
  };
}

const gaps = [2];
let gap = 0;
for (const n of sequence(1047, 3)) {
  const delta = n - gaps.at(-1);
  if (delta > gap && prime(n)) {
    gaps.push(n);
    gap = delta;
  }
}

export const searches = [
  {
    pageid: 10303,
    revision: 416351,
    expected: underThousand.filter((n) => n < 100),
    js: `${trialDivision}for (let n = 2; n < 100; n++) {
  if (isPrime(n) === 1) {
    console.log(n);
  }
}`,
    python: `candidate = 2
while candidate < 100:
${indent(composite)}
    if marked == 0:
        print(candidate)
    candidate = candidate + 1`,
  },
  {
    pageid: 13318,
    revision: 420754,
    // The product is n raised to half its divisor count.
    expected: sequence(50).map((n) =>
      Math.round(n ** (sequence(n).filter((d) => n % d === 0).length / 2))
    ),
    js: `for (let n = 1; n < 51; n++) {
  let product = 1;
  let divisor = 1;
  while (divisor <= n) {
    if (n % divisor === 0) {
      product *= divisor;
    }
    divisor++;
  }
  console.log(product);
}`,
    python: `candidate = 1
while candidate <= 50:
    product = candidate
    factor = 2
    while factor < candidate:
        residue = candidate % factor
        if residue == 0:
            product = product * factor
        factor = factor + 1
    print(product)
    candidate = candidate + 1`,
  },
  {
    pageid: 13479,
    revision: 420730,
    expected: underThousand.filter((n) => n > 500 && prime(1 + ((n - 1) % 9))),
    js: `${trialDivision}for (let n = 501; n < 1000; n++) {
  if (isPrime(n) === 1) {
    let root = n;
    while (root > 9) {
      let total = 0;
      while (root > 0) {
        total += root % 10;
        root = Math.trunc(root / 10);
      }
      root = total;
    }
    if (root === 2 || root === 3 || root === 5 || root === 7) {
      console.log(n);
    }
  }
}`,
    python: `candidate = 501
while candidate < 1000:
${indent(composite)}
    if marked == 0:
        root = candidate % 9
        if root == 2:
            print(candidate)
        if root == 3:
            print(candidate)
        if root == 5:
            print(candidate)
        if root == 7:
            print(candidate)
    candidate = candidate + 2`,
  },
  pairedPrimes(13496, 420653, false),
  {
    pageid: 13518,
    revision: 420729,
    expected: gaps,
    js: `${trialDivision}let last = 2;
console.log(last);
let delta = 1;
while (last + delta < 1050) {
  if (isPrime(last + delta) === 1) {
    last += delta;
    console.log(last);
  }
  delta++;
}`,
    python: `prior = 2
print(prior)
candidate = 3
while candidate < 1050:
${indent(composite)}
    if marked == 0:
        print(candidate)
        jump = candidate - prior
        prior = candidate
        candidate = candidate + jump
    candidate = candidate + 1`,
  },
  powerSuccessors(13522, 420755, 16000, 2),
  powerSuccessors(13524, 420655, 15000, 3),
  {
    pageid: 13545,
    revision: 417547,
    expected: sequence(78).map(
      (n) => underThousand.filter((p) => p <= n).length
    ),
    js: `${trialDivision}let n = 1;
let count = 0;
while (count < 22) {
  count += isPrime(n);
  if (count < 22) {
    console.log(count);
  }
  n++;
}`,
    python: `candidate = 2
amount = 0
print(amount)
while amount < 22:
${indent(composite)}
    if marked == 0:
        amount = amount + 1
    if amount < 22:
        print(amount)
    candidate = candidate + 1`,
  },
  primePrefixes(13714, 420747, false),
  {
    pageid: 13720,
    revision: 420735,
    // A prime divisor count d means n is p^(d-1) for one prime p.
    expected: underThousand
      .flatMap((p) => [3, 5, 7].map((d) => p ** (d - 1)))
      .filter((n) => n < 1000)
      .sort((a, b) => a - b),
    js: `${trialDivision}for (let n = 2; n < 1000; n++) {
  let count = 0;
  let d = 1;
  while (d * d <= n) {
    if (n % d === 0) {
      count += 2;
      if (d * d === n) {
        count--;
      }
    }
    d++;
  }
  const accepted = isPrime(count);
  if (accepted === 1 && count > 2) {
    console.log(n);
  }
}`,
    python: `root = 2
value = 4
while value < 1000:
    candidate = 1
    factor = 1
    while factor < root:
        residue = value % factor
        if residue == 0:
            candidate = candidate + 2
        factor = factor + 1
${indent(composite)}
    if marked == 0:
        print(value)
    root = root + 1
    value = root * root`,
  },
  {
    pageid: 13833,
    revision: 420672,
    expected: [200 * 375 * 425],
    js: `for (let a = 1; a < 334; a++) {
  const numerator = 1000 * (500 - a);
  const denominator = 1000 - a;
  if (numerator % denominator === 0) {
    const b = Math.trunc(numerator / denominator);
    if (a < b) {
      console.log(a * b * (1000 - a - b));
    }
  }
}`,
    // Scale Euclidean triples to 1,000 and stop at the first solution.
    python: `m = 2
while m < 23:
    n = 1
    while n < m:
        width = m + n
        perimeter = m * width
        perimeter = perimeter * 2
        total = perimeter
        scale = 1
        while total < 1000:
            total = total + perimeter
            scale = scale + 1
        if total == 1000:
            first = m * m
            second = n * n
            side = first - second
            side = side * scale
            middle = m * n
            middle = middle * 2
            middle = middle * scale
            longest = first + second
            longest = longest * scale
            product = middle * side
            product = product * longest
            print(product)
            m = 23
            n = m
        n = n + 1
    m = m + 1`,
  },
  primePrefixes(13839, 420775, true),
  pairedPrimes(14054, 420759, true),
  {
    pageid: 14124,
    revision: 420778,
    expected: underThousand.slice(1, 21),
    js: `${trialDivision}let n = 1;
let count = 0;
while (count < 20) {
  const sum = n + (n + 1);
  if (isPrime(sum) === 1) {
    console.log(sum);
    count++;
  }
  n++;
}`,
    python: `remaining = 20
candidate = 3
while remaining > 0:
${indent(composite)}
    if marked == 0:
        print(candidate)
        remaining = remaining - 1
    candidate = candidate + 2`,
  },
];
