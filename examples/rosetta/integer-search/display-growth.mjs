// Render the exact sequence of positions computed by either growth model.
import { readFileSync } from 'node:fs';

const page = process.argv[2];
if (!['4764', '12019'].includes(page)) {
  throw new Error('Choose 4764 or 12019');
}
const tree = page === '4764';
const data = readFileSync(0, 'utf8').trim().split(/\s+/u).map(Number);
const count = tree ? 32 : 1000;
if (data.length !== count || !data.every(Number.isSafeInteger)) {
  throw new Error(`Expected ${count} integers`);
}
if (
  tree &&
  (new Set(data).size !== count || data.some((p) => p < 0 || p >= 100))
) {
  throw new Error('Expected distinct positions in a 10 × 10 grid');
}
const box = tree ? '-1 -1 12 12' : '-2400 -2400 4800 4800';
console.log(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">`);
if (tree) {
  for (const [i, p] of data.entries()) {
    const shade = 25 + i;
    console.log(
      `<rect x="${p % 10}" y="${Math.floor(p / 10)}" width="1" height="1" fill="hsl(166,68%,${shade}%)"/>`
    );
  }
} else {
  for (let i = 0; i < count; i += 2) {
    const shade = 30 + Math.floor(i / 25);
    console.log(
      `<circle cx="${data[i]}" cy="${-data[i + 1]}" r="70" fill="hsl(38,88%,${shade}%)"/>`
    );
  }
}
console.log('</svg>');
