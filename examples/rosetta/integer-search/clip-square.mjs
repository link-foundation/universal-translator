import { pack } from './packed.mjs';

const polygon = [
  [50, 150],
  [200, 50],
  [350, 150],
  [350, 300],
  [250, 300],
  [200, 250],
  [150, 350],
  [100, 250],
  [100, 200],
];
const axis = (i) => polygon.map((pt) => (3 * pt[i]) / 25);
const pair = (i) => polygon[i][0] + 16 * polygon[i][1];
const small = polygon.map((_, i) => pair(i) / 50);
const result = [
  [100, 350],
  [125, 300],
  [275, 300],
  [300, 350],
  [300, 900],
  [250, 900],
  [200, 750],
  [175, 900],
  [125, 900],
  [100, 750],
  [100, 600],
];

export const clipSquare = {
  pageid: 4326,
  revision: 419378,
  expected: result.flatMap(([x, y]) => [3 * x, y]),
  js: `let xlow = ${pack(axis(0).slice(0, 5), 64)};
let xhigh = ${pack(axis(0).slice(5), 64)};
let ylow = ${pack(axis(1).slice(0, 5), 64)};
let yhigh = ${pack(axis(1).slice(5), 64)};
let lastx = 12;
let lasty = 24;
let size = 9;
for (let pass = 0; pass < 4; pass++) {
  let ax = lastx;
  let ay = lasty;
  let u = 0;
  let v = 0;
  let w = 0;
  let z = 0;
  let count = 0;
  let place = 1;
  for (let i = 0; i < size; i++) {
    if (i === 5) {
      xlow = xhigh;
      ylow = yhigh;
    }
    const bx = xlow % 64;
    const by = ylow % 64;
    xlow = Math.trunc(xlow / 64);
    ylow = Math.trunc(ylow / 64);
    for (let stage = 0; stage < 2; stage++) {
      let x = 0;
      let y = 0;
      if (stage === 0) {
        if ((ax - 12) * (bx - 12) < 0) {
          x = 12;
          y = ay + Math.trunc((12 - ax) * (by - ay) / (bx - ax));
        }
      }
      if (stage === 1) {
        if (bx > 11) {
          x = bx;
          y = by;
        }
      }
      if (x > 0) {
        lastx = y;
        lasty = 48 - x;
        if (pass === 3) {
          console.log(25 * lastx);
          console.log(25 * lasty);
        }
        if (pass < 3) {
          if (count === 5) {
            place = 1;
          }
          if (count < 5) {
            u += lastx * place;
            v += lasty * place;
          }
          if (count > 4) {
            w += lastx * place;
            z += lasty * place;
          }
          count++;
          place *= 64;
        }
      }
    }
    ax = bx;
    ay = by;
  }
  xlow = u;
  ylow = v;
  xhigh = w;
  yhigh = z;
  size = count;
}`,
  python: `data = ${pack(small.slice(1, 4), 128)}
ax = 6
ay = 18
edge = 0
while edge < 9:
    if edge == 3:
        data = ${pack(small.slice(4, 8), 128)}
    if edge == 7:
        data = ${pack([small[8], small[0]], 128)}
    code = data % 128
    data = data // 128
    a = code % 16
    b = code // 16
    bx = a * 6
    by = b * 6
    dx = bx - ax
    dy = by - ay
    x = ax * 36
    y = ay * 36
    t = 0
    while t < 36:
        hit = 0
        if t == 0:
            hit = 1
        if dx != 0:
            if x == 432:
                hit = 1
            if x == 1296:
                hit = 1
        if dy != 0:
            if y == 432:
                hit = 1
            if y == 1296:
                hit = 1
        if x < 432:
            hit = 0
        if x > 1296:
            hit = 0
        if y < 432:
            hit = 0
        if y > 1296:
            hit = 0
        if hit == 1:
            sx = x * 25
            sy = y * 25
            px = sx // 36
            py = sy // 36
            print(px)
            print(py)
        x = x + dx
        y = y + dy
        t = t + 1
    ax = bx
    ay = by
    edge = edge + 1`,
};
