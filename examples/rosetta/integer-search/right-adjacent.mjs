import { chunks, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const wide =
  '010000000000100000000010000000010000000100000010000010000100010010';
const digits = [...wide].map(Number);
const narrow = ['1000', '0100', '0010', '0000'];
const inputs = [...narrow, ...Array(4).fill(wide)];
const blocks = chunks(digits, 22, 2);
const words = blocks.map((_, i) =>
  Number.parseInt(wide.slice(i * 22, i * 22 + 22), 2)
);
export const rightAdjacent = {
  pageid: 14083,
  revision: 417616,
  expected: inputs.flatMap((bits, sample) => {
    const distance = sample < 4 ? 2 : sample - 4;
    return [...bits].flatMap((bit, i) => [
      Number(bit),
      Number(bits.slice(Math.max(0, i - distance), i + 1).includes('1')),
    ]);
  }),
  // The number of following set bits still to emit crosses block
  // boundaries. Input lengths preserve both leading and trailing zeros.
  js: `for (let sample = 0; sample < 8; sample++) {
  let width = ${wide.length};
  let distance = sample - 4;
  let packed = 0;
  if (sample < 4) {
    width = 4;
    distance = 2;
${indent(select('sample', [1, 2, 4, 0]), 2)}
  }
  let remaining = 0;
  for (let index = 0; index < width; index++) {
    if (sample >= 4 && index % 22 === 0) {
      const group = Math.trunc(index / 22);
${indent(select('group', blocks), 3)}
    }
    const bit = packed % 2;
    console.log(bit);
    if (bit === 1) {
      remaining = distance + 1;
    }
    let output = 0;
    if (remaining > 0) {
      output = 1;
      remaining--;
    }
    console.log(output);
    packed = Math.trunc(packed / 2);
  }
}`,
  // Read most significant bits first, retaining the final index
  // covered by any preceding set bit.
  python: `sample = 0
while sample < 8:
    distance = 2
    width = 4
    place = 8
    if sample < 4:
${indent(lookup('sample', [8, 4, 2, 0]), 2)}
    if sample > 3:
        width = ${wide.length}
        distance = sample - 4
        place = 0
    last = 0 - 1
    index = 0
    while index < width:
        if place == 0:
            group = index // 22
${indent(lookup('group', words), 3)}
            place = 2097152
        bit = packed // place
        print(bit)
        if bit == 1:
            packed = packed - place
            last = index + distance
        value = 0
        if index <= last:
            value = 1
        print(value)
        place = place // 2
        index = index + 1
    sample = sample + 1`,
};
