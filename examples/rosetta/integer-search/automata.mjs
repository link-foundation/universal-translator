import { pack } from './packed.mjs';
import { sequence } from './primes.mjs';

const seed = [...'01110110101010100100'].map(Number);
const rowNumber = (row) => pack(row, 2);
function evolveLine() {
  let row = seed;
  return sequence(10).map(() => {
    const value = rowNumber(row);
    row = row.map((center, i) =>
      Number((row[i - 1] ?? 0) + center + (row[i + 1] ?? 0) === 2)
    );
    return value;
  });
}
export const lineAutomaton = {
  pageid: 1412,
  revision: 420070,
  expected: evolveLine(),
  js: `let row = ${rowNumber(seed)};
for (let time = 0; time < 10; time++) {
  console.log(row);
  let window = 2 * row;
  let next = 0;
  let place = 1;
  for (let cell = 0; cell < 20; cell++) {
    const pattern = window % 8;
    if (pattern === 3 || pattern === 5 || pattern === 6) {
      next += place;
    }
    place *= 2;
    window = Math.trunc(window / 2);
  }
  row = next;
}`,
  python: `row = ${rowNumber(seed)}
remaining = 10
while remaining > 0:
    print(row)
    result = 0
    right = 0
    place = 524288
    while place > 0:
        current = row // place
        current = current % 2
        left = row * 2
        left = left // place
        left = left % 2
        population = right + current
        population = population + left
        result = result * 2
        if population == 2:
            result = result + 1
        right = current
        place = place // 2
    row = result
    remaining = remaining - 1`,
};

// Reference oracle scatters each live cell to its in-bounds neighbours.
function evolveSquare(rows, steps) {
  let cells = rows.map((row) => [...row].map(Number));
  return sequence(steps + 1).flatMap(() => {
    const output = cells.map(rowNumber);
    const counts = cells.map((row) => row.map(() => 0));
    cells.forEach((row, i) =>
      row.forEach((alive, j) => {
        if (alive) {
          for (let r = i - 1; r <= i + 1; r++) {
            for (let c = j - 1; c <= j + 1; c++) {
              if ((i !== r || j !== c) && counts[r]?.[c] !== undefined) {
                counts[r][c]++;
              }
            }
          }
        }
      })
    );
    cells = counts.map((row, i) =>
      row.map((n, j) => Number(n === 3 || (n === 2 && cells[i][j])))
    );
    return output;
  });
}
const blinker = ['000', '111', '000'];
const glider = ['00000', '00100', '00010', '01110', '00000'];
const board = (rows) => rowNumber([...rows.join('')].map(Number));
export const life = {
  pageid: 1415,
  revision: 420488,
  expected: [...evolveSquare(blinker, 3), ...evolveSquare(glider, 4)],
  // Gather the three adjacent horizontal windows. Each bit is a cell.
  js: `for (let sample = 0; sample < 2; sample++) {
  let state = ${board(blinker)};
  let size = 3;
  let base = 8;
  let steps = 3;
  if (sample === 1) {
    state = ${board(glider)};
    size = 5;
    base = 32;
    steps = 4;
  }
  for (let time = 0; time <= steps; time++) {
    let above = 0;
    let rest = state;
    let next = 0;
    let place = 1;
    for (let y = 0; y < size; y++) {
      const row = rest % base;
      console.log(row);
      rest = Math.trunc(rest / base);
      const below = rest % base;
      let top = above * 2;
      let middle = row * 2;
      let bottom = below * 2;
      for (let x = 0; x < size; x++) {
        const alive = Math.trunc(middle / 2) % 2;
        let count = 0 - alive;
        for (let bit = 1; bit <= 4; bit *= 2) {
          count += Math.trunc(top / bit) % 2;
          count += Math.trunc(middle / bit) % 2;
          count += Math.trunc(bottom / bit) % 2;
        }
        if (count === 3 || (count === 2 && alive === 1)) {
          next += place;
        }
        place *= 2;
        top = Math.trunc(top / 2);
        middle = Math.trunc(middle / 2);
        bottom = Math.trunc(bottom / 2);
      }
      above = row;
    }
    state = next;
  }
}`,
  // Work with padded row windows. The three-column sum includes
  // the centre, so a four-cell total survives only at a live centre.
  python: `sample = 0
while sample < 2:
    state = ${board(blinker)}
    size = 3
    base = 8
    remaining = 4
    if sample == 1:
        state = ${board(glider)}
        size = 5
        base = 32
        remaining = 5
    while remaining > 0:
        above = 0
        result = 0
        place = 1
        y = 0
        while y < size:
            row = state % base
            print(row)
            state = state // base
            below = state % base
            upper = above * 2
            center = row * 2
            lower = below * 2
            x = 0
            while x < size:
                total = 0
                bit = 4
                while bit > 0:
                    a = upper // bit
                    a = a % 2
                    b = center // bit
                    b = b % 2
                    c = lower // bit
                    c = c % 2
                    total = total + a
                    total = total + b
                    total = total + c
                    bit = bit // 2
                if total == 3:
                    result = result + place
                if total == 4:
                    alive = center // 2
                    alive = alive % 2
                    if alive == 1:
                        result = result + place
                place = place * 2
                upper = upper // 2
                center = center // 2
                lower = lower // 2
                x = x + 1
            above = row
            y = y + 1
        state = result
        remaining = remaining - 1
    sample = sample + 1`,
};
