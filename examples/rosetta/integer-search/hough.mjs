// A 5x5 X, center at (0,0). Accumulate bright and dark pixel votes.
const cosines = [100, 71, 0, -71];
const sines = [0, 71, 100, 71];
const bins = Array.from({ length: 28 }, () => []);
for (let y = -2; y <= 2; y++) {
  for (let x = -2; x <= 2; x++) {
    for (let i = 0; i < 4; i++) {
      const rho = Math.round((x * cosines[i] + y * sines[i]) / 100);
      bins[(rho + 3) * 4 + i].push(Math.abs(x) === Math.abs(y) ? 255 : 0);
    }
  }
}
export const hough = {
  pageid: 3125,
  revision: 414257,
  plot: {
    kind: 'raster',
    width: 4,
    palette: Array.from(
      { length: 256 },
      (_, i) => `#${i.toString(16).padStart(2, '0').repeat(3)}`
    ),
  },
  expected: bins.map((bin) =>
    bin.length ? Math.floor(bin.reduce((sum, v) => sum + v, 0) / bin.length) : 0
  ),
  js: `for (let row = 0; row < 7; row++) {
  for (let angle = 0; angle < 4; angle++) {
    let c = 71;
    let s = 71;
    if (angle === 0) {
      c = 100;
      s = 0;
    }
    if (angle === 2) {
      c = 0;
      s = 100;
    }
    if (angle === 3) {
      c = 0 - c;
    }
    let sum = 0;
    let count = 0;
    for (let point = 0; point < 25; point++) {
      let x = point % 5 - 2;
      let y = Math.floor(point / 5) - 2;
      let r = Math.floor((x * c + y * s + 350) / 100);
      if (r === row) {
        count = count + 1;
        if (x * x === y * y) {
          sum = sum + 255;
        }
      }
    }
    let mean = 0;
    if (count > 0) {
      mean = Math.floor(sum / count);
    }
    console.log(mean);
  }
}`,
  python: `index = 0
while index < 28:
    row = index // 4
    angle = index % 4
    start = row * 100
    low = start - 350
    high = low + 100
    bright = 0
    count = 0
    x = 0 - 2
    while x <= 2:
        y = 0 - 2
        while y <= 2:
            diagonal = x + y
            other = y - x
            distance = diagonal * 71
            if angle == 0:
                distance = x * 100
            if angle == 2:
                distance = y * 100
            if angle == 3:
                distance = other * 71
            if low <= distance:
                if distance < high:
                    count = count + 1
                    product = diagonal * other
                    if product == 0:
                        bright = bright + 1
            y = y + 1
        x = x + 1
    intensity = bright * 255
    if count > 0:
        intensity = intensity // count
    print(intensity)
    index = index + 1`,
};
