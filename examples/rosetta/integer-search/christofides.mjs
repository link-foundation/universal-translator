import { pack } from './packed.mjs';

// For these metrics all three center edges are strictly cheaper than
// any leaf-to-leaf edge. They are the unique MST by the cut property,
// making all four vertices odd. Index each outer edge by the omitted
// leaf, so choosing the center partner also picks the opposite pair.
const examples = [
  [
    [3, 4, 5],
    [8, 6, 6],
  ],
  [
    [4, 4, 4],
    [5, 7, 6],
  ],
  [
    [5, 5, 4],
    [8, 8, 6],
  ],
];
function tour([spokes, rim]) {
  const costs = spokes.map((w, i) => w + rim[i]);
  const partner = costs.indexOf(Math.min(...costs));
  const order = [partner, (partner + 1) % 3, (partner + 2) % 3];
  const length =
    spokes[order[0]] + rim[order[2]] + rim[order[0]] + spokes[order[2]];
  return [0, ...order.map((i) => i + 1), 0, length];
}
const digits = (index) =>
  pack(
    examples.flatMap((row) => row[index]),
    10
  );

export const christofides = {
  pageid: 21116,
  revision: 417189,
  expected: examples.flatMap(tour),
  js: `let spokes = ${digits(0)};
let rim = ${digits(1)};
for (let graph = 0; graph < 3; graph++) {
  let best = 99;
  let partner = 0;
  let unit = 1;
  for (let leaf = 1; leaf <= 3; leaf++) {
    const cost = Math.trunc(spokes / unit) % 10 + Math.trunc(rim / unit) % 10;
    if (cost < best) {
      best = cost;
      partner = leaf;
    }
    unit *= 10;
  }
  let previous = 0;
  let length = 0;
  console.log(0);
  for (let step = 1; step <= 5; step++) {
    let next = 0;
    if (step === 1) {
      next = partner;
    }
    if (step === 3 || step === 4) {
      next = (partner + step - 3) % 3 + 1;
    }
    if (step !== 2) {
      let distances = spokes;
      let key = previous + next;
      if (previous > 0 && next > 0) {
        key = 6 - previous - next;
        distances = rim;
      }
      while (key > 1) {
        distances = Math.trunc(distances / 10);
        key--;
      }
      length += distances % 10;
      previous = next;
      console.log(next);
    }
  }
  console.log(length);
  spokes = Math.trunc(spokes / 1000);
  rim = Math.trunc(rim / 1000);
}`,
  python: `inner = ${digits(0)}
outer = ${digits(1)}
zero = 0
while inner > 0:
    a = inner % 10
    inner = inner // 10
    b = inner % 10
    inner = inner // 10
    c = inner % 10
    inner = inner // 10
    x = outer % 10
    outer = outer // 10
    y = outer % 10
    outer = outer // 10
    z = outer % 10
    outer = outer // 10
    first = a + x
    second = b + y
    third = c + z
    start = 1
    best = first
    weight = first + third
    if second < best:
        start = 2
        best = second
        weight = second + first
    if third < best:
        start = 3
        weight = third + second
    print(zero)
    print(start)
    digit = start % 3
    middle = digit + 1
    print(middle)
    digit = middle % 3
    last = digit + 1
    print(last)
    print(zero)
    print(weight)`,
};
