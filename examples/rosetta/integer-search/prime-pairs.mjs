// A sieve and string representations supply the expected rows. Both
// executable versions use only integer operations and bounded searches.
import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

const reversed = (n) => Number([...String(n)].reverse().join(''));
const smallPrimes = sequence(99).filter(prime);
const adjacent = sequence(503).filter(prime);
const neighbors = adjacent.slice(1).map((q, i) => [adjacent[i], q]);

const reverseDecimal = `let remaining = n;
    let reversed = 0;
    while (remaining > 0) {
      reversed = reversed * 10 + remaining % 10;
      remaining = Math.trunc(remaining / 10);
    }`;

// The input has at most three digits. Respect leading zeroes in the
// middle but never pad a one- or two-digit input on the left.
const reverseShort = `last = value % 10
    prefix = value // 10
    middle = prefix % 10
    first = value // 100
    flipped = last
    if prefix > 0:
        flipped = flipped * 10
        flipped = flipped + middle
    if first > 0:
        flipped = flipped * 10
        flipped = flipped + first`;

function consecutivePrimes({ bound, expression, print, check, rows }) {
  // Retain the previous prime as the reference advances. The independent
  // solution starts each pair with a fresh search for the next prime.
  return {
    js: `${trialDivision}let prior = 2;
for (let n = 3; n < ${bound}; n++) {
  if (isPrime(n) === 1) {
    const test = ${expression};
    let valid = 1;
    for (let d = 2; d * d <= test; d++) {
      if (test % d === 0) {
        valid = 0;
      }
    }
    if (valid === 1) {
      ${print}
    }
    prior = n;
  }
}`,
    python: `left = 2
while left < ${bound - 1}:
    right = left
    searching = 1
    while searching == 1:
        right = right + 1
        candidate = right
${indent(composite, 2)}
        searching = marked
    if right < ${bound}:
${indent(check, 2)}
${indent(composite, 2)}
        if marked == 0:
${indent(rows, 3)}
    left = right`,
  };
}

// A prime triple here has to start with a prime greater than three.
// Follow the odd candidates in Python. Reject as soon as one member is
// composite. The JS version filters multiples of three by construction.
function triples({ offset, first, limit, middle, values, print, rows }) {
  return {
    js: `${trialDivision}for (let index = 0; index < ${Math.ceil((limit - first) / 6)}; index++) {
  const n = index * 6 + ${first};
  let valid = 1;
  for (let part = 0; part < 3; part++) {
    let candidate = ${values};
    if (part === 1) {
      candidate += ${middle};
    }
    if (part === 2) {
      candidate += 6;
    }
    if (valid === 1) {
      if (isPrime(candidate) === 0) {
        valid = 0;
      }
    }
  }
  if (valid === 1) {
    ${print}
  }
}`,
    python: `start = 5
while start < ${limit - offset}:
    step = 0
    failed = 0
    alternate = start + ${middle}
    divisor = alternate % 3
    if divisor == 0:
        step = 3
        failed = 1
    while step < 3:
        candidate = start
        if step == 1:
            candidate = start + ${middle}
        if step == 2:
            candidate = start + 6
${indent(composite, 2)}
        if marked == 1:
            failed = 1
            step = 3
        step = step + 1
    if failed == 0:
${indent(rows, 2)}
    start = start + 2`,
  };
}

