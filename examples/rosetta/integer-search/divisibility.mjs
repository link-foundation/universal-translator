// Check the answers independently of the two integer implementations.
// The oracles use strings, a sieve and sets of divisors.
import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

const digits = (n, base = 10) => [...n.toString(base)].map(Number);
const sum = (n, base) => digits(n, base).reduce((a, b) => a + b);
const reverse = (n) => Number(digits(n).reverse().join(''));
const divisors = (n) => sequence(n).filter((d) => n % d === 0);
const pairs = [
  [21, 15],
  [17, 23],
  [36, 12],
  [18, 29],
  [60, 15],
];
const underThousand = sequence(999);
const additive = sequence(499).filter((n) => prime(n) && prime(sum(n)));

const reversePython = (input, output) => `pending = ${input}
${output} = 0
while pending > 0:
    digit = pending % 10
    ${output} = ${output} * 10
    ${output} = ${output} + digit
    pending = pending // 10`;

// Every larger seven-digit candidate starts with 98. Check every
// number from the largest possible permutation down to the first match.
function largestLynchBell() {
  for (let n = 9876543; n >= 9800000; n--) {
    const parts = digits(n);
    if (new Set(parts).size === 7 && parts.every((d) => d && n % d === 0)) {
      return n;
    }
  }
  throw new Error('No Lynch-Bell number starting with 98');
}

