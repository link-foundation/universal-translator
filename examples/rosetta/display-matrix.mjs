// Read one decimal integer per line from a matrix program in any profile.
// Only the dimensions come from the task. All displayed cells come from stdin.
import { readFileSync } from 'node:fs';
import {
  pascalMatrices,
  walsh,
} from './integer-search/combinatorial-matrices.mjs';
import { identity } from './integer-search/geometry-grids.mjs';
import { matrices } from './integer-search/matrices.mjs';
import { rectangles } from './integer-search/rectangles.mjs';
import { products } from './integer-search/products.mjs';

const examples = [
  ...matrices,
  identity,
  pascalMatrices,
  walsh,
  ...rectangles,
  ...products.filter(({ shapes }) => shapes),
];
const matrix = examples.find(
  ({ pageid }) => pageid === Number(process.argv[2])
);
if (!matrix) {
  throw new Error(
    `Specify a page ID from ${examples.map(({ pageid }) => pageid).join(', ')}`
  );
}
const { shapes = [[matrix.size, matrix.size]] } = matrix;
const count = shapes.reduce((n, [rows, cols]) => n + rows * cols, 0);
const cells = readFileSync(0, 'utf8').trim().split(/\r?\n/u);
const format = matrix === walsh ? /^-?1$/u : /^\d+$/u;
if (cells.length !== count || cells.some((cell) => !format.test(cell))) {
  throw new Error(`Expected ${count} valid integer cells`);
}
let offset = 0;
for (const [rows, cols] of shapes) {
  if (offset > 0) {
    console.log('');
  }
  const end = offset + rows * cols;
  const width = Math.max(
    ...cells.slice(offset, end).map((cell) => cell.length)
  );
  for (; offset < end; offset += cols) {
    console.log(
      cells
        .slice(offset, offset + cols)
        .map((cell) => cell.padStart(width))
        .join(' ')
    );
  }
}