export const primePairs = [
  {
    pageid: 13502,
    revision: 420700,
    expected: sequence(499).filter((n) => prime(n) && prime(reversed(n))),
    js: `${trialDivision}for (let n = 2; n < 500; n++) {
  if (isPrime(n) === 1) {
    ${reverseDecimal}
    let valid = 1;
    for (let d = 2; d * d <= reversed; d++) {
      if (reversed % d === 0) {
        valid = 0;
      }
    }
    if (valid === 1) {
      console.log(n);
    }
  }
}`,
    python: `value = 2
while value < 500:
    ${reverseShort}
    if flipped > 1:
        candidate = flipped
${indent(composite, 2)}
        if marked == 0:
            candidate = value
${indent(composite, 3)}
            if marked == 0:
                print(value)
    value = value + 1`,
  },
  {
    pageid: 13570,
    revision: 420664,
    expected: sequence(999).filter((n) => prime(n) && reversed(n) === n),
    js: `${trialDivision}for (let n = 2; n < 1000; n++) {
  if (isPrime(n) === 1) {
    ${reverseDecimal}
    if (reversed === n) {
      console.log(n);
    }
  }
}`,
    python: `value = 2
while value < 1000:
    ${reverseShort}
    if flipped == value:
        candidate = value
${indent(composite, 2)}
        if marked == 0:
            print(value)
    value = value + 1`,
  },
  {
    pageid: 13586,
    revision: 420728,
    expected: neighbors
      .filter(([p, q]) => p < 500 && prime(p * q + 2))
      .map(([p]) => p),
    // 503 is the first prime above 499. Only the left member is bounded.
    ...consecutivePrimes({
      bound: 504,
      expression: 'prior * n + 2',
      print: 'console.log(prior);',
      check: 'candidate = left * right\ncandidate = candidate + 2',
      rows: 'print(left)',
    }),
  },
  {
    pageid: 13587,
    revision: 420667,
    expected: sequence(5499)
      .filter((p) => prime(p) && prime(p + 2) && prime(p + 6))
      .flatMap((p) => [p, p + 2, p + 6]),
    ...triples({
      offset: 0,
      first: 5,
      limit: 5500,
      middle: 2,
      values: 'n',
      print:
        'console.log(n);\n    console.log(n + 2);\n    console.log(n + 6);',
      rows: 'second = start + 2\nthird = start + 6\nprint(start)\nprint(second)\nprint(third)',
    }),
  },
  {
    pageid: 13591,
    revision: 420777,
    expected: sequence(1000, 0).filter((n) =>
      String(n).includes([...String(n)].reduce((acc, d) => acc + Number(d), 0))
    ),
    js: `for (let n = 0; n < 1000; n++) {
  let total = 0;
  let rest = n;
  while (rest > 0) {
    total += rest % 10;
    rest = Math.trunc(rest / 10);
  }
  let scale = 10;
  if (total > 9) {
    scale = 100;
  }
  let current = n;
  let match = 0;
  if (n === 0) {
    match = 1;
  }
  while (current > 0) {
    if (current % scale === total) {
      match = 1;
    }
    current = Math.trunc(current / 10);
  }
  if (match === 1) {
    console.log(n);
  }
}`,
    python: `value = 0
while value < 1000:
    prefix = value // 10
    last = value % 10
    middle = prefix % 10
    first = prefix // 10
    total = first + middle
    total = total + last
    found = 0
    if total < 10:
        if first == total:
            found = 1
        if middle == total:
            found = 1
        if last == total:
            found = 1
    if total > 9:
        suffix = value % 100
        if prefix == total:
            found = 1
        if suffix == total:
            found = 1
    if found == 1:
        print(value)
    value = value + 1`,
  },
  {
    pageid: 13622,
    revision: 420780,
    expected: sequence(5999).filter(
      (n) => prime(n - 1) && prime(n + 3) && prime(n + 5)
    ),
    ...triples({
      offset: 1,
      first: 8,
      limit: 6000,
      middle: 4,
      values: 'n - 1',
      print: 'console.log(n);',
      rows: 'value = start + 1\nprint(value)',
    }),
  },
  {
    pageid: 13693,
    revision: 420732,
    expected: sequence(499).filter((n) => /^[a-f]+$/u.test(n.toString(16))),
    js: `for (let n = 1; n < 500; n++) {
  let rest = n;
  let valid = 1;
  while (rest > 0) {
    if (rest % 16 < 10) {
      valid = 0;
    }
    rest = Math.trunc(rest / 16);
  }
  if (valid === 1) {
    console.log(n);
  }
}`,
    // Any three-digit hexadecimal number below 500 starts with 1.
    python: `prefix = 0
while prefix < 16:
    last = 10
    while last < 16:
        value = prefix * 16
        value = value + last
        print(value)
        last = last + 1
    if prefix == 0:
        prefix = 9
    prefix = prefix + 1`,
  },
  {
    pageid: 13751,
    revision: 420646,
    // Retain every ordered partition, including different splits of the
    // same prime. Print both input primes followed by their concatenation.
    expected: smallPrimes.flatMap((p) =>
      smallPrimes.flatMap((q) => {
        const joined = Number(String(p) + q);
        return prime(joined) ? [p, q, joined] : [];
      })
    ),
    js: `${trialDivision}for (let a = 2; a < 100; a++) {
  if (isPrime(a) === 1) {
    for (let index = 0; index < 49; index++) {
      const b = 2 * index + 3;
      let scale = 10;
      if (b > 9) {
        scale = 100;
      }
      const joined = a * scale + b;
      let valid = 1;
      for (let part = 0; part < 2; part++) {
        let test = b;
        if (part === 1) {
          test = joined;
        }
        let d = 3;
        while (d * d <= test) {
          if (test % d === 0) {
            valid = 0;
            d = test;
          }
          d += 2;
        }
      }
      if (valid === 1) {
        console.log(a);
        console.log(b);
        console.log(joined);
      }
    }
  }
}`,
    python: `prefix = 2
while prefix < 100:
    candidate = prefix
${indent(composite)}
    if marked == 0:
        suffix = 3
        while suffix < 100:
            candidate = suffix
${indent(composite, 3)}
            if marked == 0:
                candidate = prefix * 10
                if suffix > 9:
                    candidate = candidate * 10
                candidate = candidate + suffix
${indent(composite, 4)}
                if marked == 0:
                    print(prefix)
                    print(suffix)
                    print(candidate)
            suffix = suffix + 2
    prefix = prefix + 1`,
  },
  {
    pageid: 13780,
    revision: 420769,
    expected: neighbors
      .filter(([p, q]) => q < 100 && prime(p + q - 1))
      .flatMap(([p, q]) => [p, q, p + q - 1]),
    ...consecutivePrimes({
      bound: 100,
      expression: 'prior + n - 1',
      print:
        'console.log(prior);\n      console.log(n);\n      console.log(test);',
      check: 'candidate = left + right\ncandidate = candidate - 1',
      rows: 'print(left)\nprint(right)\nprint(candidate)',
    }),
  },
  {
    pageid: 13782,
    revision: 420638,
    expected: sequence(500).filter((n) => /[a-f]/u.test(n.toString(16))),
    js: `for (let n = 1; n < 501; n++) {
  let rest = n;
  let letters = 0;
  while (rest > 0) {
    if (rest % 16 > 9) {
      letters++;
    }
    rest = Math.trunc(rest / 16);
  }
  if (letters > 0) {
    console.log(n);
  }
}`,
    // At most the low two nibbles can contain an A through F.
    python: `value = 1
while value <= 500:
    low = value % 16
    prefix = value // 16
    high = prefix % 16
    largest = low
    if high > low:
        largest = high
    if largest > 9:
        print(value)
    value = value + 1`,
  },
];
