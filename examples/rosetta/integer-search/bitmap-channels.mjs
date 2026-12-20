import { pack } from './packed.mjs';

// Each pixel has one bit per RGB channel. The grayscale conversion
// expands channel intensities to 0..255 before applying CIE weights.
const colors = [4, 2, 1, 7, 0, 6];
const unpack = (value) => [4, 2, 1].map((bit) => Number((value & bit) !== 0));
const luminance = colors.map((pixel) => {
  const [r, g, b] = unpack(pixel);
  return Math.round((255 * (2126 * r + 7152 * g + 722 * b)) / 10000);
});

export const grayscale = {
  pageid: 1556,
  revision: 419328,
  expected: [...luminance, ...luminance.map((gray) => gray * 65793)],
  js: `function convert(value, backward) {
  let answer = 0;
  if (backward === 0) {
    const red = Math.trunc(value / 4) * 255;
    const green = Math.trunc(value / 2) % 2 * 255;
    const blue = value % 2 * 255;
    answer = Math.trunc((2126 * red + 7152 * green + 722 * blue + 5000) / 10000);
  }
  if (backward === 1) {
    answer = value * 65536 + value * 256 + value;
  }
  return answer;
}
let image = ${pack(colors, 8)};
let first = 0;
let last = 0;
for (let phase = 0; phase < 2; phase++) {
  for (let index = 0; index < 6; index++) {
    let source = image % 8;
    image = Math.trunc(image / 8);
    if (phase === 1) {
      source = Math.trunc(first / 1000000);
      first = first % 1000000 * 1000;
      if (index === 2) {
        first = last;
      }
    }
    const result = convert(source, phase);
    console.log(result);
    if (phase === 0) {
      if (index < 3) {
        first = first * 1000 + result;
      }
      if (index > 2) {
        last = last * 1000 + result;
      }
    }
  }
}`,
  python: `image = ${pack(colors, 8)}
phase = 0
while phase < 2:
    data = image
    index = 0
    while index < 6:
        color = data % 8
        data = data // 8
        weight = 0
        if color > 3:
            weight = 2126
        green = color % 4
        if green > 1:
            weight = weight + 7152
        blue = color % 2
        if blue == 1:
            weight = weight + 722
        total = weight * 255
        total = total + 5000
        gray = total // 10000
        if phase == 1:
            gray = gray * 65793
        print(gray)
        index = index + 1
    phase = phase + 1`,
};

const changed = [4, 3, 7, 0, 2, 6];
const distance = colors
  .flatMap((pixel, i) => unpack(pixel ^ changed[i]))
  .reduce((sum, x) => sum + x, 0);
export const bitmapDifference = {
  pageid: 1448,
  revision: 419752,
  expected: [100 * distance, colors.length * 3],
  js: `function difference(left, right, count) {
  let a = left;
  let b = right;
  let total = 0;
  for (let channel = 0; channel < count * 3; channel++) {
    if (a % 2 !== b % 2) {
      total++;
    }
    a = Math.trunc(a / 2);
    b = Math.trunc(b / 2);
  }
  return total * 100;
}
console.log(difference(${pack(colors, 8)}, ${pack(changed, 8)}, 6));
console.log(18);`,
  python: `first = ${pack(colors, 8)}
second = ${pack(changed, 8)}
total = 0
pixels = 0
while pixels < 6:
    left = first % 8
    right = second % 8
    first = first // 8
    second = second // 8
    mask = 4
    while mask > 0:
        a = left // mask
        b = right // mask
        left = left % mask
        right = right % mask
        delta = a - b
        square = delta * delta
        total = total + square
        mask = mask // 2
    pixels = pixels + 1
percent = total * 100
channels = pixels * 3
print(percent)
print(channels)`,
};

export const munchingSquares = {
  pageid: 8145,
  revision: 414973,
  expected: Array.from({ length: 64 }, (_, i) => (i % 8) ^ Math.floor(i / 8)),
  js: `for (let y = 0; y < 8; y++) {
  for (let x = 0; x < 8; x++) {
    let pixel = 0;
    for (let bit = 1; bit < 8; bit *= 2) {
      if (Math.trunc(x / bit) % 2 !== Math.trunc(y / bit) % 2) {
        pixel += bit;
      }
    }
    console.log(pixel);
  }
}`,
  python: `index = 0
while index < 64:
    x = index % 8
    y = index // 8
    color = x + y
    weight = 2
    while x > 0:
        a = x % 2
        b = y % 2
        both = a * b
        excess = both * weight
        color = color - excess
        weight = weight * 2
        x = x // 2
        y = y // 2
    print(color)
    index = index + 1`,
};
