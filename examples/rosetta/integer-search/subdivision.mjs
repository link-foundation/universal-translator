import { indent } from './primes.mjs';
import { halfTurn } from './spirals.mjs';

// Traverse a level-three substitution tree to obtain independent points.
function trace(arrow) {
  const points = [0, 0];
  let x = 0;
  let y = 0;
  function draw(level, heading, sign) {
    if (level === 0) {
      x += Math.round(1000 * Math.cos((heading * Math.PI) / 3));
      y += Math.round(1000 * Math.sin((heading * Math.PI) / 3));
      points.push(x, y);
    } else if (arrow) {
      // Turn relative to the exit heading of the previous subcurve.
      heading = draw(level - 1, heading, -sign);
      heading = draw(level - 1, heading + sign, sign);
      heading = draw(level - 1, heading + sign, -sign);
    } else {
      for (const turn of [0, 1, -1, 0]) {
        draw(level - 1, heading + turn, sign);
      }
    }
    return heading;
  }
  draw(3, arrow ? 1 : 0, -1);
  return points;
}

const project = `let dx = 1000;
let dy = 0;
if (angle === 3) {
  dx = 0 - 1000;
}
if (angle % 3 === 1) {
  dx = 500;
}
if (angle % 3 === 2) {
  dx = 0 - 500;
}
if (angle > 3) {
  dx = 0 - dx;
}
if (angle % 3 !== 0) {
  dy = 866;
  if (angle > 3) {
    dy = 0 - 866;
  }
}
x += dx;
y += dy;
console.log(x);
console.log(y);`;
function subdivision(arrow) {
  const count = arrow ? 27 : 64;
  return {
    pageid: arrow ? 12767 : 11914,
    revision: arrow ? 416228 : 419340,
    plot: { kind: 'path' },
    expected: trace(arrow),
    js: `let x = 0;
let y = 0;
console.log(x);
console.log(y);
for (let index = 0; index < ${count}; index++) {
  let direction = 6;
${indent(
  arrow
    ? `let sign = 0 - 1;
let place = 9;
while (place > 0) {
  const part = Math.trunc(index / place) % 3;
  direction += sign * (part - 1);
  if (part !== 1) {
    sign = 0 - sign;
  }
  place = Math.trunc(place / 3);
}`
    : `let code = index;
while (code > 0) {
  const part = code % 4;
  if (part === 1) {
    direction++;
  }
  if (part === 2) {
    direction--;
  }
  code = Math.trunc(code / 4);
}`
)}
  const angle = direction % 6;
${indent(project)}
}`,
    // For the arrowhead, compose the transformations from the leaf
    // upward. For Koch, turn at the first nonzero base-four digit.
    python: `x = 0
y = 0
angle = 0
print(x)
print(y)
index = 0
while index < ${count}:
${indent(
  arrow
    ? `offset = 0
code = index
level = 0
while level < 3:
    part = code % 3
    if part != 1:
        offset = 0 - offset
    offset = offset + part
    offset = offset - 1
    code = code // 3
    level = level + 1
turn = 6 - offset
turn = turn * 2
angle = turn % 12`
    : `step = index
while step > 0:
    digit = step % 4
    step = step // 4
    if digit > 0:
        angle = angle + 2
        if digit == 2:
            angle = angle + 6
        angle = angle % 12
        step = 0`
)}
${indent(halfTurn)}
    x = x + dx
    y = y + dy
    print(x)
    print(y)
    index = index + 1`,
  };
}
export const koch = subdivision(false);
export const arrowhead = subdivision(true);
