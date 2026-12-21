import { chunks, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const cloud = [
  [16, 3],
  [12, 17],
  [0, 6],
  [-4, -6],
  [16, 6],
  [16, -7],
  [16, -3],
  [17, -4],
  [5, 19],
  [19, -8],
  [3, 16],
  [12, 13],
  [3, -4],
  [17, 5],
  [-3, 15],
  [-3, -9],
  [0, 11],
  [-9, -3],
  [-4, -2],
  [12, 10],
];
const points = cloud.map(([x, y]) => x + 10 + (y + 10) * 32);
const groups = chunks(points, 3, 1024);
const reverse = chunks([...points].reverse(), 3, 1024);

export const hull = {
  pageid: 10654,
  revision: 419308,
  expected: [-9, -3, -3, -9, 19, -8, 17, 5, 12, 17, 5, 19, -3, 15],
  // Gift wrapping from the unique leftmost point. On a shared ray
  // keep the most distant candidate.
  js: `let first = 0;
let current = 0;
let done = 0;
while (done === 0) {
  const x = current % 32;
  const y = Math.trunc(current / 32);
  let next = 0;
  let dx = 0;
  let dy = 0;
  for (let group = 0; group < ${groups.length}; group++) {
    let packed = 0;
${indent(select('group', groups), 2)}
    while (packed > 0) {
      const point = packed % 1024;
      packed = Math.trunc(packed / 1024);
      const u = point % 32 - x;
      const v = Math.trunc(point / 32) - y;
      const cross = dx * v - dy * u;
      let better = 0;
      if (current === 0) {
        if (next === 0 || u < dx) {
          better = 1;
        }
      } else {
        if (cross < 0 || (cross === 0 && u * u + v * v > dx * dx + dy * dy)) {
          better = 1;
        }
      }
      if (better === 1) {
        next = point;
        dx = u;
        dy = v;
      }
    }
  }
  if (next === first) {
    done = 1;
  } else {
    if (first === 0) {
      first = next;
    }
    console.log(next % 32 - 10);
    console.log(Math.trunc(next / 32) - 10);
    current = next;
  }
}`,
  // Exhaustively test supporting lines. All non-endpoints in this
  // example lie strictly to the left of each directed hull edge.
  python: `start = 0
least = 32
point = 0
active = 1
while active == 1:
    x = point % 32
    y = point // 32
    if point > 0:
        u = x - 10
        v = y - 10
        print(u)
        print(v)
    index = 0
    while index < 20:
        group = index // 3
${indent(lookup('group', reverse), 2)}
        shift = index % 3
        while shift > 0:
            packed = packed // 1024
            shift = shift - 1
        candidate = packed % 1024
        if point == 0:
            u = candidate % 32
            if u < least:
                start = candidate
                least = u
        if point > 0:
            dx = candidate % 32
            dx = dx - x
            dy = candidate // 32
            dy = dy - y
            valid = 1
            group = 0
            while group < ${reverse.length}:
${indent(lookup('group', reverse), 4)}
                while packed > 0:
                    shift = packed % 1024
                    packed = packed // 1024
                    if shift != point:
                        if shift != candidate:
                            u = shift % 32
                            u = u - x
                            u = u * dy
                            v = shift // 32
                            v = v - y
                            v = v * dx
                            if v <= u:
                                valid = 0
                                packed = 0
                                group = ${reverse.length}
                group = group + 1
            if valid == 1:
                point = candidate
                index = 20
        index = index + 1
    if point == start:
        active = 0
    if point == 0:
        point = start`,
};
