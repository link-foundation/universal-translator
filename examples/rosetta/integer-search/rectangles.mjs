import { pack } from './packed.mjs';

const rectangle = [
  [2, 0, 7],
  [6, 1, 3],
];
const samples = [
  [
    [
      [1, 2],
      [3, 4],
    ],
    [
      [0, 5],
      [6, 7],
    ],
  ],
  [
    [
      [0, 1, 0],
      [1, 1, 1],
      [0, 1, 0],
    ],
    [
      [1, 1, 1, 1],
      [1, 0, 0, 1],
      [1, 1, 1, 1],
    ],
  ],
];

function product([left, right]) {
  return left.flatMap((row) =>
    right.flatMap((line) => row.flatMap((a) => line.map((b) => a * b)))
  );
}

// The two examples fit in base 8 and base 2 respectively. Store them
// least significant cell first in JS, most significant first in Python.
function parameters(reverse) {
  return samples.map(([a, b], i) => {
    const base = i === 0 ? 8 : 2;
    const encode = (m) => pack(reverse ? m.flat().reverse() : m.flat(), base);
    return {
      base,
      left: encode(a),
      right: encode(b),
      ...(reverse
        ? { top: base ** (a.flat().length - 1) }
        : { height: a.length }),
      width: a[0].length,
      ...(reverse
        ? { head: base ** (b.flat().length - 1) }
        : { rows: b.length }),
      cols: b[0].length,
    };
  });
}
const [first, second] = parameters(false);
const [low, high] = parameters(true);
function assignments(values, prefix, suffix, spaces) {
  return Object.entries(values)
    .map(
      ([name, value]) =>
        `${' '.repeat(spaces) + prefix + name} = ${value}${suffix}`
    )
    .join('\n');
}

export const rectangles = [
  {
    pageid: 900,
    shapes: [[rectangle[0].length, rectangle.length]],
    revision: 420421,
    expected: rectangle[0].flatMap((_, i) => rectangle.map((row) => row[i])),
    js: `let packed = ${pack(rectangle.flat(), 8)};
let rows = ${rectangle.length};
let cols = ${rectangle[0].length};
let stride = 1;
for (let i = 0; i < cols; i++) {
  stride *= 8;
}
let offset = 1;
for (let col = 0; col < cols; col++) {
  let place = offset;
  for (let row = 0; row < rows; row++) {
    console.log(Math.trunc(packed / place) % 8);
    place *= stride;
  }
  offset *= 8;
}`,
    python: `packed = ${pack(rectangle.flat().reverse(), 10)}
rows = ${rectangle.length}
cols = ${rectangle[0].length}
area = rows * cols
pos = 0
while pos < area:
    row = pos % rows
    col = pos // rows
    start = row * cols
    cell = start + col
    steps = area - cell
    digits = packed
    while steps > 1:
        digits = digits // 10
        steps = steps - 1
    item = digits % 10
    print(item)
    pos = pos + 1`,
  },
  {
    pageid: 11611,
    shapes: samples.map(([a, b]) => [
      a.length * b.length,
      a[0].length * b[0].length,
    ]),
    revision: 414296,
    expected: samples.flatMap(product),
    js: `for (let sample = 0; sample < 2; sample++) {
${assignments(first, 'let ', ';', 2)}
  if (sample === 1) {
${assignments(second, '', ';', 4)}
  }
  for (let y = 0; y < height * rows; y++) {
    for (let x = 0; x < width * cols; x++) {
      let a = Math.trunc(y / rows) * width + Math.trunc(x / cols);
      let b = y % rows * cols + x % cols;
      let outer = left;
      let inner = right;
      while (a > 0) {
        outer = Math.trunc(outer / base);
        a--;
      }
      while (b > 0) {
        inner = Math.trunc(inner / base);
        b--;
      }
      console.log(outer % base * (inner % base));
    }
  }
}`,
    python: `sample = 0
while sample < 2:
${assignments(low, '', '', 4)}
    if sample == 1:
${assignments(high, '', '', 8)}
    anchor = 0
    place = 0
    while top > 0:
        start = head
        while start > 0:
            anchor = top
            column = 0
            while column < width:
                outer = left // anchor
                outer = outer % base
                place = start
                offset = 0
                while offset < cols:
                    inner = right // place
                    inner = inner % base
                    item = outer * inner
                    print(item)
                    place = place // base
                    offset = offset + 1
                anchor = anchor // base
                column = column + 1
            start = place
        top = anchor
    sample = sample + 1`,
  },
];
