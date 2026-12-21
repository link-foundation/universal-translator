import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

// The shortest path for each total ends with one of the eight coins.
function fewest(total) {
  const best = [0];
  for (let amount = 1; amount <= total; amount++) {
    best.push(
      1 +
        Math.min(
          ...[1, 2, 5, 10, 20, 50, 100, 200]
            .filter((coin) => coin <= amount)
            .map((coin) => best[amount - coin])
        )
    );
  }
  return best[total];
}

// Within each decade an optimum has at most one 1, two 2s and one 5.
// Three 2s become 5+1, two 2s and a 1 become 5 and pairs of 1s or 5s
// combine. This forces the greedy representation. Independently enumerate
// those bounds, allowing any number of pennies to complete each sum.
const bounds = [
  [200, 5],
  [100, 2],
  [50, 2],
  [20, 3],
  [10, 2],
  [5, 2],
  [2, 3],
];
const combinations = bounds.reduce((count, [, radix]) => count * radix, 1);
const choose = bounds
  .map(
    ([coin, radix]) => `    copies = code % ${radix}
    code = code // ${radix}
    value = copies * ${coin}
    cents = cents + value
    used = used + copies`
  )
  .join('\n');

const coins = {
  pageid: 13787,
  revision: 420699,
  expected: [fewest(988)],
  js: `let remaining = 988;
let scale = 100;
let total = 0;
while (scale > 0) {
  if (scale < 100) {
    total += Math.trunc(remaining / (5 * scale));
    remaining = remaining % (5 * scale);
  }
  total += Math.trunc(remaining / (2 * scale));
  remaining = remaining % (2 * scale);
  total += Math.trunc(remaining / scale);
  remaining = remaining % scale;
  scale = Math.trunc(scale / 10);
}
console.log(total);`,
  python: `best = 988
choice = 0
while choice < ${combinations}:
    code = choice
    cents = 0
    used = 0
${choose}
    if cents <= 988:
        pennies = 988 - cents
        used = used + pennies
        if used < best:
            best = used
    choice = choice + 1
print(best)`,
};

// Permute in descending order and test using a sieve of small divisors.
// The 8 and 9 variants have digit sums 36 and 45, both divisible by 3.
// Including zero changes neither sum. A prime with 7 therefore settles
// the maximum, including the optional problem.
const divisors = sequence(9000).filter(prime);
function greatest(digits, prefix = 0) {
  if (!digits) {
    return divisors.every((d) => prefix % d) ? prefix : 0;
  }
  for (const digit of digits) {
    const value = greatest(
      digits.replace(digit, ''),
      prefix * 10 + Number(digit)
    );
    if (value) {
      return value;
    }
  }
  return 0;
}

// Count occurrences in decimal. The independent program sums binary
// weights. To obtain as many set bits as digits, no carry is possible.
const pandigital = {
  pageid: 13854,
  revision: 420741,
  expected: [greatest('7654321'), greatest('76543210')],
  js: `${trialDivision}let high = 7654321;
let target = 11111110;
for (let variant = 0; variant < 2; variant++) {
  let n = high;
  if (n % 2 === 0) {
    n--;
  }
  let searching = 1;
  while (searching === 1) {
    let digits = n;
    let counts = 0;
    while (digits > 0) {
      let digit = digits % 10;
      if (digit > 7) {
        counts = 0;
        digits = 0;
        digit = 0;
      }
      let weight = 1;
      while (digit > 0) {
        weight *= 10;
        digit--;
      }
      counts += weight;
      digits = Math.trunc(digits / 10);
    }
    if (counts === target) {
      if (isPrime(n) === 1) {
        console.log(n);
        searching = 0;
      }
    }
    n -= 2;
  }
  high *= 10;
  target++;
}`,
  python: `start = 7654321
target = 254
while target <= 255:
    candidate = start
    found = 0
    while found == 0:
        tail = candidate
        mask = 0
        while tail > 0:
            power = 1
            unit = tail % 10
            while unit > 0:
                power = power * 2
                unit = unit - 1
            mask = mask + power
            tail = tail // 10
        if mask == target:
${indent(composite, 3)}
            if marked == 0:
                found = 1
                print(candidate)
        candidate = candidate - 2
    target = target + 1
    start = 76543210
    start = start - 1`,
};

