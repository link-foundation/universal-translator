// An independent sieve counts divisors by visiting their multiples once.
// The bound is for constructing and checking the expected rows only.
import { indent, prime, sequence, trialDivision } from './primes.mjs';

const counts = new Uint16Array(20001);
for (let d = 1; d < counts.length; d++) {
  for (let n = d; n < counts.length; n += d) {
    counts[n]++;
  }
}

function leastDivisors(increasing) {
  let previous = 0;
  return sequence(15).map((count) => {
    const next = counts.indexOf(count, increasing ? previous + 1 : 1);
    if (next === -1) {
      throw new Error('Divisor sieve exhausted');
    }
    previous = next;
    return next;
  });
}

// Product of one plus each prime exponent. The last unfactored prime
// contributes two choices, including the empty product for the divisor 1.
const divisorCount = `function divisorCount(value) {
  let rest = value;
  let total = 1;
  for (let d = 2; d * d <= rest; d++) {
    let choices = 1;
    while (rest % d === 0) {
      rest = Math.trunc(rest / d);
      choices++;
    }
    total *= choices;
  }
  if (rest > 1) {
    total *= 2;
  }
  return total;
}

`;

// Count complementary divisor pairs. A square root contributes once.
const pairs = `trial = 1
tally = 0
square = 1
while square <= value:
    residue = value % trial
    if residue == 0:
        tally = tally + 1
        if square < value:
            tally = tally + 1
    trial = trial + 1
    square = trial * trial`;

// Divisor pairs leave an odd count precisely at a square. The two
// implementations skip the non-squares when the desired count is odd.
function leastSearch(increasing) {
  return {
    expected: leastDivisors(increasing),
    js: `${divisorCount}let previous = 0;
for (let wanted = 1; wanted <= 15; wanted++) {
  let n = ${increasing ? 'previous + 1' : '1'};
  let root = 1;
  if (wanted % 2 === 1) {
    while (root * root < n) {
      root++;
    }
    n = root * root;
  }
  let tally = 0;
  while (tally !== wanted) {
    tally = divisorCount(n);
    if (tally !== wanted) {
      n++;
      if (wanted % 2 === 1) {
        root++;
        n = root * root;
      }
    }
  }
  previous = n;
  console.log(previous);
}`,
    python: `wanted = 1
value = 1
while wanted <= 15:
    odd = wanted % 2
    if odd == 1:
        step = 1
        limit = value
        value = 0
        while value < limit:
            value = value + step
            step = step + 2
${indent(pairs)}
    value = value + 1
    if tally == wanted:
        answer = value - 1
        print(answer)
        wanted = wanted + 1${increasing ? '' : '\n        value = 1'}`,
  };
}

function records() {
  const values = [];
  let record = 0;
  for (let n = 1; n < counts.length && values.length < 20; n++) {
    if (counts[n] > record) {
      record = counts[n];
      values.push(n);
    }
  }
  if (values.length !== 20) {
    throw new Error('Missing divisor records');
  }
  return values;
}

function attractive(n) {
  let factors = 0;
  for (const p of sequence(n).filter(prime)) {
    for (let power = p; n % power === 0; power *= p) {
      factors++;
    }
  }
  return prime(factors);
}

const maximum = counts.reduce(
  (best, n, index) => (n > counts[best] ? index : best),
  1
);
const smallDivisors = sequence(10).flatMap((n) => [
  n,
  counts[n] - 1,
  ...sequence(n - 1).filter((d) => n % d === 0),
]);

