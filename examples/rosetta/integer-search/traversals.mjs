import { pack, chunks, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const left = [2, 4, 6, 7, 0, 8, 0, 0, 0];
const right = [3, 5, 0, 0, 0, 9, 0, 0, 0];
const heap = [1, 2, 3, 4, 5, 6, 0, 7, 0, 0, 0, 8, 9, 0, 0];
export const traversal = {
  pageid: 2326,
  revision: 418326,
  expected: [
    1, 2, 4, 7, 5, 3, 6, 8, 9, 7, 4, 2, 5, 1, 8, 6, 9, 3, 7, 4, 5, 2, 8, 9, 6,
    3, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9,
  ],
  // Child tables indexed by node value. Stack frames hold one node
  // and a visit phase. A queue replaces the stack for breadth-first.
  js: `for (let order = 0; order < 4; order++) {
  let pending = 10;
  let place = 1;
  if (order === 3) {
    pending = 1;
    place = 10;
  }
  while (pending > 0) {
    let phase = pending % 10;
    let node = Math.trunc(pending / 10) % 10;
    if (order === 3) {
      node = phase;
      phase = 3;
      pending = Math.trunc(pending / 10);
      place = Math.trunc(place / 10);
    } else {
      pending = Math.trunc(pending / 100);
    }
    if (phase === order) {
      console.log(node);
    }
    let lower = ${pack(left, 10)};
    let upper = ${pack(right, 10)};
    for (let i = 1; i < node; i++) {
      lower = Math.trunc(lower / 10);
      upper = Math.trunc(upper / 10);
    }
    const a = lower % 10;
    const b = upper % 10;
    if (phase < 2) {
      pending = pending * 100 + node * 10 + phase + 1;
      if (phase === 0 && a > 0) {
        pending = pending * 100 + a * 10;
      }
      if (phase === 1 && b > 0) {
        pending = pending * 100 + b * 10;
      }
    }
    if (phase === 3) {
      if (a > 0) {
        pending += place * a;
        place *= 10;
      }
      if (b > 0) {
        pending += place * b;
        place *= 10;
      }
    }
  }
}`,
  // Heap slots have parent index floor(slot / 2). On ascent the low
  // bit identifies the child just completed, so no stack is needed.
  python: `order = 0
while order < 4:
    slot = 1
    phase = 0
    while slot > 0:
        value = 0
        if slot <= 15:
            index = slot - 1
            group = index // 8
${indent(lookup('group', chunks(heap, 8, 10)), 3)}
            offset = index % 8
            while offset > 0:
                packed = packed // 10
                offset = offset - 1
            value = packed % 10
        if order == 3:
            if value > 0:
                print(value)
            slot = slot + 1
            if slot > 15:
                slot = 0
        if order < 3:
            if value > 0:
                if phase == order:
                    print(value)
            if value == 0:
                phase = 2
            nextslot = slot * 2
            nextslot = nextslot + phase
            step = 0
            if phase == 2:
                side = slot % 2
                step = side + 1
                nextslot = slot // 2
            slot = nextslot
            phase = step
    order = order + 1`,
};

const given = [
  'ABCD',
  'CABD',
  'ACDB',
  'DACB',
  'BCDA',
  'ACBD',
  'ADCB',
  'CDAB',
  'DABC',
  'BCAD',
  'CADB',
  'CDBA',
  'CBAD',
  'ABDC',
  'ADBC',
  'BDCA',
  'DCBA',
  'BACD',
  'BADC',
  'BDAC',
  'CBDA',
  'DBCA',
  'DCAB',
];
const rows = given.map((s) => [...s].map((c) => ' ABCD'.indexOf(c)));
const pairs = chunks(
  rows.map((row) => Number(row.join(''))),
  2,
  10000
);
const columns = [0, 1, 2, 3].map((i) =>
  pack(rows.map((row) => row[i] - 1).slice(0, 12), 4)
);
const tails = [0, 1, 2, 3].map((i) =>
  pack(rows.map((row) => row[i] - 1).slice(12), 4)
);
export const missing = {
  pageid: 3026,
  revision: 417316,
  expected: [4, 2, 1, 3],
  // With all 24 permutations every column sums to six times 1+2+3+4.
  js: `let rest = 6 * (1 + 2 + 3 + 4) * 1111;
for (let pair = 0; pair < ${pairs.length}; pair++) {
  let packed = 0;
${indent(select('pair', pairs))}
  rest -= packed % 10000;
  rest -= Math.trunc(packed / 10000);
}
let scale = 1000;
while (scale > 0) {
  console.log(Math.trunc(rest / scale));
  rest = rest % scale;
  scale = Math.trunc(scale / 10);
}`,
  // Only the missing letter has an odd frequency in its column.
  python: `column = 0
while column < 4:
    letter = 0
    while letter < 4:
        count = 0
        index = 0
${indent(lookup('column', columns), 2)}
        while index < 23:
            if index == 12:
${indent(lookup('column', tails), 4)}
            digit = packed % 4
            if digit == letter:
                count = count + 1
            packed = packed // 4
            index = index + 1
        odd = count % 2
        if odd == 1:
            value = letter + 1
            print(value)
        letter = letter + 1
    column = column + 1`,
};
