import { select, lookup } from './packed.mjs';
const points = [
  [171, 171],
  [185, 111],
  [202, 109],
  [202, 189],
  [328, 160],
  [208, 254],
  [241, 330],
  [164, 252],
  [69, 278],
  [139, 208],
  [72, 148],
  [168, 172],
];
const controls = [points[0], points[0], ...points, points[11], points[11]];
const codes = points.map(([x, y]) => 1000 * x + y);
// Independently evaluate the cardinal B-spline by the Cox-de Boor
// recurrence. Use the left limit at the final knot.
function basis(i, k, t) {
  if (k === 0) {
    return Number(i <= t && t < i + 1);
  }
  return (
    ((t - i) * basis(i, k - 1, t) + (i + k + 1 - t) * basis(i + 1, k - 1, t)) /
    k
  );
}
const expected = [];
for (let i = 0; i <= 104; i++) {
  for (const axis of [0, 1]) {
    const value = controls.reduce(
      (s, p, j) => s + p[axis] * basis(j, 3, 3 + i / 8),
      0
    );
    expected.push((axis === 0 ? 1 : -1) * Math.floor(value + 0.500000001));
  }
}
export const uniformSpline = {
  pageid: 13825,
  revision: 415587,
  plot: { kind: 'path' },
  expected,
  js: `for (let sample = 0; sample <= 104; sample++) {
 let span = Math.trunc(sample / 8);
 if (span === 13) { span = 12; }
 const t = sample - 8 * span;
 const u = 8 - t;
 let x = 0;
 let y = 0;
 for (let j = 0; j < 4; j++) {
  let index = span + j - 2;
  if (index < 0) { index = 0; }
  if (index > 11) { index = 11; }
  let packed = 0;
  ${select('index', codes)}
  let factor = u * u * u;
  if (j === 1) { factor = 2048 - 48 * t * t + 3 * t * t * t; }
  if (j === 2) { factor = 2048 - 48 * u * u + 3 * u * u * u; }
  if (j === 3) { factor = t * t * t; }
  x += Math.trunc(packed / 1000) * factor;
  y += packed % 1000 * factor;
 }
 console.log(Math.trunc((x + 1536) / 3072));
 console.log(0 - Math.trunc((y + 1536) / 3072));
}`,
  python: `sample = 0
while sample <= 104:
    span = sample // 8
    if span == 13:
        span = 12
    start = span * 8
    t = sample - start
    axis = 0
    while axis < 2:
        a = 0
        b = 0
        c = 0
        d = 0
        index = span
        limit = span + 4
        while index < limit:
            key = index - 2
            if key < 0:
                key = 0
            if key > 11:
                key = 11
            packed = 0
            ${lookup('key', codes).replaceAll('\n', '\n            ')}
            a = b
            b = c
            c = d
            d = packed // 1000
            if axis == 1:
                d = packed % 1000
            index = index + 1
        u = 8 - t
        v = 16 - t
        w = 24 - t
        m = 16 + t
        n = 8 + t
        l = u * a
        r = m * b
        a = l + r
        l = v * b
        r = n * c
        b = l + r
        l = w * c
        r = t * d
        c = l + r
        l = u * a
        r = n * b
        a = l + r
        l = v * b
        r = t * c
        b = l + r
        l = u * a
        r = t * b
        numerator = l + r
        rounded = numerator + 1536
        value = rounded // 3072
        if axis == 1:
            value = 0 - value
        print(value)
        axis = axis + 1
    sample = sample + 1`,
};
