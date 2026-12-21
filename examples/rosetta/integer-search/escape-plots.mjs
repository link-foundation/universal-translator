const palette = [
  '#102e46',
  '#1a4466',
  '#225e85',
  '#20799a',
  '#22929a',
  '#30aba0',
  '#53c3ad',
  '#79d9ab',
  '#a8e7ae',
  '#d7ecac',
  '#ffdfa0',
  '#ffbb81',
  '#fb8668',
];
const width = 24;
const height = 16;
function escapePlot(julia) {
  const expected = Array.from({ length: width * height }, (_, i) => {
    const a = (i % width) * 32 - (julia ? 384 : 512);
    const b = 256 - Math.floor(i / width) * 32;
    let x = julia ? a : 0;
    let y = julia ? b : 0;
    for (let step = 1; step <= 12; step++) {
      if (x * x + y * y > 512 ** 2) {
        return step;
      }
      [x, y] = [
        Math.floor((x * x - y * y) / 256) + (julia ? -192 : a),
        Math.floor((x * y) / 128) + (julia ? 32 : b),
      ];
    }
    return 0;
  });
  // An exact multiple of 256 keeps division operands nonnegative.
  return {
    pageid: julia ? 11008 : 1956,
    revision: julia ? 419631 : 420307,
    plot: { kind: 'raster', width, palette },
    expected,
    js: `for (let row = 0; row < 16; row++) {
  for (let column = 0; column < 24; column++) {
    const horizontal = 32 * column - ${julia ? 384 : 512};
    const vertical = 256 - 32 * row;
    let x = ${julia ? 'horizontal' : '0'};
    let y = ${julia ? 'vertical' : '0'};
    let step = 1;
    let color = 0;
    while (step <= 12) {
      const square = x * x + y * y;
      if (square > 262144) {
        color = step;
        step = 13;
      }
      if (square <= 262144) {
        const real = Math.trunc((262144 + x * x - y * y) / 256) - 1024;
        const imag = Math.trunc((262144 + 2 * x * y) / 256) - 1024;
        x = real ${julia ? '- 192' : '+ horizontal'};
        y = imag + ${julia ? '32' : 'vertical'};
        step++;
      }
    }
    console.log(color);
  }
}`,
    // Use (x+y)(x-y) and (x+y)^2-|z|² for the real and imaginary parts.
    python: `index = 0
while index < 384:
    row = index // 24
    column = index % 24
    dx = column * 32
    dy = row * 32
    horizontal = dx - ${julia ? 384 : 512}
    vertical = 256 - dy
    x = ${julia ? 'horizontal' : '0'}
    y = ${julia ? 'vertical' : '0'}
    count = 0
    while count < 12:
        xx = x * x
        yy = y * y
        magnitude = xx + yy
        if magnitude > 262144:
            count = count + 13
        if magnitude <= 262144:
            plus = x + y
            minus = x - y
            real = plus * minus
            product = plus * plus
            imag = product - magnitude
            real = real + 262144
            imag = imag + 262144
            x = real // 256
            y = imag // 256
            x = x - 1024
            y = y - 1024
            x = x ${julia ? '- 192' : '+ horizontal'}
            y = y + ${julia ? '32' : 'vertical'}
            count = count + 1
    color = count - 12
    print(color)
    index = index + 1`,
  };
}
export const mandelbrot = escapePlot(false);
export const juliaSet = escapePlot(true);

const sites = [
  [3, 3],
  [15, 5],
  [8, 12],
];
export const voronoi = {
  pageid: 7450,
  revision: 419380,
  plot: {
    kind: 'raster',
    width: 20,
    palette: ['#27799c', '#59c4bc', '#f9b351'],
  },
  expected: Array.from({ length: 320 }, (_, i) => {
    const distances = sites.map(([x, y]) =>
      Math.hypot((i % 20) - x, Math.floor(i / 20) - y)
    );
    return distances.indexOf(Math.min(...distances));
  }),
  js: `for (let y = 0; y < 16; y++) {
  for (let x = 0; x < 20; x++) {
    let owner = 0;
    let best = 1000;
    for (let site = 0; site < 3; site++) {
      let u = 3;
      let v = 3;
      if (site === 1) {
        u = 15;
        v = 5;
      }
      if (site === 2) {
        u = 8;
        v = 12;
      }
      const distance = (x - u) * (x - u) + (y - v) * (y - v);
      if (distance < best) {
        best = distance;
        owner = site;
      }
    }
    console.log(owner);
  }
}`,
  // Cancel the common x²+y² from all three squared distances.
  python: `index = 0
while index < 320:
    x = index % 20
    y = index // 20
    sum = x + y
    term = sum * 6
    best = 18 - term
    owner = 0
    a = 30 * x
    b = 10 * y
    term = a + b
    second = 250 - term
    if second < best:
        owner = 1
        best = second
    a = 16 * x
    b = 24 * y
    term = a + b
    third = 208 - term
    if third < best:
        owner = 2
    print(owner)
    index = index + 1`,
};
