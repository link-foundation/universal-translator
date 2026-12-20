import { pack } from './packed.mjs';

const pixels = [2, 4, 0, 1, 7, 5, 0, 3, 2];
const box = Array(9).fill(1);
const edges = [0, -1, 0, -1, 4, -1, 0, -1, 0];
const kernel = (weights) =>
  pack(
    weights.map((weight) => weight + 1),
    10
  );
const expected = [box, edges].flatMap((weights) =>
  pixels.map((_, i) =>
    weights.reduce((sum, w, j) => {
      const x = (i % 3) + (j % 3) - 1;
      const y = Math.floor(i / 3) + Math.floor(j / 3) - 1;
      return (
        sum + (x < 0 || x > 2 || y < 0 || y > 2 ? 0 : w * pixels[3 * y + x])
      );
    }, 0)
  )
);

export const convolution = {
  pageid: 1560,
  revision: 418226,
  expected,
  js: `function filter(image, kernel, index) {
  let mask = kernel;
  let value = 0;
  for (let cell = 0; cell < 9; cell++) {
    const weight = mask % 10 - 1;
    mask = Math.trunc(mask / 10);
    const x = index % 3 + cell % 3 - 1;
    const y = Math.trunc(index / 3) + Math.trunc(cell / 3) - 1;
    if (0 <= x) {
      if (x < 3) {
        if (0 <= y) {
          if (y < 3) {
            let buffer = image;
            for (let skip = 0; skip < y * 3 + x; skip++) {
              buffer = Math.trunc(buffer / 8);
            }
            value += weight * (buffer % 8);
          }
        }
      }
    }
  }
  return value;
}
for (let index = 0; index < 18; index++) {
  let weights = ${kernel(box)};
  if (index > 8) {
    weights = ${kernel(edges)};
  }
  console.log(filter(${pack(pixels, 8)}, weights, index % 9));
}`,
  // Compare each source cell with the output cell. The box is the
  // Chebyshev neighborhood and the Laplacian uses Manhattan neighbors.
  python: `index = 0
while index < 18:
    pos = index % 9
    x = pos % 3
    y = pos // 3
    image = ${pack(pixels, 8)}
    source = 0
    total = 0
    while source < 9:
        sample = image % 8
        image = image // 8
        u = source % 3
        v = source // 3
        dx = x - u
        dy = y - v
        xx = dx * dx
        yy = dy * dy
        distance = xx + yy
        if index < 9:
            if distance <= 2:
                total = total + sample
        if index > 8:
            if distance == 0:
                center = sample * 4
                total = total + center
            if distance == 1:
                total = total - sample
        source = source + 1
    print(total)
    index = index + 1`,
};
