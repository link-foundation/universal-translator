import { chunks, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const values = [1, 8, 2, -3, 0, 1, 1, -2.3, 0, 5.5, 8, 6, 2, 9, 11, 10, 3];
const digits = values.map((x) => Math.round(x * 10) + 30);
const gaps = values.slice(1).map((v, i) => Math.abs(values[i] - v));
export const largestGap = {
  pageid: 13726,
  revision: 420722,
  expected: gaps.flatMap((gap, i) =>
    gap === Math.max(...gaps) ? [values[i], values[i + 1], gap] : []
  ),
  // Read four biased tenths per block. The maximum and its endpoints
  // happen to be integral, so only divide by ten at output time.
  js: `let best = 0;
for (let pass = 0; pass < 2; pass++) {
  let packed = 0;
  let previous = 0;
  for (let i = 0; i < 17; i++) {
    if (i % 4 === 0) {
      const group = Math.trunc(i / 4);
${indent(select('group', chunks(digits, 4, 150)), 3)}
    }
    const current = packed % 150 - 30;
    packed = Math.trunc(packed / 150);
    if (i > 0) {
      let gap = current - previous;
      if (gap < 0) {
        gap = 0 - gap;
      }
      if (gap > best) {
        best = gap;
      }
      if (pass === 1 && gap === best) {
        console.log(Math.trunc(previous / 10));
        console.log(Math.trunc(current / 10));
        console.log(Math.trunc(best / 10));
      }
    }
    previous = current;
  }
}`,
  // Maintain the winning indices as a bit mask, clearing stale ties.
  python: `best = 0
winners = 0
passage = 0
while passage < 2:
    index = 0
    bit = 1
    previous = 0
    while index < 17:
        offset = index % 3
        if offset == 0:
            group = index // 3
${indent(lookup('group', chunks(digits, 3, 200)), 3)}
        digit = packed % 200
        packed = packed // 200
        current = digit - 30
        if index > 0:
            if passage == 0:
                gap = previous - current
                if current > previous:
                    gap = current - previous
                if gap > best:
                    best = gap
                    winners = 0
                if gap == best:
                    winners = winners + bit
                bit = bit * 2
            if passage == 1:
                selected = winners % 2
                if selected == 1:
                    value = previous // 10
                    print(value)
                    value = current // 10
                    print(value)
                    value = best // 10
                    print(value)
                winners = winners // 2
        previous = current
        index = index + 1
    passage = passage + 1`,
};

export const bcd = {
  pageid: 14341,
  revision: 420640,
  expected: [0x20, 0x29, 0x100],
  js: `function adjust(packed, delta) {
  const high = Math.trunc(packed / 16);
  const low = packed % 16;
  const value = high * 10 + low + delta;
  return Math.trunc(value / 100) * 256 + Math.trunc(value / 10) % 10 * 16 + value % 10;
}
for (let sample = 0; sample < 3; sample++) {
  let input = 25;
  let step = 1;
  if (sample === 1) {
    input = 48;
    step = 0 - 1;
  }
  if (sample === 2) {
    input = 153;
  }
  console.log(adjust(input, step));
}`,
  // Carry or borrow across the nibbles directly.
  python: `sample = 0
while sample < 3:
    packed = 25
    carry = 1
    if sample == 1:
        packed = 48
        carry = 0 - 1
    if sample == 2:
        packed = 153
    result = 0
    place = 1
    while packed > 0:
        digit = packed % 16
        digit = digit + carry
        carry = 0
        if digit > 9:
            digit = digit - 10
            carry = 1
        if digit < 0:
            digit = digit + 10
            carry = 0 - 1
        term = digit * place
        result = result + term
        packed = packed // 16
        place = place * 16
    term = carry * place
    result = result + term
    print(result)
    sample = sample + 1`,
};

export const complement = {
  pageid: 14356,
  revision: 419731,
  expected: Array.from({ length: 256 }, (_, n) => -n & 255),
  js: `for (let n = 0; n < 256; n++) {
  let rest = n;
  let flipped = 0;
  for (let place = 1; place < 256; place *= 2) {
    if (rest % 2 === 0) {
      flipped += place;
    }
    rest = Math.trunc(rest / 2);
  }
  console.log((flipped + 1) % 256);
}`,
  // Copy through the least significant set bit and invert higher bits.
  python: `byte = 0
while byte < 256:
    rest = byte
    place = 1
    flip = 0
    total = 0
    while place < 256:
        bit = rest % 2
        if bit != flip:
            total = total + place
        if bit == 1:
            flip = 1
        rest = rest // 2
        place = place * 2
    print(total)
    byte = byte + 1`,
};
