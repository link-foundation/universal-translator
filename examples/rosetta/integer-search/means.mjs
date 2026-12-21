export const means = {
  pageid: 3835,
  revision: 420377,
  expected: [550, 453, 341, 1],
  // Reciprocals share denominator lcm(1,...,10) = 2520. Locate
  // the geometric mean by testing half-cent boundaries p/200.
  // Scale the product by 500 and divide through by p/200 ten times.
  // Splitting off the quotient keeps the numerator in range.
  js: `let total = 0;
let product = 1;
let reciprocal = 0;
for (let n = 1; n <= 10; n++) {
  total += n;
  product *= n;
  reciprocal += Math.trunc(2520 / n);
}
const arithmetic = total * 10;
const harmonic = Math.trunc((2520000 + Math.trunc(reciprocal / 2)) / reciprocal);
let lower = 0;
let upper = arithmetic;
while (lower < upper) {
  const guess = Math.trunc((lower + upper) / 2);
  const p = 2 * guess + 1;
  let scaled = product * 500;
  for (let count = 0; count < 10; count++) {
    const whole = Math.trunc(scaled / p);
    const remainder = scaled % p;
    scaled = whole * 200 + Math.trunc(remainder * 200 / p);
  }
  if (scaled >= 500) {
    lower = guess + 1;
  } else {
    upper = guess;
  }
}
console.log(arithmetic);
console.log(lower);
console.log(harmonic);
let ordered = 0;
if (arithmetic >= lower && lower >= harmonic) {
  ordered = 1;
}
console.log(ordered);`,
  // Build the harmonic denominator as a fraction. For the geometric
  // mean, raise successive half-cent boundaries to the fifth power
  // at scale 10000 and square the integral part to bracket the root.
  python: `numerator = 0
denominator = 1
total = 0
n = 10
while n > 0:
    numerator = numerator * n
    numerator = numerator + denominator
    denominator = denominator * n
    total = total + n
    n = n - 1
arithmetic = total * 10
fraction = numerator // 10
scaled = denominator * 100
half = fraction // 2
scaled = scaled + half
harmonic = scaled // fraction
geometric = harmonic
search = 1
while search == 1:
    p = geometric * 2
    p = p + 1
    value = 10000
    remaining = 5
    while remaining > 0:
        whole = value // 200
        rest = value % 200
        high = whole * p
        low = rest * p
        low = low // 200
        value = high + low
        remaining = remaining - 1
    fifth = value // 10000
    tenth = fifth * fifth
    if tenth <= denominator:
        geometric = geometric + 1
    if tenth > denominator:
        search = 0
print(arithmetic)
print(geometric)
print(harmonic)
ordered = 1
if harmonic > geometric:
    ordered = 0
if geometric > arithmetic:
    ordered = 0
print(ordered)`,
};
