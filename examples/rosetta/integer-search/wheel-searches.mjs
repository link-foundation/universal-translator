import { indent, trialDivision } from './primes.mjs';

// The reference scans every possible divisor. The lowered search only
// tests 6k ± 1 after removing 2 and 3. All inputs are positive.
const wheel = `prime = 1
if candidate == 1:
    prime = 0
if candidate > 3:
    even = candidate % 2
    third = candidate % 3
    if even == 0:
        prime = 0
    if third == 0:
        prime = 0
    factor = 5
    step = 2
    square = 25
    if prime == 0:
        square = candidate + 1
    while square <= candidate:
        residue = candidate % factor
        factor = factor + step
        step = 6 - step
        square = factor * factor
        if residue == 0:
            prime = 0
            square = candidate + 1`;

// Keep Fibonacci order when successive reversals decrease.
export const iccanobif = {
  pageid: 18580,
  revision: 417377,
  expected: [2, 3, 5, 31, 43, 773, 7951, 64901, 52057, 393121],
  js: `${trialDivision}function reverse(n) {
  let value = 0;
  while (n > 0) {
    value = value * 10 + n % 10;
    n = Math.trunc(n / 10);
  }
  return value;
}
let previous = 1;
let current = 1;
let found = 0;
while (found < 10) {
  let next = previous + current;
  previous = current;
  current = next;
  let candidate = reverse(current);
  if (isPrime(candidate) === 1) {
    console.log(candidate);
    found++;
  }
}`,
  python: `a = 1
b = 2
count = 0
while count < 10:
    place = 1
    while place <= b:
        place = place * 10
    rest = b
    candidate = 0
    weight = 1
    while place > 1:
        place = place // 10
        digit = rest // place
        rest = rest % place
        part = digit * weight
        candidate = candidate + part
        weight = weight * 10
${indent(wheel)}
    if prime == 1:
        print(candidate)
        count = count + 1
    b = a + b
    a = b - a`,
};

// The first eleven-digit candidate exceeds the signed i32 range. End at
// ten digits and stop each search immediately on finding its first prime.
export const oneTwo = {
  pageid: 18638,
  revision: 417502,
  expected: [
    2, 11, 211, 2111, 12211, 111121, 1111211, 11221211, 111112121, 1111111121,
  ],
  js: `${trialDivision}function successor(n) {
  let place = 1;
  while (Math.trunc(n / place) % 10 === 2) {
    n -= place;
    place *= 10;
  }
  return n + place;
}
let first = 0;
for (let length = 1; length <= 10; length++) {
  first = first * 10 + 1;
  let n = first;
  while (isPrime(n) === 0) {
    n = successor(n);
  }
  console.log(n);
}`,
  python: `width = 1
while width <= 10:
    index = 0
    searching = 1
    while searching == 1:
        bits = index
        weight = 1
        candidate = 0
        pos = 0
        while pos < width:
            bit = bits % 2
            digit = bit + 1
            part = digit * weight
            candidate = candidate + part
            bits = bits // 2
            pos = pos + 1
            if pos < width:
                weight = weight * 10
${indent(wheel, 2)}
        if prime == 1:
            print(candidate)
            searching = 0
        index = index + 1
    width = width + 1`,
};

// x² mod p² never needs a full-width product. JavaScript accumulates
// base-64 digits, with (63 + 1) * 5000² below the signed i32 limit.
export const wieferich = {
  pageid: 13648,
  revision: 411994,
  expected: [1093, 3511],
  js: `${trialDivision}function square(x, modulus) {
  let digits = x;
  let part = x;
  let result = 0;
  while (digits > 0) {
    result = (result + (digits % 64) * part) % modulus;
    part = (part * 64) % modulus;
    digits = Math.trunc(digits / 64);
  }
  return result;
}
function test(p) {
  let modulus = p * p;
  let exponent = p - 1;
  let mask = 1;
  while (mask * 2 <= exponent) {
    mask *= 2;
  }
  let residue = 1;
  while (mask > 0) {
    residue = square(residue, modulus);
    if (exponent >= mask) {
      exponent -= mask;
      residue = (residue * 2) % modulus;
    }
    mask = Math.trunc(mask / 2);
  }
  return residue;
}
for (let n = 2; n < 5000; n++) {
  if (isPrime(n) === 1) {
    if (test(n) === 1) {
      console.log(n);
    }
  }
}`,
  // Python keeps two base-p digits. Squaring lo + p*hi discards p²*hi².
  python: `candidate = 2
while candidate < 5000:
${indent(wheel)}
    if prime == 1:
        power = candidate - 1
        bit = 1
        while bit <= power:
            bit = bit * 2
        low = 1
        high = 0
        while bit > 1:
            bit = bit // 2
            cross = high * low
            cross = cross * 2
            product = low * low
            digit = power // bit
            digit = digit % 2
            if digit == 1:
                cross = cross * 2
                product = product * 2
            carry = product // candidate
            high = cross + carry
            high = high % candidate
            low = product % candidate
        if high == 0:
            if low == 1:
                print(candidate)
    candidate = candidate + 1`,
};
