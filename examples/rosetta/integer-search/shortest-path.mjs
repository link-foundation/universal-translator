import { select, lookup, pack } from './packed.mjs';
import { indent } from './primes.mjs';

const edges = [
  [1, 2, 7],
  [1, 3, 9],
  [1, 6, 14],
  [2, 3, 10],
  [2, 4, 15],
  [3, 4, 11],
  [3, 6, 2],
  [4, 5, 6],
  [5, 6, 9],
];
const codes = edges.map(([a, b, w]) => 100 * w + 10 * a + b);
const initial = pack([0, 31, 31, 31, 31, 31], 32);
export const shortestPath = {
  pageid: 8223,
  narrowRocqState: true,
  revision: 418839,
  expected: [12, 13, 36, 34, 45, 1345, 136],
  // Store six tentative distances as base-32 digits, with 31 for
  // infinity. Decimal digits keep the predecessor and settled flags.
  js: `let distances = ${initial};
let parents = 0;
let visited = 0;
for (let step = 0; step < 6; step++) {
  let best = 31;
  let current = 0;
  let place = 1;
  let scale = 1;
  let mark = 0;
  for (let vertex = 1; vertex <= 6; vertex++) {
    const cost = Math.trunc(distances / scale) % 32;
    if (Math.trunc(visited / place) % 10 === 0 && cost < best) {
      best = cost;
      current = vertex;
      mark = place;
    }
    scale *= 32;
    place *= 10;
  }
  if (current > 0) {
    visited += mark;
    if (current > 1) {
      const parent = Math.trunc(parents / mark) % 10;
      console.log(parent * 10 + current);
    }
    for (let edge = 0; edge < 9; edge++) {
      let packed = 0;
${indent(select('edge', codes), 3)}
      if (Math.trunc(packed / 10) % 10 === current) {
        const target = packed % 10;
        let weight = 1;
        let position = 1;
        for (let i = 1; i < target; i++) {
          weight *= 32;
          position *= 10;
        }
        const previous = Math.trunc(distances / weight) % 32;
        const candidate = best + Math.trunc(packed / 100);
        if (candidate < previous) {
          distances -= (previous - candidate) * weight;
          const old = Math.trunc(parents / position) % 10;
          parents += (current - old) * position;
        }
      }
    }
  }
}
for (let destination = 5; destination <= 6; destination++) {
  let node = destination;
  let path = 0;
  let factor = 1;
  while (node > 0) {
    path += node * factor;
    factor *= 10;
    let rest = parents;
    for (let index = 1; index < node; index++) {
      rest = Math.trunc(rest / 10);
    }
    node = rest % 10;
  }
  console.log(path);
}`,
  // Recompute the minimum over the cut from the finalized tree into
  // the remaining vertices, without storing provisional distances.
  python: `distances = ${initial}
parents = 0
count = 1
while count < 6:
    best = 31
    chosen = 0
    node = 0
    unit = 0
    position = 0
    edge = 0
    while edge < 9:
${indent(lookup('edge', codes), 2)}
        target = packed % 10
        rest = packed // 10
        origin = rest % 10
        cost = rest // 10
        shift = origin
        left = distances
        while shift > 1:
            left = left // 32
            shift = shift - 1
        prefix = left % 32
        cost = cost + prefix
        if cost < best:
            shift = target
            scale = 1
            place = 1
            while shift > 1:
                scale = scale * 32
                place = place * 10
                shift = shift - 1
            right = distances // scale
            known = right % 32
            if known == 31:
                best = cost
                chosen = origin
                node = target
                unit = scale
                position = place
        edge = edge + 1
    if best < 31:
        diff = 31 - best
        delta = diff * unit
        distances = distances - delta
        term = chosen * position
        parents = parents + term
        output = chosen * 10
        output = output + node
        print(output)
    count = count + 1
destination = 5
while destination <= 6:
    current = destination
    path = current
    factor = 10
    while current > 1:
        rest = parents
        while current > 1:
            rest = rest // 10
            current = current - 1
        current = rest % 10
        contribution = current * factor
        path = path + contribution
        factor = factor * 10
    print(path)
    destination = destination + 1`,
};