// The first maximizer has consecutive prime factors. With just 2 and 3,
// (a+1)(b+1) for 2^a 3^b <= 20000 is at most 42 (check b = 0..9).
// Already 2520 has 48 divisors, so the first maximizer is divisible by 30.
const properDivisors = {
  pageid: 10462,
  revision: 419104,
  expected: [...smallDivisors, maximum, counts[maximum] - 1],
  js: `${divisorCount}let winner = 1;
let best = 0;
let n = 1;
while (n <= 20000) {
  const tally = divisorCount(n);
  const proper = tally - 1;
  let step = 30;
  if (n <= 10) {
    console.log(n);
    console.log(proper);
    for (let factor = 1; factor < n; factor++) {
      if (n % factor === 0) {
        console.log(factor);
      }
    }
    step = 1;
    if (n === 10) {
      step = 20;
    }
  }
  if (proper > best) {
    winner = n;
    best = proper;
  }
  n += step;
}
console.log(winner);
console.log(best);`,
  python: `value = 1
recorded = 0
winner = 1
while value <= 20000:
${indent(pairs)}
    proper = tally - 1
    if value <= 10:
        print(value)
        print(proper)
        factor = 1
        while factor < value:
            residue = value % factor
            if residue == 0:
                print(factor)
            factor = factor + 1
    if proper > recorded:
        recorded = proper
        winner = value
    advance = 30
    if value < 10:
        advance = 1
    if value == 10:
        advance = 20
    value = value + advance
print(winner)
print(recorded)`,
};

// A record has consecutive prime factors (substituting any missing
// smaller prime gives the same count sooner). For k >= 3, 3 * 2^(k-2)
// already has 2(k-1) >= k+1 divisors before 2^k. Thus beyond 4 only
// multiples of 6 can set records.
export const divisorCounts = [
  properDivisors,
  {
    pageid: 13315,
    revision: 419120,
    expected: Array.from(counts.slice(1, 101)),
    js: `${divisorCount}for (let n = 1; n <= 100; n++) {
  const count = divisorCount(n);
  console.log(count);
}`,
    python: `value = 1
while value <= 100:
${indent(pairs)}
    print(tally)
    value = value + 1`,
  },
  {
    pageid: 12167,
    revision: 420349,
    expected: records(),
    js: `${divisorCount}let best = 0;
let remaining = 20;
let n = 1;
while (remaining > 0) {
  const tally = divisorCount(n);
  if (tally > best) {
    console.log(n);
    best = tally;
    remaining--;
  }
  let delta = 1;
  if (n >= 6) {
    delta = 6;
  }
  n += delta;
}`,
    python: `value = 1
recorded = 0
minimum = 1
while recorded < 20:
${indent(pairs)}
    if minimum <= tally:
        print(value)
        minimum = tally + 1
        recorded = recorded + 1
    advance = 1
    if 6 <= value:
        advance = 6
    value = value + advance`,
  },
  { pageid: 12307, revision: 419679, ...leastSearch(true) },
  { pageid: 12315, revision: 417613, ...leastSearch(false) },
  {
    pageid: 13316,
    revision: 414543,
    expected: sequence(2000)
      .filter((n) => n % counts[n] === 0)
      .slice(0, 100),
    js: `${divisorCount}let n = 1;
let found = 0;
while (found < 100) {
  const divisors = divisorCount(n);
  if (n % divisors === 0) {
    console.log(n);
    found++;
  }
  n++;
}`,
    python: `value = 1
pending = 100
while pending > 0:
${indent(pairs)}
    residue = value % tally
    if residue == 0:
        print(value)
        pending = pending - 1
    value = value + 1`,
  },
  {
    pageid: 12308,
    revision: 420368,
    expected: sequence(120).filter(attractive),
    js: `${trialDivision}for (let n = 1; n <= 120; n++) {
  let rest = n;
  let factors = 0;
  let d = 2;
  while (rest > 1) {
    if (rest % d === 0) {
      rest = Math.trunc(rest / d);
      factors++;
      d--;
    }
    d++;
  }
  if (isPrime(factors) === 1) {
    console.log(n);
  }
}`,
    // At most six factors since 2^7 > 120.
    python: `value = 4
while value <= 120:
    rest = value
    trial = 2
    tally = 0
    while trial <= rest:
        residue = rest % trial
        while residue == 0:
            rest = rest // trial
            tally = tally + 1
            residue = rest % trial
        trial = trial + 1
    if tally == 2:
        print(value)
    if tally == 3:
        print(value)
    if tally == 5:
        print(value)
    value = value + 1`,
  },
];

