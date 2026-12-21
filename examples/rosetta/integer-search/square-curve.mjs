// Four smaller paths joined by two elbows and a corner. An order-n
// side contains 4 * length(n-1) + 8 unit strokes and has no net turn.
function square(order) {
  const points = [0, 0];
  function step(angle) {
    points.push(
      points.at(-2) + Math.round(Math.cos((angle * Math.PI) / 2)),
      points.at(-1) + Math.round(Math.sin((angle * Math.PI) / 2))
    );
  }
  function side(depth, angle) {
    if (depth === 0) {
      return;
    }
    const sub = (turn) => side(depth - 1, angle + turn);
    sub(0);
    step(angle);
    step(angle - 1);
    step(angle);
    sub(-1);
    step(angle - 1);
    step(angle);
    sub(1);
    step(angle + 1);
    step(angle);
    step(angle + 1);
    sub(0);
  }
  for (const direction of [0, 2]) {
    step(direction);
    side(order, direction + 1);
    step(direction + 1);
  }
  return points;
}

export const squareCurve = {
  pageid: 12766,
  revision: 416227,
  plot: { kind: 'path' },
  expected: square(3),
  // Locate the stroke in a nested side or its connecting elbow.
  js: `let x = 0;
let y = 0;
console.log(x);
console.log(y);
for (let index = 0; index < 340; index++) {
  let direction = 4 + 2 * Math.trunc(index / 170);
  let offset = index % 170 - 1;
  if (offset >= 0) {
    direction++;
  }
  let size = 168;
  while (offset >= 0 && offset < size) {
    const child = Math.trunc((size - 8) / 4);
    if (offset >= child) {
      offset -= child;
      if (offset < 3) {
        direction -= offset % 2;
        offset = 0 - 1;
      } else {
        offset -= 3;
        if (offset <= child) {
          direction--;
        } else {
          offset -= child + 2;
          if (offset >= 0 && offset <= child) {
            direction++;
          } else {
            offset -= child + 3;
            if (offset === 0 - 1) {
              direction++;
            }
          }
        }
      }
    }
    size = child;
  }
  const angle = direction % 4;
  if (angle === 0) {
    x++;
  }
  if (angle === 1) {
    y++;
  }
  if (angle === 2) {
    x--;
  }
  if (angle === 3) {
    y--;
  }
  console.log(x);
  console.log(y);
}`,
  // The sequence of turns after the strokes of a half is a palindrome.
  // Fold it at the centre, then skip the preceding subpath and elbow.
  python: `x = 0
y = 0
dx = 1
dy = 0
print(x)
print(y)
index = 0
while index < 340:
    x = x + dx
    y = y + dy
    print(x)
    print(y)
    slot = index % 170
    slot = slot - 1
    size = 168
    spin = 1
    while 0 <= slot:
        mirror = size - 1
        mirror = mirror - slot
        if mirror < slot:
            slot = mirror
        size = size - 8
        size = size // 4
        if size <= slot:
            slot = slot - size
            if slot == 0:
                spin = 0 - 1
            if slot == 2:
                spin = 0 - 1
            slot = slot - 3
            if slot == size:
                slot = 0 - 1
    saved = dx
    dx = 0 - dy
    dx = dx * spin
    dy = saved * spin
    index = index + 1`,
};
