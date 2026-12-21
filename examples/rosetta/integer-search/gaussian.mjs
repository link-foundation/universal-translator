// Half-normal cumulative cutoffs at 0.25, 0.75, ... 2.25 standard
// deviations. Each boundary is rounded to the nearest 1/32768.
const limits = [6469, 17916, 25844, 30143, 31967];
const boundaries = [
  ...limits.map((n) => 32768 - n).reverse(),
  ...limits.map((n) => 32768 + n),
];
const bins = Array.from({ length: 11 }, (_, i) => String.fromCharCode(97 + i));
let seed = 17;
const observations = Array.from({ length: 1000 }, () => {
  seed = (25173 * seed + 13849) % 65536;
  const magnitude = Math.abs(seed + 0.5 - 32768);
  const value = limits.filter((n) => magnitude > n).length;
  return seed < 32768 ? -value : value;
});
const mean = observations.reduce((a, b) => a + b) / 1000;
const variance =
  observations.reduce((sum, n) => sum + (n - mean) ** 2, 0) / 1000;
const expected = [
  Math.round(1000 * mean),
  Math.floor(1000 * Math.sqrt(variance)),
  ...bins.map((_, i) => observations.filter((v) => v === i - 5).length),
];

export const normalSample = {
  pageid: 7494,
  revision: 420579,
  expected,
  js: `let seed = 17;
let sum = 0;
let squares = 0;
${bins.map((name) => `let ${name} = 0;`).join('\n')}
for (let index = 0; index < 1000; index++) {
  seed = (25173 * seed + 13849) % 65536;
  let offset = seed - 32768;
  if (seed < 32768) {
    offset = 32767 - seed;
  }
  let magnitude = 0;
  ${limits.map((n) => `if (offset > ${n - 1}) {\n    magnitude++;\n  }`).join('\n  ')}
  let value = magnitude;
  if (seed < 32768) {
    value = 0 - magnitude;
  }
  sum += value;
  squares += value * value;
  const bin = value + 5;
  ${bins.map((name, i) => `if (bin === ${i}) {\n    ${name}++;\n  }`).join('\n  ')}
}
const scaled = 1000 * squares - sum * sum;
let root = 10000;
while (root * root > scaled) {
  root = Math.trunc((root + Math.trunc(scaled / root)) / 2);
}
console.log(sum);
console.log(root);
${bins.map((name) => `console.log(${name});`).join('\n')}`,
  python: `state = 17
total = 0
squares = 0
${bins.map((name) => `${name} = 0`).join('\n')}
index = 0
while index < 1000:
    product = state * 25173
    updated = product + 13849
    state = updated % 65536
    bin = 10
    ${boundaries
      .map((n, i) => `if state < ${n}:\n        bin = ${i}`)
      .reverse()
      .join('\n    ')}
    total = total + bin
    square = bin * bin
    squares = squares + square
    ${bins.map((name, i) => `if bin == ${i}:\n        ${name} = ${name} + 1`).join('\n    ')}
    index = index + 1
sum = total - 5000
x = 1000 * squares
y = total * total
target = x - y
root = 0
next = 1
while next <= target:
    root = root + 1
    step = root + 1
    next = step * step
print(sum)
print(root)
${bins.map((name) => `print(${name})`).join('\n')}`,
};
