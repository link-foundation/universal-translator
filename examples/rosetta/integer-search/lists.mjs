import { lookup, pack, select } from './packed.mjs';
import { indent } from './primes.mjs';

const missing = [
  [1, 2, 0],
  [3, 4, -1, 1],
  [7, 8, 9, 11, 12],
];
const common = [
  [2, 5, 1, 3, 8, 9, 4, 6],
  [3, 5, 6, 2, 9, 8, 4],
  [1, 3, 7, 6, 9],
];
const combined = [
  [5, 1, 3, 8, 9, 4, 8, 7],
  [3, 5, 9, 8, 4],
  [1, 3, 7, 9],
];
const shift = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const rows = [
  [5, 45, 23, 21, 67],
  [43, 22, 78, 46, 38],
  [9, 98, 12, 98, 53],
];
const columns = rows[0].map((_, i) => rows.map((row) => row[i]));

function readRows(data, base, bias = 0, depth = 1) {
  const values = data.map((row) =>
    pack(
      row.map((n) => n + bias),
      base
    )
  );
  return select('group', values)
    .split('\n')
    .map((line) => '  '.repeat(depth) + line)
    .join('\n');
}

function reverseRows(data, base, bias = 0) {
  return lookup(
    'group',
    data.map((row) => pack(row.map((n) => n + bias).reverse(), base))
  );
}

// Count distinct rows containing a candidate. The other algorithm
// selects the next minimum and counts a row at most once per minimum.
function membership(data, required) {
  const max = Math.max(...data.flat());
  return {
    js: `for (let candidate = 1; candidate <= ${max}; candidate++) {
  let matches = 0;
  for (let group = 0; group < ${data.length}; group++) {
    let packed = 0;
${readRows(data, 10, 0, 2)}
    let found = 0;
    while (packed > 0) {
      if (packed % 10 === candidate) {
        found = 1;
      }
      packed = Math.trunc(packed / 10);
    }
    matches += found;
  }
  if (matches > ${required - 1}) {
    console.log(candidate);
  }
}`,
    python: `previous = 0
while previous < ${max}:
    candidate = ${max + 1}
    matches = 0
    group = 0
    while group < ${data.length}:
        packed = 0
${indent(reverseRows(data, 12), 2)}
        found = 0
        while packed > 0:
            current = packed % 12
            if current > previous:
                if current < candidate:
                    candidate = current
                    matches = 0
                    found = 0
                if current == candidate:
                    found = 1
            packed = packed // 12
        matches = matches + found
        group = group + 1
    if matches > ${required - 1}:
        print(candidate)
    previous = candidate`,
  };
}

export const lists = [
  {
    pageid: 13431,
    revision: 416614,
    expected: [3, 2, 1],
    // A positive bias lets the input include both zero and -1.
    js: `for (let group = 0; group < ${missing.length}; group++) {
  let packed = 0;
${readRows(missing, 16, 2)}
  let candidate = 1;
  let found = 1;
  while (found === 1) {
    found = 0;
    let rest = packed;
    while (rest > 0) {
      if (rest % 16 === candidate + 2) {
        found = 1;
      }
      rest = Math.trunc(rest / 16);
    }
    candidate += found;
  }
  console.log(candidate);
}`,
    python: `group = 0
while group < ${missing.length}:
    packed = 0
${indent(reverseRows(missing, 20, 3))}
    mask = 0
    while packed > 0:
        value = packed % 20
        if value > 3:
            bit = 1
            while value > 4:
                bit = bit * 2
                value = value - 1
            digit = mask // bit
            present = digit % 2
            if present == 0:
                mask = mask + bit
        packed = packed // 20
    candidate = 1
    present = mask % 2
    while present == 1:
        candidate = candidate + 1
        mask = mask // 2
        present = mask % 2
    print(candidate)
    group = group + 1`,
  },
  {
    pageid: 13446,
    revision: 420644,
    expected: [3, 6, 9],
    ...membership(common, common.length),
  },
  {
    pageid: 13447,
    revision: 420645,
    expected: [1, 3, 4, 5, 7, 8, 9],
    ...membership(combined, 1),
  },
  {
    pageid: 13485,
    revision: 420604,
    expected: shift.slice(3).concat(shift.slice(0, 3)),
    js: `let packed = ${pack(shift, 10)};
const prefix = packed % 1000;
packed = Math.trunc(packed / 1000) + prefix * 1000000;
for (let i = 0; i < 9; i++) {
  console.log(packed % 10);
  packed = Math.trunc(packed / 10);
}`,
    python: `packed = ${pack([...shift].reverse(), 10)}
steps = 3
while steps > 0:
    first = packed // 100000000
    tail = packed % 100000000
    packed = tail * 10
    packed = packed + first
    steps = steps - 1
count = 9
while count > 0:
    first = packed // 100000000
    print(first)
    tail = packed % 100000000
    packed = tail * 10
    count = count - 1`,
  },
  {
    pageid: 13948,
    revision: 420724,
    expected: columns.map((col) => Math.min(...col)),
    // Read each row in two blocks. Store five minima in two blocks
    // as well, so even five values of 99 will fit in signed locals.
    js: `let first = ${pack(rows[0].slice(0, 3), 100)};
let second = ${pack(rows[1].slice(0, 3), 100)};
let third = ${pack(rows[2].slice(0, 3), 100)};
let head = 0;
let tail = 0;
for (let i = 0; i < 5; i++) {
  if (i === 3) {
    first = ${pack(rows[0].slice(3), 100)};
    second = ${pack(rows[1].slice(3), 100)};
    third = ${pack(rows[2].slice(3), 100)};
  }
  let minimum = first % 100;
  if (second % 100 < minimum) {
    minimum = second % 100;
  }
  if (third % 100 < minimum) {
    minimum = third % 100;
  }
  if (i < 3) {
    head = head * 100 + minimum;
  }
  if (i > 2) {
    tail = tail * 100 + minimum;
  }
  first = Math.trunc(first / 100);
  second = Math.trunc(second / 100);
  third = Math.trunc(third / 100);
}
let scale = 10000;
for (let index = 0; index < 5; index++) {
  if (index === 3) {
    head = tail;
    scale = 100;
  }
  console.log(Math.trunc(head / scale));
  head = head % scale;
  scale = Math.trunc(scale / 100);
}`,
    python: `group = 0
low = 0
high = 0
place = 1
while group < 5:
    packed = 0
${indent(reverseRows(columns, 100))}
    minimum = 100
    while packed > 0:
        value = packed % 100
        if value < minimum:
            minimum = value
        packed = packed // 100
    if group == 3:
        place = 1
    part = minimum * place
    if group < 3:
        low = low + part
    if group > 2:
        high = high + part
    place = place * 100
    group = group + 1
index = 0
while index < 5:
    if index == 3:
        low = high
    value = low % 100
    print(value)
    low = low // 100
    index = index + 1`,
  },
];
