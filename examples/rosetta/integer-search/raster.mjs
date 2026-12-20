// RGB pixels have one bit per component. The red component is the
// most significant bit. Store one five-by-five plane in 25 bits.
export const bitmap = {
  pageid: 1544,
  revision: 415673,
  expected: [
    6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 3, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6,
  ],
  js: `function raster(operation, width, height, plane, position, color) {
  let result = plane;
  if (operation === 0) {
    let capacity = 1;
    for (let i = 0; i < width * height; i++) {
      capacity *= 2;
    }
    result = capacity - 1;
  }
  if (operation === 1) {
    result = plane * color;
  }
  if (operation >= 2) {
    let place = 1;
    for (let k = 0; k < position; k++) {
      place *= 2;
    }
    const old = Math.trunc(plane / place) % 2;
    result = old;
    if (operation === 2) {
      result = plane + (color - old) * place;
    }
  }
  return result;
}
let red = 0;
let green = 0;
let blue = 0;
for (let phase = 0; phase < 28; phase++) {
  let address = phase - 3;
  let paint = 6;
  if (phase === 2) {
    address = 12;
    paint = 3;
  }
  let rgb = 0;
  for (let bit = 1; bit <= 4; bit *= 2) {
    let source = blue;
    if (bit === 2) {
      source = green;
    }
    if (bit === 4) {
      source = red;
    }
    const component = Math.trunc(paint / bit) % 2;
    const value = raster(phase, 5, 5, source, address, component);
    if (phase < 3) {
      if (bit === 1) {
        blue = value;
      }
      if (bit === 2) {
        green = value;
      }
      if (bit === 4) {
        red = value;
      }
    }
    if (phase >= 3) {
      rgb += bit * value;
    }
  }
  if (phase >= 3) {
    console.log(rgb);
  }
}`,
  // Use interleaved RGB values in base-eight row words.
  python: `row = 0
background = 6
foreground = 3
while row < 5:
    pixels = 0
    column = 0
    while column < 5:
        pixels = pixels * 8
        pixels = pixels + background
        column = column + 1
    if row == 2:
        upper = pixels // 512
        upper = upper * 8
        upper = upper + foreground
        upper = upper * 64
        lower = pixels % 64
        pixels = upper + lower
    column = 0
    while column < 5:
        rgb = pixels % 8
        print(rgb)
        pixels = pixels // 8
        column = column + 1
    row = row + 1`,
};

export const rasterOutput = `for (let pixel = 0; pixel < 25; pixel++) {
  console.log((image % 2) * 4);
  image = Math.trunc(image / 2);
}`;
export const readOutput = `index = 0
while index < 25:
    color = image % 2
    red = color * 4
    print(red)
    image = image // 2
    index = index + 1`;

export const drawLine = `function drawLine(plane, startx, starty, endx, endy) {
  let x = startx;
  let y = starty;
  let dx = endx - startx;
  let dy = endy - starty;
  let sx = 1;
  let sy = 1;
  if (dx < 0) {
    dx = 0 - dx;
    sx = 0 - 1;
  }
  if (dy < 0) {
    dy = 0 - dy;
    sy = 0 - 1;
  }
  let error = dx - dy;
  let drawing = 1;
  let result = plane;
  while (drawing > 0) {
    let factor = 1;
    for (let i = 0; i < 5 * y + x; i++) {
      factor *= 2;
    }
    if (Math.trunc(result / factor) % 2 === 0) {
      result += factor;
    }
    if (x === endx && y === endy) {
      drawing = 0;
    }
    const test = 2 * error;
    if (test >= 0 - dy) {
      error -= dy;
      x += sx;
    }
    if (test <= dx) {
      error += dx;
      y += sy;
    }
  }
  return result;
}`;

export const pixels = (points) =>
  Array.from({ length: 25 }, (_, i) =>
    points.some(([x, y]) => 5 * y + x === i) ? 4 : 0
  );

export const line = {
  pageid: 1546,
  revision: 414082,
  expected: pixels([
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 3],
    [4, 4],
  ]),
  js: `${drawLine}
let image = drawLine(0, 0, 1, 4, 4);
${rasterOutput}`,
  python: `image = 0
x = 0
error = 2
y = 1
while x <= 4:
    position = y * 5
    position = position + x
    bit = 1
    while position > 0:
        bit = bit * 2
        position = position - 1
    image = image + bit
    error = error + 3
    if error > 3:
        error = error - 4
        y = y + 1
    x = x + 1
${readOutput}`,
};
