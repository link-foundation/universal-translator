import { chunks, select, lookup, pack } from './packed.mjs';
import { indent, sequence } from './primes.mjs';

const clouds = [
  [[1], [2], [3]],
  [
    [8, 2],
    [0, 0],
  ],
  [
    [5, 5, 0],
    [10, 10, 0],
  ],
  [
    [1, 3.1, 6.5],
    [-2, -5, 3.4],
    [-7, -4, 9],
    [2, 0, 3],
  ],
  [
    [0, 0, 0, 0, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 1, 0, 0],
    [0, 1, 0, 0, 0],
  ],
];
const axes = clouds.flatMap((points) =>
  points[0].map((_, i) => points.map((p) => Math.round(p[i] * 10)))
);
const columns = axes.map((items) =>
  pack(
    items.map((n) => n + 71),
    172
  )
);
const rows = clouds.flatMap((points) =>
  points.flat().map((n) => Math.round(n * 10) + 71)
);

export const centroid = {
  pageid: 18894,
  revision: 420796,
  expected: [
    2000, 4000, 1000, 7500, 7500, 0, -1500, -1475, 5475, 0, 250, 250, 250, 250,
  ],
  // Average a nonempty coordinate column in tenths. Return exact
  // thousandths for the specified inputs, including the negative axis.
  js: `function mean(column) {
  let rest = column;
  let count = 0;
  let sum = 0;
  while (rest > 0) {
    sum += rest % 172 - 71;
    count++;
    rest = Math.trunc(rest / 172);
  }
  return Math.trunc((sum * 100) / count);
}
for (let index = 0; index < ${axes.length}; index++) {
  let packed = 0;
${indent(select('index', columns))}
  console.log(mean(packed));
}`,
  // Visit row-major points by stride, independently of column packing.
  python: `dimensions = ${pack(
    clouds.map((points) => points[0].length),
    10
  )}
counts = ${pack(
    clouds.map((points) => points.length),
    10
  )}
offset = 0
while dimensions > 0:
    width = dimensions % 10
    count = counts % 10
    axis = 0
    while axis < width:
        index = offset + axis
        total = 0
        remaining = count
        while remaining > 0:
            group = index // 4
${indent(lookup('group', chunks(rows, 4, 172)), 3)}
            shift = index % 4
            while shift > 0:
                packed = packed // 172
                shift = shift - 1
            value = packed % 172
            value = value - 71
            total = total + value
            index = index + width
            remaining = remaining - 1
        total = total * 100
        value = total // count
        print(value)
        axis = axis + 1
    group = width * count
    offset = offset + group
    dimensions = dimensions // 10
    counts = counts // 10`,
};

const dimensions = [1, 3, 5];
export const identity = {
  pageid: 8600,
  revision: 418401,
  shapes: dimensions.map((size) => [size, size]),
  expected: dimensions.flatMap((size) =>
    sequence(size * size, 0).map((index) => Number(index % (size + 1) === 0))
  ),
  js: `let orders = ${pack(dimensions, 10)};
while (orders > 0) {
  const size = orders % 10;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let value = 0;
      if (x === y) {
        value = 1;
      }
      console.log(value);
    }
  }
  orders = Math.trunc(orders / 10);
}`,
  python: `side = 1
while side <= 5:
    area = side * side
    nextone = 0
    index = 0
    while index < area:
        value = 0
        if index == nextone:
            value = 1
            nextone = nextone + side
            nextone = nextone + 1
        print(value)
        index = index + 1
    side = side + 2`,
};
