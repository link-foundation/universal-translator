import { tiles } from './tiles.mjs';
import { pack } from './packed.mjs';
const palette = [
  '#000000',
  '#0000ff',
  '#00ff00',
  '#00ffff',
  '#ff0000',
  '#ff00ff',
  '#ffff00',
  '#ffffff',
];
const planes = [0, 1, 2].map((c) =>
  pack(
    tiles.map((pixel) => pixel[c]),
    2
  )
);
const colors = tiles.map(([r, g, b]) => 4 * r + 2 * g + b);
const chunks = [0, 9, 18].map((i) => pack(colors.slice(i, i + 9), 8));
// On this one-bit RGB image CMYK removes the entire shared ink when
// all three subtractive components are present.
const expected = Array.from({ length: 10 }, (_, i) =>
  colors.map((code) => {
    const bit = [4, 2, 1][i % 3];
    if (i < 3) {
      return code & bit;
    }
    if (i === 9) {
      return code === 0 ? 0 : 7;
    }
    if (i >= 6 && code === 0) {
      return 7;
    }
    return (7 - bit) | (code & bit);
  })
).flat();
export const separateTiles = {
  pageid: 18939,
  revision: 418225,
  plot: { kind: 'raster', width: 5, palette, layers: [3, 3, 4] },
  expected,
  js: `for (let layer = 0; layer < 10; layer++) {
 let packed = 0;
 let mask = 4;
 if (layer % 3 === 1) { mask = 2; }
 if (layer % 3 === 2) { mask = 1; }
 for (let i = 0; i < 25; i++) {
  if (i === 0) { packed = ${chunks[0]}; }
  if (i === 9) { packed = ${chunks[1]}; }
  if (i === 18) { packed = ${chunks[2]}; }
  const color = packed % 8;
  packed = Math.trunc(packed / 8);
  const channel = Math.trunc(color / mask) % 2;
  let output = channel * mask;
  if (layer > 2) { output += 7 - mask; }
  if (layer > 5) {
   if (color === 0) { output = 7; }
  }
  if (layer === 9) {
   output = 7;
   if (color === 0) { output = 0; }
  }
  console.log(output);
 }
}`,
  python: `layer = 0
while layer < 10:
    red = ${planes[0]}
    green = ${planes[1]}
    blue = ${planes[2]}
    channel = layer % 3
    i = 0
    while i < 25:
        r = red % 2
        g = green % 2
        b = blue % 2
        red = red // 2
        green = green // 2
        blue = blue // 2
        c = 1 - r
        m = 1 - g
        y = 1 - b
        mix = c * m
        black = mix * y
        value = c
        weight = 4
        if channel == 1:
            value = m
            weight = 2
        if channel == 2:
            value = y
            weight = 1
        if layer > 5:
            value = value - black
        if layer == 9:
            value = black
            weight = 7
        amount = value * weight
        pixel = 7 - amount
        if layer < 3:
            pixel = weight - amount
        print(pixel)
        i = i + 1
    layer = layer + 1`,
};
