import { pack } from './packed.mjs';

const edges = [
  [0, 1, 3],
  [0, 2, 2],
  [1, 2, -2],
  [2, 1, 3],
  [2, 3, 2],
];
const digits = (index, base, offset = 0) =>
  pack(
    edges.map((e) => e[index] + offset),
    base
  );
function distances() {
  const rows = Array.from({ length: 4 }, (_, i) =>
    Array.from({ length: 4 }, (_, j) => (i === j ? 0 : Infinity))
  );
  for (const [a, b, w] of edges) {
    rows[a][b] = w;
  }
  for (const row of rows) {
    for (const source of rows) {
      const offset = source[rows.indexOf(row)];
      for (let j = 0; j < 4; j++) {
        source[j] = Math.min(source[j], offset + row[j]);
      }
    }
  }
  return rows.flat().map((n) => (Number.isFinite(n) ? n : 99));
}

// Four base-128 distance slots, initially 8 for the potentials and
// 99 for unreachable vertices. Edge weights have bias 2.
export const johnson = {
  pageid: 21132,
  revision: 417399,
  expected: distances(),
  js: `let potentials = ${pack([8, 8, 8, 8], 128)};
let start = 1;
for (let phase = 0; phase < 5; phase++) {
  let distances = potentials;
  let used = 0;
  let origin = 0;
  if (phase > 0) {
    origin = Math.trunc(potentials / start) % 128;
    distances = ${pack([99, 99, 99, 99], 128)} - 99 * start;
  }
  for (let pass = 0; pass < 4; pass++) {
    let pick = 0;
    let best = 99;
    let slot = 1;
    for (let index = 0; index < 4; index++) {
      const current = Math.trunc(distances / slot) % 128;
      if (current < best && Math.trunc(used / slot) % 128 === 0) {
        best = current;
        pick = slot;
      }
      slot *= 128;
    }
    used += pick;
    let sources = ${digits(0, 4)};
    let targets = ${digits(1, 4)};
    let weights = ${digits(2, 8, 2)};
    for (let edge = 0; edge < 5; edge++) {
      let a = 1;
      let b = 1;
      for (let k = 0; k < sources % 4; k++) {
        a *= 128;
      }
      for (let l = 0; l < targets % 4; l++) {
        b *= 128;
      }
      const previous = Math.trunc(distances / b) % 128;
      let cost = weights % 8 - 2;
      if (phase > 0) {
        cost += Math.trunc(potentials / a) % 128 - Math.trunc(potentials / b) % 128;
      }
      const candidate = Math.trunc(distances / a) % 128 + cost;
      if ((phase === 0 || a === pick) && candidate < previous) {
        distances += (candidate - previous) * b;
      }
      sources = Math.trunc(sources / 4);
      targets = Math.trunc(targets / 4);
      weights = Math.trunc(weights / 8);
    }
  }
  if (phase === 0) {
    potentials = distances;
  }
  if (phase > 0) {
    let place = 1;
    for (let j = 0; j < 4; j++) {
      let distance = Math.trunc(distances / place) % 128;
      if (distance < 99) {
        distance += Math.trunc(potentials / place) % 128 - origin;
      }
      console.log(distance);
      place *= 128;
    }
    start *= 128;
  }
}`,
  // Independent Bellman-Ford sweeps, with signed path costs represented
  // by a common offset of 8. Supplies an oracle without reweighting.
  python: `start = 1
while start < 268435456:
    displacement = 91 * start
    values = ${pack([99, 99, 99, 99], 128)} - displacement
    sweep = 0
    while sweep < 3:
        sources = ${digits(0, 4)}
        targets = ${digits(1, 4)}
        weights = ${digits(2, 8, 2)}
        edge = 0
        while edge < 5:
            u = sources % 4
            v = targets % 4
            cost = weights % 8
            scan = values
            while u > 0:
                scan = scan // 128
                u = u - 1
            base = scan % 128
            scale = 1
            while v > 0:
                scale = scale * 128
                v = v - 1
            high = values // scale
            old = high % 128
            raw = base + cost
            newcost = raw - 2
            if base < 99:
                if newcost < old:
                    change = newcost - old
                    adjustment = change * scale
                    values = values + adjustment
            sources = sources // 4
            targets = targets // 4
            weights = weights // 8
            edge = edge + 1
        sweep = sweep + 1
    count = 0
    while count < 4:
        distance = values % 128
        if distance < 99:
            distance = distance - 8
        print(distance)
        values = values // 128
        count = count + 1
    start = start * 128`,
};
