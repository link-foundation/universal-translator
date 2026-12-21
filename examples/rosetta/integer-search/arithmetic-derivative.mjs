import { sequence } from './primes.mjs';

// Tabulate derivatives by the product rule using already computed
// entries, retaining the first proper factorization of each number.
function derivatives() {
  const table = [0, 0];
  for (let n = 2; n <= 100; n++) {
    table[n] = 1;
    for (let i = 2; i * i <= n; i++) {
      if (n % i === 0) {
        table[n] = i * table[n / i] + (n / i) * table[i];
        break;
      }
    }
  }
  return sequence(200, -99).map((n) => Math.sign(n) * table[Math.abs(n)] || 0);
}
export const arithmeticDerivative = {
  pageid: 14318,
  revision: 419280,
  expected: derivatives(),
  // Each occurrence of p in n contributes n / p to the derivative.
  js: `for (let n = 0 - 99; n <= 100; n++) {
  let magnitude = n;
  if (n < 0) {
    magnitude = 0 - n;
  }
  let rest = magnitude;
  let result = 0;
  for (let p = 2; p * p <= rest; p++) {
    while (rest % p === 0) {
      result += Math.trunc(magnitude / p);
      rest = Math.trunc(rest / p);
    }
  }
  if (rest > 1) {
    result += Math.trunc(magnitude / rest);
  }
  if (n < 0) {
    result = 0 - result;
  }
  console.log(result);
}`,
  // Build the product one prime at a time, carrying its derivative.
  python: `n = 0 - 99
while n <= 100:
    remaining = n
    if n < 0:
        remaining = 0 - n
    product = 1
    derivative = 0
    factor = 2
    while remaining > 1:
        residue = remaining % factor
        if residue == 0:
            term = derivative * factor
            derivative = term + product
            product = product * factor
            remaining = remaining // factor
        if residue > 0:
            factor = factor + 1
    if n < 0:
        derivative = 0 - derivative
    print(derivative)
    n = n + 1`,
};
