import { pack } from './packed.mjs';

// The six distinct costs are 1..6. Each endpoint is a digit
// position in the base-five component map, numbered from vertex 1.
const edges = [
  [1, 2],
  [3, 4],
  [1, 4],
  [2, 3],
  [1, 3],
  [2, 4],
];
const positions = edges.map((pair) => pair.map((v) => 5 ** (v - 1)));
const starts = pack(
  positions.map(([from]) => from),
  32
);
const ends = pack(
  positions.map(([, to]) => to),
  32 * 4
);
// Three seven-bit positions fit together, so split the destinations.
const lower = ends % 128 ** 3;
const upper = Math.trunc(ends / 128 ** 3);
const initial = pack([1, 2, 3, 4], 5);
export const boruvka = {
  pageid: 21131,
  revision: 417160,
  expected: [1, 2, 3, 6],
  // Find each tree's cheapest outgoing edge using a snapshot.
  // Merge live components only if the edge hasn't already been taken.
  js: `let forest = ${initial};
let trees = 4;
let total = 0;
while (trees > 1) {
  const snapshot = forest;
  for (let group = 1; group <= 4; group++) {
    let source = ${starts};
    let target = ${lower};
    let cost = 1;
    let found = 0;
    while (cost <= 6 && found === 0) {
      if (cost === 4) {
        target = ${upper};
      }
      const left = source % 32;
      const right = target % 128;
      const a = Math.trunc(snapshot / left) % 5;
      const b = Math.trunc(snapshot / right) % 5;
      if (a !== b && (a === group || b === group)) {
        found = 1;
        const x = Math.trunc(forest / left) % 5;
        const y = Math.trunc(forest / right) % 5;
        if (x !== y) {
          trees--;
          total += cost;
          console.log(cost);
          for (let place = 1; place <= 125; place *= 5) {
            if (Math.trunc(forest / place) % 5 === y) {
              forest += (x - y) * place;
            }
          }
        }
      }
      cost++;
      source = Math.trunc(source / 32);
      target = Math.trunc(target / 128);
    }
  }
}
console.log(total);`,
  // Scan the edges once per phase, taking each component's first
  // crossing edge. Zero its labels in pending when it has chosen.
  python: `forest = ${initial}
trees = 4
total = 0
while trees > 1:
    snapshot = forest
    pending = forest
    source = ${starts}
    target = ${lower}
    cost = 1
    while cost <= 6:
        if cost == 4:
            target = ${upper}
        left = source % 32
        right = target % 128
        a = snapshot // left
        a = a % 5
        b = snapshot // right
        b = b % 5
        if a != b:
            x = pending // left
            x = x % 5
            y = pending // right
            y = y % 5
            needed = x + y
            if needed > 0:
                print(cost)
                total = total + cost
                trees = trees - 1
                u = forest // left
                u = u % 5
                v = forest // right
                v = v % 5
                place = 125
                while place > 0:
                    old = snapshot // place
                    old = old % 5
                    value = pending // place
                    value = value % 5
                    remove = value * place
                    if old == a:
                        pending = pending - remove
                    if old == b:
                        pending = pending - remove
                    label = forest // place
                    label = label % 5
                    if label == u:
                        delta = v - u
                        delta = delta * place
                        forest = forest + delta
                    place = place // 5
        source = source // 32
        target = target // 128
        cost = cost + 1
print(total)`,
};
