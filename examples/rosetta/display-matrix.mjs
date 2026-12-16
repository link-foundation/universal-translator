// Read one decimal integer per line from a matrix program in any profile.
// Only the dimensions come from the task. All displayed cells come from stdin.
import { readFileSync } from 'node:fs';
import { matrices } from './integer-search/matrices.mjs';

const matrix = matrices.find(
  ({ pageid }) => pageid === Number(process.argv[2])
);
if (!matrix) {
  throw new Error(
    `Specify a page ID from ${matrices.map(({ pageid }) => pageid).join(', ')}`
  );
}
const { size } = matrix;
const cells = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
if (
  cells.length !== size * size ||
  cells.some((cell) => !/^\d+$/u.test(cell))
) {
  throw new Error(`Expected ${size * size} nonnegative integer cells`);
}
const width = Math.max(...cells.map((cell) => cell.length));
for (let offset = 0; offset < cells.length; offset += size) {
  console.log(
    cells
      .slice(offset, offset + size)
      .map((cell) => cell.padStart(width))
      .join(' ')
  );
}
