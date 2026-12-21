import { pack } from './packed.mjs';

export const triples = {
  pageid: 11624,
  revision: 416043,
  expected: [-12, 0, 77444, 1, 2, 2],
  js: `for (let sample = 0; sample < 2; sample++) {
  let x = 77444;
  let y = 0 - 12;
  let z = 0;
  if (sample === 1) {
    x = 2;
    y = 2;
    z = 1;
  }
  if (x > y) {
    const first = x;
    x = y;
    y = first;
  }
  if (y > z) {
    const second = y;
    y = z;
    z = second;
  }
  if (x > y) {
    const third = x;
    x = y;
    y = third;
  }
  console.log(x);
  console.log(y);
  console.log(z);
}`,
  python: `sample = 0
while sample < 2:
    x = 77444
    y = 0 - 12
    z = 0
    if sample == 1:
        x = 2
        y = 2
        z = 1
    low = x
    high = x
    if y < low:
        low = y
    if z < low:
        low = z
    if y > high:
        high = y
    if z > high:
        high = z
    total = x + y
    total = total + z
    x = low
    z = high
    y = total - x
    y = y - z
    print(x)
    print(y)
    print(z)
    sample = sample + 1`,
};

const input = pack([7, 6, 5, 4, 3, 2, 1, 0], 10);
const mask = [6, 1, 7].reduce((set, i) => set + 10 ** i, 0);
export const disjoint = {
  pageid: 6686,
  revision: 414486,
  expected: [7, 0, 5, 4, 3, 2, 1, 6],
  // Exchange only selected pairs.
  js: `let digits = ${input};
for (let a = 1; a <= 10000000; a *= 10) {
  if (Math.trunc(${mask} / a) % 10 === 1) {
    for (let b = a * 10; b <= 10000000; b *= 10) {
      if (Math.trunc(${mask} / b) % 10 === 1) {
        const left = Math.trunc(digits / a) % 10;
        const right = Math.trunc(digits / b) % 10;
        if (left > right) {
          digits += (left - right) * (b - a);
        }
      }
    }
  }
  console.log(Math.trunc(digits / a) % 10);
}`,
  // Counting sort across the mask, then merge with untouched entries.
  python: `ordered = 0
wanted = 10
while wanted > 0:
    wanted = wanted - 1
    digits = ${input}
    mask = ${mask}
    while mask > 0:
        selected = mask % 10
        if selected == 1:
            digit = digits % 10
            if digit == wanted:
                ordered = ordered * 10
                ordered = ordered + digit
        digits = digits // 10
        mask = mask // 10
digits = ${input}
mask = ${mask}
while mask > 0:
    digit = digits % 10
    selected = mask % 10
    if selected == 1:
        digit = ordered % 10
        ordered = ordered // 10
    print(digit)
    digits = digits // 10
    mask = mask // 10`,
};
