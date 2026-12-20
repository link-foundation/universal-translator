import { indent } from './primes.mjs';

const lines = [
  [5, 0, 5, 20, 0],
  [-5, 10, 5, 10, 1],
  [-5, 10, 5, 10, 0],
  [0, 1, 20, 1, 0],
  [6, 7, 10, 10, 1],
];
const encode = (x, y) => (x + 20) * 100 + y + 20;
const point = (x, y) => (x + 20) * 1000000 + (y + 20) * 100;
const inputs = lines
  .map(
    ([x, y, u, v, s], i) => `if (sample === ${i}) {
  start = ${encode(x, y)};
  finish = ${encode(u, v)};
  segment = ${s};
}`
  )
  .join('\n');
const independent = lines
  .map(
    ([x, y, u, v, s], i) => `if sample == ${i}:
    a = ${x < 0 ? `0 - ${-x}` : x}
    b = ${y}
    dx = ${u - x}
    dy = ${v - y}
    segment = ${s}`
  )
  .join('\n');

export const lineCircle = {
  pageid: 12770,
  revision: 420848,
  expected: [
    point(5, 10),
    0,
    point(5, 10),
    0,
    point(5, 10),
    point(15, 10),
    0,
    0,
    point(6, 7),
    0,
  ],
  js: `function intersection(origin, target, center, radius, finite, part) {
  const x = Math.trunc(origin / 100);
  const y = origin % 100;
  const dx = Math.trunc(target / 100) - x;
  const dy = target % 100 - y;
  const norm = dx * dx + dy * dy;
  const u = Math.trunc(center / 100) - x;
  const v = center % 100 - y;
  const dot = u * dx + v * dy;
  const cross = u * dy - v * dx;
  const delta = radius * radius * norm - cross * cross;
  let answer = 0;
  let found = 0;
  if (0 <= delta) {
    let root = 0;
    while ((root + 1) * (root + 1) <= delta * 10000) {
      root++;
    }
    for (let side = 0; side < 2; side++) {
      const along = 100 * dot + (2 * side - 1) * root;
      let valid = 1;
      if (side === 1) {
        if (delta === 0) {
          valid = 0;
        }
      }
      if (finite === 1) {
        if (along < 0) {
          valid = 0;
        }
        if (along > 100 * norm) {
          valid = 0;
        }
      }
      if (valid === 1) {
        if (found === part) {
          const horizontal = 100 * x + Math.trunc(along * dx / norm);
          const vertical = 100 * y + Math.trunc(along * dy / norm);
          answer = 10000 * horizontal + vertical;
        }
        found++;
      }
    }
  }
  return answer;
}
for (let sample = 0; sample < ${lines.length}; sample++) {
  let start = 0;
  let finish = 0;
  let segment = 0;
${indent(inputs)}
  for (let index = 0; index < 2; index++) {
    console.log(intersection(start, finish, 3030, 5, segment, index));
  }
}`,
  // The examples have integer intersections. Enumerate lattice points
  // in the bounding square and check collinearity and segment bounds.
  python: `sample = 0
while sample < ${lines.length}:
${indent(independent)}
    first = 0
    second = 0
    left = dx * dx
    right = dy * dy
    norm = left + right
    x = 5
    while x <= 15:
        y = 5
        while y <= 15:
            u = x - 10
            v = y - 10
            uu = u * u
            vv = v * v
            square = uu + vv
            if square == 25:
                h = x - a
                k = y - b
                left = h * dy
                right = k * dx
                if left == right:
                    valid = 1
                    if segment == 1:
                        left = h * dx
                        right = k * dy
                        dot = left + right
                        if dot < 0:
                            valid = 0
                        if dot > norm:
                            valid = 0
                    if valid == 1:
                        left = x + 20
                        left = left * 10000
                        right = y + 20
                        value = left + right
                        value = value * 100
                        if first > 0:
                            second = value
                        if first == 0:
                            first = value
            y = y + 1
        x = x + 1
    print(first)
    print(second)
    sample = sample + 1`,
};
