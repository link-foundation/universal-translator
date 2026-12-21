import { chunks, pack, select, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

// 0 tests emptiness, 1 pops, and d+2 pushes digit d.
const commands = [
  0, 2, 0, 9, 9, 1, 1, 0, 6, 1, 1, 0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 0, 1, 1, 1,
  1, 1, 1, 1, 1, 1, 0,
];
const entries = [];
const output = [];
for (const command of commands) {
  if (command === 0) {
    output.push(Number(entries.length === 0));
  } else if (command === 1) {
    output.push(entries.pop());
  } else {
    entries.push(command - 2);
  }
}
export const stack = {
  pageid: 428,
  revision: 420283,
  expected: output,
  // The low digit is the top. A sentinel at the bottom distinguishes
  // the empty stack from arbitrarily many zero entries up to capacity.
  js: `let stack = 1;
for (let index = 0; index < ${commands.length}; index++) {
  const block = Math.trunc(index / 8);
  let packed = 0;
${indent(select('block', chunks(commands, 8, 12)))}
  for (let skip = 0; skip < index % 8; skip++) {
    packed = Math.trunc(packed / 12);
  }
  const action = packed % 12;
  if (action === 0) {
    let empty = 0;
    if (stack === 1) {
      empty = 1;
    }
    console.log(empty);
  }
  if (action === 1) {
    console.log(stack % 10);
    stack = Math.trunc(stack / 10);
  }
  if (action > 1) {
    stack = stack * 10 + (action - 2);
  }
}`,
  // Grow towards higher digits. The next free position encodes depth.
  python: `scale = 1
values = 0
index = 0
while index < ${commands.length}:
    offset = index % 7
    if offset == 0:
        group = index // 7
${indent(lookup('group', chunks(commands, 7, 12)), 2)}
    action = packed % 12
    packed = packed // 12
    if action > 1:
        digit = action - 2
        added = scale * digit
        values = values + added
        scale = scale * 10
    if action == 1:
        scale = scale // 10
        top = values // scale
        print(top)
        values = values % scale
    if action == 0:
        empty = 0
        if scale == 1:
            empty = 1
        print(empty)
    index = index + 1`,
};

const names = ['John', 'Bob', 'Mary', 'Serena', 'Jim'];
const lists = [
  ['John Bob Mary Serena', 'Jim Mary John Bob'],
  ['John Serena Bob Mary Serena', 'Jim Mary John Jim Bob'],
  ['Bob Mary', 'Mary Bob'],
  ['Jim Jim', ''],
].map((pair) =>
  pair.map((s) =>
    s ? s.split(' ').map((name) => names.indexOf(name) + 1) : []
  )
);
const codes = lists.map(
  ([left, right]) => pack(left, 6) + 7776 * pack(right, 6)
);
export const symmetric = {
  pageid: 2822,
  revision: 419871,
  expected: [4, 5, 0, 4, 5, 0, 0, 5, 0],
  // Count each name once per list even when the input repeats it.
  js: `for (let sample = 0; sample < 4; sample++) {
  let packed = 0;
${indent(select('sample', codes))}
  for (let key = 1; key <= 5; key++) {
    let matches = 0;
    let input = packed;
    for (let side = 0; side < 2; side++) {
      let found = 0;
      for (let position = 0; position < 5; position++) {
        if (input % 6 === key) {
          found = 1;
        }
        input = Math.trunc(input / 6);
      }
      matches += found;
    }
    if (matches === 1) {
      console.log(key);
    }
  }
  console.log(0);
}`,
  // Form decimal membership vectors and emit unequal positions.
  python: `sample = 0
while sample < 4:
${indent(lookup('sample', codes))}
    side = 0
    bits = 0
    left = 0
    while side < 2:
        bits = 0
        items = packed % 7776
        packed = packed // 7776
        while items > 0:
            key = items % 6
            items = items // 6
            place = 1
            while key > 1:
                place = place * 10
                key = key - 1
            rest = bits // place
            present = rest % 10
            if present == 0:
                bits = bits + place
        if side == 0:
            left = bits
        side = side + 1
    index = 1
    while index <= 5:
        a = left % 10
        b = bits % 10
        if a != b:
            print(index)
        index = index + 1
        left = left // 10
        bits = bits // 10
    end = 0
    print(end)
    sample = sample + 1`,
};
