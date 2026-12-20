import { elementwise } from './matrix-operations.mjs';
import { sequence } from './primes.mjs';

// Build the oracle by adding adjacent entries of Pascal's triangle.
let row = [1];
const coefficients = [...row];
for (let n = 1; n <= 12; n++) {
  row = [1, ...row.slice(1).map((value, i) => value + row[i]), 1];
  coefficients.push(...row);
}

const binomial = {
  pageid: 4575,
  revision: 420385,
  expected: coefficients,
  js: `function choose(n, k) {
  let result = 1;
  for (let i = 1; i <= k; i++) {
    result = Math.trunc(result * (n - i + 1) / i);
  }
  return result;
}

for (let n = 0; n <= 12; n++) {
  for (let k = 0; k <= n; k++) {
    console.log(choose(n, k));
  }
}`,
  // Factorials through 12 fit in signed 32-bit locals.
  python: `n = 0
factorial = 1
while n <= 12:
    k = 0
    left = 1
    right = factorial
    while k <= n:
        denominator = left * right
        answer = factorial // denominator
        print(answer)
        if k < n:
            step = n - k
            right = right // step
        k = k + 1
        if k <= n:
            left = left * k
    n = n + 1
    if n <= 12:
        factorial = factorial * n`,
};

const multifactorial = {
  pageid: 9083,
  revision: 419214,
  shapes: [[5, 10]],
  expected: sequence(5).flatMap((degree) =>
    sequence(10).map((n) =>
      sequence(n).reduce((p, x) => (n % degree === x % degree ? p * x : p), 1)
    )
  ),
  js: `function multifactorial(n, degree) {
  let product = 1;
  let term = n;
  while (term > 0) {
    product *= term;
    term -= degree;
  }
  return product;
}

for (let d = 1; d <= 5; d++) {
  for (let x = 1; x <= 10; x++) {
    console.log(multifactorial(x, d));
  }
}`,
  python: `position = 0
while position < 50:
    stride = position // 10
    stride = stride + 1
    index = position % 10
    n = index + 1
    term = index % stride
    term = term + 1
    result = 1
    while term <= n:
        result = result * term
        term = term + stride
    print(result)
    position = position + 1`,
};

// Two base-10^8 words per square. Keep even the intermediate values
// within signed 32-bit arithmetic when translating to i32 targets.
const squares = {
  pageid: 13560,
  revision: 420760,
  expected: sequence(8, 0).flatMap((n) => {
    const square = BigInt(`${'1'.repeat(n)}3`) ** 2n;
    return [Number(square / 100000000n), Number(square % 100000000n)];
  }),
  js: `let ones = 0;
for (let n = 0; n < 8; n++) {
  let value = ones * 10 + 3;
  let a = Math.trunc(value / 10000);
  let b = value % 10000;
  let cross = 2 * a * b;
  let bottom = b * b + cross % 10000 * 10000;
  let top = a * a + Math.trunc(cross / 10000) + Math.trunc(bottom / 100000000);
  console.log(top);
  console.log(bottom % 100000000);
  ones = ones * 10 + 1;
}`,
  python: `number = 3
place = 1
while place < 100000000:
    high = 0
    low = 0
    scale = place
    while scale > 0:
        digit = number // scale
        digit = digit % 10
        part = number * digit
        low = low * 10
        low = low + part
        carry = low // 100000000
        low = low % 100000000
        high = high * 10
        high = high + carry
        scale = scale // 10
    print(high)
    print(low)
    place = place * 10
    number = number + place`,
};

export const products = [binomial, multifactorial, squares, elementwise];
