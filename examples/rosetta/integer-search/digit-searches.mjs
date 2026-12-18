import { damm } from './damm.mjs';
// Separate executable solutions, with checks derived from string operations,
// a prime sieve, and explicit sets of divisors, multiples and coprime pairs.
import { sequence, prime, indent } from './primes.mjs';

const digitSum = (n) => [...String(n)].reduce((acc, d) => acc + Number(d), 0);
const firstHundred = sequence(100);
const divisors = (n) => sequence(n).filter((d) => n % d === 0);
const niven = (n) => n % digitSum(n) === 0;
const powers = (n) => prime(digitSum(n ** 2)) && prime(digitSum(n ** 3));
function countFactors(n) {
  let total = 0;
  for (const p of divisors(n).filter(prime)) {
    for (let k = p; n % k === 0; k *= p) {
      total++;
    }
  }
  return total;
}

function sharedFactors() {
  // For each new upper endpoint, take the union of proper multiples of
  // its prime divisors. Each previously unseen pair contributes exactly once.
  const values = [];
  let pairs = 0;
  for (const n of sequence(1000)) {
    const matches = new Set();
    for (const p of divisors(n).filter(prime)) {
      for (let j = p; j < n; j += p) {
        matches.add(j);
      }
    }
    pairs += matches.size;
    if (n <= 100 || n === 1000) {
      values.push(pairs);
    }
  }
  return values;
}

function leastMultiplier(n) {
  for (let m = 1; m <= 20000; m++) {
    if (digitSum(n * m) === n) {
      return m;
    }
  }
  throw new Error(`No multiplier found for ${n}`);
}

function missingRatios() {
  // For m <= 600 an input of six or more digits cannot qualify.
  // 600 * 9 * d < 10^(d-1) for d >= 6. Exhaust all smaller inputs.
  const seen = new Set();
  for (let n = 1; n < 100000; n++) {
    seen.add(n / digitSum(n));
  }
  const numbers = sequence(600)
    .filter((n) => !seen.has(n))
    .slice(0, 50);
  if (numbers.length !== 50) {
    throw new Error('Insufficient search bound');
  }
  return numbers;
}

const accumulate = `tally = 0
while quotient > 0:
    piece = quotient % 10
    tally = piece + tally
    quotient = quotient // 10`;

// A digit sum and its input agree modulo nine. The step is the least
// positive integer with a product divisible by nine. The JS solutions use
// the two possible nontrivial divisors of nine directly.
const stride = `stepper = 1
product = scale
residue = product % 9
while residue != 0:
    stepper = stepper + 1
    product = product + scale
    residue = product % 9`;

const omega = `function factorCount(value) {
  let remaining = value;
  let divisor = 2;
  let total = 0;
  while (remaining > 1) {
    if (remaining % divisor === 0) {
      remaining = Math.trunc(remaining / divisor);
      total++;
      divisor--;
    }
    divisor++;
  }
  return total;
}

`;
const multiplicity = `quotient = candidate
factor = 2
tally = 0
while quotient > 1:
    residue = quotient % factor
    while residue == 0:
        quotient = quotient // factor
        tally = tally + 1
        residue = quotient % factor
    factor = factor + 1`;

