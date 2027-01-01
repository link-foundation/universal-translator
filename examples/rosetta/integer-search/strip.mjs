import assert from 'node:assert/strict';
import { sampler } from './sampling.mjs';

// Each 25-bit word contains the next 25 monochrome pixels, high bit first.
// Use exact integer arithmetic for the oracle, independent of machine width.
function raster() {
  let state = 14n;
  return Array.from({ length: 2500 }, () => {
    state = (state * 29n + 12345n) & ((1n << 26n) - 1n);
    return Number(state >> 1n);
  });
}

export const randomRaster = {
  pageid: 12987,
  revision: 415994,
  expected: raster(),
  js: `let state = 14;
for (let y = 0; y < 250; y++) {
  for (let block = 0; block < 10; block++) {
    state = (state * 29 + 12345) % 67108864;
    console.log(Math.trunc(state / 2));
  }
}`,
  // Track the discarded bit separately. It alternates on every step.
  python: `pixels = 7
odd = 0
remaining = 2500
while remaining > 0:
    pixels = pixels * 29
    pixels = pixels + 6172
    if odd == 1:
        pixels = pixels + 15
    odd = 1 - odd
    pixels = pixels % 33554432
    print(pixels)
    remaining = remaining - 1`,
};

// Cut a 500 x 1 rectangle into 16 triangles. Compare each triple's sorted
// squared side lengths up to scale, and check the total area.
function strip(count, width) {
  const draw = sampler();
  const corners = [
    [0, 0],
    [0, 1],
  ];
  let x = 0;
  for (let i = 1; i < count; i++) {
    x = i === count - 1 ? width : x + 3 * i + draw(2);
    corners.push([x, (i - 1) % 2]);
  }
  corners.push([width, (count - 1) % 2]);
  const squares = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
  const signatures = [];
  let area = 0;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const [a, b, c] = corners.slice(i, i + 3);
    const [u, v, w] = [squares(a, b), squares(b, c), squares(c, a)].sort(
      (left, right) => left - right
    );
    for (const [p, q, r] of signatures) {
      assert.ok(u * r !== p * w || v * r !== q * w);
    }
    signatures.push([u, v, w]);
    area += c[0] - a[0];
    rows.push(...a, ...b, ...c);
  }
  assert.equal(area, 2 * width);
  return rows;
}

export const rectangleStrip = {
  pageid: 14069,
  revision: 414163,
  expected: strip(16, 500),
  js: `let seed = 14;
let older = 0;
let last = 0;
const count = 16;
const width = 500;
for (let index = 1; index <= count; index++) {
  let next = width;
  if (index < count - 1) {
    seed = (25173 * seed + 13849) % 65536;
    next = last + 3 * index + Math.trunc(seed / 32768);
  }
  const side = (index - 1) % 2;
  console.log(older);
  console.log(side);
  console.log(last);
  console.log(1 - side);
  console.log(next);
  console.log(side);
  older = last;
  last = next;
}`,
  // Compute the vertex abscissas as triangular numbers plus random offsets.
  python: `seed = 14
start = 0
end = 0
offset = 0
side = 0
count = 16
width = 500
limit = count - 1
step = 0
while step < count:
    step = step + 1
    stop = width
    if step < limit:
        seed = seed * 25173
        seed = seed + 13849
        seed = seed % 65536
        if seed > 32767:
            offset = offset + 1
        base = step + 1
        base = base * step
        base = base // 2
        base = base * 3
        stop = base + offset
    other = 1 - side
    print(start)
    print(side)
    print(end)
    print(other)
    print(stop)
    print(side)
    side = other
    start = end
    end = stop`,
};
