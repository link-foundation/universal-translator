import { pack } from './packed.mjs';

// For an interior projection (1,1) above the base triangle
// (0,0), (4,0), (0,4), only the two extreme heights can be hull
// vertices. The descending extreme sees exactly the base face.
const heights = [0, 1, -1, 2];
const words = heights.map((z) => z + 3);
const area =
  2 * (2 * Math.sqrt(5) + Math.sqrt(12) + 2 * Math.sqrt(2) + Math.sqrt(6));

export const bipyramid = {
  pageid: 21119,
  revision: 414421,
  expected: [Math.round(area * 100)],
  js: `let heights = ${pack(words, 8)};
let top = 0;
let bottom = 0;
while (heights > 0) {
  const z = heights % 8 - 3;
  heights = Math.trunc(heights / 8);
  if (z > top) {
    top = z;
  }
  if (z < bottom) {
    bottom = z;
  }
}
let area = 0;
for (let side = 0; side < 2; side++) {
  let z = top;
  if (side === 1) {
    z = bottom;
  }
  let x = 0;
  let y = 0;
  for (let edge = 0; edge < 3; edge++) {
    let a = 0;
    let b = 0;
    if (edge === 0) {
      a = 4;
    }
    if (edge === 1) {
      b = 4;
    }
    const u = Math.trunc((a - x) / 4);
    const v = Math.trunc((b - y) / 4);
    const normal = u * (1 - y) - v * (1 - x);
    const square = normal * normal + (u * u + v * v) * z * z;
    let low = 0;
    let high = 40000;
    while (high - low > 1) {
      const mid = Math.trunc((low + high) / 2);
      if (mid * mid <= square * 100000000) {
        low = mid;
      }
      if (mid * mid > square * 100000000) {
        high = mid;
      }
    }
    area += 2 * low;
    x = a;
    y = b;
  }
}
console.log(Math.trunc((area + 50) / 100));`,
  python: `sum = 0
direction = 1
while direction != 0:
    data = ${pack([...words].reverse(), 8)}
    peak = 0
    while data > 0:
        digit = data % 8
        level = digit - 3
        distance = level * direction
        if distance > peak:
            peak = distance
        data = data // 8
    zz = peak * peak
    near = zz + 2
    far = zz + 10
    edge = 0
    while edge < 3:
        first = near
        base = 16
        if edge == 2:
            first = far
            base = 32
        sides = first + far
        projection = sides - base
        dot = projection * projection
        product = first * far
        quadruple = 4 * product
        radicand = quadruple - dot
        reduced = radicand // 64
        target = reduced * 100000000
        root = 40000
        square = root * root
        while square > target:
            quotient = target // root
            pair = root + quotient
            root = pair // 2
            square = root * root
        sum = sum + root
        edge = edge + 1
    direction = direction - 2
    limit = 0 - 1
    if direction < limit:
        direction = 0
rounded = sum + 25
area = rounded // 50
print(area)`,
};
