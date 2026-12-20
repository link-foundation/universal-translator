import { pack } from './packed.mjs';

function pixel(pageid, revision, width, height, rgb, seed) {
  const [red, green, blue] = rgb;
  const offset = seed
    ? (seed * 1663 + 7919) % (width * height)
    : 100 * width + 100;
  return {
    pageid,
    revision,
    plot: { kind: 'pixel' },
    expected: [width, height, offset, red * 65536 + green * 256 + blue],
    js: `let width = ${width};
let height = ${height};
${
  seed
    ? `let index = (${seed} * 1663 + 7919) % (width * height);
let x = index % width;
let y = Math.floor(index / width);`
    : `let x = 100;
let y = 100;`
}
let address = width * y + x;
let colour = (${red} * 256 + ${green}) * 256 + ${blue};
console.log(width);
console.log(height);
console.log(address);
console.log(colour);`,
    python: `width = ${width}
height = ${height}
${
  seed
    ? `size = width * height
step = ${seed} * 1663
start = step % size
point = start + 7919
offset = point % size`
    : `row = 100 * width
offset = row + 100`
}
red = ${red} * 65536
green = ${green} * 256
yellow = red + green
pixel = yellow + ${blue}
print(width)
print(height)
print(offset)
print(pixel)`,
  };
}

function sheet(pageid, revision, colours) {
  const size = colours.length;
  const expected = [size, pack(colours, 8)];
  for (let width = 1; width <= 11; width++) {
    let count = 0;
    while (count * width < 612) {
      count++;
    }
    expected.push(count, 612 - (count - 1) * width);
  }
  return {
    pageid,
    revision,
    plot: { kind: 'sheet' },
    expected,
    js: `let size = ${size};
let palette = ${pack(colours, 8)};
console.log(size);
console.log(palette);
for (let width = 1; width <= 11; width++) {
  let count = Math.floor(611 / width) + 1;
  let last = 611 % width + 1;
  console.log(count);
  console.log(last);
}`,
    python: `size = ${size}
palette = ${pack(colours, 8)}
print(size)
print(palette)
width = 1
while width <= 11:
    remainder = 612 % width
    count = 612 // width
    if remainder > 0:
        count = count + 1
    if remainder == 0:
        remainder = width
    print(count)
    print(remainder)
    width = width + 1`,
  };
}

export const printMedia = [
  pixel(11947, 420694, 640, 480, [255, 255, 0], 12345),
  pixel(11948, 420979, 320, 240, [255, 0, 0]),
  sheet(7129, 420870, [7, 0]),
  sheet(7131, 420804, [0, 4, 2, 1, 5, 3, 6, 7]),
];

export function windowSvg([width, height, address, colour]) {
  if (
    width <= 0 ||
    height <= 0 ||
    address < 0 ||
    address >= width * height ||
    colour < 0 ||
    colour > 0xffffff
  ) {
    throw new Error('Invalid pixel');
  }
  const fill = colour.toString(16).padStart(6, '0');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" shape-rendering="crispEdges">
<rect width="100%" height="100%" fill="black"/>
<rect x="${address % width}" y="${Math.floor(address / width)}" width="1" height="1" fill="#${fill}"/>
</svg>\n`;
}

export function sheetSvg([size, packed, ...bands]) {
  if (size !== 2 && size !== 8) {
    throw new Error('Invalid ink count');
  }
  const colours = [
    'black',
    'blue',
    'lime',
    'cyan',
    'red',
    'magenta',
    'yellow',
    'white',
  ];
  const stripes = [];
  for (let i = 0; i < bands.length; i += 2) {
    const count = bands[i],
      last = bands[i + 1],
      width = i / 2 + 1;
    if ((count - 1) * width + last !== 612 || last < 1 || last > width) {
      throw new Error('Invalid print width');
    }
    for (let j = 0; j < count; j++) {
      const fill = colours[Math.floor(packed / 8 ** (j % size)) % 8];
      stripes.push(
        `<rect x="${j * width}" y="${36 * i}" width="${j === count - 1 ? last : width}" height="72" fill="${fill}"/>`
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="612pt" height="792pt" viewBox="0 0 612 792">
${stripes.join('\n')}
</svg>\n`;
}
