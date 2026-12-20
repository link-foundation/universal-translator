import { indent } from './primes.mjs';
import { select, lookup } from './packed.mjs';

const corners = Array.from({ length: 8 }, (_, i) => [
  i & 1,
  (i >> 1) & 1,
  i >> 2,
]);

export const rotatingCube = {
  pageid: 10610,
  revision: 419315,
  plot: { kind: 'mesh', model: 'cube', spin: true },
  expected: corners.flatMap(([x, y, z]) => [
    Math.round((2000 * (x - y)) / Math.SQRT2),
    816 * (x + y - 2 * z),
    577 * (2 * x + 2 * y + 2 * z - 3),
  ]),
  js: `for (let vertex = 0; vertex < 8; vertex++) {
  const x = 2 * (vertex % 2) - 1;
  const y = 2 * (Math.trunc(vertex / 2) % 2) - 1;
  const z = 2 * Math.trunc(vertex / 4) - 1;
  console.log(707 * (x - y));
  console.log(408 * (x + y - 2 * z));
  console.log(577 * (x + y + z));
}`,
  python: `layer = 0
while layer < 2:
    row = 0
    while row < 2:
        u = row * 1414
        a = 0 - u
        offset = layer * 1632
        rise = row * 816
        b = rise - offset
        level = layer + row
        climbed = level * 1154
        c = climbed - 1731
        side = 0
        while side < 2:
            print(a)
            print(b)
            print(c)
            a = a + 1414
            b = b + 816
            c = c + 1154
            side = side + 1
        row = row + 1
    layer = layer + 1`,
};

// Square pyramid on the first cube. Round its altitude 70 sqrt(2)
// to 99 to approximate an equilateral triangle on each roof face.
export const houseAndBars = {
  pageid: 14188,
  revision: 414037,
  plot: { kind: 'mesh', model: 'house' },
  expected: [140, 60, 100, 140, 180]
    .flatMap((height, i) => {
      const center = i === 0 ? -190 : 80 * i - 80;
      const half = i === 0 ? 70 : 25;
      return corners.flatMap(([x, y, z]) => [
        center + (2 * x - 1) * half,
        (2 * y - 1) * half,
        z * height - 110,
      ]);
    })
    .concat([-190, 0, 129]),
  js: `for (let block = 0; block < 5; block++) {
  let left = 80 * block - 105;
  let width = 50;
  let height = 20 + 40 * block;
  if (block === 0) {
    left = 0 - 260;
    width = 140;
    height = 140;
  }
  for (let i = 0; i < 8; i++) {
    console.log(left + width * (i % 2));
    console.log(width * (Math.trunc(i / 2) % 2) - Math.trunc(width / 2));
    console.log(height * Math.trunc(i / 4) - 110);
  }
}
console.log(0 - 190);
console.log(0);
console.log(140 + 99 - 110);`,
  python: `block = 0
center = 0 - 190
half = 70
top = 30
while block < 5:
    floor = 0 - 110
    left = center - half
    right = center + half
    layer = 0
    while layer < 2:
        y = 0 - half
        edge = 0
        while edge < 2:
            print(left)
            print(y)
            print(floor)
            print(right)
            print(y)
            print(floor)
            y = half
            edge = edge + 1
        floor = top
        layer = layer + 1
    if block == 0:
        center = 0 - 80
        top = 0 - 90
        half = 25
    center = center + 80
    top = top + 40
    block = block + 1
apex = 0 - 190
altitude = 140 * 707
rounded = altitude + 500
rise = rounded // 1000
peak = 30 + rise
print(apex)
middle = 0
print(middle)
print(peak)`,
};

// A swept wing, stabilizer and fin, reflected across the fuselage axis.
// The top and bottom keels join the nose to the tail.
const outline = [
  [45, 0, 0],
  [39, 4, 0],
  [23, 5, 0],
  [16, 5, 0],
  [-7, 44, 5],
  [-14, 44, 5],
  [-2, 5, 0],
  [-26, 3, 0],
  [-36, 16, 2],
  [-41, 16, 2],
  [-35, 2, 1],
  [-43, 0, 2],
  [-44, 0, 15],
  [-39, 0, 15],
  [-27, 0, 4],
  [25, 0, 5],
  [38, 0, 3],
  [45, 0, 0],
  [32, 0, -4],
  [-14, 0, -4],
  [-43, 0, 2],
];
const encode = ([x, y, z]) => x + 47 + 100 * y + 10000 * (z + 20);
const deltas = outline.map((point, i) =>
  point.map((n, j) => n - (outline[i - 1]?.[j] ?? 0))
);
export const aircraft = {
  pageid: 22224,
  revision: 420925,
  plot: { kind: 'mesh', model: 'aircraft', spin: true },
  expected: [1, -1].flatMap((side) =>
    outline.flatMap(([x, y, z]) => [x, side * y || 0, z])
  ),
  js: `for (let side = 0; side < 2; side++) {
  for (let i = 0; i < ${outline.length}; i++) {
    let packed = 0;
${indent(indent(select('i', outline.map(encode))))}
    const x = packed % 100 - 47;
    const y = Math.trunc(packed / 100) % 100;
    const z = Math.trunc(packed / 10000) - 20;
    console.log(x);
    console.log(0 + (1 - 2 * side) * y);
    console.log(z);
  }
}`,
  python: `side = 0
while side < 2:
    i = 0
    x = 0
    y = 0
    z = 0
    while i < ${outline.length}:
${indent(
  indent(
    lookup(
      'i',
      deltas.map(([x, y, z]) => encode([x, y + 50, z]))
    )
  )
)}
        a = packed % 100
        upper = packed // 100
        b = upper % 100
        c = upper // 100
        dx = a - 47
        dy = b - 50
        dz = c - 20
        if side == 1:
            dy = 0 - dy
        x = x + dx
        y = y + dy
        z = z + dz
        print(x)
        print(y)
        print(z)
        i = i + 1
    side = side + 1`,
};
