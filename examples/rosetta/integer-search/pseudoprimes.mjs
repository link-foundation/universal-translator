import { indent, trialDivision } from './primes.mjs';

// JavaScript reads the exponent from the most significant bit down.
const modularPower = `function powerMod(base, exponent, modulus) {
  let mask = 1;
  while (mask * 2 <= exponent) {
    mask *= 2;
  }
  let value = 1;
  while (mask > 0) {
    value = (value * value) % modulus;
    if (exponent >= mask) {
      exponent -= mask;
      value = (value * base) % modulus;
    }
    mask = Math.trunc(mask / 2);
  }
  return value;
}
`;

// The independent program squares the base while halving the exponent.
// All moduli are at most 31609, so each product fits signed 32 bits.
const squareAndMultiply = `exponent = modulus - 1
power = base
value = 1
while exponent > 0:
    odd = exponent % 2
    if odd == 1:
        value = value * power
        value = value % modulus
    power = power * power
    power = power % modulus
    exponent = exponent // 2`;

export const superPoulet = {
  pageid: 14391,
  revision: 417667,
  expected: [
    341, 1387, 2047, 2701, 3277, 4033, 4369, 4681, 5461, 7957, 8321, 10261,
    13747, 14491, 15709, 18721, 19951, 23377, 31417, 31609,
  ],
  js: `${trialDivision}${modularPower}function qualifies(n) {
  if (isPrime(n) === 1) {
    return 0;
  }
  if (powerMod(2, n - 1, n) !== 1) {
    return 0;
  }
  for (let d = 3; d < n; d += 2) {
    if (n % d === 0) {
      if (powerMod(2, d, d) !== 2) {
        return 0;
      }
    }
  }
  return 1;
}
let found = 0;
let candidate = 9;
while (found < 20) {
  if (qualifies(candidate) === 1) {
    console.log(candidate);
    found++;
  }
  candidate += 2;
}`,
  // For odd d, cancel the invertible factor 2 in 2^d = 2 (mod d).
  // If p = 3, 5 or 7 divides a solution, any other prime q would
  // have to divide 2^(p-1)-1 by the test for pq and Fermat's theorem.
  // None of 3, 15, 63 has another possible odd factor except 3,
  // already excluded. The squares of 3, 5 and 7 also fail the test.
  // Check n first and visit both members of each proper divisor pair.
  python: `base = 2
candidate = 11
step = 2
found = 0
while found < 20:
    marked = 0
    fifth = candidate % 5
    seventh = candidate % 7
    if fifth > 0:
        if seventh > 0:
            factor = 11
            square = 121
            while square <= candidate:
                low = candidate % factor
                upper = factor + 2
                high = candidate % upper
                product = low * high
                if product == 0:
                    marked = 1
                    factor = candidate
                factor = factor + 6
                square = factor * factor
    if marked == 1:
        modulus = candidate
${indent(squareAndMultiply, 2)}
        divisor = 3
        bound = 9
        if value != 1:
            bound = candidate + 1
        while bound <= candidate:
            remainder = candidate % divisor
            if remainder == 0:
                side = 0
                while side < 2:
                    modulus = divisor
                    if side == 1:
                        modulus = candidate // divisor
${indent(squareAndMultiply, 5)}
                    if value != 1:
                        side = 2
                        divisor = candidate
                    side = side + 1
            divisor = divisor + 2
            bound = divisor * divisor
        if value == 1:
            print(candidate)
            found = found + 1
    candidate = candidate + step
    step = 6 - step`,
};
