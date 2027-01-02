// The task uses the elementary binomial criterion, not full AKS.
// Rows are coefficients in descending powers followed by primes below 35.
export const binomialPrimes = {
  pageid: 9910,
  revision: 418650,
  expected: [
    [1],
    [1, -1],
    [1, -2, 1],
    [1, -3, 3, -1],
    [1, -4, 6, -4, 1],
    [1, -5, 10, -10, 5, -1],
    [1, -6, 15, -20, 15, -6, 1],
    [1, -7, 21, -35, 35, -21, 7, -1],
    [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31],
  ].flat(),
  js: `function coefficient(n, k) {
  let value = 1;
  let sign = 1;
  for (let i = 1; i <= k; i++) {
    let factor = n - i + 1;
    let quotient = Math.trunc(value / i);
    let remainder = value % i;
    value = quotient * factor + Math.trunc(remainder * factor / i);
    sign = 0 - sign;
  }
  return sign * value;
}
function prime(n) {
  let valid = 1;
  let k = 1;
  while (k * 2 <= n && valid === 1) {
    if (coefficient(n, k) % n !== 0) {
      valid = 0;
    }
    k++;
  }
  return valid;
}
for (let degree = 0; degree <= 7; degree++) {
  for (let index = 0; index <= degree; index++) {
    console.log(coefficient(degree, index));
  }
}
for (let candidate = 2; candidate < 35; candidate++) {
  if (prime(candidate) === 1) {
    console.log(candidate);
  }
}`,
  // Generate each row in one pass. Cancel the common factor of (n-k)
  // and (k+1) before multiplying. Stop at the first failed coefficient
  // beyond the display range so the middle of row 34 is never needed.
  python: `stage = 0
while stage < 2:
    degree = 0
    stop = 8
    if stage == 1:
        degree = 2
        stop = 35
    while degree < stop:
        k = 0
        magnitude = 1
        sign = 1
        valid = 1
        limit = degree // 2
        if stage == 0:
            print(magnitude)
            limit = degree
        while k < limit:
            factor = degree - k
            k = k + 1
            a = factor
            b = k
            while b > 0:
                residue = a % b
                a = b
                b = residue
            divisor = k // a
            scale = factor // a
            reduced = magnitude // divisor
            magnitude = reduced * scale
            sign = 0 - sign
            if stage == 0:
                term = magnitude * sign
                print(term)
            if stage == 1:
                residue = magnitude % degree
                if residue != 0:
                    valid = 0
                    limit = k
        if stage == 1:
            if valid == 1:
                print(degree)
        degree = degree + 1
    stage = stage + 1`,
};
