// Parameter t = index / 40, with both coordinates scaled by 20.
export const threePoints = {
  pageid: 12130,
  revision: 419961,
  plot: { kind: 'path' },
  expected: Array.from({ length: 41 }, (_, i) => [
    Math.round(200 + 85 * i + (i * i) / 4),
    Math.round(200 + (19 * i * (40 - i)) / 2),
  ]).flat(),
  js: `function curve(index, start, middle, finish) {
  const a = (index - 20) * (index - 40) * start;
  const b = 2 * index * (40 - index) * middle;
  const c = index * (index - 20) * finish;
  return Math.trunc((a + b + c + 20) / 40);
}
for (let index = 0; index <= 40; index++) {
  for (let axis = 0; axis < 2; axis++) {
    let middle = 100;
    let finish = 200;
    if (axis === 1) {
      middle = 200;
      finish = 10;
    }
    console.log(curve(index, 10, middle, finish));
  }
}`,
  // Forward differences on coordinates in eightieths.
  python: `x = 800
y = 800
dx = 341
dy = 1482
index = 0
while index <= 40:
    a = x + 2
    a = a // 4
    b = y + 2
    b = b // 4
    print(a)
    print(b)
    x = x + dx
    y = y + dy
    dx = dx + 2
    dy = dy - 76
    index = index + 1`,
};

const vectors = [
  [2, 1, 3],
  [4, 3, 7],
  [3, 4, 0],
];
export const rodrigues = {
  pageid: 13906,
  revision: 420885,
  expected: vectors.flatMap(([x, y, z]) => [
    9 * x + 12 * y + 20 * z,
    12 * x + 16 * y - 15 * z,
    15 * y - 20 * x,
  ]),
  js: `for (let sample = 0; sample < 3; sample++) {
  let x = 2;
  let y = 1;
  let z = 3;
  if (sample === 1) {
    x = 4;
    y = 3;
    z = 7;
  }
  if (sample === 2) {
    x = 3;
    y = 4;
    z = 0;
  }
  const a = 3;
  const b = 4;
  const dot = a * x + b * y;
  const crossX = b * z;
  const crossY = 0 - a * z;
  const crossZ = a * y - b * x;
  console.log(5 * crossX + a * dot);
  console.log(5 * crossY + b * dot);
  console.log(5 * crossZ);
}`,
  // Resolve along (3,4,0), (-4,3,0) and (0,0,5), then swap
  // the latter two coordinates and negate the new transverse one.
  python: `data = 43734312
index = 0
while index < 3:
    x = data % 10
    data = data // 10
    y = data % 10
    data = data // 10
    z = data % 10
    data = data // 10
    u = 9 * x
    v = 12 * y
    w = 20 * z
    first = u + v
    first = first + w
    u = 12 * x
    v = 16 * y
    w = 15 * z
    second = u + v
    second = second - w
    u = 15 * y
    v = 20 * x
    third = u - v
    print(first)
    print(second)
    print(third)
    index = index + 1`,
};
