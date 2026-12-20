import { indent } from './primes.mjs';
import { select, lookup } from './packed.mjs';

const ys = [27, 28, 314, 381, 580, 762, 1005, 1300, 1493, 1800];
export const coordinatePairs = {
  pageid: 802,
  revision: 419357,
  plot: { kind: 'chart' },
  expected: ys.flatMap((y, x) => [200 * x, y]),
  js: `for (let index = 0; index < 10; index++) {
  let packed = 0;
${indent(select('index', ys))}
  console.log(index * 200);
  console.log(packed);
}`,
  // Store the vertical array as first differences.
  python: `x = 0
y = 0
while x < 2000:
    index = x // 200
${indent(
  lookup(
    'index',
    ys.map((y, i) => y - (ys[i - 1] ?? 0))
  )
)}
    y = y + packed
    print(x)
    print(y)
    x = x + 200`,
};

const cosine = (index) => Math.round(1000 * Math.cos((index * Math.PI) / 6));
const sin = (index) => cosine(index - 3);
const signed = (n) => (n < 0 ? `0 - ${-n}` : String(n));
const numbers = Array.from({ length: 12 }, (_, i) => i);
export const directions = `let dx = 0;
let dy = 0;
${numbers
  .map(
    (i) => `if (angle === ${i}) {
  dx = ${signed(cosine(i))};
  dy = ${signed(sin(i))};
}`
  )
  .join('\n')}`;

// A separate half-turn table supplies the opposite vectors by negation.
export const halfTurn = `sector = angle % 6
${numbers
  .slice(0, 6)
  .map(
    (i) => `if sector == ${i}:
    dx = ${signed(cosine(i))}
    dy = ${signed(sin(i))}`
  )
  .join('\n')}
if angle > 5:
    dx = 0 - dx
    dy = 0 - dy`;

function coordinates(poly) {
  const expected = [];
  let x = 0;
  let y = 0;
  for (let step = 0; step <= (poly ? 150 : 48); step++) {
    const angle = poly ? step * 5 : step;
    const length = poly ? 5 + 3 * step : step;
    if (poly) {
      expected.push(x, y);
      x += length * cosine(angle);
      y += length * sin(angle);
    } else {
      expected.push(length * cosine(angle), length * sin(angle));
    }
  }
  return expected.map((n) => n || 0);
}
function spiral(poly) {
  const expected = coordinates(poly);
  return {
    pageid: poly ? 11016 : 10965,
    revision: poly ? 419358 : 419287,
    plot: { kind: 'path' },
    expected,
    js: `let x = 0;
let y = 0;
let angle = 0;
let radius = ${poly ? 5 : 0};
for (let index = 0; index < ${poly ? 151 : 49}; index++) {
${indent(directions)}
${
  poly
    ? `  console.log(x);
  console.log(y);
  x += radius * dx;
  y += radius * dy;`
    : `  x = radius * dx;
  y = radius * dy;
  console.log(x);
  console.log(y);`
}
  angle = (angle + ${poly ? 5 : 1}) % 12;
  radius += ${poly ? 3 : 1};
}`,
    python: `step = 0
x = 0
y = 0
while step < ${poly ? 151 : 49}:
    turn = step * ${poly ? 5 : 1}
    angle = turn % 12
${indent(halfTurn)}
${
  poly
    ? `    print(x)
    print(y)
    term = step * 3
    scale = term + 5
    u = scale * dx
    v = scale * dy
    x = x + u
    y = y + v`
    : `    x = dx * step
    y = dy * step
    print(x)
    print(y)`
}
    step = step + 1`,
  };
}
export const archimedean = spiral(false);
export const polyspiral = spiral(true);
