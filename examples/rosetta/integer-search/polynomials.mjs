import { pack } from './packed.mjs';
import { sequence } from './primes.mjs';

const coefficients = [-19, 7, -4, 6].map((n) => n + 20);
export const horner = {
  pageid: 4363,
  revision: 419608,
  expected: [128],
  js: `function evaluate(coeffs, x) {
  let total = 0;
  let place = 1;
  while (place * 32 <= coeffs) {
    place *= 32;
  }
  while (place > 0) {
    const digit = Math.trunc(coeffs / place) % 32;
    total = total * x + (digit - 20);
    place = Math.trunc(place / 32);
  }
  return total;
}
console.log(evaluate(${pack(coefficients, 32)}, 3));`,
  // Pop the highest coefficient first in a different radix.
  python: `digits = ${pack([...coefficients].reverse(), 40)}
value = 0
while digits > 0:
    digit = digits % 40
    coefficient = digit - 20
    value = value * 3
    value = value + coefficient
    digits = digits // 40
print(value)`,
};

const numerator = [-42, 0, -12, 1];
export const longDivision = {
  pageid: 2259,
  revision: 418318,
  expected: [1, -9, -27, -123],
  // Shift the monic divisor x-3 and subtract its multiple at each
  // position, using a bias of 128 in the four-byte working vector.
  js: `let dividend = ${
    pack(
      numerator.map((n) => n + 128),
      256
    ) -
    128 * 256 ** 3
  };
let place = 16777216;
let bias = 0;
while (place > 1) {
  const lead = Math.trunc(dividend / place) - bias;
  const next = Math.trunc(place / 256);
  const multiple = lead * (place - 3 * next);
  dividend -= multiple;
  dividend -= bias * place;
  console.log(lead);
  place = next;
  bias = 128;
}
console.log(dividend - 128);`,
  // Synthetic division by x-3 gives the same quotient and remainder.
  python: `digits = ${pack(
    [...numerator].reverse().map((n) => n + 50),
    100
  )}
carry = 0
while digits > 0:
    digit = digits % 100
    term = digit - 50
    result = carry + term
    print(result)
    carry = result * 3
    digits = digits // 100`,
};

const squares = sequence(6, 0).map((x) => x * x);
export const differences = {
  pageid: 789,
  revision: 415837,
  expected: [...squares, 1, 3, 5, 7, 9, 2, 2, 2, 2, 0, 0, 0],
  js: `let list = ${pack(squares, 32)};
for (let order = 0; order <= 3; order++) {
  let rest = list;
  let next = 0;
  let place = 1;
  for (let i = 0; i < 6 - order; i++) {
    const value = rest % 32;
    console.log(value);
    rest = Math.trunc(rest / 32);
    if (i + order < 5) {
      next += (rest % 32 - value) * place;
      place *= 32;
    }
  }
  list = next;
}`,
  // Apply the binomial formula directly, with alternating signs.
  python: `order = 0
while order <= 3:
    start = ${pack(squares, 32)}
    length = 6 - order
    while length > 0:
        terms = start
        index = 0
        coefficient = 1
        total = 0
        while index <= order:
            value = terms % 32
            term = value * coefficient
            total = term - total
            terms = terms // 32
            remaining = order - index
            coefficient = coefficient * remaining
            index = index + 1
            coefficient = coefficient // index
        print(total)
        start = start // 32
        length = length - 1
    order = order + 1`,
};
