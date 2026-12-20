import { pack } from './packed.mjs';

const heights = [3, 0, 6, 3, 4, 0, 7, 3];
const samples = pack(heights, 8);
const vertices = [0, 2, 6, 7, 0, 1, 5, 7];

export const medianHull = {
  pageid: 21230,
  revision: 418200,
  expected: vertices.flatMap((x) => [x, heights[x]]),
  js: `for (let side = 0; side < 2; side++) {
  let sign = 1;
  if (side === 1) {
    sign = 0 - 1;
  }
  let pending = 56;
  let links = 0;
  while (pending > 0) {
    const left = pending % 8;
    const right = Math.trunc(pending / 8) % 8;
    pending = Math.trunc(pending / 64);
    const median = Math.trunc((left + right) / 2);
    let ai = 1;
    for (let a = 0; a <= median; a++) {
      if (a > left - 1) {
        const ay = Math.trunc(${samples} / ai) % 8;
        let bi = ai * 8;
        for (let b = a + 1; b <= right; b++) {
          if (b > median) {
            const by = Math.trunc(${samples} / bi) % 8;
            let support = 1;
            let data = ${samples};
            for (let x = 0; x <= right; x++) {
              if (x > left - 1) {
                const y = data % 8;
                const turn = (b - a) * (y - ay) - (by - ay) * (x - a);
                if (sign * turn > 0) {
                  support = 0;
                }
              }
              data = Math.trunc(data / 8);
            }
            if (support === 1) {
              links += b * ai;
              if (a > left) {
                pending = 64 * pending + left + 8 * a;
              }
              if (b < right) {
                pending = 64 * pending + b + 8 * right;
              }
            }
          }
          bi *= 8;
        }
      }
      ai *= 8;
    }
  }
  let point = 0;
  let place = 1;
  for (let i = 0; i < 8; i++) {
    if (i === point) {
      console.log(point);
      console.log(Math.trunc(${samples} / place) % 8);
      point = Math.trunc(links / place) % 8;
    }
    place *= 8;
  }
}`,
  python: `side = 0
while side < 2:
    direction = 1
    if side == 1:
        direction = 0 - 1
    points = 0
    values = 0
    length = 0
    x = 7
    offset = 2097152
    while offset > 0:
        data = ${samples} // offset
        y = data % 8
        search = 1
        while search == 1:
            search = 0
            if length > 1:
                b = points % 8
                by = values % 8
                prior = points // 8
                heights = values // 8
                a = prior % 8
                ay = heights % 8
                u = b - a
                v = by - ay
                p = x - a
                q = y - ay
                first = u * q
                second = v * p
                turn = first - second
                oriented = turn * direction
                if oriented <= 0:
                    points = prior
                    values = heights
                    length = length - 1
                    search = 1
        tail = points * 8
        points = tail + x
        rest = values * 8
        values = rest + y
        length = length + 1
        x = x - 1
        offset = offset // 8
    while length > 0:
        x = points % 8
        y = values % 8
        print(x)
        print(y)
        points = points // 8
        values = values // 8
        length = length - 1
    side = side + 1`,
};
