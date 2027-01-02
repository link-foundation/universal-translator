// Euler integration rounded to the nearest hundredth after each step.
// The reference computes the derivatives in physical units.
const projection = [];
let x = 1;
let y = 1;
let z = 1;
for (let i = 0; i < 1800; i++) {
  if (i % 3 === 0) {
    projection.push(Math.round(100 * x), Math.round(100 * z));
  }
  const dx = 10 * (y - x);
  const dy = x * (28 - z) - y;
  const dz = x * y - (8 * z) / 3;
  // Distinct exact increments differ by at least 1/30000. Compensate
  // for floating-point error at half-integers only.
  const round = (value) => Math.floor(value + 0.50000001) / 100;
  x = round(100 * x + dx);
  y = round(100 * y + dy);
  z = round(100 * z + dz);
}
export const lorenz = {
  pageid: 22078,
  revision: 414966,
  expected: projection,
  js: `let x = 100;
let y = 100;
let z = 100;
for (let i = 0; i < 1800; i++) {
  if (i % 3 === 0) {
    console.log(x);
    console.log(z);
  }
  const dx = Math.trunc((10005 + y - x) / 10) - 1000;
  const dy = Math.trunc((20005000 + x * (2800 - z) - 100 * y) / 10000) - 2000;
  const dz = Math.trunc((60015000 + 3 * x * y - 800 * z) / 30000) - 2000;
  x += dx;
  y += dy;
  z += dz;
}`,
  python: `a = 100
b = 100
c = 100
samples = 600
while samples > 0:
    print(a)
    print(c)
    steps = 3
    while steps > 0:
        first = a * 9
        first = first + b
        first = first + 50005
        first = first // 10
        first = first - 5000
        second = b * 9900
        rest = 2800 - c
        term = a * rest
        second = second + term
        second = second + 50005000
        second = second // 10000
        second = second - 5000
        third = c * 29200
        product = a * b
        term = product * 3
        third = third + term
        third = third + 15000
        c = third // 30000
        a = first
        b = second
        steps = steps - 1
    samples = samples - 1`,
};