export const divisibility = [
  {
    pageid: 11740,
    revision: 417418,
    expected: [largestLynchBell()],
    js: `let n = Math.trunc(9876543 / 72) * 72;
let found = 0;
while (n >= 9800000 && found === 0) {
  let matches = 0;
  for (let digit = 1; digit <= 9; digit++) {
    if (n % digit === 0) {
      let rest = n;
      let seen = 0;
      while (rest > 0) {
        if (rest % 10 === digit) {
          seen = 1;
        }
        rest = Math.trunc(rest / 10);
      }
      matches += seen;
    }
  }
  if (matches === 7) {
    console.log(n);
    found = 1;
  }
  n -= 72;
}`,
    python: `value = 9876543 // 504
value = value * 504
while 9800000 <= value:
    rest = value
    valid = 1
    while rest > 0:
        digit = rest % 10
        rest = rest // 10
        if digit == 0:
            valid = 0
        if digit > 0:
            residue = value % digit
            if residue != 0:
                valid = 0
        prefix = rest
        while prefix > 0:
            other = prefix % 10
            if other == digit:
                valid = 0
            prefix = prefix // 10
    if valid == 1:
        print(value)
        value = 504
    value = value - 504`,
  },
  {
    pageid: 13428,
    revision: 420772,
    expected: sequence(399, 101).filter((n) => {
      const [a, b, c] = digits(n);
      return prime(a + b) && prime(b + c);
    }),
    js: `for (let n = 101; n < 500; n++) {
  const high = Math.trunc(n / 100);
  const mid = Math.trunc(n / 10) % 10;
  const low = n % 10;
  let valid = 1;
  for (let side = 0; side < 2; side++) {
    let candidate = high + mid;
    if (side === 1) {
      candidate = mid + low;
    }
    if (candidate < 2) {
      valid = 0;
    }
    for (let factor = 2; factor * factor <= candidate; factor++) {
      if (candidate % factor === 0) {
        valid = 0;
      }
    }
  }
  if (valid === 1) {
    console.log(n);
  }
}`,
    // Enumerate the leading pair once per decade.
    python: `prefix = 10
while prefix < 50:
    hundreds = prefix // 10
    tens = prefix % 10
    candidate = hundreds + tens
    if candidate > 1:
${indent(composite, 2)}
        if marked == 0:
            units = 0
            while units < 10:
                candidate = tens + units
                if candidate > 1:
${indent(composite, 5)}
                    if marked == 0:
                        value = prefix * 10
                        value = value + units
                        print(value)
                units = units + 1
    prefix = prefix + 1`,
  },
  {
    pageid: 13504,
    revision: 420312,
    expected: [...additive, additive.length],
    js: `${trialDivision}let count = 0;
for (let n = 2; n < 500; n++) {
  if (isPrime(n) === 1) {
    let rest = n;
    let total = 0;
    while (rest > 0) {
      total += rest % 10;
      rest = Math.trunc(rest / 10);
    }
    let valid = 1;
    if (total < 2) {
      valid = 0;
    }
    for (let divisor = 2; divisor * divisor <= total; divisor++) {
      if (total % divisor === 0) {
        valid = 0;
      }
    }
    if (valid === 1) {
      console.log(n);
      count++;
    }
  }
}
console.log(count);`,
    python: `value = 2
found = 0
while value < 500:
    hundreds = value // 100
    prefix = value // 10
    tens = prefix % 10
    units = value % 10
    candidate = hundreds + tens
    candidate = candidate + units
    if candidate > 1:
${indent(composite, 2)}
        if marked == 0:
            candidate = value
${indent(composite, 3)}
            if marked == 0:
                print(value)
                found = found + 1
    value = value + 1
print(found)`,
  },
  {
    pageid: 13526,
    revision: 420768,
    expected: sequence(199).filter((n) =>
      divisors(n).every((d) => reverse(n) % reverse(d) === 0)
    ),
    js: `function reversed(value) {
  let total = 0;
  let rest = value;
  while (rest > 0) {
    total = total * 10 + rest % 10;
    rest = Math.trunc(rest / 10);
  }
  return total;
}

for (let n = 1; n < 200; n++) {
  let valid = 1;
  let target = 0;
  for (let d = n; d > 0; d--) {
    if (n % d === 0) {
      const flipped = reversed(d);
      if (d === n) {
        target = flipped;
      }
      if (target % flipped !== 0) {
        valid = 0;
      }
    }
  }
  if (valid === 1) {
    console.log(n);
  }
}`,
    python: `value = 1
while value < 200:
${indent(reversePython('value', 'goal'))}
    divisor = 2
    valid = 1
    while divisor < value:
        test = value % divisor
        if test == 0:
${indent(reversePython('divisor', 'flipped'), 3)}
            test = goal % flipped
            if test != 0:
                valid = 0
                divisor = value
        divisor = divisor + 1
    if valid == 1:
        print(value)
    value = value + 1`,
  },
  {
    pageid: 13533,
    revision: 420753,
    expected: underThousand.filter(
      (n) => prime(n) && digits(n).sort().join('') === String(n)
    ),
    js: `${trialDivision}for (let n = 2; n < 1000; n++) {
  if (isPrime(n) === 1) {
    let rest = n;
    let prior = 9;
    let valid = 1;
    while (rest > 0) {
      const digit = rest % 10;
      if (digit > prior) {
        valid = 0;
      }
      prior = digit;
      rest = Math.trunc(rest / 10);
    }
    if (valid === 1) {
      console.log(n);
    }
  }
}`,
    python: `hundreds = 0
while hundreds < 10:
    tens = hundreds
    while tens < 10:
        prefix = hundreds * 10
        prefix = prefix + tens
        prefix = prefix * 10
        units = tens
        while units < 10:
            candidate = prefix + units
            if candidate > 1:
${indent(composite, 4)}
                if marked == 0:
                    print(candidate)
            units = units + 1
        tens = tens + 1
    hundreds = hundreds + 1`,
  },
  {
    pageid: 13548,
    revision: 420739,
    expected: underThousand.filter(
      (n) =>
        n % 2 === 1 &&
        divisors(n).length === 4 &&
        divisors(n).filter(prime).length === 2
    ),
    // Use the smallest factor. Its cofactor must be prime and different.
    js: `${trialDivision}for (let n = 15; n < 1000; n += 2) {
  let divisor = 3;
  while (n % divisor !== 0) {
    divisor += 2;
  }
  const other = Math.trunc(n / divisor);
  if (other !== divisor) {
    if (isPrime(other) === 1) {
      console.log(n);
    }
  }
}`,
    python: `value = 15
while value < 1000:
    rest = value
    divisor = 3
    count = 0
    square = 9
    while square <= rest:
        residue = rest % divisor
        if residue == 0:
            rest = rest // divisor
            count = count + 1
            residue = rest % divisor
            if residue == 0:
                count = 3
                rest = 1
        divisor = divisor + 2
        square = divisor * divisor
    if count == 1:
        print(value)
    value = value + 2`,
  },
  {
    pageid: 13567,
    revision: 420734,
    expected: sequence(199).filter((n) => prime(sum(n, 2)) && prime(sum(n, 3))),
    js: `${trialDivision}for (let n = 1; n < 200; n++) {
  let matches = 0;
  for (let radix = 2; radix <= 3; radix++) {
    let total = 0;
    let rest = n;
    while (rest > 0) {
      total += rest % radix;
      rest = Math.trunc(rest / radix);
    }
    matches += isPrime(total);
  }
  if (matches === 2) {
    console.log(n);
  }
}`,
    // The sum of the digits in base b is n - (b-1) * sum(floor(n/b^i))
    // for i > 0. Both sums are at most ten for this range.
    python: `value = 1
while value < 200:
    matches = 0
    radix = 3
    while radix > 1:
        tally = value
        stepper = radix - 1
        rest = value
        while rest > 0:
            rest = rest // radix
            contribution = rest * stepper
            tally = tally - contribution
        if tally == 2:
            matches = matches + 1
        if tally == 3:
            matches = matches + 1
        if tally == 5:
            matches = matches + 1
        if tally == 7:
            matches = matches + 1
        radix = radix - 1
    if matches == 2:
        print(value)
    value = value + 1`,
  },
  {
    pageid: 13572,
    revision: 419594,
    expected: underThousand.filter((n) => {
      const parts = digits(n);
      return (
        parts.every((d) => n % d === 0) &&
        n % parts.reduce((a, b) => a * b) !== 0
      );
    }),
    js: `for (let n = 10; n < 1000; n++) {
  let rest = n;
  let product = 1;
  let valid = 1;
  while (rest > 0) {
    const digit = rest % 10;
    if (digit === 0) {
      valid = 0;
    }
    if (digit > 0) {
      if (n % digit !== 0) {
        valid = 0;
      }
      product *= digit;
    }
    rest = Math.trunc(rest / 10);
  }
  if (valid === 1 && n % product !== 0) {
    console.log(n);
  }
}`,
    // An absent hundreds place acts as the neutral divisor.
    python: `value = 11
while value < 1000:
    hundreds = value // 100
    if hundreds == 0:
        hundreds = 1
    prefix = value // 10
    tens = prefix % 10
    units = value % 10
    product = hundreds * tens
    product = product * units
    if product > 0:
        residue = value % product
        if residue != 0:
            test = value % hundreds
            piece = value % tens
            test = test + piece
            piece = value % units
            test = test + piece
            if test == 0:
                print(value)
    value = value + 1`,
  },
  {
    pageid: 13596,
    revision: 420650,
    // Print 1 for coprime and 0 otherwise, in the specified order.
    expected: pairs.map(([a, b]) =>
      Number(divisors(a).filter((d) => b % d === 0).length === 1)
    ),
    js: `for (let row = 0; row < 5; row++) {
  let a = 0;
  let b = 0;
${pairs
  .map(
    ([x, y], i) => `  if (row === ${i}) {
    a = ${x};
    b = ${y};
  }`
  )
  .join('\n')}
  while (b > 0) {
    const rest = a % b;
    a = b;
    b = rest;
  }
  let answer = 0;
  if (a === 1) {
    answer = 1;
  }
  console.log(answer);
}`,
    python: `index = 1
while index <= 5:
${pairs
  .map(
    ([x, y], i) => `    if index == ${i + 1}:
        first = ${x}
        second = ${y}`
  )
  .join('\n')}
    valid = 1
    divisor = 2
    while divisor <= first:
        residue = first % divisor
        test = second % divisor
        total = residue + test
        if total == 0:
            valid = 0
        divisor = divisor + 1
    print(valid)
    index = index + 1`,
  },
  {
    pageid: 13656,
    revision: 419692,
    expected: sequence(100).map((n) => divisors(n).at(-2) ?? 1),
    js: `for (let n = 1; n <= 100; n++) {
  let factor = 1;
  if (n > 1) {
    factor = 2;
  }
  while (n % factor !== 0) {
    factor++;
  }
  console.log(Math.trunc(n / factor));
}`,
    python: `value = 1
while value < 101:
    divisor = 1
    answer = 1
    while divisor < value:
        residue = value % divisor
        if residue == 0:
            answer = divisor
        divisor = divisor + 1
    print(answer)
    value = value + 1`,
  },
  {
    pageid: 13718,
    revision: 420666,
    expected: underThousand.filter((n) => String(n).split('1').length === 3),
    js: `for (let n = 1; n < 1000; n++) {
  let rest = n;
  let count = 0;
  while (rest > 0) {
    if (rest % 10 === 1) {
      count++;
    }
    rest = Math.trunc(rest / 10);
  }
  if (count === 2) {
    console.log(n);
  }
}`,
    // Enumerate the free leading digit. Within 100..199 the free
    // digit is the tens or units place, excluding 111 in both cases.
    python: `hundreds = 0
while hundreds < 10:
    if hundreds != 1:
        result = hundreds * 100
        result = result + 11
        print(result)
    if hundreds == 1:
        tens = 0
        while tens < 10:
            if tens != 1:
                result = tens * 10
                result = result + 101
                print(result)
            if tens == 1:
                units = 0
                while units < 10:
                    if units != 1:
                        result = units + 110
                        print(result)
                    units = units + 1
            tens = tens + 1
    hundreds = hundreds + 1`,
  },
];
