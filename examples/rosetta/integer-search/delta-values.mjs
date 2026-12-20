// Nonnegative extended values (numerator, denominator).
const expected = Array.from({ length: 9 }, (_, i) =>
  i === 4 ? [1, 0] : [0, 1]
).flat();

export const deltaValues = {
  pageid: 22724,
  revision: 420498,
  expected,
  js: `function impulse(x) {
  return Math.trunc(1 / (1 + x * x));
}
for (let i = 0; i <= 8; i++) {
  const x = i - 4;
  const numerator = impulse(x);
  const denominator = 1 - numerator;
  console.log(numerator);
  console.log(denominator);
}`,
  python: `x = 0 - 4
while x <= 4:
    top = 0
    bottom = 1
    if x == 0:
        top = 1
        bottom = 0
    print(top)
    print(bottom)
    x = x + 1`,
};
