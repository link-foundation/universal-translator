// Recursively transform the entire preceding curve into each subcell.
function fill(base) {
  let points = [[0, 0]];
  for (let size = 1; size < base ** 3; size *= base) {
    const next = [];
    const max = size - 1;
    for (let block = 0; block < base ** 2; block++) {
      for (const [x, y] of points) {
        if (base === 2) {
          next.push(
            [
              [y, x],
              [x, y + size],
              [x + size, y + size],
              [size + max - y, max - x],
            ][block]
          );
        } else {
          const row = Math.floor(block / 3);
          const col = block % 3;
          next.push([
            row % 2 ? 3 * size - 1 - col * size - x : col * size + x,
            row * size + (col % 2 ? max - y : y),
          ]);
        }
      }
    }
    points = next;
  }
  return points.flat();
}

export const hilbert = {
  pageid: 11935,
  revision: 419332,
  plot: { kind: 'path' },
  expected: fill(2),
  js: `for (let index = 0; index < 64; index++) {
  let code = index;
  let x = 0;
  let y = 0;
  for (let size = 1; size < 8; size *= 2) {
    const quadrant = code % 4;
    const rx = Math.trunc(quadrant / 2);
    const ry = (rx + quadrant) % 2;
    if (ry === 0) {
      if (rx === 1) {
        x = size - 1 - x;
        y = size - 1 - y;
      }
      const saved = x;
      x = y;
      y = saved;
    }
    x += rx * size;
    y += ry * size;
    code = Math.trunc(code / 4);
  }
  console.log(x);
  console.log(y);
}`,
  // Read high digits first, tracking axis exchange and inversion.
  python: `index = 0
while index < 64:
    place = 16
    x = 0
    y = 0
    swap = 0
    flip = 0
    while place > 0:
        prefix = index // place
        block = prefix % 4
        a = block // 2
        b = 1
        if block == 0:
            b = 0
        if block == 3:
            b = 0
        if swap == 1:
            temp = a
            a = b
            b = temp
        if flip == 1:
            a = 1 - a
            b = 1 - b
        x = x * 2
        x = x + a
        y = y * 2
        y = y + b
        if block == 0:
            swap = 1 - swap
        if block == 3:
            swap = 1 - swap
            flip = 1 - flip
        place = place // 4
    print(x)
    print(y)
    index = index + 1`,
};

export const peano = {
  pageid: 12013,
  revision: 419742,
  plot: { kind: 'path' },
  expected: fill(3),
  js: `for (let index = 0; index < 729; index++) {
  let x = 0;
  let y = 0;
  let horizontal = 0;
  let vertical = 0;
  let place = 81;
  while (place > 0) {
    const digit = Math.trunc(index / place) % 9;
    const row = Math.trunc(digit / 3);
    const col = digit % 3;
    horizontal = (horizontal + row) % 2;
    let u = col;
    let v = row;
    if (horizontal === 1) {
      u = 2 - col;
    }
    if (vertical === 1) {
      v = 2 - row;
    }
    vertical = (vertical + col) % 2;
    x = 3 * x + u;
    y = 3 * y + v;
    place = Math.trunc(place / 9);
  }
  console.log(x);
  console.log(y);
}`,
  // Insert low-order points first, reflecting at each larger scale.
  python: `index = 0
while index < 729:
    x = 0
    y = 0
    code = index
    size = 1
    while size < 27:
        column = code % 3
        code = code // 3
        row = code % 3
        code = code // 3
        right = column * size
        x = x + right
        limit = size * 3
        if row == 1:
            last = limit - 1
            x = last - x
        if column == 1:
            last = size - 1
            y = last - y
        down = row * size
        y = y + down
        size = limit
    print(x)
    print(y)
    index = index + 1`,
};