// Every number has a unique odd part. Above 10,000 no further doubling
// is possible. If that odd part also misses 3, it has at most four distinct
// prime factors (5*7*11*13*17 > 20,000), hence sigma(n)/n is bounded by
// (5/4)(7/6)(11/10)(13/12) < 2. Such numbers are necessarily deficient.
function classifications() {
  const sums = new Uint32Array(20001);
  for (let d = 1; d <= 10000; d++) {
    for (let n = 2 * d; n <= 20000; n += d) {
      sums[n] += d;
    }
  }
  const totals = [0, 0, 0];
  for (let n = 1; n <= 20000; n++) {
    totals[1 + Math.sign(sums[n] - n)]++;
  }
  return totals;
}

divisorCounts.push({
  pageid: 10466,
  revision: 419727,
  expected: classifications(),
  js: `let odd = 1;
let step = 2;
let perfect = 0;
let abundant = 0;
while (odd < 20000) {
  let remaining = odd;
  let divisor = 3;
  let sigma = 1;
  while (divisor * divisor <= remaining) {
    let series = 1;
    while (remaining % divisor === 0) {
      series = series * divisor + 1;
      remaining = Math.trunc(remaining / divisor);
    }
    sigma *= series;
    divisor += 2;
  }
  if (remaining > 1) {
    sigma *= remaining + 1;
  }
  let value = odd;
  let total = sigma;
  while (value <= 20000) {
    value *= 2;
    if (total === value) {
      perfect++;
    }
    if (total > value) {
      abundant++;
    }
    total = total * 2 + sigma;
  }
  if (odd === 9999) {
    step = 6;
  }
  odd += step;
}
console.log(20000 - perfect - abundant);
console.log(perfect);
console.log(abundant);`,
  // Descend from the greatest odd multiple of three. Use a geometric
  // quotient for each prime power, then multiply by the power-of-two sum.
  python: `base = 19995
stride = 6
equalcount = 0
excess = 0
while base > 0:
    rest = base
    factor = 3
    square = 9
    product = 1
    while square <= rest:
        power = factor
        residue = rest % factor
        while residue == 0:
            rest = rest // factor
            power = power * factor
            residue = rest % factor
        numerator = power - 1
        denominator = factor - 1
        series = numerator // denominator
        product = product * series
        factor = factor + 2
        square = factor * factor
    if rest > 1:
        rest = rest + 1
        product = product * rest
    power = 2
    square = base
    while square <= 20000:
        numerator = power - 1
        series = product * numerator
        series = series - square
        if series == square:
            equalcount = equalcount + 1
        if series > square:
            excess = excess + 1
        square = square * 2
        power = power * 2
    if base == 9999:
        stride = 2
    base = base - stride
shortfall = 20000 - equalcount
shortfall = shortfall - excess
print(shortfall)
print(equalcount)
print(excess)`,
});

// A zero ends each factorization. The sieve supplies prime powers for
// the oracle, including each repeated factor of the example 2144.
divisorCounts.push({
  pageid: 6475,
  revision: 419020,
  expected: [...sequence(100), 2144].flatMap((n) => {
    const factors = n === 1 ? [1] : [];
    for (let p = 2; p <= n; p++) {
      if (prime(p)) {
        for (let power = p; n % power === 0; power *= p) {
          factors.push(p);
        }
      }
    }
    return [...factors, 0];
  }),
  js: `for (let index = 1; index <= 101; index++) {
  let n = index;
  if (index === 101) {
    n = 2144;
  }
  if (n === 1) {
    console.log(n);
  }
  for (let factor = 2; factor * factor <= n; factor++) {
    while (n % factor === 0) {
      console.log(factor);
      n = Math.trunc(n / factor);
    }
  }
  if (n > 1) {
    console.log(n);
  }
  console.log(0);
}`,
  // Repeatedly search for the smallest divisor of the current quotient.
  python: `zero = 0
number = 1
while number <= 101:
    rest = number
    if number == 101:
        rest = 2144
    if rest == 1:
        print(rest)
    while rest > 1:
        divisor = 2
        quotient = rest // divisor
        product = divisor * quotient
        while product != rest:
            divisor = divisor + 1
            quotient = rest // divisor
            product = divisor * quotient
        print(divisor)
        rest = quotient
    print(zero)
    number = number + 1`,
});
