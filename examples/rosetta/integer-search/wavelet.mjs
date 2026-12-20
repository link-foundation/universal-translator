import { pack } from './packed.mjs';

const data = [2, 3, 1, 1, 0, 2, 1, 3];
const values = pack(data, 4);

// Two levels, alphabet 0..3. The second row is the low bit after
// stable partition on the high bit. Index its prefix one-counts in
// base eight (five total ones), starting with the empty prefix.
export const wavelet = {
  pageid: 21206,
  revision: 417729,
  expected: Array.from({ length: 9 }, (_, i) =>
    [0, 1, 2, 3].map((x) => data.slice(0, i).filter((n) => n === x).length)
  ).flat(),
  js: `let top = 0;
let unit = 1;
let split = 1;
let before = 0;
let ones = 0;
let rank = 0;
let weight = 8;
for (let group = 0; group < 2; group++) {
  let source = ${values};
  for (let i = 0; i < 8; i++) {
    const symbol = source % 4;
    const high = Math.trunc(symbol / 2);
    if (group === 0) {
      top += high * unit;
      unit *= 2;
    }
    if (group === high) {
      ones += symbol % 2;
      rank += weight * ones;
      weight *= 8;
      if (group === 0) {
        split *= 8;
        before = ones;
      }
    }
    source = Math.trunc(source / 4);
  }
}
let left = 1;
let right = split;
let count = 0;
for (let end = 0; end <= 8; end++) {
  const low = Math.trunc(rank / left) % 8;
  const upper = Math.trunc(rank / right) % 8 - before;
  console.log(end - count - low);
  console.log(low);
  console.log(count - upper);
  console.log(upper);
  if (top % 2 === 0) {
    left *= 8;
  }
  if (top % 2 === 1) {
    right *= 8;
    count += 1;
  }
  top = Math.trunc(top / 2);
}`,
  python: `data = ${values}
top = 0
mask = 1
left = 0
right = 0
a = 1
b = 1
while mask < 256:
    symbol = data % 4
    data = data // 4
    bit = symbol % 2
    if symbol < 2:
        place = bit * a
        left = left + place
        a = a * 2
    if symbol > 1:
        top = top + mask
        place = bit * b
        right = right + place
        b = b * 2
    mask = mask * 2
zero = 0
one = 0
two = 0
three = 0
index = 0
while index <= 8:
    print(zero)
    print(one)
    print(two)
    print(three)
    high = top % 2
    top = top // 2
    if high == 0:
        bit = left % 2
        left = left // 2
        one = one + bit
        inverse = 1 - bit
        zero = zero + inverse
    if high == 1:
        bit = right % 2
        right = right // 2
        three = three + bit
        inverse = 1 - bit
        two = two + inverse
    index = index + 1`,
};
