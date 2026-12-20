// Grayscale samples increase across each row. Diffuse the signed error
// in sixteenths, rounding only once per pixel, with half steps rounded up.
const size = 12;
const weights = [
  [1, 0, 7],
  [-1, 1, 3],
  [0, 1, 5],
  [1, 1, 1],
];
function reference() {
  const values = Array.from({ length: size * size }, (_, i) =>
    Math.round(((i % size) * 255) / (size - 1))
  );
  for (let i = 0; i < values.length; i++) {
    const x = i % size;
    const value = Math.round(values[i]);
    values[i] = value >= 128 ? 255 : 0;
    for (const [dx, dy, weight] of weights) {
      const j = i + dx + dy * size;
      if (x + dx >= 0 && x + dx < size && j < values.length) {
        values[j] += ((value - values[i]) * weight) / 16;
      }
    }
  }
  return values;
}

// Use a delay line of width + 1 in the scalar profiles. In JavaScript
// each slot holds incoming contributions. In Python the slots hold
// prior residuals, and each new pixel gathers its four neighbours.
const slots = [...'abcdefghijklm'];
const shifts = slots.slice(1).map((v, i) => `${slots[i]} = ${v}`);
export const dithering = {
  pageid: 21717,
  revision: 417908,
  plot: { kind: 'raster', width: size, palette: { 0: '#111820', 255: '#fff' } },
  expected: reference(),
  js: `${slots.map((v) => `let ${v} = 0;`).join('\n')}
let carry = 0;
for (let y = 0; y < 12; y++) {
  for (let x = 0; x < 12; x++) {
    let value = Math.trunc((255 * x + 5) / 11);
    value += Math.trunc((a + carry + 2056) / 16) - 128;
    let pixel = 0;
    if (value > 127) { pixel = 255; }
    console.log(pixel);
    const residual = value - pixel;
    ${shifts.join(';\n    ')};
    m = 0;
    carry = 0;
    if (x < 11) {
      carry = residual * 7;
      m = residual;
    }
    l += residual * 5;
    if (x > 0) { k += residual * 3; }
  }
}`,
  python: `${slots.map((v) => `${v} = 0`).join('\n')}
index = 0
while index < 144:
    column = index % 12
    numerator = column * 255
    numerator = numerator + 5
    level = numerator // 11
    incoming = b * 5
    if column > 0:
        incoming = incoming + a
        west = m * 7
        incoming = incoming + west
    if column < 11:
        east = c * 3
        incoming = incoming + east
    scaled = incoming + 2056
    offset = scaled // 16
    adjusted = level + offset
    adjusted = adjusted - 128
    output = 0
    if adjusted > 127:
        output = 255
    print(output)
    ${shifts.join('\n    ')}
    m = adjusted - output
    index = index + 1`,
};
