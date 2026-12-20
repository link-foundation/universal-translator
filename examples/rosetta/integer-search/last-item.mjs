import { chunks, lookup } from './packed.mjs';
import { indent } from './primes.mjs';

const initial = [6, 81, 243, 14, 25, 49, 123, 69, 11];
function trace() {
  const row = initial.slice();
  const result = [];
  while (row.length > 1) {
    result.push(...row);
    const remove = () => row.splice(row.indexOf(Math.min(...row)), 1)[0];
    row.push(remove() + remove());
  }
  return [...result, ...row];
}

const [low, middle, high] = chunks(initial, 3, 1000);
const shift = `low = Math.trunc(low / 1000) + middle % 1000 * 1000000;
middle = Math.trunc(middle / 1000) + high % 1000 * 1000000;
high = Math.trunc(high / 1000);`;

export const lastItem = {
  pageid: 13945,
  revision: 417422,
  expected: trace(),
  // Rotate nine slots with empty slots at the front. Find both
  // minima in one pass, then drop them and append their sum.
  js: `let low = ${low};
let middle = ${middle};
let high = ${high};
for (let size = 9; size > 0; size--) {
  let first = 1000;
  let second = 1000;
  for (let scan = 0; scan < 9; scan++) {
    const value = low % 1000;
${indent(shift)}
    high += value * 1000000;
    if (value > 0) {
      console.log(value);
      if (value < first) {
        second = first;
        first = value;
      } else if (value < second) {
        second = value;
      }
    }
  }
  if (size > 1) {
    const total = first + second;
    let sourcea = low;
    let sourceb = middle;
    let sourcec = high;
    low = 0;
    middle = 0;
    high = 0;
    for (let slot = 0; slot < 9; slot++) {
      const current = sourcea % 1000;
      sourcea = Math.trunc(sourcea / 1000) + sourceb % 1000 * 1000000;
      sourceb = Math.trunc(sourceb / 1000) + sourcec % 1000 * 1000000;
      sourcec = Math.trunc(sourcec / 1000);
      if (current === first) {
        first = 1000;
      } else if (current === second) {
        second = 1000;
      } else {
${indent(shift, 2)}
        high += current * 1000000;
      }
    }
${indent(shift)}
    high += total * 1000000;
  }
}`,
  // Keep the original cells immutable. Three words store up to eight
  // additions in insertion order. Each minimum clears one active bit.
  python: `active = 511
limit = 9
small = 0
medium = 0
large = 0
scale = 1
while limit < 18:
    passnumber = 0
    place = 1
    total = 0
    while passnumber < 2:
        bits = active
        index = 0
        place = 1
        least = 1000
        chosen = 0
        while index < limit:
            selected = bits % 2
            if selected == 1:
                group = index // 3
${indent(lookup('group', [low, middle, high]), 4)}
                if group == 3:
                    packed = small
                if group == 4:
                    packed = medium
                if group == 5:
                    packed = large
                offset = index % 3
                while offset > 0:
                    packed = packed // 1000
                    offset = offset - 1
                value = packed % 1000
                if passnumber == 0:
                    print(value)
                if value < least:
                    least = value
                    chosen = place
            place = place * 2
            bits = bits // 2
            index = index + 1
        if limit < 17:
            active = active - chosen
            total = total + least
        passnumber = passnumber + 1
        if limit == 17:
            passnumber = 2
    if limit < 17:
        active = active + place
        group = limit // 3
        term = total * scale
        if group == 3:
            small = small + term
        if group == 4:
            medium = medium + term
        if group == 5:
            large = large + term
        scale = scale * 1000
        if scale == 1000000000:
            scale = 1
    limit = limit + 1`,
};
