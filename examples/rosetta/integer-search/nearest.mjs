import { pack } from './packed.mjs';
// Decimal digits hold the coordinates of up to nine points. Encode
// endpoints in input order as x1,y1,x2,y2, followed by squared distance.
export function nearestPair(points) {
  if (
    points.length < 2 ||
    points.length > 9 ||
    points.some(
      (pair) =>
        pair.length !== 2 ||
        pair.some((n) => !Number.isInteger(n) || n < 0 || n > 9)
    )
  ) {
    throw new Error('Expected two to nine pairs of decimal digits');
  }
  const xs = pack(
    points.map(([x]) => x),
    10
  );
  const ys = pack(
    points.map(([, y]) => y),
    10
  );
  const candidates = points.flatMap(([x, y], i) =>
    points
      .slice(i + 1)
      .map(([u, v]) => [x, y, u, v, (x - u) ** 2 + (y - v) ** 2])
  );
  const expected = candidates.sort((a, b) => a[4] - b[4])[0];
  return {
    pageid: 2036,
    revision: 420426,
    expected,
    js: `function closest(xs, ys, size) {
  let answer = 0;
  let best = 163;
  for (let i = 0; i < size; i++) {
    let x = xs % 10;
    let y = ys % 10;
    xs = Math.trunc(xs / 10);
    ys = Math.trunc(ys / 10);
    let tx = xs;
    let ty = ys;
    for (let j = i + 1; j < size; j++) {
      let u = tx % 10;
      let v = ty % 10;
      let dx = x - u;
      let dy = y - v;
      let score = dx * dx + dy * dy;
      if (score < best) {
        best = score;
        answer = x * 1000 + y * 100 + u * 10 + v;
      }
      tx = Math.trunc(tx / 10);
      ty = Math.trunc(ty / 10);
    }
  }
  return answer * 1000 + best;
}
let result = closest(${xs}, ${ys}, ${points.length});
let scale = 1000000;
while (scale >= 1000) {
  console.log(Math.trunc(result / scale) % 10);
  scale = Math.trunc(scale / 10);
}
console.log(result % 1000);`,
    python: `xs = ${xs}
ys = ${ys}
best = 163
a = 0
b = 0
c = 0
d = 0
last = ${10 ** (points.length - 1)}
small = last // 10
while small > 0:
    q = xs // small
    x = q % 10
    q = ys // small
    y = q % 10
    large = last
    while large > small:
        q = xs // large
        u = q % 10
        dx = u - x
        horizontal = dx * dx
        if horizontal <= best:
            q = ys // large
            v = q % 10
            dy = v - y
            vertical = dy * dy
            score = horizontal + vertical
            if score <= best:
                a = x
                b = y
                c = u
                d = v
                best = score
        large = large // 10
    small = small // 10
print(a)
print(b)
print(c)
print(d)
print(best)`,
  };
}
export const nearest = nearestPair([
  [2, 3],
  [8, 1],
  [9, 9],
  [0, 6],
  [4, 4],
  [1, 1],
  [5, 5],
  [1, 9],
]);
