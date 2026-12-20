import { pixels, rasterOutput, readOutput } from './raster.mjs';
import { pack } from './packed.mjs';

const outline = pixels([
  [1, 0],
  [2, 0],
  [3, 0],
  [0, 1],
  [4, 1],
  [0, 2],
  [4, 2],
  [0, 3],
  [4, 3],
  [1, 4],
  [2, 4],
  [3, 4],
]);

export const midpoint = {
  pageid: 1550,
  revision: 411660,
  expected: outline,
  js: `let image = 0;
let x = 2;
let y = 0;
let decision = 1 - x;
while (y <= x) {
  for (let octant = 0; octant < 8; octant++) {
    let a = x;
    let b = y;
    if (octant >= 4) {
      a = y;
      b = x;
    }
    if (octant % 2 === 1) {
      a = 0 - a;
    }
    if (octant % 4 >= 2) {
      b = 0 - b;
    }
    let place = 1;
    const offset = 12 + a + 5 * b;
    for (let step = 0; step < offset; step++) {
      place *= 2;
    }
    if (Math.trunc(image / place) % 2 === 0) {
      image += place;
    }
  }
  y++;
  if (decision >= 0) {
    x--;
    decision -= 2 * x;
  }
  decision += 2 * y + 1;
}
${rasterOutput}`,
  // Compare the squared distance at the next midpoint directly.
  python: `x = 2
y = 0
image = 0
while y <= x:
    position = 0
    bit = 1
    while position < 25:
        row = position // 5
        col = position % 5
        dx = col - 2
        dy = row - 2
        if dx < 0:
            dx = 0 - dx
        if dy < 0:
            dy = 0 - dy
        if dy > dx:
            swap = dx
            dx = dy
            dy = swap
        if dx == x:
            if dy == y:
                image = image + bit
        position = position + 1
        bit = bit * 2
    y = y + 1
    mid = x * 2
    mid = mid - 1
    horizontal = mid * mid
    vertical = y * y
    vertical = vertical * 4
    square = horizontal + vertical
    if square > 16:
        x = x - 1
${readOutput}`,
};

const wall = pack(
  outline.map((color) => color / 4),
  2
);
export const flood = {
  pageid: 1752,
  revision: 419295,
  expected: outline.map(
    (color, i) => color || (i % 5 > 0 && i % 5 < 4 && i > 4 && i < 20 ? 2 : 0)
  ),
  // Mark unset neighbors of every filled cell, taking care not to
  // connect the last column to the first column of another row.
  js: `const walls = ${wall};
let green = 4096;
let prior = 0;
while (green !== prior) {
  prior = green;
  let place = 1;
  for (let cell = 0; cell < 25; cell++) {
    if (Math.trunc(green / place) % 2 === 1) {
      for (let direction = 0; direction < 4; direction++) {
        let other = 0;
        if (direction === 0 && cell % 5 > 0) {
          other = Math.trunc(place / 2);
        }
        if (direction === 1 && cell % 5 < 4) {
          other = place * 2;
        }
        if (direction === 2 && cell >= 5) {
          other = Math.trunc(place / 32);
        }
        if (direction === 3 && cell < 20) {
          other = place * 32;
        }
        if (other > 0) {
          if (Math.trunc((green + walls) / other) % 2 === 0) {
            green += other;
          }
        }
      }
    }
    place *= 2;
  }
}
let red = walls;
for (let index = 0; index < 25; index++) {
  console.log(4 * (red % 2) + 2 * (green % 2));
  green = Math.trunc(green / 2);
  red = Math.trunc(red / 2);
}`,
  // Simultaneous growth. Test the previous frontier from every empty pixel.
  python: `red = ${wall}
filled = 4096
old = 0
while filled != old:
    old = filled
    occupied = old + red
    position = 0
    mask = 1
    while position < 25:
        tail = occupied // mask
        taken = tail % 2
        if taken == 0:
            touches = 0
            column = position % 5
            if column > 0:
                left = mask // 2
                bits = old // left
                touches = bits % 2
            if column < 4:
                right = mask * 2
                bits = old // right
                edge = bits % 2
                touches = touches + edge
            if position > 4:
                above = mask // 32
                bits = old // above
                edge = bits % 2
                touches = touches + edge
            if position < 20:
                below = mask * 32
                bits = old // below
                edge = bits % 2
                touches = touches + edge
            if touches > 0:
                filled = filled + mask
        position = position + 1
        mask = mask * 2
position = 0
while position < 25:
    boundary = red % 2
    interior = filled % 2
    rgb = boundary * 4
    paint = interior * 2
    rgb = rgb + paint
    print(rgb)
    red = red // 2
    filled = filled // 2
    position = position + 1`,
};
