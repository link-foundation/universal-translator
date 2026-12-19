import { chunks, lookup, select } from './packed.mjs';
import { indent } from './primes.mjs';

const short = [3, 2, 6, 4, 5, 1];
const long = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15];

// Choose the earliest index sequence among equally long solutions.
function longest(list) {
  const lengths = [];
  for (let i = list.length - 1; i >= 0; i--) {
    lengths[i] = 1;
    for (let j = i + 1; j < list.length; j++) {
      if (list[i] < list[j]) {
        lengths[i] = Math.max(lengths[i], lengths[j] + 1);
      }
    }
  }
  let needed = Math.max(...lengths);
  const rows = [needed];
  for (const [i, value] of list.entries()) {
    if (lengths[i] === needed && (rows.length === 1 || value > rows.at(-1))) {
      rows.push(value);
      needed--;
    }
  }
  return rows;
}

export const increasing = {
  pageid: 9691,
  revision: 417436,
  expected: [...longest(short), ...longest(long)],
  // Depth-first traversal. The longest stack contains six base-17 digits.
  js: `let size = 6;
while (size <= 16) {
  let cursor = 0;
  let positions = 0;
  let values = 0;
  let depth = 0;
  let best = 0;
  let answer = 0;
  while (cursor <= size) {
    if (cursor < size) {
      let packed = ${chunks(short, 7, 16)[0]};
      if (size === 16) {
        const group = Math.trunc(cursor / 7);
        ${select('group', chunks(long, 7, 16))}
      }
      let shift = cursor % 7;
      while (shift > 0) {
        packed = Math.trunc(packed / 16);
        shift--;
      }
      const item = packed % 16 + 1;
      cursor++;
      if (item > values % 17) {
        positions = positions * 17 + cursor;
        values = values * 17 + item;
        depth++;
        if (depth > best) {
          best = depth;
          answer = values;
        }
      }
    }
    if (cursor === size) {
      cursor = size + 1;
      if (positions > 0) {
        cursor = positions % 17;
        positions = Math.trunc(positions / 17);
        values = Math.trunc(values / 17);
        depth--;
      }
    }
  }
  console.log(best);
  let forward = 0;
  while (answer > 0) {
    forward = forward * 17 + answer % 17;
    answer = Math.trunc(answer / 17);
  }
  while (forward > 0) {
    console.log(forward % 17 - 1);
    forward = Math.trunc(forward / 17);
  }
  size += 10;
}`,
  // Descending subset masks. An invalid prefix rules out every suffix.
  python: `length = 6
while length < 17:
    limit = 64
    if length == 16:
        limit = 65536
    mask = limit - 1
    longest = 0
    chosen = 0
    while mask > 0:
        bit = limit
        previous = 0
        count = 0
        index = 0
        while index < length:
            bit = bit // 2
            flag = mask // bit
            flag = flag % 2
            if flag == 1:
                packed = ${chunks(short, 6, 17)[0]}
                if length == 16:
                    group = index // 6
${indent(lookup('group', chunks(long, 6, 17)), 5)}
                shift = index % 6
                while shift > 0:
                    packed = packed // 17
                    shift = shift - 1
                item = packed % 17
                item = item + 1
                if item <= previous:
                    index = length
                    count = 0
                previous = item
                count = count + 1
            index = index + 1
        if index == length:
            if count > longest:
                longest = count
                chosen = mask
        mask = mask // bit
        mask = mask * bit
        mask = mask - 1
    print(longest)
    index = 0
    while index < length:
        limit = limit // 2
        flag = chosen // limit
        flag = flag % 2
        if flag == 1:
            packed = ${chunks(short, 6, 17)[0]}
            if length == 16:
                group = index // 6
${indent(lookup('group', chunks(long, 6, 17)), 4)}
            shift = index % 6
            while shift > 0:
                packed = packed // 17
                shift = shift - 1
            item = packed % 17
            print(item)
        index = index + 1
    length = length + 10`,
};
