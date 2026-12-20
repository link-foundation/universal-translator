import { table } from '../priority/odd-sieve.mjs';

// Turn left after each leg, extending the leg after every second turn.
// For even sizes the origin is the lower left of the four central cells.
function walk(size, first) {
  const count = size * size;
  const { isPrime } = table(first + count);
  const out = Array(count).fill(0);
  let x = Math.floor((size - 1) / 2);
  let y = Math.floor(size / 2);
  let dx = 1;
  let dy = 0;
  let length = 1;
  let remaining = length;
  for (let n = first; n < first + count; n++) {
    out[y * size + x] = Number(isPrime(n));
    x += dx;
    y += dy;
    if (--remaining === 0) {
      [dx, dy] = [dy, -dx];
      if (dy === 0) {
        length++;
      }
      remaining = length;
    }
  }
  return out;
}

const spiralInputs = [
  [23, 1],
  [6, 41],
];
export const primeSpiral = {
  pageid: 10494,
  revision: 414991,
  plot: { kind: 'spirals', sizes: spiralInputs.map(([size]) => size) },
  expected: spiralInputs.flatMap(([size, first]) => walk(size, first)),
  js: `for (let sample = 0; sample < 2; sample++) {
  let size = 23;
  let first = 1;
  if (sample === 1) {
    size = 6;
    first = 41;
  }
  for (let row = 0; row < size; row++) {
    const y = row - Math.trunc(size / 2);
    for (let col = 0; col < size; col++) {
      const x = col - Math.trunc((size - 1) / 2);
      let r = x;
      if (r < 0) { r = 0 - x; }
      if (y > r) { r = y; }
      if (0 - y > r) { r = 0 - y; }
      const side = 2 * r + 1;
      let back = 7 * r + y;
      if (y === 0 - r) { back = 5 * r + x; }
      if (x === 0 - r) { back = 3 * r - y; }
      if (y === r) { back = r - x; }
      const n = first + side * side - 1 - back;
      let prime = 1;
      if (n < 2) { prime = 0; }
      for (let d = 2; d * d <= n; d++) {
        if (n % d === 0) { prime = 0; }
      }
      console.log(prime);
    }
  }
}`,
  python: `size = 23
first = 1
example = 0
while example < 2:
    half = size // 2
    corner = size - 1
    middle = corner // 2
    count = size * size
    pos = 0
    while pos < count:
        row = pos // size
        col = pos % size
        x = col - middle
        y = row - half
        r = 0
        while r < x:
            r = r + 1
        while r < y:
            r = r + 1
        left = 0 - x
        top = 0 - y
        while r < left:
            r = r + 1
        while r < top:
            r = r + 1
        n = first
        if r > 0:
            width = r * 2
            width = width - 1
            prev = width * width
            offset = r - y
            if top == r:
                offset = r * 3
                offset = offset - x
            if left == r:
                offset = r * 5
                offset = offset + y
            if y == r:
                offset = r * 7
                offset = offset + x
            n = n + prev
            n = n - 1
            n = n + offset
        flag = 0
        divisor = 2
        while divisor < n:
            rem = n % divisor
            if rem == 0:
                divisor = n
            divisor = divisor + 1
        if divisor == n:
            flag = 1
        print(flag)
        pos = pos + 1
    size = 6
    first = 41
    example = example + 1`,
};
