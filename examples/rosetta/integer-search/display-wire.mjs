// Draw the vertices emitted by a contract in stream order. The two meshes
// include their closing cross sections, so no implicit seam is needed.
import { readFileSync } from 'node:fs';

const page = process.argv[2];
const count = new Map([
  ['21853', 255],
  ['22078', 1200],
  ['22132', 459],
]).get(page);
if (!count) {
  throw new Error('Choose 21853, 22078 or 22132');
}
const data = readFileSync(0, 'utf8').trim().split(/\s+/u).map(Number);
if (data.length !== count || !data.every(Number.isSafeInteger)) {
  throw new Error(`Expected ${count} integer coordinates`);
}
const paths = [];
const draw = (points) => paths.push(`<polyline points="${points.join(' ')}"/>`);
if (page === '22078') {
  const line = [];
  for (let i = 0; i < count; i += 2) {
    line.push([data[i], 2500 - data[i + 1]]);
  }
  draw(line);
} else {
  const sections = [];
  const width = count / 17;
  for (let i = 0; i < count; i += width) {
    const section = [];
    for (let j = i; j < i + width; j += 3) {
      const [x, y, z] = data.slice(j, j + 3);
      section.push([x, 0.6 * y - 0.8 * z]);
    }
    draw(section);
    sections.push(section);
  }
  for (let i = 0; i < width / 3; i++) {
    draw(sections.map((section) => section[i]));
  }
}
const size = page === '22078' ? 3200 : 4600;
console.log(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-${size} -${size} ${2 * size} ${2 * size}" fill="none" stroke="#086975" stroke-width="18" stroke-linejoin="round">`
);
console.log(paths.join('\n'));
console.log('</svg>');
