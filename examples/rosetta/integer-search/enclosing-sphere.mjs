import { pack } from './packed.mjs';
const points = [
  [2, 3, 2],
  [0, 0, 0],
  [4, 2, 2],
  [4, 4, 2],
];
const cloud = pack(points.flat(), 5);

// Search for the diameter pair and certify that its midpoint covers
// the whole cloud. Center and radius are printed in doubled units.
export const enclosingSphere = {
  pageid: 13107,
  revision: 416971,
  expected: [4, 4, 2, 6],
  js: `let cloud = ${cloud};
let best = 0;
let x = 0;
let y = 0;
let z = 0;
for (let i = 0; i < 4; i++) {
  const a = cloud % 5;
  const b = Math.trunc(cloud / 5) % 5;
  const c = Math.trunc(cloud / 25) % 5;
  cloud = Math.trunc(cloud / 125);
  let other = cloud;
  for (let j = i + 1; j < 4; j++) {
    const u = other % 5;
    const v = Math.trunc(other / 5) % 5;
    const w = Math.trunc(other / 25) % 5;
    other = Math.trunc(other / 125);
    const square = (a - u) * (a - u) + (b - v) * (b - v) + (c - w) * (c - w);
    if (square > best) {
      best = square;
      x = a + u;
      y = b + v;
      z = c + w;
    }
  }
}
cloud = ${cloud};
let valid = 1;
for (let index = 0; index < 4; index++) {
  const dx = x - 2 * (cloud % 5);
  const dy = y - 2 * (Math.trunc(cloud / 5) % 5);
  const dz = z - 2 * (Math.trunc(cloud / 25) % 5);
  cloud = Math.trunc(cloud / 125);
  if (dx * dx + dy * dy + dz * dz > best) {
    valid = 0;
  }
}
let diameter = 0;
while (diameter * diameter < best) {
  diameter++;
}
if (diameter * diameter === best) {
  if (valid === 1) {
    console.log(x);
    console.log(y);
    console.log(z);
    console.log(diameter);
  }
}`,
  // Exhaustive minimax search over the integer bounding box.
  python: `index = 0
best = 100
horizontal = 0
vertical = 0
depth = 0
while index < 75:
    x = index % 5
    row = index // 5
    y = row % 5
    z = row // 5
    data = ${cloud}
    maximum = 0
    count = 0
    while count < 4:
        a = data % 5
        data = data // 5
        b = data % 5
        data = data // 5
        c = data % 5
        data = data // 5
        dx = x - a
        dy = y - b
        dz = z - c
        xx = dx * dx
        yy = dy * dy
        zz = dz * dz
        square = xx + yy
        square = square + zz
        if square > maximum:
            maximum = square
        count = count + 1
    if maximum < best:
        best = maximum
        horizontal = x * 2
        vertical = y * 2
        depth = z * 2
    index = index + 1
radius = 0
test = 0
while test < best:
    radius = radius + 1
    test = radius * radius
diameter = radius * 2
print(horizontal)
print(vertical)
print(depth)
print(diameter)`,
};
