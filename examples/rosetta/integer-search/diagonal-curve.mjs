// One side consists of four smaller sides joined by three strokes.
// In Cartesian coordinates a positive quarter turn is counterclockwise.
function vertices(order) {
  let x = 0;
  let y = 0;
  const points = [x, y];
  function step(angle, length = Math.SQRT2) {
    x += Math.round(Math.cos(angle) * length);
    y += Math.round(Math.sin(angle) * length);
    points.push(x, y);
  }
  function side(depth, angle) {
    if (depth === 0) {
      return;
    }
    side(depth - 1, angle);
    step(angle + Math.PI / 4);
    side(depth - 1, angle + Math.PI / 2);
    step(angle, 2);
    side(depth - 1, angle - Math.PI / 2);
    step(angle - Math.PI / 4);
    side(depth - 1, angle);
  }
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    side(order, angle);
    step(angle + Math.PI / 4);
  }
  return points;
}

export const diagonalCurve = {
  pageid: 12774,
  revision: 417761,
  plot: { kind: 'path' },
  expected: vertices(3),
  // Descend from the side to the connector containing this stroke.
  js: `let x = 0;
let y = 0;
console.log(x);
console.log(y);
for (let index = 0; index < 256; index++) {
  let turns = Math.trunc(index / 64) + 4;
  let dx = 1;
  let dy = 1;
  let remaining = index % 64;
  let size = 16;
  while (size > 0) {
    const child = Math.trunc(remaining / size);
    remaining = remaining % size;
    if (remaining === size - 1 && child !== 3) {
      if (child === 1) {
        dx = 2;
        dy = 0;
      }
      if (child === 2) {
        dy = 0 - 1;
      }
      size = 0;
    } else {
      if (child === 1) {
        turns++;
      }
      if (child === 2) {
        turns--;
      }
      size = Math.trunc(size / 4);
    }
  }
  turns = turns % 4;
  while (turns > 0) {
    const saved = dx;
    dx = 0 - dy;
    dy = saved;
    turns--;
  }
  x += dx;
  y += dy;
  console.log(x);
  console.log(y);
}`,
  // Ascend from the leaf. Trailing threes finish a child without
  // drawing a connector. The first other digit selects the stroke.
  python: `x = 0
y = 0
print(x)
print(y)
index = 0
while index < 256:
    code = index % 64
    turns = index // 64
    turns = turns + 4
    remaining = 3
    stroke = 3
    while remaining > 0:
        digit = code % 4
        code = code // 4
        if stroke != 3:
            if digit == 1:
                turns = turns + 1
            if digit == 2:
                turns = turns - 1
        if stroke == 3:
            stroke = digit
        remaining = remaining - 1
    dx = 1
    dy = 1
    if stroke == 1:
        dx = 2
        dy = 0
    if stroke == 2:
        dy = 0 - 1
    turns = turns % 4
    while turns > 0:
        saved = dy
        dy = dx
        dx = 0 - saved
        turns = turns - 1
    x = x + dx
    y = y + dy
    print(x)
    print(y)
    index = index + 1`,
};
