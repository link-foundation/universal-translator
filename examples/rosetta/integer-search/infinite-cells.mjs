import { pack } from './packed.mjs';
// Rule 105 complements both constant backgrounds. Its dependence on
// each outer bit guarantees that the two frontier cells stay distinct
// from their exterior after every step.
const seeds = [[1], [0, 1], [1, 0, 1]];
const expected = [];
for (const seed of seeds) {
  let cells = seed;
  for (let step = 0; step < 9; step++) {
    const left = 1 - cells[0];
    const right = 1 - cells.at(-1);
    expected.push(left, cells.length, pack(cells, 2), right);
    const padded = [left, left, ...cells, right, right];
    cells = padded
      .slice(2)
      .map(
        (_, i) =>
          (105 >> (4 * padded[i] + 2 * padded[i + 1] + padded[i + 2])) & 1
      );
  }
}
export const infiniteCells = {
  pageid: 10035,
  revision: 417264,
  expected,
  js: `for (let size = 1; size <= 3; size++) {
 let width = size;
 let state = size;
 if (size === 3) { state = 5; }
 let unit = 1;
 for (let bit = 1; bit < width; bit++) { unit *= 2; }
 for (let step = 0; step < 9; step++) {
  const left = 1 - state % 2;
  const right = 1 - Math.trunc(state / unit);
  console.log(left);
  console.log(width);
  console.log(state);
  console.log(right);
  let padded = state * 4 + 3 * left + right * 24 * unit;
  width += 2;
  unit *= 4;
  let next = 0;
  let place = 1;
  for (let i = 0; i < width; i++) {
   let rule = 105;
   for (let k = 0; k < padded % 8; k++) { rule = Math.trunc(rule / 2); }
   next += place * (rule % 2);
   padded = Math.trunc(padded / 2);
   place *= 2;
  }
  state = next;
 }
}`,
  python: `size = 1
while size <= 3:
    state = size
    if size == 3:
        state = 5
    width = size
    left = 0
    right = 0
    if size == 2:
        left = 1
    step = 0
    while step < 9:
        print(left)
        print(width)
        print(state)
        print(right)
        a = left
        b = left
        result = 0
        place = 1
        i = 0
        limit = width + 2
        while i < limit:
            c = right
            if i < width:
                c = state % 2
                state = state // 2
            total = a + b
            total = total + c
            parity = total % 2
            if parity == 0:
                result = result + place
            place = place * 2
            a = b
            b = c
            i = i + 1
        state = result
        width = limit
        left = 1 - left
        right = 1 - right
        step = step + 1
    size = size + 1`,
};