// Construct each repunit exactly for the oracle. In the first program
// n divides R(k) iff 10^k is 1 modulo 9n. The second concatenates blocks
// of ones modulo n. An even number or multiple of 5 cannot divide a
// repunit. For n divisible by 3 its n-1 ones have nonzero sum modulo 3.
function deceptiveNumbers() {
  const values = [];
  let repunit = 0n;
  for (let n = 2; n <= 4141; n++) {
    repunit = repunit * 10n + 1n;
    if (!prime(n) && repunit % BigInt(n) === 0n) {
      values.push(n);
    }
  }
  return values;
}

const deceptive = {
  pageid: 14140,
  revision: 419495,
  expected: deceptiveNumbers(),
  js: `${trialDivision}let found = 0;
let n = 7;
let step = 4;
while (found < 10) {
  if (n % 5 !== 0) {
    if (isPrime(n) === 0) {
      const modulus = 9 * n;
      let exponent = n - 1;
      let base = 10;
      let power = 1;
      while (exponent > 0) {
        if (exponent % 2 === 1) {
          power = power * base % modulus;
        }
        base = base * base % modulus;
        exponent = Math.trunc(exponent / 2);
      }
      if (power === 1) {
        console.log(n);
        found++;
      }
    }
  }
  n += step;
  step = 6 - step;
}`,
  python: `needed = 10
candidate = 7
while needed > 0:
    skip = candidate % 3
    last = candidate % 5
    skip = skip * last
    if skip > 0:
        unit = 1
        scale = 10
        value = 0
        exponent = candidate - 1
        while exponent > 0:
            bit = exponent % 2
            if bit == 1:
                value = value * scale
                value = value + unit
                value = value % candidate
            bit = scale + 1
            unit = unit * bit
            unit = unit % candidate
            scale = scale * scale
            scale = scale % candidate
            exponent = exponent // 2
        if value == 0:
${indent(composite, 3)}
            if marked == 1:
                print(candidate)
                needed = needed - 1
    candidate = candidate + 2`,
};

// Process one column at a time. Store four elements per word in base
// 100, keeping the fifth separate so all profiles can use signed int32.
const columns = [
  [5, 45, 23, 21, 67],
  [43, 22, 78, 46, 38],
  [9, 98, 12, 54, 53],
];
const minimumPrimes = {
  pageid: 13952,
  revision: 420725,
  expected: columns[0].map((_, i) => {
    const maximum = Math.max(...columns.map((row) => row[i]));
    return sequence(100, maximum).find(prime);
  }),
  js: `${trialDivision}let first = 21234505;
let second = 46782243;
let third = 54129809;
for (let column = 1; column <= 5; column++) {
  if (column === 5) {
    first = 67;
    second = 38;
    third = 53;
  }
  let n = first % 100;
  if (second % 100 > n) {
    n = second % 100;
  }
  if (third % 100 > n) {
    n = third % 100;
  }
  let searching = 1;
  while (searching === 1) {
    if (isPrime(n) === 1) {
      searching = 0;
    }
    if (searching === 1) {
      n++;
    }
  }
  console.log(n);
  first = Math.trunc(first / 100);
  second = Math.trunc(second / 100);
  third = Math.trunc(third / 100);
}`,
  python: `top = 5
middle = 43
bottom = 9
left = 45232167
center = 22784638
right = 98125453
scale = 1000000
columns = 5
while columns > 0:
    candidate = bottom
    if candidate < top:
        candidate = top
    if candidate < middle:
        candidate = middle
    marked = 1
    while marked == 1:
${indent(composite, 2)}
        if marked == 1:
            candidate = candidate + 1
    print(candidate)
    top = left // scale
    middle = center // scale
    bottom = right // scale
    left = left % scale
    center = center % scale
    right = right % scale
    if scale > 1:
        scale = scale // 100
    columns = columns - 1`,
};

export const modular = [coins, pandigital, deceptive, minimumPrimes];
