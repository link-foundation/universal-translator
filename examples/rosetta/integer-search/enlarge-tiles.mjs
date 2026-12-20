import { tiles } from './tiles.mjs';
import { pack, select, lookup } from './packed.mjs';
const planes = [0, 1, 2].map((c) =>
  pack(
    tiles.map((pixel) => pixel[c]),
    2
  )
);
// Independent tensor-product tent weights for every input pixel.
const expected = Array.from({ length: 64 }, (_, i) => {
  const x = 4 * (i % 8);
  const y = 4 * Math.floor(i / 8);
  return tiles.reduce((sum, [r, g, b], j) => {
    const dx = Math.abs(x - 7 * (j % 5));
    const dy = Math.abs(y - 7 * Math.floor(j / 5));
    return (
      sum + (2500 * r + 50 * g + b) * Math.max(0, 7 - dx) * Math.max(0, 7 - dy)
    );
  }, 0);
});
export const enlargeTiles = {
  pageid: 9614,
  revision: 418221,
  expected,
  js: `for (let row = 0; row < 8; row++) {
 const y = 4 * row;
 for (let column = 0; column < 8; column++) {
  const x = 4 * column;
  const offset = Math.trunc(y / 7) * 5 + Math.trunc(x / 7);
  let pixel = 0;
  for (let channel = 0; channel < 3; channel++) {
   let packed = 0;
   ${select('channel', planes)}
   for (let i = 0; i < offset; i++) { packed = Math.trunc(packed / 2); }
   const top = packed % 2 * (7 - x % 7) + Math.trunc(packed / 2) % 2 * (x % 7);
   packed = Math.trunc(packed / 32);
   const bottom = packed % 2 * (7 - x % 7) + Math.trunc(packed / 2) % 2 * (x % 7);
   pixel = pixel * 50 + top * (7 - y % 7) + bottom * (y % 7);
  }
  console.log(pixel);
 }
}`,
  python: `y = 0
while y <= 28:
    row = y // 7
    base = row * 5
    dy = y % 7
    x = 0
    while x <= 28:
        column = x // 7
        offset = base + column
        dx = x % 7
        pixel = 0
        channel = 0
        while channel < 3:
            packed = 0
            ${lookup('channel', planes).replaceAll('\n', '\n            ')}
            i = 0
            while i < offset:
                packed = packed // 2
                i = i + 1
            color = 0
            corner = 0
            while corner < 4:
                horizontal = corner % 2
                width = 7 - dx
                if horizontal == 1:
                    width = dx
                height = 7 - dy
                if corner > 1:
                    height = dy
                weight = width * height
                bit = packed % 2
                amount = bit * weight
                color = color + amount
                packed = packed // 2
                if corner == 1:
                    packed = packed // 8
                corner = corner + 1
            pixel = pixel * 50
            pixel = pixel + color
            channel = channel + 1
        print(pixel)
        x = x + 4
    y = y + 4`,
};
