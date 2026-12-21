import { indent } from './primes.mjs';
import { directions, halfTurn } from './spirals.mjs';

function branches() {
  const points = [];
  function branch(index, x, y, angle, length) {
    const u = x + length * Math.round(1000 * Math.cos((Math.PI * angle) / 6));
    const v = y + length * Math.round(1000 * Math.sin((Math.PI * angle) / 6));
    points[index - 1] = [x, y, u, v];
    if (length > 1) {
      branch(2 * index, u, v, angle - 1, length / 2);
      branch(2 * index + 1, u, v, angle + 1, length / 2);
    }
  }
  branch(1, 0, 0, 3, 16);
  return points.flat();
}

export const fractalTree = {
  pageid: 4791,
  revision: 419323,
  plot: { kind: 'segments' },
  expected: branches(),
  js: `for (let index = 1; index < 32; index++) {
  let x = 0;
  let y = 0;
  let place = 1;
  while (place * 2 <= index) {
    place *= 2;
  }
  let angle = 3;
  let length = 16;
  while (place > 0) {
${indent(indent(directions))}
    if (place === 1) {
      console.log(x);
      console.log(y);
    }
    x += length * dx;
    y += length * dy;
    length = Math.trunc(length / 2);
    place = Math.trunc(place / 2);
    if (place > 0) {
      const turn = Math.trunc(index / place) % 2;
      angle = (angle + 11 + 2 * turn) % 12;
    }
  }
  console.log(x);
  console.log(y);
}`,
  // Work back up the tree from each branch to the trunk.
  python: `index = 1
while index < 32:
    node = index
    length = 16
    direction = 15
    while node > 1:
        side = node % 2
        turn = side * 2
        direction = direction + turn
        direction = direction - 1
        length = length // 2
        node = node // 2
    node = index
    x = 0
    y = 0
    vx = 0
    vy = 0
    while node > 0:
        angle = direction % 12
${indent(indent(halfTurn))}
        u = length * dx
        v = length * dy
        if node == index:
            vx = u
            vy = v
        if node < index:
            x = x + u
            y = y + v
        side = node % 2
        turn = side * 2
        direction = direction - turn
        direction = direction + 1
        length = length * 2
        node = node // 2
    print(x)
    print(y)
    x = x + vx
    y = y + vy
    print(x)
    print(y)
    index = index + 1`,
};
