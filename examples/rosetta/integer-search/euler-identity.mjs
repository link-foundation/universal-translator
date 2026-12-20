// Compare the truncated series against the exact complex exponential
// at the same five-decimal input.
const angle = 3.14159;
const real = Math.round(1000000 * (1 + Math.cos(angle)));
const imaginary = Math.round(1000000 * Math.sin(angle));
export const eulerIdentity = {
  pageid: 11920,
  revision: 418309,
  expected: [real, imaginary, Math.round(Math.hypot(real, imaginary))],
  js: `let x = 2000000;
let y = 0;
let term = 1000000;
let index = 1;
while (term > 0) {
  const high = Math.trunc(term / 1000);
  const low = term % 1000;
  const product = high * 314159 + Math.trunc(low * 314159 / 1000);
  term = Math.trunc(product / (100 * index));
  const direction = index % 4;
  if (direction === 0) {
    x += term;
  }
  if (direction === 1) {
    y += term;
  }
  if (direction === 2) {
    x -= term;
  }
  if (direction === 3) {
    y -= term;
  }
  index++;
}
const squared = x * x + y * y;
let error = 0;
while (error * error < squared) {
  error++;
}
console.log(x);
console.log(y);
console.log(error);`,
  python: `real = 1000000
imaginary = 0
n = 0
sign = 1
term = 1000000
while term > 0:
    n = n + 1
    main = term * 3
    q = term // 100
    r = term % 100
    high = q * 14159
    low = r * 14159
    carry = low // 100
    digits = high + carry
    extra = digits // 1000
    product = main + extra
    term = product // n
    odd = n % 2
    if odd == 1:
        increment = term * sign
        imaginary = imaginary + increment
    if odd == 0:
        sign = 0 - sign
        change = term * sign
        real = real + change
residual = real + 1000000
a = residual * residual
b = imaginary * imaginary
sum = a + b
root = 0
while sum > 0:
    two = 2 * root
    odd = two + 1
    sum = sum - odd
    root = root + 1
print(residual)
print(imaginary)
print(root)`,
};
