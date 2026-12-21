import { select } from './packed.mjs';

const seconds = [-3583, -1180, 765, 1039];
const angles = seconds.map((t) => (t * Math.PI) / 43200);
const sum = (f) => angles.reduce((acc, t) => acc + f(t), 0);
const offset = Math.round(
  (Math.atan2(sum(Math.sin), sum(Math.cos)) * 43200) / Math.PI
);
// The independent solver starts with unit vectors rounded to 1/100000.
const vectors = angles
  .map(
    (t) =>
      `x = x + ${Math.round(100000 * Math.cos(t))}\ny = y ${t < 0 ? '+' : '-'} ${Math.abs(Math.round(100000 * Math.sin(t)))}`
  )
  .join('\n');

export const meanTime = {
  pageid: 8831,
  revision: 420374,
  expected: [86400 + offset],
  js: `let x = 0;
let y = 0;
for (let index = 0; index < 4; index++) {
  let packed = 0;
  ${select('index', seconds.map(Math.abs)).replaceAll('\n', '\n  ')}
  const t = Math.trunc((packed * 72722 + 5000) / 10000);
  const z = Math.trunc((t * t + 50000) / 100000);
  const cubic = t * z;
  let sine = t - Math.trunc((cubic + 300000) / 600000);
  sine += Math.trunc((Math.trunc(cubic / 100000) * z + 6000000) / 12000000);
  if (index > 1) {
    sine = 0 - sine;
  }
  x += 100000 - Math.trunc(z / 2) + Math.trunc((z * z + 1200000) / 2400000);
  y += sine;
}
const quotient = Math.trunc(y * 1000 / x);
const remainder = y * 1000 % x;
const ratio = quotient * 100 + Math.trunc((remainder * 100 + Math.trunc(x / 2)) / x);
const square = Math.trunc(ratio * ratio / 100000);
const angle = ratio - Math.trunc((ratio * square + 150000) / 300000);
const seconds = Math.trunc((angle * 10000 + 36361) / 72722);
console.log(86400 - seconds);`,
  python: `x = 0
y = 0
${vectors}
low = 0
high = 1800
gap = high - low
while gap > 1:
    span = high + low
    mid = span // 2
    tick = mid * 2
    at = tick + 1
    numerator = at * 72722
    rounded = numerator + 10000
    t = rounded // 20000
    square = t * t
    z = square // 100000
    product = t * z
    correction = product // 600000
    sine = t - correction
    half = z // 2
    cosine = 100000 - half
    u = x // 4
    v = y // 4
    left = u * sine
    right = v * cosine
    if left < right:
        low = mid
    if left > right:
        high = mid
    if left == right:
        high = mid
    gap = high - low
answer = 86400 - high
print(answer)`,
};
