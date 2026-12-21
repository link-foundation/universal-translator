// Three periodic parabolic waves running horizontally, diagonally and radially.
const palette = Array.from(
  { length: 193 },
  (_, i) => `hsl(${(i * 3 + 190) % 360},88%,54%)`
);
const wave = (n) => (n % 32 < 16 ? 1 : -1) * (n % 16) * (16 - (n % 16));
const expected = Array.from({ length: 400 }, (_, i) => {
  const x = i % 20,
    y = Math.floor(i / 20);
  return Math.floor(
    (192 +
      wave(3 * x) +
      wave(x + 2 * y) +
      wave(Math.floor(((x - 8) ** 2 + (y - 13) ** 2) / 3))) /
      2
  );
});
export const plasma = {
  pageid: 11013,
  revision: 417548,
  expected,
  plot: { kind: 'raster', width: 20, palette },
  js: `for (let y = 0; y < 20; y++) {
 for (let x = 0; x < 20; x++) {
  let total = 192;
  for (let k = 0; k < 3; k++) {
   let phase = x * 3;
   if (k === 1) { phase = x + 2 * y; }
   if (k === 2) {
    phase = Math.trunc(((x - 8) * (x - 8) + (y - 13) * (y - 13)) / 3);
   }
   const t = phase % 16;
   let amplitude = t * (16 - t);
   if (phase % 32 > 15) { amplitude = 0 - amplitude; }
   total += amplitude;
  }
  console.log(Math.trunc(total / 2));
 }
}`,
  python: `index = 0
while index < 400:
    x = index % 20
    y = index // 20
    dx = x - 8
    dy = y - 13
    a = dx * dx
    b = dy * dy
    radius = a + b
    level = 192
    mode = 0
    while mode < 3:
        phase = radius // 3
        if mode == 1:
            twice = y * 2
            phase = twice + x
        if mode == 2:
            phase = x * 3
        cycle = phase // 16
        sign = cycle % 2
        offset = phase % 16
        shift = offset - 8
        square = shift * shift
        delta = 64 - square
        if sign == 1:
            delta = square - 64
        level = level + delta
        mode = mode + 1
    color = level // 2
    print(color)
    index = index + 1`,
};