export const digitSearches = [
  damm,
  {
    pageid: 2555,
    revision: 420043,
    // Each group ends at its largest factor, the input itself.
    expected: sequence(36).flatMap(divisors),
    js: `for (let n = 1; n < 37; n++) {
  for (let d = 1; d <= n; d++) {
    if (n % d === 0) {
      console.log(d);
    }
  }
}`,
    python: `value = 1
while value <= 36:
    trial = 1
    while trial < value:
        residue = value % trial
        if residue == 0:
            print(trial)
        trial = trial + 1
    print(value)
    value = value + 1`,
  },
  {
    pageid: 9375,
    revision: 420037,
    expected: [
      ...firstHundred.filter(niven).slice(0, 20),
      sequence(100, 1001).find(niven),
    ],
    js: `function harshad(value) {
  let remaining = value;
  let total = 0;
  while (remaining > 0) {
    total += remaining % 10;
    remaining = Math.trunc(remaining / 10);
  }
  if (value % total === 0) {
    return value;
  }
  return 0;
}

let next = 1;
let found = 0;
while (found < 21) {
  const member = harshad(next);
  next++;
  if (member > 0) {
    console.log(member);
    found++;
    if (found === 20) {
      next = 1001;
    }
  }
}`,
    python: `left = 21
candidate = 0
while left > 0:
    candidate = candidate + 1
    quotient = candidate
${indent(accumulate)}
    residue = candidate % tally
    if residue == 0:
        print(candidate)
        left = left - 1
        if left == 1:
            candidate = 1000`,
  },
  {
    pageid: 9566,
    revision: 418398,
    expected: [
      sequence(999)
        .filter((n) => n % 3 === 0 || n % 5 === 0)
        .reduce((a, b) => a + b, 0),
    ],
    js: `function multiples(limit) {
  let n = 1;
  let total = 0;
  while (n < limit) {
    if (n % 3 === 0 || n % 5 === 0) {
      total += n;
    }
    n++;
  }
  return total;
}

console.log(multiples(1000));`,
    python: `total = 0
stepper = 3
while stepper < 1000:
    total = total + stepper
    stepper = stepper + 3
stepper = 5
while stepper < 1000:
    residue = stepper % 3
    if residue != 0:
        total = total + stepper
    stepper = stepper + 5
print(total)`,
  },
  {
    pageid: 9919,
    revision: 419102,
    expected: [...firstHundred, 1679].map((n) => Number(countFactors(n) === 2)),
    js: `${omega}let n = 1;
while (n <= 1679) {
  const count = factorCount(n);
  let result = 0;
  if (count === 2) {
    result = 1;
  }
  console.log(result);
  n++;
  if (n === 101) {
    n = 1679;
  }
}`,
    python: `candidate = 1
while candidate <= 1679:
${indent(multiplicity)}
    accepted = 0
    if tally == 2:
        accepted = 1
    print(accepted)
    candidate = candidate + 1
    if candidate == 101:
        candidate = 1679`,
  },
  {
    pageid: 9927,
    revision: 420321,
    expected: sequence(5).flatMap((k) =>
      sequence(200)
        .filter((n) => countFactors(n) === k)
        .slice(0, 10)
    ),
    js: `${omega}let k = 1;
let found = 0;
let n = 2;
while (k <= 5) {
  const count = factorCount(n);
  if (count === k) {
    console.log(n);
    found++;
  }
  n++;
  if (found === 10) {
    k++;
    found = 0;
    n = 2;
  }
}`,
    python: `target = 1
while target <= 5:
    left = 10
    candidate = 2
    while left > 0:
${indent(indent(multiplicity))}
        if tally == target:
            print(candidate)
            left = left - 1
        candidate = candidate + 1
    target = target + 1`,
  },
  {
    pageid: 14087,
    revision: 420776,
    expected: sequence(99).filter(powers),
    js: `for (let n = 1; n < 100; n++) {
  let power = n;
  let valid = 1;
  for (let j = 0; j < 2; j++) {
    power *= n;
    let remaining = power;
    let sum = 0;
    while (remaining > 0) {
      sum += remaining % 10;
      remaining = Math.trunc(remaining / 10);
    }
    if (sum < 2) {
      valid = 0;
    }
    let factor = 2;
    while (factor * factor <= sum) {
      if (sum % factor === 0) {
        valid = 0;
      }
      factor++;
    }
  }
  if (valid === 1) {
    console.log(n);
  }
}`,
    python: `seed = 1
while seed < 100:
    score = 0
    power = seed * seed
    left = 2
    while left > 0:
        quotient = power
${indent(indent(accumulate))}
        divisors = 0
        trial = 1
        while trial <= tally:
            residue = tally % trial
            if residue == 0:
                divisors = divisors + 1
            trial = trial + 1
        if divisors == 2:
            score = score + 1
        left = left - 1
        power = power * seed
    if score == 2:
        print(seed)
    seed = seed + 1`,
  },
  {
    pageid: 14126,
    revision: 419143,
    expected: sequence(40).map(leastMultiplier),
    js: `for (let n = 1; n < 41; n++) {
  let step = 9;
  if (n % 3 === 0) {
    step = 3;
  }
  if (n % 9 === 0) {
    step = 1;
  }
  let m = 1;
  let total = 0;
  while (total !== n) {
    total = 0;
    let remaining = m * n;
    while (remaining > 0) {
      total += remaining % 10;
      remaining = Math.trunc(remaining / 10);
    }
    if (total !== n) {
      m += step;
    }
  }
  console.log(m);
}`,
    python: `scale = 1
while scale <= 40:
${indent(stride)}
    multiplier = 1
    tally = 0
    while tally != scale:
        quotient = scale * multiplier
${indent(indent(accumulate))}
        multiplier = multiplier + stepper
    multiplier = multiplier - stepper
    print(multiplier)
    scale = scale + 1`,
  },
  {
    pageid: 14396,
    revision: 418670,
    expected: sharedFactors(),
    // Add n - 1 - phi(n) pairs for each new endpoint. Remove one fraction
    // of the current totient for each distinct prime factor.
    js: `let pairs = 0;
for (let n = 1; n < 1001; n++) {
  let remaining = n;
  let phi = n;
  let factor = 2;
  while (factor * factor <= remaining) {
    if (remaining % factor === 0) {
      phi -= Math.trunc(phi / factor);
      while (remaining % factor === 0) {
        remaining = Math.trunc(remaining / factor);
      }
    }
    factor++;
  }
  if (remaining > 1) {
    phi -= Math.trunc(phi / remaining);
  }
  if (n > 1) {
    pairs += n - 1 - phi;
  }
  if (n <= 100 || n === 1000) {
    console.log(pairs);
  }
}`,
    python: `candidate = 1
tally = 0
while candidate <= 1000:
    quotient = candidate
    coprime = candidate
    trial = 2
    square = 4
    while square <= quotient:
        residue = quotient % trial
        if residue == 0:
            share = coprime // trial
            coprime = coprime - share
        while residue == 0:
            quotient = quotient // trial
            residue = quotient % trial
        trial = trial + 1
        square = trial * trial
    if quotient > 1:
        share = coprime // quotient
        coprime = coprime - share
    if candidate > 1:
        added = candidate - coprime
        added = added - 1
        tally = tally + added
    if candidate <= 100:
        print(tally)
    if candidate == 1000:
        print(tally)
    candidate = candidate + 1`,
  },
  {
    pageid: 18190,
    revision: 419767,
    expected: missingRatios(),
    js: `let n = 1;
let found = 0;
while (found < 50) {
  let step = 9;
  if (n % 3 === 1) {
    step = 3;
  }
  if (n % 9 === 1) {
    step = 1;
  }
  let d = step;
  let seen = 0;
  while (d <= 45 && seen === 0) {
    let remaining = n * d;
    let total = 0;
    while (remaining > 0) {
      total += remaining % 10;
      remaining = Math.trunc(remaining / 10);
    }
    if (total === d) {
      seen = 1;
    }
    d += step;
  }
  if (seen === 0) {
    console.log(n);
    found++;
  }
  n++;
}`,
    python: `candidate = 1
left = 50
while left > 0:
    scale = candidate - 1
${indent(stride)}
    possible = 0
    check = stepper
    while check <= 45:
        quotient = candidate * check
${indent(indent(accumulate))}
        if tally == check:
            possible = 1
        check = check + stepper
    if possible == 0:
        print(candidate)
        left = left - 1
    candidate = candidate + 1`,
  },
  {
    pageid: 18191,
    revision: 417798,
    expected: firstHundred.map((n) => {
      const factors = divisors(n).filter(prime);
      return n === 1 ? 1 : factors[0] * factors.at(-1);
    }),
    js: `for (let n = 1; n < 101; n++) {
  let low = 1;
  let high = 1;
  let remaining = n;
  let factor = 2;
  while (remaining > 1) {
    while (remaining % factor === 0) {
      if (low === 1) {
        low = factor;
      }
      high = factor;
      remaining = Math.trunc(remaining / factor);
    }
    factor++;
  }
  console.log(low * high);
}`,
    python: `candidate = 1
while candidate <= 100:
    quotient = candidate
    least = 1
    greatest = 1
    trial = 2
    while quotient > 1:
        residue = quotient % trial
        if residue == 0:
            if least == 1:
                least = trial
            greatest = trial
            quotient = quotient // trial
            trial = trial - 1
        trial = trial + 1
    product = least * greatest
    print(product)
    candidate = candidate + 1`,
  },
];
