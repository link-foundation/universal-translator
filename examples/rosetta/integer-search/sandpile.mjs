// One base-32 digit per cell. A row is a word, and edges absorb
// any grains that fall outside the grid.
const names = ['first', 'second', 'third', 'fourth', 'fifth'];
const select = names
  .map(
    (name, i) => `      if (row === ${i}) {
        cells = ${name};
      }`
  )
  .join('\n');
const update = names
  .map(
    (name, i) => `      if (row === ${i}) {
        ${name} = cells;${i ? `\n        ${names[i - 1]} += gifts;` : ''}${i < names.length - 1 ? `\n        ${names[i + 1]} += gifts;` : ''}
      }`
  )
  .join('\n');
export const sandpile = {
  pageid: 12507,
  revision: 417101,
  expected: [
    100000, 100100, 101010, 100100, 100000, 100000, 100100, 101210, 100100,
    100000, 100100, 102120, 111011, 102120, 100100,
  ],
  // Sweep from the top left. Topple each unstable cell as many
  // times as possible before moving to the next cell.
  js: `for (let sample = 0; sample < 3; sample++) {
  let grains = 4;
  if (sample === 1) {
    grains = 6;
  }
  if (sample === 2) {
    grains = 16;
  }
  let first = 0;
  let second = 0;
  let third = grains * 1024;
  let fourth = 0;
  let fifth = 0;
  let active = 1;
  while (active > 0) {
    active = 0;
    for (let row = 0; row < 5; row++) {
      let cells = 0;
${select}
      let place = 1;
      let gifts = 0;
      for (let column = 0; column < 5; column++) {
        const size = Math.trunc(cells / place) % 32;
        const count = Math.trunc(size / 4);
        const gift = count * place;
        gifts += gift;
        cells -= 4 * gift;
        if (column > 0) {
          cells += Math.trunc(gift / 32);
        }
        if (column < 4) {
          cells += gift * 32;
        }
        active += count;
        place *= 32;
      }
${update}
    }
  }
  for (let line = 0; line < 5; line++) {
    let output = 1;
    let data = first;
    for (let index = 0; index < 5; index++) {
      output = output * 10 + data % 32;
      data = Math.trunc(data / 32);
    }
    console.log(output);
    first = second;
    second = third;
    third = fourth;
    fourth = fifth;
  }
}`,
  // Sweep in reverse order, allowing one collapse per cell per pass.
  python: `sample = 0
while sample < 3:
    amount = 4
    if sample == 1:
        amount = 6
    if sample == 2:
        amount = 16
    first = 0
    second = 0
    third = amount * 1024
    fourth = 0
    fifth = 0
    repeat = 1
    while repeat > 0:
        repeat = 0
        row = 5
        while row > 0:
            row = row - 1
            cells = fifth
            gifts = 0
            offset = 1048576
            while offset > 0:
                value = cells // offset
                pile = value % 32
                if pile > 3:
                    repeat = 1
                    gifts = gifts + offset
                    loss = offset * 4
                    cells = cells - loss
                    left = offset // 32
                    cells = cells + left
                    if offset < 1048576:
                        right = offset * 32
                        cells = cells + right
                offset = offset // 32
            if row > 0:
                fourth = fourth + gifts
            if row < 4:
                first = first + gifts
            fifth = fourth
            fourth = third
            third = second
            second = first
            first = cells
    row = 0
    while row < 5:
        cells = first
        first = second
        second = third
        third = fourth
        fourth = fifth
        factor = 1
        output = 100000
        offset = 1048576
        while offset > 0:
            value = cells // offset
            digit = value % 32
            term = digit * factor
            output = output + term
            factor = factor * 10
            offset = offset // 32
        print(output)
        row = row + 1
    sample = sample + 1`,
};
