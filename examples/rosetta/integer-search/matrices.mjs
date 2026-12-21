import { multiply } from './matrix-operations.mjs';
// Stream cells in row order. The reference visits (row, column) pairs.
// The independent program indexes a flat output stream. A display helper
// groups each computed row for languages without a matrix display primitive.
import { indent, sequence } from './primes.mjs';

function matrix(pageid, revision, size, expected, reference, independent) {
  return {
    pageid,
    revision,
    size,
    expected:
      typeof expected === 'function'
        ? sequence(size, 0).flatMap((y) =>
            sequence(size, 0).map((x) => expected(y, x))
          )
        : expected.flat(),
    js: `const size = ${size};
for (let row = 0; row < size; row++) {
  for (let col = 0; col < size; col++) {
${reference
  .split('\n')
  .map((line) => `    ${line}`)
  .join('\n')}
  }
}`,
    python: `width = ${size}
area = width * width
pos = 0
while pos < area:
    y = pos // width
    x = pos % width
${indent(independent)}
    print(cell)
    pos = pos + 1`,
  };
}

const edges = `let layer = row;
if (col < layer) {
  layer = col;
}
if (size - 1 - row < layer) {
  layer = size - 1 - row;
}
if (size - 1 - col < layer) {
  layer = size - 1 - col;
}`;

