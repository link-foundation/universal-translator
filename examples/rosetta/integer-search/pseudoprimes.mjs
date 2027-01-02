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

// Keep the original exhaustive scan as a separate regression oracle.
export const searchByCandidate = `${trialDivision}${modularPower}function qualifies(n) {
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
}`;

// Search the positive signed 16-bit range. Products of two residues fit
// signed 32 bits. The final count check certifies this range suffices:
// anything larger would follow every entry in the sorted shortlist.
//
// Write an odd composite as n = p*m with p its least prime factor, p <= m.
// For each divisor t > 1 we require 2^(t-1) = 1 mod t (cancel 2).
// In particular, reducing the tests for n and p modulo p shows that the
// order r of 2 modulo p divides (n-1) - m*(p-1) = m-1. By Fermat it also
// divides p-1. Thus m starts at p and advances by lcm(2,r).
// Reducing the tests for n and m modulo m gives a second cheap filter:
// m divides 2^(p-1)-1 since (n-1) - p*(m-1) = p-1.
//
// Only survivors need the full test. Visit divisor pairs starting at 1*n,
// skipping 1, which always passes. Reject any smaller nontrivial factor
// than p so each qualifying composite enters the shortlist exactly once.
// Read exponents from the high bit down, independently of Python's
// low-bit modular power and its search over individual candidates.
const searchByFactor = `const best = new Array(20).fill(32768);
let found = 0;
let p = 3;
while (p * p < 32768) {
  let prime = 1;
  let factor = 3;
  while (factor * factor <= p) {
    if (p % factor === 0) {
      prime = 0;
    }
    factor += 2;
  }
  if (prime === 1) {
    let stride = 1;
    let residue = 2;
    while (residue !== 1) {
      residue = residue * 2 % p;
      stride++;
    }
    if (stride % 2 === 1) {
      stride *= 2;
    }
    let m = p;
    while (p * m < 32768) {
      let check = 1;
      for (let i = 1; i < p; i++) {
        check = check * 2 % m;
      }
      if (check === 1) {
        const n = p * m;
        let valid = 1;
        let d = 1;
        while (d * d <= n && valid === 1) {
          if (n % d === 0) {
            if (d > 1 && d < p) {
              valid = 0;
            }
            let side = 0;
            if (d === 1) {
              side = 1;
            }
            while (side < 2 && valid === 1) {
              let modulus = d;
              if (side === 1) {
                modulus = Math.trunc(n / d);
              }
              let exponent = modulus - 1;
              let mask = 16384;
              let value = 1;
              while (mask > 0) {
                value = value * value % modulus;
                if (exponent >= mask) {
                  exponent -= mask;
                  value = value * 2 % modulus;
                }
                mask = Math.trunc(mask / 2);
              }
              if (value !== 1) {
                valid = 0;
              }
              side++;
            }
          }
          d += 2;
        }
        if (valid === 1) {
          let incoming = n;
          for (let j = 0; j < 20; j++) {
            const current = best[j];
            if (incoming < current) {
              best[j] = incoming;
              incoming = current;
            }
          }
          found++;
        }
      }
      m += stride;
    }
  }
  p += 2;
}
if (found >= 20) {
  for (let k = 0; k < 20; k++) {
    console.log(best[k]);
  }
}`;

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
  js: searchByFactor,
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
