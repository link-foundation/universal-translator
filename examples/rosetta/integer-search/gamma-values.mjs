// Compare with Γ(n+1/2) = √π (2n)! / (4^n n!) and Γ(n+1) = n!.
const factorial = (n) => (n === 0 ? 1 : n * factorial(n - 1));
const expected = Array.from({ length: 11 }, (_, i) => {
  const n = Math.floor(i / 2);
  const value =
    i % 2 === 1
      ? factorial(n)
      : (Math.sqrt(Math.PI) * factorial(2 * n)) / (4 ** n * factorial(n));
  return Math.round(1000 * value);
});

export const gammaValues = {
  pageid: 1922,
  revision: 414229,
  expected,
  js: `for (let twice = 1; twice <= 11; twice++) {
  let argument = twice;
  let numerator = 1;
  let denominator = 1;
  while (argument > 2) {
    argument -= 2;
    numerator *= argument;
    denominator *= 2;
  }
  let base = 1000000;
  if (argument === 1) {
    base = 1772454;
  }
  const scaled = numerator * base + 500 * denominator;
  console.log(Math.trunc(scaled / (1000 * denominator)));
}`,
  python: `half = 1772454
whole = 1000000
n = 0
while n <= 5:
    adjust = half + 500
    value = adjust // 1000
    print(value)
    if n < 5:
        integer = whole // 1000
        print(integer)
        twice = n * 2
        odd = twice + 1
        product = half * odd
        half = product // 2
        next = n + 1
        whole = whole * next
    n = n + 1`,
};
