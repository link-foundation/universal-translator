// RGB cube indices in the order specified by the test cards.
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
const order = [0, 4, 2, 1, 5, 3, 6, 7];
function stripes(pageid, revision, color) {
  const colors = color ? order : [7, 0];
  const count = colors.length;
  // 96 pixels is a whole number of palette cycles at all four widths.
  const bands = [1, 2, 3, 4].map((width) => 96 / width);
  return {
    pageid,
    revision,
    plot: { kind: 'raster', palette, bands, repeat: 8 },
    expected: bands.flatMap((n) =>
      Array.from({ length: n }, (_, i) => colors[i % count])
    ),
    js: `for (let width = 1; width <= 4; width++) {
 let x = 0;
 while (x < 96) {
  let index = Math.trunc(x / width) % ${count};
  ${
    color
      ? `let code = 76351240;
  for (let k = 0; k < index; k++) { code = Math.trunc(code / 10); }
  console.log(code % 10);`
      : `console.log((1 - index) * 7);`
  }
  x += width;
 }
}`,
    python: `width = 1
while width <= 4:
    cycles = 96 // width
    cycles = cycles // ${count}
    while cycles > 0:
        pattern = ${Number(colors.join(''))}
        place = ${10 ** (count - 1)}
        while place > 0:
            pixel = pattern // place
            print(pixel)
            pattern = pattern % place
            place = place // 10
        cycles = cycles - 1
    width = width + 1`,
  };
}
export const monoStripes = stripes(7128, 414896, false);
export const colorStripes = stripes(7132, 415708, true);

export const colorBars = {
  pageid: 7130,
  revision: 417195,
  plot: { kind: 'raster', palette, bands: [8] },
  expected: order,
  js: `for (let bar = 0; bar < 8; bar++) {
 let red = 0;
 let green = 0;
 let blue = 0;
 if (bar === 1) { red = 1; }
 if (bar === 2) { green = 1; }
 if (bar === 3) { blue = 1; }
 if (bar > 3) {
  red = 1;
  green = 1;
  blue = 1;
  if (bar === 4) { green = 0; }
  if (bar === 5) { red = 0; }
  if (bar === 6) { blue = 0; }
 }
 console.log(4 * red + 2 * green + blue);
}`,
  python: `red = 210
green = 228
blue = 184
bar = 0
while bar < 8:
    a = red % 2
    b = green % 2
    c = blue % 2
    high = a * 4
    middle = b * 2
    total = high + middle
    color = total + c
    print(color)
    red = red // 2
    green = green // 2
    blue = blue // 2
    bar = bar + 1`,
};
const bands = [8, 16, 32, 64];
export const contrastBars = {
  pageid: 7134,
  revision: 419329,
  plot: {
    kind: 'raster',
    bands,
    palette: Array.from({ length: 256 }, (_, i) => `rgb(${i},${i},${i})`),
  },
  expected: bands.flatMap((n, row) =>
    Array.from({ length: n }, (_, i) =>
      Math.round((255 * (row % 2 ? n - 1 - i : i)) / (n - 1))
    )
  ),
  js: `let count = 8;
for (let row = 0; row < 4; row++) {
 const last = count - 1;
 for (let i = 0; i < count; i++) {
  let position = i;
  if (row % 2 === 1) { position = last - i; }
  console.log(Math.trunc((510 * position + last) / (2 * last)));
 }
 count *= 2;
}`,
  python: `count = 8
invert = 0
while count <= 64:
    last = count - 1
    total = last // 2
    i = 0
    while i < count:
        shade = total // last
        if invert == 1:
            shade = 255 - shade
        print(shade)
        total = total + 255
        i = i + 1
    invert = 1 - invert
    count = count * 2`,
};
