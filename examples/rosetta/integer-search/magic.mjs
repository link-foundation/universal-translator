// Compare without forming a cube on the 32-bit targets. For a positive
// integer n, n(n²+1) > 2T iff n² >= floor(2T/n). Each threshold search
// starts from the last failing order for the preceding power of ten.
import { sequence } from './primes.mjs';

const constant = (n) => (n * n * n + n) / 2;

function threshold(power) {
  const limit = 10n ** BigInt(power);
  // Start near the cube root and check both boundaries exactly.
  const magic = (n) => (n ** 3n + n) / 2n;
  let order = BigInt(Math.floor(Math.cbrt(2 * Number(limit))));
  while (magic(order) <= limit) {
    order++;
  }
  while (magic(order - 1n) > limit) {
    order--;
  }
  return Number(order);
}

export const magicConstants = {
  pageid: 13974,
  revision: 419880,
  expected: [
    ...sequence(20, 3).map(constant),
    constant(1003),
    ...sequence(20).map(threshold),
  ],
  // Stream digits through two long divisions by the candidate order.
  // Compare n² to the first quotient via the second quotient and remainder.
  js: `let size = 3;
while (size <= 1003) {
  console.log(Math.trunc(size * (size * size + 1) / 2));
  size++;
  if (size === 23) {
    size = 1003;
  }
}
let lower = 2;
for (let exponent = 1; exponent <= 20; exponent++) {
  let upper = 6000000;
  while (lower + 1 < upper) {
    const n = Math.trunc((lower + upper) / 2);
    let first = 2;
    let second = 0;
    let quotient = 0;
    for (let i = 0; i < exponent; i++) {
      first *= 10;
      second = second * 10 + Math.trunc(first / n);
      first = first % n;
      quotient = quotient * 10 + Math.trunc(second / n);
      second = second % n;
    }
    let passed = 0;
    if (quotient < n) {
      passed = 1;
    }
    if (quotient === n && second === 0) {
      passed = 1;
    }
    if (passed === 1) {
      upper = n;
    }
    if (passed === 0) {
      lower = n;
    }
  }
  console.log(upper);
}`,
  // Build the largest failing order by trying descending powers of two.
  // Compare the square and the first quotient in base one million.
  python: `n = 3
while n <= 22:
    value = n * n
    value = value + 1
    value = value * n
    value = value // 2
    print(value)
    n = n + 1
n = 1003
value = n * n
value = value + 1
value = value * n
value = value // 2
print(value)
power = 1
limit = 2
while power <= 20:
    step = 4194304
    while step > 0:
        n = limit + step
        high = 0
        low = 0
        rest = 2
        k = 0
        while k < power:
            rest = rest * 10
            digit = rest // n
            rest = rest % n
            low = low * 10
            low = low + digit
            high = high * 10
            digit = low // 1000000
            high = high + digit
            low = low % 1000000
            k = k + 1
        a = n // 1000
        b = n % 1000
        carry = a * b
        carry = carry * 2
        small = b * b
        digit = small // 1000
        carry = carry + digit
        small = small % 1000
        digit = carry % 1000
        digit = digit * 1000
        small = small + digit
        big = a * a
        digit = carry // 1000
        big = big + digit
        if big < high:
            limit = n
        if big == high:
            if small < low:
                limit = n
        step = step // 2
    value = limit + 1
    print(value)
    power = power + 1`,
};
