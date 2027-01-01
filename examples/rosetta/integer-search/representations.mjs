// Check decimal, hexadecimal and mixed-radix searches against string oracles.
import {
  composite,
  indent,
  prime,
  sequence,
  trialDivision,
} from './primes.mjs';

function beginsWith(n) {
  let root = 1;
  while (!String(root * root).startsWith(String(n))) {
    root++;
  }
  return root * root;
}

function palindrome(n, radix) {
  const text = n.toString(radix);
  return text === [...text].reverse().join('');
}

function munchausen(n) {
  return [...String(n)].reduce((s, d) => s + Number(d) ** Number(d), 0) === n;
}

export const representations = [
  {
    pageid: 12515,
    revision: 420738,
    expected: [1234567, 1235567],
    js: `const amount = 1_234_567;
console.log(amount);
console.log(amount + 1_000);`,
    python: `amount = 1_234_567
print(amount)
total = amount + 1_000
print(total)`,
  },
  {
    pageid: 11427,
    revision: 419088,
    expected: sequence(5000).filter(munchausen),
    js: `for (let n = 1; n <= 5000; n++) {
  let total = 0;
  let rest = n;
  while (rest > 0 && total <= n) {
    const digit = rest % 10;
    let power = 1;
    for (let k = 0; k < digit; k++) {
      power *= digit;
    }
    total += power;
    rest = Math.trunc(rest / 10);
  }
  if (total === n) {
    console.log(n);
  }
}`,
    // Any digit above five makes the sum exceed 5000 by itself.
    python: `value = 1
while value <= 5000:
    rest = value
    total = 0
    while rest > 0:
        digit = rest % 10
        rest = rest // 10
        if digit > 5:
            total = 5001
            rest = 0
        if digit <= 5:
            power = 1
            left = digit
            while left > 0:
                power = power * digit
                left = left - 1
            total = total + power
    if total == value:
        print(value)
    value = value + 1`,
  },
  {
    pageid: 13499,
    revision: 420764,
    expected: sequence(49).map(beginsWith),
    js: `for (let n = 1; n < 50; n++) {
  let root = 0;
  let prefix = 0;
  while (prefix !== n) {
    root++;
    prefix = root * root;
    while (prefix > n) {
      prefix = Math.trunc(prefix / 10);
    }
  }
  console.log(root * root);
}`,
    python: `prefix = 1
while prefix < 50:
    lower = prefix
    upper = prefix + 1
    root = 1
    square = 1
    while square < lower:
        root = root + 1
        square = root * root
        if upper <= square:
            lower = lower * 10
            upper = upper * 10
    print(square)
    prefix = prefix + 1`,
  },
  {
    pageid: 13689,
    revision: 416160,
    expected: sequence(499).filter((n) => prime(n) && palindrome(n, 16)),
    js: `${trialDivision}for (let n = 2; n < 500; n++) {
  if (isPrime(n) === 1) {
    let rest = n;
    let flipped = 0;
    while (rest > 0) {
      flipped = flipped * 16 + rest % 16;
      rest = Math.trunc(rest / 16);
    }
    if (flipped === n) {
      console.log(n);
    }
  }
}`,
    // At most three hex digits, so equality of the endpoints suffices.
    python: `candidate = 2
while candidate < 500:
    first = candidate
    while 16 <= first:
        first = first // 16
    last = candidate % 16
    if last == first:
${indent(composite, 2)}
        if marked == 0:
            print(candidate)
    candidate = candidate + 1`,
  },
  {
    pageid: 13695,
    revision: 420731,
    expected: sequence(25000, 0).filter((n) =>
      [2, 4, 16].every((base) => palindrome(n, base))
    ),
    // Beyond one hex digit, generate only candidates with equal endpoints.
    js: `let n = 0;
while (n < 25000) {
  let base = 16;
  let valid = 1;
  while (base >= 2 && valid === 1) {
    let rest = n;
    let flipped = 0;
    while (rest > 0) {
      flipped = flipped * base + rest % base;
      rest = Math.trunc(rest / base);
    }
    if (flipped !== n) {
      valid = 0;
    }
    base = Math.trunc(base / 4);
    if (base === 1) {
      base = 2;
    }
  }
  if (valid === 1) {
    console.log(n);
  }
  n++;
  if (n >= 16) {
    let prefix = Math.trunc(n / 16);
    if (n % 16 !== 0) {
      prefix++;
    }
    let first = prefix;
    while (first >= 16) {
      first = Math.trunc(first / 16);
    }
    n = prefix * 16 + first;
  }
}`,
    // Mirror one or two leading hex digits, with or without a center.
    python: `width = 1
while width <= 4:
    left = 1
    limit = 16
    if width == 1:
        left = 0
    if width > 2:
        left = 16
        limit = 256
    while left < limit:
        value = left
        extra = left
        odd = width % 2
        if odd == 1:
            extra = extra // 16
        while extra > 0:
            tail = extra % 16
            value = value * 16
            value = value + tail
            extra = extra // 16
        if value < 25000:
            base = 2
            while base <= 4:
                rest = value
                reverse = 0
                while rest > 0:
                    digit = rest % base
                    reverse = reverse * base
                    reverse = reverse + digit
                    rest = rest // base
                if reverse != value:
                    base = 8
                base = base * 2
            if base == 8:
                print(value)
        left = left + 1
    width = width + 1`,
  },
];
