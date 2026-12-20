// Return a single component per call. The reciprocal is in hundredths.
export const complexArithmetic = {
  pageid: 1043,
  revision: 420068,
  expected: [5, 3, 10, 5, -3, -4, 12, -16, 3, -4],
  js: `function add(a, b) {
  return a + b;
}
function multiply(a, b, c, d) {
  return a * c - b * d;
}
function negate(a) {
  return 0 - a;
}
function invert(a, b) {
  return Math.trunc(100 * a / (a * a + b * b));
}
const x = 3;
const y = 4;
const u = 2;
const v = 0 - 1;
console.log(add(x, u));
console.log(add(y, v));
console.log(multiply(x, y, u, v));
console.log(multiply(x, y, v, 0 - u));
console.log(negate(x));
console.log(negate(y));
console.log(invert(x, y));
console.log(invert(0 - y, x));
console.log(x);
console.log(negate(y));`,
  python: `x = 3
y = 4
u = 2
v = 0 - 1
real = x + u
imag = y + v
print(real)
print(imag)
a = x * u
b = y * v
p = x + y
q = u + v
total = p * q
partial = total - a
imag = partial - b
real = a - b
print(real)
print(imag)
negative = 0 - x
flipped = 0 - y
print(negative)
print(flipped)
xx = x * x
yy = y * y
norm = xx + yy
factor = 100 // norm
real = x * factor
imag = flipped * factor
print(real)
print(imag)
print(x)
print(flipped)`,
};
