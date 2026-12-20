// Static disks with alternating contrast order in neighboring rings.
// A quartet of palette indices repeats twelve times around each ring.
export const drift = {
  pageid: 13832,
  revision: 417537,
  plot: { kind: 'drift' },
  expected: Array.from({ length: 16 }, (_, i) =>
    Array.from({ length: 4 }, (_, j) => [
      i % 4,
      Math.floor(i / 4),
      j + 1,
      (i + Math.floor(i / 4) + j) % 2 ? 321 : 123,
    ])
  ).flat(2),
  js: `for (let row = 0; row < 4; row++) {
 for (let column = 0; column < 4; column++) {
  for (let ring = 0; ring < 4; ring++) {
   let code = 0;
   for (let sector = 1; sector <= 3; sector++) {
    let color = sector;
    if ((row + column + ring) % 2 === 1) { color = 4 - sector; }
    code = code * 10 + color;
   }
   console.log(column);
   console.log(row);
   console.log(ring + 1);
   console.log(code);
  }
 }
}`,
  python: `index = 0
while index < 64:
    disk = index // 4
    x = disk % 4
    y = disk // 4
    band = index % 4
    radius = band + 1
    parity = disk + y
    parity = parity + band
    direction = parity % 2
    dark = direction * 2
    dark = dark + 1
    light = 4 - dark
    first = dark * 100
    pair = first + 20
    cycle = pair + light
    print(x)
    print(y)
    print(radius)
    print(cycle)
    index = index + 1`,
};
