import { pack } from './packed.mjs';

const polygon = [
  [1, 1],
  [7, 1],
  [7, 3],
  [3, 3],
  [3, 6],
  [1, 6],
];
const xs = polygon.map(([x]) => 2 * x);
const ys = polygon.map(([, y]) => 2 * y);
// Direct geometric union of the two rectangles.
const expected = Array.from({ length: 56 }, (_, i) => {
  const x = i % 8;
  const y = Math.floor(i / 8);
  return Number(x >= 1 && y >= 1 && ((x < 7 && y < 3) || (x < 3 && y < 6)));
});

export const rayCasting = {
  pageid: 2117,
  revision: 419363,
  expected,
  js: `for (let y = 1; y < 14; y += 2) {
  for (let x = 1; x < 16; x += 2) {
    let xs = ${pack(xs, 16)};
    let ys = ${pack(ys, 16)};
    let ax = ${xs.at(-1)};
    let ay = ${ys.at(-1)};
    let count = 0;
    for (let edge = 0; edge < 6; edge++) {
      const bx = xs % 16;
      const by = ys % 16;
      if ((ay - y) * (by - y) < 0) {
        const cross = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
        if (cross * (by - ay) > 0) {
          count++;
        }
      }
      ax = bx;
      ay = by;
      xs = Math.trunc(xs / 16);
      ys = Math.trunc(ys / 16);
    }
    console.log(count % 2);
  }
}`,
  python: `cell = 0
while cell < 56:
    col = cell % 8
    row = cell // 8
    u = col * 2
    v = row * 2
    x = u + 1
    y = v + 1
    horizontal = ${pack([...xs].reverse(), 16)}
    vertical = ${pack([...ys].reverse(), 16)}
    a = ${xs[0]}
    b = ${ys[0]}
    winding = 0
    while horizontal > 0:
        c = horizontal % 16
        d = vertical % 16
        if a == c:
            if a < x:
                if b < y:
                    if d > y:
                        winding = winding + 1
                if b > y:
                    if d < y:
                        winding = winding - 1
        horizontal = horizontal // 16
        vertical = vertical // 16
        a = c
        b = d
    inside = 0
    if winding != 0:
        inside = 1
    print(inside)
    cell = cell + 1`,
};
