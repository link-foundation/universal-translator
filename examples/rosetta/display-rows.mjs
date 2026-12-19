// Preserve every emitted integer. Only the line breaks and padding are local.
import { readFileSync } from 'node:fs';

const page = Number(process.argv[2]);
const cells = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
if (
  cells.length !== { 8788: 120, 12963: 72 }[page] ||
  !cells.every((cell) => /^\d+$/u.test(cell))
) {
  throw new Error('Expected a complete stream of nonnegative integers');
}

if (page === 8788) {
  for (const height of [5, 14]) {
    const start = (height * (height - 1)) / 2;
    const widths = cells
      .slice(start, start + height)
      .map((value) => value.length);
    for (let n = 1; n <= height; n++) {
      console.log(
        cells
          .splice(0, n)
          .map((cell, i) => cell.padStart(widths[i]))
          .join(' ')
      );
    }
    if (cells.length) {
      console.log();
    }
  }
} else {
  console.log(cells.splice(0, 66).join(' '));
  for (const root of cells) {
    console.log(root.replace(/\B(?=(?:\d{3})+$)/gu, ','));
  }
}
