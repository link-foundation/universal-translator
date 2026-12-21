import { tiles } from './tiles.mjs';
import { pack } from './packed.mjs';
const levels = tiles.map(([r, g, b]) =>
  Math.round(((2126 * r + 7152 * g + 722 * b) * 255) / 10000)
);
const median = levels.slice().sort((a, b) => a - b)[12];
// Luminance order for one-bit RGB has bit significance G,R,B.
const indices = tiles.map(([r, g, b]) => 4 * g + 2 * r + b);
const chunks = [0, 9, 18].map((i) => pack(indices.slice(i, i + 9), 8));
const planes = [0, 1, 2].map((i) =>
  pack(
    tiles.map((pixel) => pixel[i]),
    2
  )
);
export const thresholdTiles = {
  pageid: 1558,
  revision: 414086,
  expected: levels.map((n) => Number(n >= median)),
  js: `let count = 0;
let threshold = 0;
for (let bin = 0; bin <= 8; bin++) {
 let packed = 0;
 let frequency = 0;
 for (let i = 0; i < 25; i++) {
  if (i === 0) { packed = ${chunks[0]}; }
  if (i === 9) { packed = ${chunks[1]}; }
  if (i === 18) { packed = ${chunks[2]}; }
  const shade = packed % 8;
  packed = Math.trunc(packed / 8);
  if (shade === bin) { frequency++; }
  if (bin === 8) {
   let pixel = 1;
   if (shade < threshold) { pixel = 0; }
   console.log(pixel);
  }
 }
 if (count < 13) { threshold = bin; }
 count += frequency;
}`,
  python: `low = 0
high = 255
done = 0
while done == 0:
    pair = low + high
    middle = pair // 2
    red = ${planes[0]}
    green = ${planes[1]}
    blue = ${planes[2]}
    count = 0
    i = 0
    while i < 25:
        r = red % 2
        g = green % 2
        b = blue % 2
        red = red // 2
        green = green // 2
        blue = blue // 2
        a = r * 2126
        c = g * 7152
        d = b * 722
        total = a + c
        total = total + d
        scaled = total * 255
        rounded = scaled + 5000
        shade = rounded // 10000
        if shade <= middle:
            count = count + 1
        if low == high:
            pixel = 1
            if shade < low:
                pixel = 0
            print(pixel)
        i = i + 1
    if low == high:
        done = 1
    if count > 12:
        high = middle
    if count < 13:
        low = middle + 1`,
};
