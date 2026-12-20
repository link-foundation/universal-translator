// An integer-aligned segment from (0,1) to (7,5). Use units
// of 1/14 for exact fractional coverage including the half endpoints.
const expected = Array(64).fill(0);
for (let x = 0; x < 8; x++) {
  const y = 1 + (4 * x) / 7;
  const index = 8 * Math.floor(y) + x;
  const scale = x === 0 || x === 7 ? 7 : 14;
  const fraction = y - Math.floor(y);
  expected[index] = Math.round((1 - fraction) * scale);
  expected[index + 8] = Math.round(fraction * scale);
}
export const wuRaster = {
  pageid: 1924,
  revision: 419383,
  expected,
  js: `for (let row = 0; row < 8; row++) {
 let y = 1;
 let fraction = 0;
 for (let x = 0; x < 8; x++) {
  let gap = 2;
  if (x === 0) { gap = 1; }
  if (x === 7) { gap = 1; }
  let pixel = 0;
  if (row === y) { pixel = (7 - fraction) * gap; }
  if (row === y + 1) { pixel = fraction * gap; }
  console.log(pixel);
  fraction += 4;
  if (fraction > 6) {
   y++;
   fraction = fraction - 7;
  }
 }
}`,
  python: `index = 0
while index < 64:
    row = index // 8
    column = index % 8
    rise = column * 4
    center = rise + 7
    height = row * 7
    distance = center - height
    if distance < 0:
        distance = 0 - distance
    pixel = 0
    if distance < 7:
        pixel = 7 - distance
        if column > 0:
            if column < 7:
                pixel = pixel * 2
    print(pixel)
    index = index + 1`,
};