export const matrices = [
  multiply,
  // Strachey's singly even square. For order six the three exchanges
  // with the lower left quadrant are at (0,0), (1,1) and (2,0).
  matrix(
    11028,
    418665,
    6,
    [
      [35, 1, 6, 26, 19, 24],
      [3, 32, 7, 21, 23, 25],
      [31, 9, 2, 22, 27, 20],
      [8, 28, 33, 17, 10, 15],
      [30, 5, 34, 12, 14, 16],
      [4, 36, 29, 13, 18, 11],
    ],
    `const major = (row + col + 2) % 3;
const minor = (row + 2 * col + 1) % 3;
let quadrant = 2;
if (row > 2) {
  quadrant = 1;
}
if (col < 3) {
  quadrant = 0;
  if (row > 2) {
    quadrant = 3;
  }
  if (col === row % 3 % 2) {
    quadrant = 3 - quadrant;
  }
}
console.log(9 * quadrant + 3 * major + minor + 1);`,
    // Follow the Siamese path to locate this entry in the odd square.
    `targetrow = y % 3
targetcol = x % 3
r = 0
c = 1
value = 1
cell = 0
while value <= 9:
    if r == targetrow:
        if c == targetcol:
            cell = value
    step = value % 3
    if step == 0:
        r = r + 1
    if step > 0:
        r = r + 2
        c = c + 1
    r = r % 3
    c = c % 3
    value = value + 1
extra = 18
if x < 3:
    extra = 0
    if x == 0:
        if targetrow != 1:
            extra = 27
    if x == 1:
        if targetrow == 1:
            extra = 27
if y > 2:
    extra = 27 - extra
cell = cell + extra`
  ),
  matrix(
    1305,
    419114,
    5,
    [
      [0, 1, 5, 6, 14],
      [2, 4, 7, 13, 15],
      [3, 8, 12, 16, 21],
      [9, 11, 17, 20, 22],
      [10, 18, 19, 23, 24],
    ],
    `const diagonal = row + col;
let index = Math.trunc(diagonal * (diagonal + 1) / 2);
if (diagonal >= size) {
  const clipped = diagonal - size + 1;
  index -= clipped * clipped;
}
if (diagonal % 2 === 0) {
  index += col;
}
if (diagonal % 2 === 1) {
  index += row;
}
console.log(index);`,
    `stop = x + y
rank = 0
cell = 0
length = 1
while rank < stop:
    cell = cell + length
    rank = rank + 1
    if rank < width:
        length = length + 1
    if width <= rank:
        length = length - 1
offset = stop % 2
if offset == 0:
    cell = cell + x
if offset == 1:
    cell = cell + y
if width <= stop:
    cell = cell + width
    cell = cell - stop
    cell = cell - 1`
  ),
  matrix(
    1311,
    419099,
    5,
    [
      [0, 1, 2, 3, 4],
      [15, 16, 17, 18, 5],
      [14, 23, 24, 19, 6],
      [13, 22, 21, 20, 7],
      [12, 11, 10, 9, 8],
    ],
    `${edges}
const side = size - 2 * layer;
const bound = size - layer - 1;
let offset = 4 * (side - 1) + layer - row;
if (row === bound) {
  offset = 2 * (side - 1) + bound - col;
}
if (col === bound) {
  offset = side - 1 + row - layer;
}
if (row === layer) {
  offset = col - layer;
}
console.log(size * size - side * side + offset);`,
    `horizontal = 0
vertical = 0
turn = 0
remaining = width
steps = width
cell = 0
searching = 1
while searching == 1:
    if horizontal == x:
        if vertical == y:
            searching = 0
    if searching == 1:
        cell = cell + 1
        if steps == 1:
            turn = turn + 1
            turn = turn % 4
            parity = turn % 2
            if parity == 1:
                remaining = remaining - 1
            steps = remaining + 1
        if turn == 0:
            horizontal = horizontal + 1
        if turn == 1:
            vertical = vertical + 1
        if turn == 2:
            horizontal = horizontal - 1
        if turn == 3:
            vertical = vertical - 1
        steps = steps - 1`
  ),
  matrix(
    10032,
    420303,
    5,
    [
      [17, 24, 1, 8, 15],
      [23, 5, 7, 14, 16],
      [4, 6, 13, 20, 22],
      [10, 12, 19, 21, 3],
      [11, 18, 25, 2, 9],
    ],
    `const high = (row + col + 1 + Math.trunc(size / 2)) % size;
const low = (row + 2 * col + 1) % size;
console.log(high * size + low + 1);`,
    `horizontal = width // 2
vertical = 0
cell = 1
searching = 1
while searching == 1:
    if horizontal == x:
        if vertical == y:
            searching = 0
    if searching == 1:
        phase = cell % width
        if phase == 0:
            vertical = vertical + 1
        if phase != 0:
            vertical = vertical + width
            vertical = vertical - 1
            horizontal = horizontal + 1
            horizontal = horizontal % width
        vertical = vertical % width
        cell = cell + 1`
  ),
  matrix(
    11027,
    418303,
    8,
    [
      [1, 2, 62, 61, 60, 59, 7, 8],
      [9, 10, 54, 53, 52, 51, 15, 16],
      [48, 47, 19, 20, 21, 22, 42, 41],
      [40, 39, 27, 28, 29, 30, 34, 33],
      [32, 31, 35, 36, 37, 38, 26, 25],
      [24, 23, 43, 44, 45, 46, 18, 17],
      [49, 50, 14, 13, 12, 11, 55, 56],
      [57, 58, 6, 5, 4, 3, 63, 64],
    ],
    `const a = Math.trunc(row / 2);
const b = Math.trunc(col / 2);
let value = row * size + col + 1;
if (a !== b && a + b !== 3) {
  value = size * size + 1 - value;
}
console.log(value);`,
    `band = x + 2
band = band % 8
stripe = y + 2
stripe = stripe % 8
band = band // 4
stripe = stripe // 4
cell = pos + 1
if band != stripe:
    cell = area - pos`
  ),
  matrix(
    13765,
    420723,
    10,
    (y, x) => Math.min(y, x, 9 - x, 9 - y),
    `${edges}
console.log(layer);`,
    `cell = 0
right = width - x
bottom = width - y
limit = 1
while limit <= x:
    if limit <= y:
        if limit < right:
            if limit < bottom:
                cell = limit
    limit = limit + 1`
  ),
  matrix(
    14166,
    420721,
    9,
    (y, x) => Number(y === x || y + x === 8),
    `let value = 0;
if (row === col || row + col === size - 1) {
  value = 1;
}
console.log(value);`,
    `gap = x - y
other = width - x
other = other - y
other = other - 1
product = gap * other
cell = 0
if product == 0:
    cell = 1`
  ),
  matrix(
    14170,
    420706,
    9,
    (y, x) => Number(x === 0 || x === 8 || y === 0 || y === 8),
    `${edges}
let value = 0;
if (layer === 0) {
  value = 1;
}
console.log(value);`,
    `last = width - 1
cell = 1
if x > 0:
    if x < last:
        if y > 0:
            if y < last:
                cell = 0`
  ),
  matrix(
    14172,
    420727,
    9,
    (y, x) => Number(y % 2 === x % 2),
    `console.log(1 - (row + col) % 2);`,
    `a = x % 2
b = y % 2
cell = 0
if a == b:
    cell = 1`
  ),
];
