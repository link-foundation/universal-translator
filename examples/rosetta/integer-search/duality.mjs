// Sample pixel centers in doubled coordinates. Complementary lobes
// have half the enclosing radius and their dots one sixth.
const expected = Array.from({ length: 640 }, (_, i) => {
  const j = i % 32;
  const r = j < 12 ? 12 : 20;
  const x = 2 * j + 1 - (j < 12 ? 12 : 44);
  const y = 2 * Math.floor(i / 32) + 1 - 20;
  if (Math.hypot(x, y) > r) {
    return 2;
  }
  const distance = Math.hypot(x, Math.abs(y) - r / 2);
  if (distance <= r / 6) {
    return Number(y > 0);
  }
  if (distance <= r / 2) {
    return Number(y < 0);
  }
  return Number(x > 0);
});
export const duality = {
  pageid: 6831,
  revision: 416135,
  expected,
  plot: { kind: 'raster', width: 32, palette: ['#101720', '#fff', '#acbfcc'] },
  js: `function shade(x, y, size) {
 let pixel = 2;
 if (x * x + y * y <= size * size) {
  pixel = 0;
  if (x > 0) { pixel = 1; }
  let offset = y + Math.trunc(size / 2);
  let fill = 1;
  if (y > 0) {
   offset = y - Math.trunc(size / 2);
   fill = 0;
  }
  const square = x * x + offset * offset;
  if (4 * square <= size * size) { pixel = fill; }
  if (36 * square <= size * size) { pixel = 1 - fill; }
 }
 return pixel;
}
for (let row = 0; row < 20; row++) {
 for (let column = 0; column < 32; column++) {
  let a = 2 * column - 11;
  let b = 2 * row - 19;
  let radius = 12;
  if (column > 11) {
   a = a - 32;
   radius = 20;
  }
  const result = shade(a, b, radius);
  console.log(result);
 }
}`,
  python: `index = 0
while index < 640:
    row = index // 32
    column = index % 32
    half = 6
    origin = 11
    if column > 11:
        half = 10
        origin = 43
    twice = column * 2
    x = twice - origin
    twice = row * 2
    y = twice - 19
    ink = 0
    if x > 0:
        ink = 1
    xx = x * x
    yy = y * y
    limit = half * half
    side = 0
    while side < 2:
        offset = y + half
        if side == 1:
            offset = y - half
        vertical = offset * offset
        distance = xx + vertical
        if distance <= limit:
            ink = 1 - side
        dot = distance * 9
        if dot <= limit:
            ink = side
        side = side + 1
    radius = limit * 4
    square = xx + yy
    if square > radius:
        ink = 2
    print(ink)
    index = index + 1`,
};
