import { drawLine, pixels, rasterOutput, readOutput } from './raster.mjs';

// Sample at 0, 1/4, 1/2, 3/4 and 1. Both curves have the same
// endpoints. Their rounded x coordinates are 0, 1, 2, 3 and 4.
function curve(cubic) {
  const coordinates = cubic
    ? `const x = Math.trunc((3 * s * s * t + 9 * s * t * t + 4 * t * t * t + 32) / 64);
  const y = Math.trunc((4 * s * s * s + 4 * t * t * t + 32) / 64);`
    : `const x = Math.trunc((4 * s * t + 4 * t * t + 8) / 16);
  const y = Math.trunc((4 * s * s + 4 * t * t + 8) / 16);`;
  const js = `${drawLine}
let image = 0;
let lastx = 0;
let lasty = 4;
for (let t = 1; t <= 4; t++) {
  const s = 4 - t;
  ${coordinates}
  image = drawLine(image, lastx, lasty, x, y);
  lastx = x;
  lasty = y;
}
${rasterOutput}`;
  // Independent evaluation of the expanded polynomial in centered
  // coordinates, stepping in y and including the far endpoint.
  const polynomial = cubic
    ? `value = square * 3
    value = value + 6
    end = value // 4`
    : `value = square + 5
    end = value // 2`;
  const python = `image = 1048576
y = 4
x = 1
while x <= 4:
    delta = x - 2
    square = delta * delta
    ${polynomial}
    direction = 1
    if y > end:
        direction = 0 - 1
    while y != end:
        y = y + direction
        address = y * 5
        address = address + x
        place = 1
        while address > 0:
            place = place * 2
            address = address - 1
        image = image + place
    x = x + 1
${readOutput}`;
  return { js, python };
}

export const bezierQuadratic = {
  pageid: 1545,
  revision: 419294,
  expected: pixels([
    [0, 4],
    [1, 3],
    [2, 2],
    [3, 3],
    [4, 4],
  ]),
  ...curve(false),
};
export const bezierCubic = {
  pageid: 1551,
  revision: 419293,
  expected: pixels([
    [0, 4],
    [1, 3],
    [1, 2],
    [2, 1],
    [3, 2],
    [4, 3],
    [4, 4],
  ]),
  ...curve(true),
};
