// A shared exponent per pair cancels in a purely relative test.
// The two inputs in each nonzero pair have the same sign.
const pairs = [
  [Number('100000000000000.01'), Number('100000000000000.011')],
  [100.01, 100.011],
  [Number('10000000000000.001') / 10000, Number('1000000000.0000001000')],
  [0.001, 0.0010000001],
  [1.01e-22, 0],
  [Math.SQRT2 * Math.SQRT2, 2],
  [-Math.SQRT2 * Math.SQRT2, -2],
  [Math.PI, Number('3.14159265358979324')],
];
const normalized = pairs.map((pair) => {
  const largest = Math.max(...pair.map(Math.abs));
  const scale = 10 ** (8 - Math.floor(Math.log10(largest)));
  return pair.map((n) => Math.round(Math.abs(n) * scale));
});
const expected = pairs.map(([a, b]) =>
  Number(Math.abs(a - b) <= 1e-8 * Math.max(Math.abs(a), Math.abs(b)))
);

export const relativeComparison = {
  pageid: 12519,
  revision: 418405,
  expected,
  js: `function close(larger, smaller) {
  return Math.trunc((2 * Math.trunc(larger / 100000000) + 1) / (Math.trunc(larger / 100000000) + 1 + larger - smaller));
}
for (let index = 0; index < 8; index++) {
  let a = 0;
  let b = 0;
  ${normalized.map(([a, b], i) => `if (index === ${i}) {\n    a = ${a};\n    b = ${b};\n  }`).join('\n  ')}
  if (a < b) {
    const saved = b;
    b = a;
    a = saved;
  }
  console.log(close(a, b));
}`,
  python: `i = 0
while i < 8:
    first = 0
    second = 0
    ${normalized.map(([a, b], i) => `if i == ${i}:\n        first = ${a}\n        second = ${b}`).join('\n    ')}
    gap = first - second
    if gap < 0:
        gap = 0 - gap
    left = first // 100000000
    right = second // 100000000
    equal = 0
    if gap <= left:
        equal = 1
    if gap <= right:
        equal = 1
    print(equal)
    i = i + 1`,
};
