import { pack } from './packed.mjs';

// Divide x³ - 12x² - 42 by x - r for r = 3, 2, 1, 0, -1.
// Every coefficient is stored with bias 50.
const coefficients = [1, -12, 0, -42];
export const synthetic = {
  pageid: 10663,
  revision: 420872,
  expected: [
    1, -9, -27, -123, 1, -10, -20, -82, 1, -11, -11, -53, 1, -12, 0, -42, 1,
    -13, 13, -55,
  ],
  js: `let root = 3;
while (root > 0 - 2) {
  let input = ${pack(
    coefficients.map((n) => n + 50),
    100
  )};
  let carry = 0;
  for (let degree = 3; degree >= 0; degree--) {
    const coefficient = input % 100 - 50;
    carry = coefficient + root * carry;
    console.log(carry);
    input = Math.trunc(input / 100);
  }
  root--;
}`,
  // Compute each quotient coefficient and the remainder separately
  // as a sum of the leading coefficients times powers of the root.
  python: `root = 3
limit = 0 - 2
while root > limit:
    scale = 1000000
    while scale > 0:
        input = ${pack(coefficients.map((n) => n + 50).reverse(), 100)}
        prefix = input // scale
        value = 0
        power = 1
        while prefix > 0:
            coefficient = prefix % 100
            coefficient = coefficient - 50
            term = coefficient * power
            value = value + term
            power = power * root
            prefix = prefix // 100
        print(value)
        scale = scale // 100
    root = root - 1`,
};
