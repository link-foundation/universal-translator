// Intensity is constant before each vertical step, then affine in y.
// Extend the ramp above and below the visible strip for the Sobel stencil.
function intensity(x, y) {
  return (x >= 3 ? 90 + 4 * y : 0) - (x >= 9 ? 42 : 0);
}
function norm(x, y) {
  let gx = 0,
    gy = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const v = intensity(x + i, y + j);
      gx += v * i * (j === 0 ? 2 : 1);
      gy += v * j * (i === 0 ? 2 : 1);
    }
  }
  return Math.hypot(gx, gy);
}
function connected() {
  const strong = new Set(),
    weak = new Set();
  for (let point = 0; point < 84; point++) {
    const x = point % 12,
      y = Math.floor(point / 12);
    const g = norm(x, y);
    if (g >= 150 && g >= norm(x - 1, y) && g > norm(x + 1, y)) {
      (g >= 400 ? strong : weak).add(point);
    }
  }
  for (const i of strong) {
    for (const step of [-13, -12, -11, -1, 1, 11, 12, 13]) {
      if (weak.has(i + step)) {
        strong.add(i + step);
      }
    }
  }
  return Array.from({ length: 84 }, (_, i) =>
    Number(strong.has(72 - 12 * Math.floor(i / 12) + (i % 12)))
  );
}
export const edgeTrace = {
  pageid: 8539,
  revision: 418223,
  plot: { kind: 'raster', width: 12, palette: ['#112840', '#faf6ce'] },
  expected: connected(),
  // Scan bottom-up. Both steps are straight, separated and nondecreasing
  // in contrast down the raster. The preceding row suffices for hysteresis.
  js: `let prior = 0;
for (let row = 0; row < 7; row++) {
  let y = 6 - row;
  let amplitude = 90 + 4 * y;
  let mask = 1;
  let line = 0;
  let left = 0;
  let middle = 0;
  for (let x = 1; x <= 12; x++) {
    let gx = 0;
    let gy = 0;
    for (let k = 0; k < 3; k++) {
      let col = x + k - 1;
      let v = 0;
      if (col >= 3) {
        v = amplitude;
        gy = gy + 8;
        if (k === 1) {
          gy = gy + 8;
        }
      }
      if (col >= 9) {
        v = v - 42;
      }
      gx = gx + (k - 1) * 4 * v;
    }
    let right = gx * gx + gy * gy;
    if (middle >= left) {
      if (middle > right) {
        if (middle >= 22500) {
          let keep = Math.trunc(prior / mask) % 2;
          if (middle >= 160000) {
            keep = 1;
          }
          line = line + mask * keep;
        }
      }
    }
    mask = mask * 2;
    left = middle;
    middle = right;
  }
  prior = line;
  for (let bit = 0; bit < 12; bit++) {
    let pixel = line % 2;
    console.log(pixel);
    line = Math.trunc(line / 2);
  }
}`,
  python: `index = 0
while index < 84:
    x = index % 12
    screen = index // 12
    y = 6 - screen
    pixel = 0
    row = y
    while row < 7:
        col = x - 1
        left = 0
        center = 0
        limit = x + 1
        while col <= limit:
            gx = 0
            gy = 0
            if col == 2:
                slope = row * 16
                gx = slope + 360
                gy = 8
            if col == 3:
                slope = row * 16
                gx = slope + 360
                gy = 24
            if col > 3:
                gy = 32
                if col == 8:
                    gx = 0 - 168
                if col == 9:
                    gx = 0 - 168
            a = gx * gx
            b = gy * gy
            right = a + b
            if col == limit:
                if left <= center:
                    if center > right:
                        if 160000 <= center:
                            pixel = 1
                if center < 22500:
                    row = 7
                if center < left:
                    row = 7
                if center <= right:
                    row = 7
            left = center
            center = right
            col = col + 1
        row = row + 1
    print(pixel)
    index = index + 1`,
};
